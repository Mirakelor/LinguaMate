"""Portable user records only. No service credentials or executable database dumps."""

import base64
import json
import math

from fsrs import Card

from .store import Preferences, dump

REQUIRED = {
    "turn": ("text", "role", "notes", "acoustic"),
    "memory": ("text", "category", "updated"),
    "invite": ("text", "category", "topic", "status"),
    "card": ("text", "lang", "detail", "due", "fsrs"),
    "review": ("card", "rating"),
    "topic": ("text", "enabled"),
    "news": ("text", "topic", "summary"),
}


def export(db, audio):
    records = []
    for i, kind, at, raw, sound in db.conn.execute(
        "SELECT id,kind,at,data,audio FROM entries ORDER BY id"
    ):
        data = json.loads(raw)
        if not audio:
            data.pop("_vector", None)
            if kind == "turn":
                data["recorded"] = False
        records.append(
            dict(
                id=i,
                kind=kind,
                at=at,
                data=data,
                audio=base64.b64encode(sound).decode() if sound and audio else None,
            )
        )
    return dict(
        format="LinguaMate",
        version=1,
        prefs=db.p.dict(),
        calendar=db.get("ics", "") if audio else "",
        records=records,
    )


def restore(db, snapshot=None):
    if snapshot is None:
        records = []
        prefs = Preferences()
        calendar = ""
    else:
        if snapshot.get("format") != "LinguaMate" or snapshot.get("version") != 1:
            raise ValueError("Unsupported backup format")
        records = snapshot["records"]
        prefs = Preferences(**snapshot["prefs"])
        calendar = snapshot.get("calendar", "")
        if not isinstance(records, list) or not isinstance(calendar, str) or len(calendar) > 2_000_000:
            raise ValueError("Invalid backup")
        if calendar:
            from icalendar import Calendar

            Calendar.from_ical(calendar)
    db.conn.execute("BEGIN IMMEDIATE")
    try:
        db.conn.execute("DELETE FROM entries")
        db.conn.execute("DELETE FROM settings")
        for row in records:
            kind, data = row["kind"], row["data"]
            if (
                kind not in REQUIRED
                or not isinstance(data, dict)
                or any(k not in data for k in REQUIRED[kind])
                or not math.isfinite(row["at"])
                or type(row["id"]) is not int
                or row["id"] <= 0
                or {"at", "kind", "id"}.intersection(data)
            ):
                raise ValueError("Invalid backup record")
            audio = None
            if kind == "card":
                Card.from_dict(data["fsrs"])
            if kind == "invite" and data["status"] == "pending":
                data["status"] = "expired"
            if kind == "turn":
                if not isinstance(data["notes"], dict) or not isinstance(data["acoustic"], dict):
                    raise ValueError("Invalid conversation")
                if data.get("pending"):
                    data.update(pending=False, notes={"error": "Feedback interrupted. Retry"})
                if row.get("audio"):
                    audio = base64.b64decode(row["audio"], validate=True)
                    if not audio.startswith(b"RIFF") or len(audio) > 1_000_000:
                        raise ValueError("Invalid audio")
                data["recorded"] = bool(audio)
            db.conn.execute(
                "INSERT INTO entries(id,kind,at,data,audio) VALUES(?,?,?,?,?)",
                (row["id"], kind, row["at"], dump(data), audio),
            )
        if snapshot is not None:
            db.set("prefs", prefs.dict())
            if calendar:
                db.set("ics", calendar)
        db.conn.execute("COMMIT")
    except Exception:
        db.conn.execute("ROLLBACK")
        raise
    db.p = prefs
    db.needs_setup = snapshot is None
    db.conn.execute("VACUUM")
