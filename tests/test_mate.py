import asyncio
import base64
import json
import time
from datetime import datetime, timedelta
from email.utils import formatdate
from unittest.mock import AsyncMock

import httpx
import pytest

from linguamate import command, create_app
from linguamate.mate import Mate
from linguamate.services import (
    Fact,
    Invitation,
    Notes,
    Reply,
    Services,
    acoustic_result,
    articles,
    events,
)
from linguamate.store import Preferences, Store, rank


@pytest.fixture
async def m():
    mate = Mate(Store(":memory:"), Services(""))
    yield mate
    if mate.jobs:
        await asyncio.gather(*mate.jobs)
    await mate.api.client.aclose()
    mate.db.conn.close()


def enable(m, **kw):
    m.db.configure(Preferences(**(dict(start=0, end=24, proactive=4) | kw)))


def test_english_feedback_keeps_translations_separate():
    translation = "\u65c5\u884c"
    notes = Notes(
        translation=translation,
        natural_expression=translation,
        informal="Let's take a trip.",
        scores={"Grammar": 96, "Fluency": 75, "Vocabulary": 102},
    )
    result = notes.for_display("en")
    assert result["translation"] == translation and result["native"] == ""
    assert result["informal"] == notes.informal
    assert result["scores"] == {"Grammar": 96}
    assert notes.for_display("zh")["native"] == translation


def test_persist(tmp_path):
    path = tmp_path / "mate.sqlite"
    db = Store(path)
    db.configure(Preferences(name="Lin"))
    i = db.save("think", "I think I can.")
    assert db.save("THINK") == i
    db.conn.close()
    db = Store(path)
    assert not db.needs_setup and db.p.name == "Lin" and db.one(i)["context"] == "I think I can."
    db.conn.close()


async def test_profiles_and_revision(m):
    enable(m, news=True)
    await m.chat("I like music. I have an interview.", "1")
    await asyncio.gather(*m.jobs)
    assert {r["category"] for r in m.db.rows("memory")} == {"Interests", "Follow-up"}
    assert m.db.rows("topic")[0]["automatic"]
    t = m.db.rows("turn")[-1]
    assert t["notes"]["native"] and len(t["notes"]["scores"]) == 5
    assert (await m.context("music"))["memory"][0]["text"] == "music"
    m.new_turn("user", "I love soccer.", "1", revision=t["id"])
    await asyncio.gather(*m.jobs)
    assert len(m.db.rows("turn")) == 2
    assert [t["text"] for t in m.db.rows("topic")] == ["soccer"]
    assert [r["text"] for r in m.db.rows("memory")] == ["soccer"]
    enable(m, remember=False)
    assert not (await m.context())["memory"] and not m.history()
    await m.chat("I love chess.", "2")
    await asyncio.gather(*m.jobs)
    assert len(m.db.rows("memory")) == 1


async def test_manual_precedence(m):
    await command(m, "memory", dict(text="tennis", category="Interests"))
    i = m.db.rows("memory")[0]["id"]
    await command(m, "memory", dict(text="music", category="Interests", id=i))
    await m.remember(Fact(text="art", category="Interests", confidence=0.5, replaces=i), 0)
    assert m.db.one(i)["text"] == "music"
    await command(m, "delete", dict(id=i))
    assert not m.exists(i)


def test_semantic():
    rows = [
        dict(text="violin", at=time.time(), _vector=[1, 0]),
        dict(text="tennis", at=time.time(), _vector=[0, 1]),
    ]
    assert rank("strings", rows, [1, 0])[0]["text"] == "violin"


async def test_fsrs(m):
    i = m.db.save("think")
    assert m.due() == ["think"]
    await command(m, "review", dict(id=i, rating=3))
    assert not m.due() and m.db.one(i)["stage"] == 2
    m.db.usage(["think"], ["think"])
    assert m.db.one(i)["stage"] == 3
    m.db.usage(["think"], [])
    assert m.db.one(i)["stage"] == 4
    m.db.patch(i, days=["2024-01-01", "2024-01-02"], due=0)
    m.db.usage(["think"], [])
    assert m.db.one(i)["stage"] == 5 and not m.due()
    assert len(m.db.rows("review")) == 2


async def test_implicit(m):
    i = m.db.save("think")
    await m.chat("I think so", "a")
    await asyncio.gather(*m.jobs)
    assert m.db.one(i)["stage"] == 4
    assert not m.due()


