"""LinguaMate local desktop service."""

import asyncio
import base64
import os
import secrets
import socket
import time
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

import httpx
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from websockets.exceptions import InvalidStatus

from . import archive
from .learning import patterns, report
from .live import Bridge
from .mate import Mate
from .services import Services, events
from .store import Preferences, Store


async def command(m, a, b):
    db = m.db
    i = b.get("id")
    text = b.get("text", "").strip()[:4000]
    session = b.get("session", "local")
    if a == "state":
        version = f"{db.conn.total_changes}-{int(time.time() // 30)}"
        if b.get("version") == version:
            return {"unchanged": True}
        return m.state() | {"version": version}
    if a == "pet":
        return dict(demo=m.api.demo, prefs=m.p.dict(), invite=db.rows("invite", 1))
    if a == "export":
        return archive.export(db, bool(b.get("audio")))
    if a in {"erase", "restore"}:
        if m.active or m.deciding or m.refreshing or m.jobs:
            raise ValueError("Please finish the call and wait for pending feedback before trying again.")
        if b.get("confirm") != a:
            raise ValueError("Confirm this action first")
        if a == "restore" and not isinstance(b.get("backup"), dict):
            raise ValueError("Invalid backup")
        archive.restore(db, b["backup"] if a == "restore" else None)
        return {"ok": True}
    if a == "quiet":
        db.configure(Preferences(**(m.p.dict() | {"quiet": b["quiet"]})))
    elif a == "prefs":
        prefs = Preferences(**b)
        if m.active and (prefs.target, prefs.native) != (m.p.target, m.p.native):
            raise ValueError("Finish this conversation before switching languages.")
        db.configure(prefs)
    elif a == "calendar":
        if len(text := b.get("text", "")) > 2000000:
            raise ValueError("Calendar exceeds 2 MB")
        if text:
            events(text, datetime.now())
        db.set("ics", text)
    elif a == "chat":
        if not text:
            raise ValueError("Enter a message")
        return {"text": await m.chat(text, session)}
    elif a == "resend":
        row = db.one(i, "turn")
        if not row.get("failed"):
            raise ValueError("This message has already been sent.")
        db.patch(i, failed=False)
        m.active += 1
        try:
            await m.respond(row["text"], session, await m.context(row["text"]), i)
        finally:
            m.active -= 1
    elif a == "lookup":
        return await m.lookup(text, b.get("context", ""))
    elif a == "save":
        return {"id": db.save(text, b.get("context", ""), b.get("detail"), b["category"])}
    elif a == "review":
        db.review(i, int(b["rating"]))
    elif a == "retry":
        row = db.one(i, "turn")
        db.patch(i, pending=True)
        m.spawn(m.analyze(i, row["role"], row["text"]))
    elif a == "practice":
        if not m.p.assess:
            raise ValueError("Enable pronunciation scoring first")
        pcm = base64.b64decode(b["pcm"], validate=True)
        if len(pcm) % 2 or len(pcm) > 960000 or not text:
            raise ValueError("Record a phrase of up to 30 seconds")
        return {"id": m.new_turn("user", text, session, pcm, text)}
    elif a == "memory":
        if not text:
            raise ValueError("Enter some text")
        values = dict(
            text=text,
            category=b["category"],
            confidence=1,
            source=0,
            manual=True,
            updated=time.time(),
            done=False,
            due=datetime.fromisoformat(b["when"]).timestamp() if b.get("when") else None,
            _vector=await m.api.vector(text),
        )
        if i:
            db.one(i, "memory")
            db.patch(i, **values)
        else:
            db.add("memory", **values)
    elif a == "delete":
        db.remove(i)
    elif a == "track":
        m.track(text)
    elif a == "toggle":
        db.patch(i, enabled=not db.one(i, "topic")["enabled"])
    elif a == "refresh":
        await m.refresh(True)
    elif a == "tick":
        return {"invite": await m.decide(b.get("busy", False))}
    elif a == "react":
        if b["status"] not in ("accepted", "dismissed", "ignored"):
            raise ValueError("Unknown status")
        m.react(i, b["status"], session)
    elif a == "progress":
        rows = db.rows("turn")
        sounds, grammar = patterns(rows)
        return dict(**report(rows), sounds=sounds, grammar=grammar)
    elif a == "history":
        return db.rows("turn")
    else:
        raise ValueError("Unknown action")
    return {"ok": True}


