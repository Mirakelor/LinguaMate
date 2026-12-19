"""Single-user, local persistence. Timestamps are Unix seconds; calendar logic uses local time."""

import json
import math
import os
import re
import sqlite3
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from fsrs import Card, Rating, Scheduler
from pydantic.v1 import BaseModel, Field

Language = Literal["zh", "en", "ja", "ko", "de", "fr", "es", "ru", "it", "pt", "tr", "el", "id", "ms"]


class Preferences(BaseModel):
    class Config:
        extra = "forbid"
        anystr_max_length = 500

    name: str = ""
    native: Language = "zh"
    target: Language = "en"
    auto: bool = False
    adaptive: bool = True
    level: Literal["A1", "A2", "B1", "B2", "C1", "C2"] = "B1"
    mode: Literal["companion", "learning", "practice"] = "learning"
    persona: str = "Warm, curious and a little playful. Listen like an old friend."
    outfit: str = "none"
    voice: str = ""
    speed: float = Field(1, ge=0.5, le=1.5)
    volume: int = Field(0, ge=-20, le=16)
    pace: Literal["auto", "eager", "normal", "cautious"] = "auto"
    standby: int = Field(30, ge=0, le=60)
    visual: str = (
        "Occasionally point out useful expressions in shared content. Avoid frequent interruptions."
    )
    feedback: Literal["now", "after", "ask"] = "now"
    city: str = ""
    calendar: bool = False
    news: bool = False
    proactive: int = Field(2, ge=0, le=4)
    daily: int = Field(2, ge=1, le=8)
    start: int = Field(8, ge=0, le=23)
    end: int = Field(22, ge=0, le=24)
    quiet: bool = False
    remember: bool = True
    recordings: bool = False
    assess: bool = False


