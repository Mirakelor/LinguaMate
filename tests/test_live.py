import asyncio
import json
from datetime import datetime
from unittest.mock import AsyncMock

import pytest

from linguamate.live import TOOLS, Bridge, settings, tool
from linguamate.mate import Mate
from linguamate.services import Notes, Services
from linguamate.store import Preferences, Store, dump


class Socket:
    def __init__(self):
        self.inbox = asyncio.Queue()
        self.out = []

    async def receive(self):
        return await self.inbox.get()

    async def send(self, s):
        self.out.append(json.loads(s) if isinstance(s, str) else s)

    async def send_bytes(self, s):
        self.out.append(s)

    async def send_json(self, s):
        self.out.append(s)

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        pass

    def __aiter__(self):
        return self

    async def __anext__(self):
        return await self.receive()

    def event(self, action, **data):
        self.inbox.put_nowait(dump({"action": action, "data": data}))

    async def wait(self, action):
        async with asyncio.timeout(2):
            while True:
                for r in self.out:
                    if isinstance(r, dict) and r["action"] == action:
                        return r
                await asyncio.sleep(0.001)


@pytest.fixture
async def mate():
    mate = Mate(Store(":memory:"), Services(""))
    yield mate
    if mate.jobs:
        await asyncio.gather(*mate.jobs)
    await mate.api.client.aclose()
    mate.db.conn.close()


@pytest.mark.parametrize("interpret", [False, True])
async def test_wire(mate, monkeypatch, interpret):
    remote = Socket()
    local = Socket()
    mate.api.demo = False
    mate.api.key = "fake"
    mate.api.ask = AsyncMock(return_value=Notes(translation="Chinese"))
    mate.api.assess = AsyncMock(return_value={"scores": {"Pronunciation": 80}})
    mate.db.configure(Preferences(voice="v", speed=0.8, assess=True, recordings=True))

    def connect(url, additional_headers, close_timeout):
        assert url.startswith("wss://api.mosi.cn/v1/realtime")
        assert "moss-live-1.1" in url and ("/interpret?" in url) == interpret
        assert additional_headers["Authorization"] == "Bearer fake"
        return remote

    monkeypatch.setattr("linguamate.live.websockets.connect", connect)
    b = Bridge(mate, local, dict(session="a", interpret=interpret, opening="hi", zone="Asia/Shanghai"))
    job = asyncio.create_task(b.run())
    await remote.wait("attach_session")
    remote.event("session_attached")
    if not interpret:
        assert (await remote.wait("change_voice"))["voice_name"] == "v"
        remote.event("voice_changed")
        config = (await remote.wait("session.update"))["session"]
        assert len(config["tools"]) == len(TOOLS)
        remote.event("session.updated")
    assert (await remote.wait("media.mode"))["binary_protocol"] == "tagged-v1"
    await remote.wait("media.configure")
    remote.event("media.configured", video={"stream": {"codec": "vp8"}})
    assert (await local.wait("ready"))["video"]["codec"] == "vp8"
    if not interpret:
        assert (await remote.wait("response.create"))["response"]["instructions"] == "hi"
        assert any(d.get("speed") == 0.8 for d in remote.out)
    remote.event("input.speech.started")
    await local.wait("input.speech.started")
    for tag in [0, 5, 6, 7]:
        local.inbox.put_nowait({"type": "websocket.receive", "bytes": bytes([tag]) + b"\x00\x01" * 8000})
    for action in [
        "playback.chunk.completed",
        "playback.stopped",
        "playback.completed",
        "response.cancel",
        "video.state",
    ]:
        local.inbox.put_nowait({"type": "websocket.receive", "text": dump(dict(action=action))})
        await remote.wait(action)
    assert [data[0] for data in remote.out if isinstance(data, bytes)] == [0, 5, 6, 7]
    remote.event("input.speech.stopped")
    remote.event("input.transcript.done", turn="1", text="I thin")
    remote.event("input.transcript.revised", turn="1", text="I think")
    remote.event("response.audio.context", turn_id="1", run_id="2", chunk_id="3")
    remote.inbox.put_nowait(b"\x10\x01" * 960)
    remote.event("response.audio.stop", run_id="2", turn_id="1")
    remote.event("output.transcript.done", text="Hello")
    remote.event("session.paused")
    remote.event("session.resumed")
    await local.wait("session.resumed")
    assert b"\x10\x01" * 960 in local.out
    local.inbox.put_nowait({"type": "websocket.receive", "text": dump({"action": "session.close"})})
    await remote.wait("session.close")
    remote.event("session.closed")
    await job
    await asyncio.gather(*mate.jobs)
    rows = mate.db.rows("turn")
    assert len(rows) == 2 and rows[1]["text"] == "I think"
    assert len(mate.db.sound(rows[1]["id"])) == 16044
    assert rows[1]["acoustic"]["scores"]["Pronunciation"] == 80


