"""MOSS tagged-v1 transport. Only this process sees credentials."""

import asyncio
import json
from collections import deque
from datetime import datetime
from urllib.parse import urlencode

import websockets

from .mate import PERSONA
from .services import Fact
from .store import Preferences, dump

TOOLS = {
    "search_memory": ("Find relevant memories", "query"),
    "get_weather": ("Get current weather for the configured city", ""),
    "search_web": ("Find recent news headlines and sources", "query"),
    "lookup_word": ("Look up vocabulary and pronunciation", "word context"),
    "save_word": ("Save a word only on explicit request", "word context"),
    "save_expression": ("Save a phrase only on explicit request", "word context"),
    "get_learning_history": ("Read vocabulary and mastery stages", ""),
    "get_pronunciation_feedback": ("Get recent pronunciation feedback", ""),
    "track_topic": ("Follow a topic only on explicit request", "topic"),
    "schedule_follow_up": (
        "Plan a follow-up only on explicit request. Supply when as local ISO time",
        "topic when",
    ),
    "get_user_preferences": ("Get learning and conversation preferences", ""),
}


def tool_spec(name, description, fields):
    spec = dict(
        type="function",
        name=name,
        description=description,
        parameters=dict(
            type="object",
            properties={k: dict(type="string") for k in fields.split()},
            required=fields.split(),
            additionalProperties=False,
        ),
    )
    if name in {"lookup_word", "search_web", "search_memory"}:
        spec.update(execution_mode="async_query", read_only=True)
    return spec


async def tool(m, name, args):
    if (
        name not in TOOLS
        or not isinstance(args, dict)
        or set(args) != set(TOOLS[name][1].split())
        or not all(isinstance(v, str) and len(v) <= 1200 for v in args.values())
    ):
        raise ValueError("Invalid tool arguments")
    if name == "search_memory":
        return (await m.context(args["query"]))["memory"]
    if name == "get_weather":
        return m.weather() or "Weather is unavailable"
    if name == "search_web":
        return await m.api.news(args["query"]) if m.p.news else "Enable news in Settings first"
    if name == "lookup_word":
        return await m.lookup(args["word"], args["context"])
    if name.startswith("save_"):
        return {"saved": m.db.save(args["word"], args["context"], category=name[5:])}
    if name == "get_learning_history":
        return [(c["text"], c["stage"]) for c in m.db.rows("card", 30)]
    if name == "get_pronunciation_feedback":
        return next(
            (r["acoustic"] for r in m.db.rows("turn", 20) if r["acoustic"]), {"notice": "No scores yet"}
        )
    if name == "track_topic":
        return {"topic": m.track(args["topic"]), "search": m.p.news}
    if name == "schedule_follow_up":
        if not m.p.remember:
            return "Memory is off"
        datetime.fromisoformat(args["when"])
        await m.remember(
            Fact(text=args["topic"], category="Follow-up", confidence=1, when=args["when"]), 0
        )
        return "Saved. Check-ins depend on your preferences."
    return m.p.dict()


def settings(p, ctx):
    pace = p.pace
    if pace == "auto":
        pace = (
            "cautious"
            if p.level.startswith("A") or p.mode == "companion" or ctx.get("needs_patience")
            else "eager"
            if p.mode == "practice"
            else "normal"
        )
    return dict(
        persona=dict(name="Momo", aliases=["Momo the raccoon"], prompt=PERSONA + p.persona),
        instructions=(p.visual + "\nProfile: " + dump(ctx))[:15990],
        reply_language="auto" if p.auto else p.target,
        scenario=dict(
            preset=pace,
            description="Allow pauses for thought. Ask fewer questions when the learner needs support.",
        ),
        idle_timeout_s=max(p.standby, 5) if p.standby else 0,
        wake_policy=dict(type="speech_and_vision" if p.standby else "none"),
        tools=[tool_spec(n, *v) for n, v in TOOLS.items()],
    )