async def test_silence_gates(m):
    enable(m, proactive=0)
    assert not await m.decide()
    enable(m, quiet=True)
    assert not await m.decide()
    enable(m, start=8, end=8)
    assert not await m.decide()
    enable(m)
    assert not await m.decide(busy=True)
    m.active = 1
    assert not await m.decide()
    m.active = 0
    m.new_turn("user", "hello", "s")
    assert not await m.decide()


async def test_follow_up(m):
    enable(m)
    await command(
        m,
        "memory",
        dict(
            text="exam", category="Follow-up", when=(datetime.now() - timedelta(minutes=2)).isoformat()
        ),
    )
    r = await m.decide()
    assert r["level"] == 4 and r["topic"] == "exam"
    assert not await m.decide()
    m.react(r["id"], "accepted", "s")
    m.react(r["id"], "accepted", "s")
    memory = m.db.rows("memory")[0]
    assert not memory["done"] and len(m.db.rows("turn")) == 1
    await asyncio.gather(*m.jobs)
    m.api.ask = AsyncMock(return_value=Notes())
    m.new_turn("user", "Not now", "s")
    await asyncio.gather(*m.jobs)
    assert not m.db.one(memory["id"])["done"]
    m.api.ask = AsyncMock(return_value=Notes(resolved_followups=[memory["id"]]))
    m.new_turn("user", "I passed my exam!", "s")
    await asyncio.gather(*m.jobs)
    assert m.db.one(memory["id"])["done"]


@pytest.mark.parametrize("level", [1, 2, 3, 4])
async def test_levels(m, level):
    enable(m, proactive=level)
    await command(m, "memory", dict(text="music", category="Interests"))
    r = await m.decide()
    assert r and r["level"] == level
    m.react(r["id"], "dismissed", "s")
    assert not m.allowed(time.time() + 5400, False)
    assert not m.candidates(time.time())


async def test_ignore_and_limit(m):
    enable(m, daily=1)
    i = m.db.add("invite", at=time.time() - 1000, status="pending", category="Interests", topic="books")
    assert not await m.decide()
    assert m.db.one(i)["status"] == "ignored"


async def test_temporal(m):
    enable(m)
    m.db.add("turn", role="user", text="morning tea", notes={}, at=time.time() - 86400)
    assert m.candidates(time.time())[0]["category"] == "Around this time"
    m.api.ask = AsyncMock(return_value=Invitation(index=-1))
    assert not await m.decide()


def ics(now):
    return (
        "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Class\r\nDTSTART:"
        + (now - timedelta(minutes=10)).strftime("%Y%m%dT%H%M%S")
        + "\r\nDTEND:"
        + (now + timedelta(minutes=20)).strftime("%Y%m%dT%H%M%S")
        + "\r\nRRULE:FREQ=DAILY;COUNT=2\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
    )


async def test_calendar(m):
    now = datetime.now()
    raw = ics(now)
    assert len(events(raw, now)) == 2
    enable(m, calendar=True)
    await command(m, "calendar", {"text": raw})
    assert not m.allowed(time.time(), False)
    assert m.candidates(time.time() + 1800)[0]["category"] == "Calendar"
    await command(m, "calendar", {"text": ""})
    assert m.allowed(time.time(), False)


async def test_news(m):
    enable(m, city="Shanghai", news=True)
    i = m.track("music")
    await m.refresh()
    await m.refresh(True)
    assert len(m.db.rows("news")) == 1
    assert m.weather()["temp"] == 18
    assert m.candidates(time.time())[0]["category"] == "News"
    await command(m, "toggle", {"id": i})
    assert m.candidates(time.time())[0]["category"] == "Weather"
    await command(m, "delete", {"id": i})
    assert not m.db.rows("news")


def feed():
    return f"<rss><channel><item><title>music</title><source>press</source><link>https://news.google.com/a</link><pubDate>{formatdate()}</pubDate></item><item><link>file:test</link></item></channel></rss>"


def test_feed():
    assert len(articles(feed(), time.time())) == 1
    assert not articles(feed(), time.time() + 8 * 86400)


async def test_audio_privacy(m):
    pcm = b"\x00\x10" * 16000
    i = m.new_turn("user", "hello", "a", pcm)
    assert not m.db.sound(i)
    enable(m, assess=True, recordings=True)
    j = (await command(m, "practice", dict(text="think", pcm=base64.b64encode(pcm))))["id"]
    await asyncio.gather(*m.jobs)
    assert m.db.sound(j)[:4] == b"RIFF" and not m.db.one(i)["acoustic"]
    assert m.state()["issues"][0]["phone"] == "θ"
    for clip in [b"", b"\0" * 16000, pcm * 31, b"\xff\x7f" * 8000]:
        assert "notice" in await m.api.assess(clip, "", "en")


