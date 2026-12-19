"""Derive coaching from original observations, without retaining deleted feedback."""

import re
import time
from collections import defaultdict
from statistics import mean

LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")
GRAMMAR = (
    "Articles",
    "Verb tense",
    "Agreement",
    "Prepositions",
    "Word order",
    "Word form",
    "Pronouns",
    "Negation",
    "Particles",
    "Case",
    "Other",
)


def contains(text, term):
    term = term.casefold().strip()
    if not term:
        return False
    if re.search(r"[\u3040-\u30ff\u3400-\u9fff]", term):
        return term in text.casefold()
    return bool(re.search(r"(?<!\w)" + re.escape(term) + r"(?!\w)", text.casefold()))


def scores(row):
    return row.get("notes", {}).get("scores", {}) | row.get("acoustic", {}).get("scores", {})


def coaching(rows, p):
    recent = [
        r
        for r in rows
        if r["role"] == "user" and not r.get("reference") and not r.get("interpret") and scores(r)
    ][:8]
    evidence = [mean(scores(r).values()) for r in recent]
    score = mean(evidence) if len(evidence) >= 3 else None
    shift = 0 if score is None or not p.adaptive else -1 if score < 65 else 1 if score >= 88 else 0
    level = LEVELS[max(0, min(len(LEVELS) - 1, LEVELS.index(p.level) + shift))]
    pace = {"A1": 0.83, "A2": 0.9, "B1": 1, "B2": 1, "C1": 1.05, "C2": 1.08}[level]
    return dict(
        level=level,
        samples=len(evidence),
        speed=round(max(0.5, min(1.5, p.speed * (pace if p.adaptive else 1))), 2),
        style=(
            "Short clauses, familiar words, pause for one answer."
            if level.startswith("A")
            else "Everyday vocabulary and a single connected idea per turn."
            if level.startswith("B")
            else "Natural idioms, nuanced vocabulary and varied sentence structure."
        ),
    )


def patterns(rows):
    sounds = defaultdict(list)
    grammar = defaultdict(list)
    for row in rows:
        if row["role"] != "user" or row.get("interpret"):
            continue
        notes = row.get("notes", {})
        if notes.get("correction") and not notes.get("sensitive"):
            for key in set(notes.get("grammar", [])).intersection(GRAMMAR):
                grammar[key].append(row)
        for word in row.get("acoustic", {}).get("words", []):
            for phone in word.get("phones", []):
                if phone["phone"]:
                    sounds[phone["phone"]].append((phone["score"], word["text"]))
    issues = []
    for phone, samples in sounds.items():
        weak = [w for score, w in samples if score < 75]
        if not weak:
            continue
        latest = round(mean(score for score, _ in samples[:5]))
        issues.append(
            dict(
                phone=phone,
                words=list(dict.fromkeys(weak))[:6],
                count=len(weak),
                samples=len(samples),
                recent=latest,
                change=latest - round(mean(score for score, _ in samples[5:10]))
                if len(samples) > 5
                else None,
            )
        )
    return sorted(issues, key=lambda x: (x["recent"] >= 75, -x["count"])), sorted(
        [
            dict(topic=k, count=len(v), example=v[0]["text"], correction=v[0]["notes"]["correction"])
            for k, v in grammar.items()
            if len(v) >= 2
        ],
        key=lambda x: -x["count"],
    )


def report(rows):
    periods = defaultdict(lambda: [[], []])
    sessions = []
    now = time.time()
    previous = None
    for r in rows:
        if r["role"] != "user" or r.get("interpret") or r.get("failed"):
            continue
        age = (now - r["at"]) / 86400
        if 0 <= age < 14:
            for k, v in scores(r).items():
                periods[k][int(age >= 7)].append(v)
        if r.get("reference"):
            continue
        if (
            previous is None
            or previous.get("session") != r.get("session")
            or previous["at"] - r["at"] > 1800
        ):
            sessions.append([])
        sessions[-1].append(r)
        previous = r
    recaps = []
    for group in sessions:
        first = group[-1]
        highlights = {}
        averages = defaultdict(list)
        for r in group:
            n = r.get("notes", {})
            for k, v in scores(r).items():
                averages[k].append(v)
            if n.get("sensitive"):
                continue
            for key in ("correction", "native", "highlight"):
                if n.get(key) and key not in highlights:
                    highlights[key] = n[key]
        recaps.append(
            dict(
                id=first["id"],
                at=first["at"],
                count=len(group),
                title=next(
                    (r["text"][:85] for r in reversed(group) if not r.get("notes", {}).get("sensitive")),
                    "Personal conversation",
                ),
                scores={k: round(mean(v)) for k, v in averages.items()},
                **highlights,
            )
        )
    return dict(
        sessions=recaps,
        weekly=[
            dict(
                skill=k,
                average=round(mean(cur)),
                samples=len(cur),
                change=round(mean(cur) - mean(old)) if old else None,
            )
            for k, (cur, old) in periods.items()
            if cur
        ],
    )
