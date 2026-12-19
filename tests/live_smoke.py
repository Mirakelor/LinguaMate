"""Opt-in, billable integration check with synthetic speech only. Run on macOS."""

import asyncio
import json
import os
import subprocess
import sys
import tempfile
import time
import wave
from pathlib import Path

from dotenv import load_dotenv

from linguamate.live import Bridge
from linguamate.mate import Mate
from linguamate.services import Services
from linguamate.store import Preferences, Store

SAMPLES = {
    "ja": ("Kyoko", "明日は東京に行きます。おすすめの場所はありますか。"),
    "es": ("Mónica", "Quiero visitar Madrid. ¿Qué me recomiendas?"),
    "de": ("Anna", "Ich möchte Berlin besuchen. Was empfiehlst du?"),
    "it": ("Alice", "Voglio visitare Roma. Cosa mi consigli?"),
    "pt": ("Luciana", "Quero visitar o Brasil. O que você recomenda?"),
    "ko": ("Yuna", "서울에 가고 싶어요. 어디가 좋을까요?"),
    "ru": ("Milena", "Я хочу посетить Москву. Что посоветуешь?"),
    "tr": ("Yelda", "İstanbul'a gitmek istiyorum. Ne önerirsin?"),
    "el": ("Melina", "Καλημέρα σας, σήμερα είναι μια πολύ όμορφη μέρα."),
    "id": ("Damayanti", "Saya ingin pergi ke Bali. Apa saranmu?"),
    "ms": ("Amira", "Saya mahu pergi ke Melaka. Apa cadangan anda?"),
    "zh": (
        "Tingting",
        "\u6211\u60f3\u53bb\u5317\u4eac\u65c5\u884c\uff0c\u6709\u4ec0\u4e48\u63a8\u8350\u5417\uff1f",
    ),
    "en": ("Samantha", "I would love to visit London. What do you recommend?"),
    "fr": ("Thomas", "Je voudrais visiter Paris. Que me conseilles-tu ?"),
}


def synth(voice, text):
    with tempfile.TemporaryDirectory() as tmp:
        src, dst = Path(tmp) / "voice.aiff", Path(tmp) / "clip.wav"
        subprocess.run(["say", "-v", voice, "-r", "155", "-o", src, text], check=True)
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", src, dst], check=True)
        with wave.open(str(dst)) as f:
            return f.readframes(480000)


class Probe:
    def __init__(self):
        self.queue = asyncio.Queue()
        self.ready = asyncio.Event()
        self.audio = 0
        self.end = False
        self.chunk = {}
        self.events = []

    def ack(self, action, **data):
        self.queue.put_nowait(
            dict(type="websocket.receive", text=json.dumps(dict(action=action, **data)))
        )

    async def receive(self):
        return await self.queue.get()

    async def send_bytes(self, data):
        self.audio += len(data)
        self.ack("playback.chunk.completed", **self.chunk)

    async def send_json(self, event):
        a = event["action"]
        info = event.get("data", {})
        ids = {k: info[k] for k in ("turn_id", "run_id", "chunk_id") if k in info}
        if a == "ready":
            self.ready.set()
        elif a == "response.audio.context":
            self.chunk = ids
        elif a == "response.audio.done":
            self.ack("playback.completed", **ids)
            self.end = True
        elif a == "notice":
            self.events.append(event.get("message", "notice")[:80])

    async def feed(self, pcm):
        await self.ready.wait()
        clip = bytes(12800) + pcm
        for i in range(0, len(clip) + 32000 * 23, 640):
            if self.end:
                break
            self.queue.put_nowait(
                dict(type="websocket.receive", bytes=b"\0" + clip[i : i + 640].ljust(640, b"\0"))
            )
            await asyncio.sleep(0.02)
        await asyncio.sleep(1)
        self.ack("session.close")


async def check(lang):
    raw = synth(*SAMPLES[lang])
    if len(raw) < 8000:
        raise RuntimeError("Missing speech sample")
    api = Services(os.environ["MOSS_API_KEY"])
    db = Store(":memory:")
    db.configure(
        Preferences(
            native="en" if lang != "en" else "fr",
            target=lang,
            assess=True,
            standby=0,
            remember=False,
            persona="Reply in one very short sentence.",
        )
    )
    m = Mate(db, api)
    probe = Probe()
    job = asyncio.create_task(probe.feed(raw))
    try:
        try:
            await asyncio.wait_for(Bridge(m, probe, dict(session="test")).run(), 36)
        except Exception as exc:
            probe.events.append(
                type(exc).__name__ + str(getattr(getattr(exc, "response", None), "status_code", ""))
            )
        if m.jobs:
            await asyncio.wait(m.jobs, timeout=18)
        records = db.rows("turn")
        user = next((r for r in records if r["role"] == "user"), {})
        reply = next((r for r in records if r["role"] == "mate"), {})
        report = dict(
            input=user.get("text", "")[:75],
            output=reply.get("text", "")[:78],
            audio=probe.audio,
            ended=probe.end,
            azure=user.get("acoustic", {}).get("scores", {}),
            notes=bool(user.get("notes", {}).get("translation")),
            events=probe.events,
        )
        print(lang, json.dumps(report, ensure_ascii=False), flush=True)
        return all(report[k] for k in ("input", "output", "audio", "ended", "azure", "notes"))
    finally:
        jobs = [job, *m.jobs]
        for j in jobs:
            j.cancel()
        await asyncio.gather(*jobs, return_exceptions=True)
        await api.client.aclose()
        db.conn.close()


async def main():
    load_dotenv(".env")
    failed = []
    for lang in sys.argv[1:] or SAMPLES:
        started = time.monotonic()
        try:
            if await check(lang):
                continue
        except Exception as exc:
            print(lang, type(exc).__name__, flush=True)
        finally:
            await asyncio.sleep(max(0, 24 - (time.monotonic() - started)))
        failed.append(lang)
    print("Needs review:", failed, flush=True)
    sys.exit(bool(failed))


if __name__ == "__main__":
    asyncio.run(main())