def test_uncertain():
    for x in [{}, {"RecognitionStatus": "Success", "NBest": [{"Confidence": 0.2, "AccuracyScore": 60}]}]:
        assert "notice" in acoustic_result(x, "")


async def test_external_contracts(monkeypatch):
    hits = []

    def handle(req):
        hits.append(req.url.host)
        if req.url.host == "api.mosi.cn":
            assert req.headers["authorization"] == "Bearer demo"
            if req.url.path.endswith("embeddings"):
                return httpx.Response(200, json={"data": [{"embedding": [1, 2]}]})
            assert json.loads(req.content)["model"] == "nex-n2.6"
            return httpx.Response(
                200, json={"choices": [{"message": {"content": '```json\n{"text":"ok"}\n```'}}]}
            )
        if req.url.host.startswith("geocoding"):
            return httpx.Response(200, json={"results": [dict(name="Test", latitude=1, longitude=2)]})
        if req.url.host == "api.open-meteo.com":
            return httpx.Response(
                200, json={"current": dict(temperature_2m=25, precipitation=0, weather_code=0)}
            )
        if req.url.host == "news.google.com":
            return httpx.Response(200, text=feed())
        assert req.url.host == "test.stt.speech.microsoft.com" and req.content.startswith(b"RIFF")
        assert req.headers["Ocp-Apim-Subscription-Key"] == "key"
        options = json.loads(base64.b64decode(req.headers["Pronunciation-Assessment"]))
        assert options["Granularity"] == "Phoneme" and options["ReferenceText"] == "think"
        return httpx.Response(
            200,
            json={
                "RecognitionStatus": "Success",
                "NBest": [
                    {
                        "Confidence": 0.95,
                        "AccuracyScore": 88,
                        "Words": [
                            {"Word": "think", "Phonemes": [{"Phoneme": "θ", "AccuracyScore": 65}]}
                        ],
                    }
                ],
            },
        )

    monkeypatch.setenv("EMBED_MODEL", "test")
    for k in ["TEXT_MODEL", "TEXT_BASE_URL"]:
        monkeypatch.delenv(k, raising=False)
    api = Services("demo")
    await api.client.aclose()
    api.client = httpx.AsyncClient(transport=httpx.MockTransport(handle))
    api.speech = "test"
    api.speech_key = "key"
    assert (await api.ask(Reply, "test", {})).text == "ok"
    assert await api.vector("music") == [1, 2]
    assert (await api.weather("test"))["temp"] == 25
    assert len(await api.news("music")) == 1
    assert (await api.assess(b"\x00\x03" * 10000, "think", "en"))["scores"]["Pronunciation"] == 88
    assert len(hits) == 6
    await api.client.aclose()


async def test_loopback_auth(m):
    app = create_app(m, "secret", "http://local")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as c:
        assert (await c.post("/api/state", json={})).status_code == 403
        c.headers["Authorization"] = "Bearer secret"
        assert (
            await c.post("/api/state", json={}, headers={"origin": "http://other"})
        ).status_code == 403
        assert (await c.post("/api/state", json={})).json()["demo"]
        assert (await c.post("/api/prefs", json={"speed": 9})).status_code == 400
        assert (await c.post("/api/unknown", json={})).status_code == 400
        assert (await c.get("/audio/55")).status_code == 404


async def test_news_crosscheck(m):
    from linguamate.services import Brief

    enable(m, news=True)
    m.track("music")
    m.api.news = AsyncMock(
        return_value=[
            dict(
                text="story " + str(i),
                url="https://news.google.com/" + str(i),
                source=str(i),
                published=time.time(),
            )
            for i in (1, 2)
        ]
    )
    m.api.ask = AsyncMock(return_value=Brief(related=[0, 0, -1, 99], summary="report", terms=["key"]))
    await m.refresh()
    related = m.db.rows("news")[0]["related"]
    assert len(related) == 1 and related[0]["source"] == "2"


async def test_overnight(m):
    enable(m, start=20, end=6)
    now = datetime.now()
    assert m.allowed(now.replace(hour=23).timestamp(), False)
    assert m.allowed(now.replace(hour=5).timestamp(), False)
    assert not m.allowed(now.replace(hour=11).timestamp(), False)