class Bridge:
    def __init__(self, mate, local, init):
        self.m = mate
        self.ui = local
        self.init = init
        self.ctx = {}
        self.session = init["session"]
        self.interpret = init.get("interpret")
        self.announcement = init.get("announcement")
        if self.announcement:
            invite = mate.db.one(self.announcement, "invite")
            if (
                mate.p.proactive != 4
                or mate.p.quiet
                or invite["level"] != 4
                or invite["status"] != "pending"
            ):
                raise ValueError("Invitation expired")
            self.announcement = invite["text"]
        self.p = mate.p
        preview = init.get("preview")
        if preview is not None:
            if self.announcement or self.interpret:
                raise ValueError("Invalid voice preview")
            self.p = Preferences(**{k: preview[k] for k in ("voice", "speed", "volume", "target")})
            self.announcement = "Hi, I’m Momo. How was your day?"
        self.calls = {}
        self.waiting = set()
        self.turns = {}
        self.buffer = bytearray()
        self.clips = deque(maxlen=5)
        self.recording = False
        self.ready = False
        self.closing = False
        self.configured = False
        self.audio_only = False

    async def send(self, action, **data):
        await self.ws.send(dump(dict(action=action, **data)))

    def pcm(self, data):
        if not data or data[0] != 0:
            return
        self.buffer.extend(data[1:])
        if not self.recording:
            del self.buffer[:-19200]
        elif len(self.buffer) > 961000:
            del self.buffer[:-961000]

    async def client(self):
        while True:
            msg = await self.ui.receive()
            if msg["type"] == "websocket.disconnect":
                break
            if msg.get("bytes"):
                data = msg["bytes"]
                if self.ready and not self.announcement and data[0] in (0, 5, 6, 7):
                    self.pcm(data)
                    await self.ws.send(data)
            elif msg.get("text"):
                event = json.loads(msg["text"])
                action = event.get("action")
                if action == "session.close":
                    break
                if (
                    action
                    in {
                        "playback.chunk.completed",
                        "playback.completed",
                        "playback.stopped",
                        "response.cancel",
                        "video.state",
                    }
                    and self.ready
                    and (not self.announcement or action.startswith("playback."))
                ):
                    await self.ws.send(msg["text"])
        self.closing = True
        await self.send("session.close")

    async def call(self, item):
        i = item["call_id"]
        try:
            result = await tool(self.m, item["name"], json.loads(item["arguments"]))
        except Exception:
            result = {"error": "The tool could not complete this request."}
        self.waiting.add(i)
        await self.send(
            "conversation.item.create",
            item=dict(type="function_call_output", call_id=i, output=dump(result)),
        )

    async def handle(self, event):
        a = event["action"]
        d = event.get("data") or {}
        if a == "media.configured" and d.get("error") and not self.interpret and not self.audio_only:
            self.audio_only = True
            await self.ui.send_json(
                dict(action="notice", message="Video unavailable. Continuing with audio.")
            )
            await self.send("media.configure", playback="client")
            return True
        if a == "error" or d.get("error"):
            await self.ui.send_json(
                dict(
                    action="notice",
                    message=f"MOSS {a} · {str(d.get('code') or d.get('error') or 'Service unavailable')[:160]}",
                )
            )
            if not self.ready:
                return False
        elif a == "session_attached":
            if self.interpret:
                await self.send("media.mode", binary_protocol="tagged-v1")
                await self.send("media.configure", playback="client")
            elif self.p.voice:
                await self.send("change_voice", voice_name=self.p.voice)
            else:
                await self.configure()
        elif a == "voice_changed":
            await self.configure()
        elif a == "session.updated" and not self.configured:
            self.configured = True
            await self.send("media.mode", binary_protocol="tagged-v1")
            await self.send("mic_state", enabled=not self.announcement)
            await self.send(
                "media.configure",
                playback="client",
                video=dict(
                    stream=dict(
                        codecs=["vp8"],
                        fps=5,
                        max_long_side=640,
                        bitrate_kbps=420,
                        keyframe_interval_ms=2000,
                    )
                ),
            )
        elif a == "media.configured":
            self.ready = True
            if not self.interpret:
                await self.send("media.output.configure", volume_db=self.p.volume)
                speed = self.ctx.get("coaching", {}).get("speed", self.p.speed)
                if speed != 1:
                    await self.send("media.output.configure", speed=speed)
                if self.announcement:
                    await self.send("response.create", response={"speech": self.announcement})
                elif self.init.get("opening"):
                    await self.send(
                        "response.create", response=dict(instructions=self.init["opening"][:1000])
                    )
            await self.ui.send_json(dict(action="ready", video=(d.get("video") or {}).get("stream")))
        elif a == "input.speech.started":
            self.recording = True
            if self.ready and self.p.pace == "auto" and not self.interpret and not self.announcement:
                pace = self.base_pace
                if self.m.needs_patience():
                    pace = "cautious"
                if self.current_pace != pace:
                    self.current_pace = pace
                    await self.send("session.update", session={"scenario": {"preset": pace}})
        elif a == "input.speech.stopped" and self.recording:
            self.clips.append(bytes(self.buffer))
            self.buffer.clear()
            self.recording = False
        elif (
            a
            in (
                "input.transcript.done",
                "input.transcript.revised",
                "output.transcript.done",
            )
            and d.get("text")
            and not self.announcement
        ):
            user = a.startswith("input.")
            turn = d.get("turn") if user else None
            revision = self.turns.get(turn)
            clip = b""
            if user and not revision:
                if self.clips:
                    clip = self.clips.popleft()
                elif self.recording:
                    clip = bytes(self.buffer)
                    self.buffer.clear()
                    self.recording = False
            i = self.m.new_turn(
                "user" if user else "mate",
                d["text"],
                self.session,
                clip,
                revision=revision,
                interpret=bool(self.interpret),
            )
            if turn:
                self.turns[turn] = i
        elif (
            a in ("response.function_call_arguments.done", "response.done")
            and not self.announcement
            and not self.interpret
        ):
            for item in [d] if a.endswith("arguments.done") else d.get("response", {}).get("output", []):
                i = item.get("call_id")
                if i and i not in self.calls:
                    self.calls[i] = asyncio.create_task(self.call(item))
        elif a == "response.function_call.cancel_requested":
            i = d.get("call_id")
            self.waiting.discard(i)
            if i in self.calls:
                self.calls[i].cancel()
        elif a == "conversation.item.created":
            i = d.get("item", {}).get("call_id")
            if i in self.waiting:
                self.waiting.remove(i)
                await self.send("response.create", response={"call_ids": [i]})
        elif a == "session.closed":
            return False
        if not self.closing and a.startswith(
            (
                "input.",
                "output.",
                "response.audio.",
                "response.interrupted",
                "session.paused",
                "session.resumed",
                "session.closing",
            )
        ):
            await self.ui.send_json(event)
        return True

    async def configure(self):
        await self.send(
            "client_context.update", context=dict(time_zone=self.init.get("zone") or "Asia/Shanghai")
        )
        config = settings(self.p, self.ctx)
        self.base_pace = settings(self.p, {})["scenario"]["preset"]
        self.current_pace = config["scenario"]["preset"]
        if self.announcement:
            config.update(tools=[], idle_timeout_s=0, wake_policy={"type": "none"})
        await self.send("session.update", session=config)

    async def server(self):
        async for packet in self.ws:
            if isinstance(packet, bytes):
                if not self.closing:
                    await self.ui.send_bytes(packet)
            elif not await self.handle(json.loads(packet)):
                break

    async def run(self):
        if self.m.api.demo:
            return await self.simulate()
        url = "wss://api.mosi.cn/v1/realtime"
        params = dict(model="moss-live-1.1")
        if self.interpret:
            url += "/interpret"
            params.update(target=self.p.native)
            if self.p.voice:
                params.update(voice=self.p.voice)
        else:
            self.ctx = {} if self.announcement else await self.m.context()
        async with websockets.connect(
            url + "?" + urlencode(params),
            additional_headers={"Authorization": "Bearer " + self.m.api.key},
            close_timeout=3,
        ) as self.ws:
            await self.send("attach_session")
            sender = asyncio.create_task(self.client())
            receiver = asyncio.create_task(self.server())
            try:
                await asyncio.wait([sender, receiver], return_when=asyncio.FIRST_COMPLETED)
                if sender.done():
                    await sender
                    await asyncio.wait_for(receiver, 3)
                else:
                    await receiver
            finally:
                jobs = [sender, receiver, *self.calls.values()]
                for job in jobs:
                    job.cancel()
                await asyncio.gather(*jobs, return_exceptions=True)

    async def simulate(self):
        await self.ui.send_json(
            dict(action="ready", video=dict(codec="vp8", fps=5, max_long_side=640, bitrate_kbps=420))
        )
        while True:
            msg = await self.ui.receive()
            if msg["type"] == "websocket.disconnect":
                return
            if not msg.get("text"):
                continue
            a = json.loads(msg["text"])["action"]
            if a == "session.close":
                return
            if a == "demo":
                for event, text in [
                    ("input.transcript.done", "I think I love music."),
                    (
                        "output.transcript.done",
                        "I think I like music."
                        if self.interpret
                        else "I think that's interesting. What happened next?",
                    ),
                ]:
                    await self.handle(dict(action=event, data=dict(text=text)))