def dump(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def tokens(text):
    text = text.casefold()
    return set(re.findall(r"[a-z0-9]{3,}", text)) | {
        text[i : i + 2] for i in range(len(text) - 1) if "\u4e00" <= text[i] <= "\u9fff"
    }


def rank(query, rows, vector=None, limit=8):
    q = tokens(query)

    def score(row):
        t = tokens(row["text"])
        similarity = len(q & t) / max(1, len(q | t))
        embedding = row.get("_vector")
        if vector and embedding and len(vector) == len(embedding):
            similarity += math.sumprod(vector, embedding) / (
                math.hypot(*vector) * math.hypot(*embedding) + 1e-9
            )
        return (
            similarity
            + 0.12 * row.get("confidence", 0.5)
            + 0.1 / (1 + abs(time.time() - row["at"]) / 604800)
        )

    return sorted(rows, key=score, reverse=True)[:limit]


class Store:
    def __init__(self, path):
        if path != ":memory:":
            Path(path).parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path)
        if path != ":memory:" and os.name == "posix":
            os.chmod(path, 0o600)
        self.conn.row_factory = sqlite3.Row
        self.conn.executescript("""
        CREATE TABLE IF NOT EXISTS entries(
            id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, at REAL, data TEXT, audio BLOB);
        CREATE INDEX IF NOT EXISTS timeline ON entries(kind,at);
        CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT);
        """)
        self.conn.isolation_level = None
        self.conn.execute("PRAGMA secure_delete=ON")
        self.conn.execute("""
            UPDATE entries SET data=json_set(data,'$.pending',json('false'),'$.notes.error','Feedback interrupted. Retry')
            WHERE kind='turn' AND json_extract(data,'$.pending')=1""")
        prefs = self.get("prefs")
        self.needs_setup = prefs is None
        self.p = Preferences(**(prefs or {}))
        self.scheduler = Scheduler(enable_fuzzing=False)

    def get(self, key, default=None):
        row = self.conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
        return json.loads(row[0]) if row else default

    def set(self, key, value):
        self.conn.execute("INSERT OR REPLACE INTO settings VALUES (?,?)", (key, dump(value)))

    def configure(self, p):
        if p.city != self.p.city:
            self.set("weather", {})
        if p.target != self.p.target:
            for invite in self.rows("invite", 5):
                if invite["status"] == "pending":
                    self.patch(invite["id"], status="expired")
        self.set("prefs", p.dict())
        self.p = p
        self.needs_setup = False

    def add(self, kind, *, audio=None, at=None, **data):
        if kind in ("turn", "review"):
            data["lang"] = self.p.target
        return self.conn.execute(
            "INSERT INTO entries(kind,at,data,audio) VALUES(?,?,?,?)",
            (kind, at if at is not None else time.time(), dump(data), audio),
        ).lastrowid

    def rows(self, kind, limit=-1):
        query = "SELECT id,at,data FROM entries WHERE kind=?"
        params = [kind]
        if kind in ("turn", "card", "review"):
            query += " AND COALESCE(json_extract(data,'$.lang'),json_extract(data,'$.language'),'en')=?"
            params.append(self.p.target)
        return [
            dict(id=r[0], at=r[1], **json.loads(r[2]))
            for r in self.conn.execute(query + " ORDER BY at DESC,id DESC LIMIT ?", (*params, limit))
        ]

    def one(self, i, kind=None):
        row = self.conn.execute("SELECT kind,at,data FROM entries WHERE id=?", (i,)).fetchone()
        if not row or (kind and row[0] != kind):
            raise ValueError("Record not found")
        return dict(id=i, kind=row[0], at=row[1], **json.loads(row[2]))

    def patch(self, i, **updates):
        row = self.one(i)
        for k in ("id", "kind", "at"):
            row.pop(k)
        self.conn.execute("UPDATE entries SET data=? WHERE id=?", (dump(row | updates), i))

    def remove(self, i):
        if self.one(i)["kind"] == "topic":
            self.conn.execute(
                "DELETE FROM entries WHERE kind='news' AND json_extract(data,'$.topic')=?", (i,)
            )
        self.conn.execute("DELETE FROM entries WHERE id=?", (i,))

    def stats(self):
        days, reviews = self.conn.execute(
            """
        SELECT COUNT(DISTINCT CASE WHEN kind='turn' AND json_extract(data,'$.role')='user'
            THEN date(at,'unixepoch','localtime') END),COUNT(*) FILTER(WHERE kind='review')
        FROM entries WHERE kind IN ('turn','review')
        AND COALESCE(json_extract(data,'$.lang'),json_extract(data,'$.language'),'en')=?""",
            (self.p.target,),
        ).fetchone()
        return dict(days=days, reviews=reviews)

    def sound(self, i):
        r = self.conn.execute("SELECT audio FROM entries WHERE id=?", (i,)).fetchone()
        return r[0] if r else None

    def save(self, text, context="", detail=None, category="word"):
        text = text.strip()
        if not text:
            raise ValueError("Select something first")
        for c in self.rows("card"):
            if c["text"].casefold() == text.casefold():
                if detail:
                    self.patch(c["id"], detail=detail)
                return c["id"]
        return self.add(
            "card",
            text=text,
            context=context,
            detail=detail or {},
            category=category,
            lang=self.p.target,
            fsrs=Card().to_dict(),
            stage=0,
            days=[],
            due=time.time(),
        )

    def review(self, i, rating):
        row = self.one(i, "card")
        card, _ = self.scheduler.review_card(
            Card.from_dict(row["fsrs"]), Rating(rating), review_datetime=datetime.now(UTC)
        )
        stage = 0 if rating == 1 else max(row["stage"], 1 if rating == 2 else 2)
        self.patch(
            i,
            fsrs=card.to_dict(),
            due=card.due.timestamp(),
            stage=stage,
            days=[] if rating == 1 else row["days"],
        )
        self.add("review", card=i, rating=rating)

    def usage(self, correct, prompted):
        for c in self.rows("card"):
            if c["text"] not in correct:
                continue
            days = (
                sorted(set(c["days"] + [datetime.now().date().isoformat()]))
                if c["text"] not in prompted
                else c["days"]
            )
            stage = 3 if c["text"] in prompted else 5 if len(days) >= 3 else 4
            if c["due"] <= time.time() and c["text"] not in prompted:
                self.review(c["id"], 3)
            self.patch(c["id"], stage=max(c["stage"], stage), days=days)