def service_message(status):
    if status == 429:
        return "Service busy or rate limit reached. Wait a minute and try again."
    if status in (401, 403):
        return "Access denied. Check the API key and model permissions."
    return f"Service unavailable (HTTP {status}). Please try again."


def create_app(m, token, origin, *, assets="dist", mobile=False):
    async def background():
        while True:
            await m.refresh()
            await asyncio.sleep(900)

    @asynccontextmanager
    async def life(app):
        task = asyncio.create_task(background())
        try:
            yield
        finally:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            if m.jobs:
                _, pending = await asyncio.wait(m.jobs, timeout=4)
                for job in pending:
                    job.cancel()
                await asyncio.gather(*pending, return_exceptions=True)
            await m.api.client.aclose()
            m.db.conn.close()

    app = FastAPI(lifespan=life, openapi_url=None)

    def allowed(request):
        h = request.headers
        return (
            secrets.compare_digest(h.get("authorization", ""), "Bearer " + token)
            or (mobile and secrets.compare_digest(request.cookies.get("lm_session", ""), token))
        ) and h.get("origin", origin) == origin

    @app.middleware("http")
    async def gate(request: Request, call_next):
        if not allowed(request):
            return Response(status_code=403)
        resp = await call_next(request)
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; connect-src 'self' "
            + origin.replace("http:", "ws:")
            + "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'"
        )
        return resp

    @app.post("/api/{action}")
    async def dispatch(action: str, payload: dict):
        try:
            return await command(m, action, payload)
        except httpx.HTTPStatusError as exc:
            return JSONResponse({"error": service_message(exc.response.status_code)}, 502)
        except httpx.TimeoutException:
            return JSONResponse({"error": "The service timed out. Try again in a moment."}, 504)
        except Exception as exc:
            error = (
                str(exc)
                if type(exc) is ValueError and len(str(exc)) < 100
                else "Could not complete this request. Check your settings and network."
            )
            return JSONResponse({"error": error}, 400)

    @app.get("/audio/{i}")
    async def audio(i: int):
        data = m.db.sound(i)
        return Response(data, media_type="audio/wav", status_code=200 if data else 404)

    @app.websocket("/live")
    async def connect(ws: WebSocket):
        if not allowed(ws):
            await ws.close()
            return
        await ws.accept()
        try:
            init = await asyncio.wait_for(ws.receive_json(), 10)
        except (WebSocketDisconnect, TimeoutError):
            return
        if m.active:
            await ws.send_json(dict(action="notice", message="Already in a call. Try again shortly."))
            await ws.close()
            return
        m.active += 1
        try:
            await Bridge(m, ws, init).run()
        except WebSocketDisconnect:
            pass
        except Exception as exc:
            try:
                await ws.send_json(
                    {
                        "action": "notice",
                        "message": service_message(exc.response.status_code)
                        if isinstance(exc, InvalidStatus)
                        else "Could not connect. Check your network and try again.",
                    }
                )
            except (RuntimeError, WebSocketDisconnect):
                pass
        finally:
            m.active -= 1
            try:
                await ws.close()
            except (RuntimeError, WebSocketDisconnect):
                pass

    app.mount("/", StaticFiles(directory=assets, html=True, check_dir=False))
    return app


def main(ready=None, *, mobile=False):
    if os.name == "posix":
        os.umask(0o077)
    if not os.getenv("LM_PACKAGED"):
        load_dotenv(".env")
    key = os.getenv("MOSS_API_KEY", "")
    root = Path(os.environ["LM_DATA"])
    db = Store(root / ("live.sqlite" if key else "demo.sqlite"))
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{sock.getsockname()[1]}"
        app = create_app(
            Mate(db, Services(key)),
            os.environ["LM_TOKEN"],
            origin,
            assets=os.getenv("LM_UI", "dist"),
            mobile=mobile,
        )
        server = uvicorn.Server(
            uvicorn.Config(app, log_level="warning", ws="websockets-sansio", timeout_graceful_shutdown=4)
        )
        if ready:
            ready(origin, server)
        else:
            print(origin, flush=True)
        server.run(sockets=[sock])