async def test_tool_contract(mate):
    b = Bridge(mate, Socket(), dict(session="test"))
    b.ws = Socket()
    item = dict(call_id="same", name="save_word", arguments=dump(dict(word="think", context="I think")))
    await b.handle(dict(action="response.function_call_arguments.done", data=item))
    await b.handle(dict(action="response.done", data=dict(response=dict(output=[item]))))
    await asyncio.gather(*b.calls.values())
    assert len(b.ws.out) == 1 and len(mate.db.rows("card")) == 1
    assert json.loads(b.ws.out[0]["item"]["output"])["saved"]
    for _ in range(2):
        await b.handle(dict(action="conversation.item.created", data=dict(item=item)))
    assert len(b.ws.out) == 2 and b.ws.out[-1]["response"]["call_ids"] == ["same"]
    await b.handle(
        dict(action="response.function_call_arguments.done", data=item | dict(call_id="other"))
    )
    await b.handle(dict(action="response.function_call.cancel_requested", data=dict(call_id="other")))
    await asyncio.sleep(0)
    assert b.calls["other"].cancelled()


async def test_all_tools(mate):
    mate.db.configure(Preferences(news=True))
    args = dict(
        word="think", context="I think", topic="music", when=datetime.now().isoformat(), query="music"
    )
    for name, (_, fields) in TOOLS.items():
        out = await tool(mate, name, {key: args[key] for key in fields.split()})
        assert out is not None
    with pytest.raises(ValueError):
        await tool(mate, "save_word", {"word": "x"})
    with pytest.raises(ValueError):
        await tool(mate, "no", {})


async def test_errors(mate):
    b = Bridge(mate, Socket(), dict(session="t"))
    assert not await b.handle(dict(action="session.updated", data=dict(error="bad")))
    assert "bad" in b.ui.out[0]["message"]


@pytest.mark.parametrize(
    "level,mode,pace",
    [
        ("A1", "learning", "cautious"),
        ("B1", "learning", "normal"),
        ("C1", "practice", "eager"),
        ("C2", "companion", "cautious"),
    ],
)
def test_adaptation(level, mode, pace):
    conf = settings(Preferences(level=level, mode=mode, standby=30, auto=True), {})
    assert conf["scenario"]["preset"] == pace
    assert conf["reply_language"] == "auto" and conf["idle_timeout_s"] == 30
    assert "raccoon" in conf["persona"]["prompt"]


async def test_invite_is_output_only(mate):
    mate.db.configure(Preferences(proactive=4))
    i = mate.db.add("invite", level=4, status="pending", text="How did it go?")
    b = Bridge(mate, Socket(), dict(session="pet", announcement=i))
    b.ws = Socket()
    b.ctx = {}
    for a in ["session_attached", "session.updated", "media.configured"]:
        await b.handle(dict(action=a))
    assert not (await b.ws.wait("mic_state"))["enabled"]
    assert not (await b.ws.wait("session.update"))["session"]["tools"]
    assert (await b.ws.wait("response.create"))["response"] == {"speech": "How did it go?"}
    await b.handle(dict(action="output.transcript.done", data=dict(text="How did it go?")))
    assert not mate.db.rows("turn")
    mate.db.configure(Preferences(quiet=True, proactive=4))
    with pytest.raises(ValueError):
        Bridge(mate, Socket(), dict(session="pet", announcement=i))


async def test_video_fallback(mate):
    b = Bridge(mate, Socket(), dict(session="test"))
    b.ws = Socket()
    assert await b.handle(dict(action="media.configured", data={"error": "unsupported"}))
    assert "video" not in await b.ws.wait("media.configure")
    assert await b.handle(dict(action="media.configured"))
    assert b.ready


async def test_pace_changes_during_call(mate):
    b = Bridge(mate, Socket(), dict(session="test"))
    b.ws = Socket()
    b.ctx = {}
    await b.configure()
    b.ready = True
    i = mate.db.add("turn", role="user", notes={"sensitive": True})
    await b.handle({"action": "input.speech.started"})
    assert b.ws.out[-1]["session"]["scenario"]["preset"] == "cautious"
    mate.db.patch(i, notes={"sensitive": False})
    await b.handle({"action": "input.speech.started"})
    assert b.ws.out[-1]["session"]["scenario"]["preset"] == "normal"


def test_languages_and_silence():
    for lang in "zh en ja ko de fr es ru it pt tr el id ms".split():
        config = settings(Preferences(target=lang, standby=0), {})
        assert config["reply_language"] == lang
        assert config["wake_policy"] == {"type": "none"}


async def test_interpret_output_never_reanalyzed(mate):
    b = Bridge(mate, Socket(), dict(session="test", interpret=True))
    await b.handle({"action": "output.transcript.done", "data": {"text": "Translation", "run_id": "r"}})
    row = mate.db.rows("turn")[0]
    assert row["interpret"] and row["language"] == mate.p.native
    assert not mate.jobs and not mate.history()


async def test_preview_does_not_capture_or_save(mate):
    draft = dict(voice="sample", speed=0.85, volume=-1, target="ja")
    bridge = Bridge(mate, Socket(), dict(session="test", preview=draft))
    bridge.ws = Socket()
    for a in ["session_attached", "voice_changed", "session.updated", "media.configured"]:
        await bridge.handle(dict(action=a))
    assert (await bridge.ws.wait("change_voice"))["voice_name"] == "sample"
    assert not (await bridge.ws.wait("mic_state"))["enabled"]
    assert (await bridge.ws.wait("response.create"))["response"]["speech"]
    await bridge.handle(dict(action="output.transcript.done", data={"text": "Hello"}))
    assert not mate.db.rows("turn") and not mate.p.voice