async def test_stale_note(m):
    i = m.new_turn("user", "I like movies", "s")
    m.new_turn("user", "I like jazz", "s", revision=i)
    await asyncio.gather(*m.jobs)
    assert [x["text"] for x in m.db.rows("memory")] == ["jazz"]
    assert m.state()["stats"]["days"] == 1


async def test_plain_reply(m):
    m.api.demo = False
    m.api.post = AsyncMock(return_value={"choices": [{"message": {"content": "  Hello **there**! "}}]})
    assert (await m.api.ask(Reply, "chat", {})).text == "Hello there!"
    with pytest.raises(ValueError):
        await m.api.ask(Invitation, "decide", {})


async def test_failed_message_retry(m):
    m.api.ask = AsyncMock(side_effect=ValueError("offline"))
    with pytest.raises(ValueError):
        await m.chat("test", "a")
    row = m.db.rows("turn")[0]
    assert row["failed"]
    m.api.ask = AsyncMock(return_value=Reply(text="ok"))
    await command(m, "resend", dict(id=row["id"]))
    assert not m.db.one(row["id"])["failed"] and len(m.db.rows("turn")) == 2
    with pytest.raises(ValueError):
        await command(m, "resend", dict(id=row["id"]))


def test_interrupted_notes_can_be_retried(tmp_path):
    path = tmp_path / "interrupted.sqlite"
    db = Store(path)
    i = db.add("turn", pending=True, notes={})
    db.conn.close()
    db = Store(path)
    assert not db.one(i)["pending"] and "Retry" in db.one(i)["notes"]["error"]
    db.conn.close()


async def test_first_run_and_language_switching(m):
    assert m.state()["needsSetup"]
    assert not m.allowed(datetime.now().replace(hour=12).timestamp(), False)
    await command(m, "prefs", {"native": "fr", "target": "ja"})
    assert not m.state()["needsSetup"]
    assert m.p.native == "fr" and m.p.target == "ja"
    card = m.db.save("Tokyo", "A Japanese lesson")
    m.db.review(card, 3)
    m.db.add("turn", role="user", text="Tokyo", language="ja")
    await command(m, "memory", {"text": "I like travel.", "category": "Interests"})
    await command(m, "prefs", {"native": "fr", "target": "de"})
    other = m.state()
    assert not other["turn"] and not other["card"] and not other["due"]
    assert other["stats"] == {"days": 0, "reviews": 0}
    assert other["memory"][0]["text"] == "I like travel."
    assert m.db.save("Tokyo", "A German lesson") != card
    await command(m, "prefs", {"native": "fr", "target": "ja"})
    original = m.state()
    assert original["stats"] == {"days": 1, "reviews": 1}
    assert [r["id"] for r in original["card"]] == [card]
    assert original["turn"][0]["text"] == "Tokyo"


async def test_language_switch_during_and_after_call(m):
    enable(m)
    invite = m.db.add("invite", status="pending", text="What are you up to?")
    m.active = 1
    with pytest.raises(ValueError, match="switching languages"):
        await command(m, "prefs", {"native": "en", "target": "fr"})
    assert m.p.target == "en" and m.db.one(invite)["status"] == "pending"
    m.active = 0
    await command(m, "prefs", {"native": "en", "target": "fr"})
    assert m.p.target == "fr" and m.db.one(invite)["status"] == "expired"


async def test_three_days_without_a_response(m, monkeypatch):
    m.db.configure(Preferences())
    start = datetime.now().replace(hour=8, minute=0, second=0).timestamp()
    for minute in range(72 * 60):
        now = start + minute * 60
        monkeypatch.setattr(time, "time", lambda now=now: now)
        invite = await m.decide()
        if invite:
            assert 8 <= datetime.fromtimestamp(now).hour < 22
    invites = m.db.rows("invite")
    assert 2 <= len(invites) <= 3
    assert all(i["status"] == "ignored" for i in invites)
    assert len({i["text"] for i in invites}) == len(invites)


@pytest.mark.parametrize("fault", ["connect", 429, 502, 503, 401])
async def test_network_recovery_and_quota(m, monkeypatch, fault):
    m.api.demo = False
    response = httpx.Response(200, json={"ok": True})
    first = (
        httpx.ConnectError("offline")
        if fault == "connect"
        else httpx.Response(fault, request=httpx.Request("POST", "https://example.org"))
    )
    fake = AsyncMock(side_effect=[first, response])
    monkeypatch.setattr(m.api.client, "post", fake)
    monkeypatch.setattr(asyncio, "sleep", AsyncMock())
    response.request = httpx.Request("POST", "https://example.org")
    if fault == 401:
        with pytest.raises(httpx.HTTPStatusError):
            await m.api.post("/test")
        assert fake.await_count == 1
    else:
        assert (await m.api.post("/test"))["ok"] and fake.await_count == 2


async def test_coaching_report_and_erasure(m):
    enable(m, level="B1", speed=1)
    ids = []
    for i in range(7):
        ids.append(
            m.db.add(
                "turn",
                role="user",
                session=str(i // 4),
                at=time.time() - (8 * 86400 if i < 2 else 0),
                text="I go yesterday",
                notes={
                    "scores": {"Grammar": 40 if i < 2 else 58},
                    "correction": "I went yesterday.",
                    "grammar": ["Verb tense"],
                },
                acoustic={
                    "words": [dict(text="think", phones=[dict(phone="θ", score=50 if i < 2 else 80)])]
                },
            )
        )
    r = await command(m, "progress", {})
    assert len(r["sessions"]) == 3
    assert r["weekly"][0]["change"] == 18 and r["sounds"][0]["change"] == 30
    assert r["grammar"][0]["count"] == 7
    assert (await m.context())["coaching"]["level"] == "A2"
    assert m.state()["coaching"]["speed"] == 0.9
    enable(m, adaptive=False)
    assert m.state()["coaching"]["speed"] == 1
    for i in ids:
        m.db.remove(i)
    assert not (await command(m, "progress", {}))["sessions"]
    assert not m.state()["issues"]


async def test_prompted_words_cannot_grant_independent_credit(m):
    i = m.db.save("art")
    m.new_turn("mate", "Do you like art?", "s")
    await asyncio.gather(*m.jobs)
    m.new_turn("user", "Yes, I like art.", "s")
    await asyncio.gather(*m.jobs)
    assert m.db.one(i)["stage"] == 3 and m.db.one(i)["days"] == [] and m.due() == ["art"]
    m.new_turn("user", "I went to a party", "s")
    await asyncio.gather(*m.jobs)
    assert m.db.one(i)["days"] == []
    m.new_turn("user", "I collect art", "s")
    await asyncio.gather(*m.jobs)
    assert m.db.one(i)["stage"] == 4 and not m.due()
    m.db.review(i, 1)
    assert not m.db.one(i)["days"]


async def test_due_word_alone_is_not_a_spoken_hint(m):
    card = m.db.save("hike")
    m.api.ask = AsyncMock(return_value=Notes(correct=["hike"], prompted=["hike"]))
    turn = m.new_turn("user", "Yesterday I went for a hike.", "s")
    await asyncio.gather(*m.jobs)
    assert m.db.one(turn)["notes"]["prompted"] == []
    assert m.db.one(card)["stage"] == 4
    assert len(m.db.one(card)["days"]) == 1


async def test_private_backup_restore_and_clear(m):
    enable(m, recordings=True)
    m.db.save("think")
    m.new_turn("user", "hello", "s", b"\x00\x10" * 8000)
    await asyncio.gather(*m.jobs)
    public = await command(m, "export", {})
    assert not any(row["audio"] for row in public["records"])
    backup = await command(m, "export", {"audio": True})
    assert any(row["audio"] for row in backup["records"])
    with pytest.raises(ValueError):
        await command(m, "erase", {})
    with pytest.raises(ValueError):
        await command(
            m,
            "restore",
            dict(
                confirm="restore",
                backup=backup | {"records": backup["records"] + [{"id": 0, "kind": "bad", "data": {}}]},
            ),
        )
    assert m.db.rows("turn")
    await command(m, "erase", dict(confirm="erase"))
    assert not m.db.rows("turn") and not m.db.rows("card") and m.db.needs_setup
    await command(m, "restore", dict(confirm="restore", backup=backup))
    assert m.db.sound(m.db.rows("turn")[0]["id"]) and m.db.rows("card")[0]["text"] == "think"


async def test_mobile_cookie_is_restricted_to_mobile_and_same_origin(m):
    origin = "http://127.0.0.1:5890"
    for mobile in (True, False):
        app = create_app(m, "secret", origin, mobile=mobile)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=origin) as client:
            headers = {"Cookie": "lm_session=secret", "Origin": origin}
            assert (await client.post("/api/state", json={}, headers=headers)).status_code == (
                200 if mobile else 403
            )
            headers["Origin"] = "https://example.org"
            assert (await client.post("/api/state", json={}, headers=headers)).status_code == 403
