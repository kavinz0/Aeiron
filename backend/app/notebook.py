"""Engineering Notebook: user-written entries linked to records, papers and a saved scenario, mission or comparison."""
from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Activity, NotebookEntry, Paper, System
from .services import iso

ATTACH_KINDS = {"scenario", "mission", "comparison"}
TOKEN = re.compile(r"^[A-Za-z0-9_\-,.]{1,4000}$")  # URL-safe base64 share tokens or comma-joined slugs


def entry_dict(e: NotebookEntry) -> dict:
    return {"id": e.id, "title": e.title, "body": e.body, "tags": e.tags, "systems": e.systems, "papers": e.papers,
            "attachment": e.attachment, "created_at": iso(e.created_at), "updated_at": iso(e.updated_at)}


def _clean(s: Session, data: dict) -> dict:
    """Validate links so an entry never points at records or papers that do not exist."""
    title = data["title"].strip()
    if not title:
        raise ValueError("Title is empty")
    tags = sorted({t.strip().lower() for t in data.get("tags", []) if t.strip()})
    systems = list(dict.fromkeys(data.get("systems", [])))
    if systems:
        known = set(s.scalars(select(System.slug).where(System.slug.in_(systems))))
        if missing := [x for x in systems if x not in known]:
            raise ValueError(f"Unknown record: {', '.join(missing)}")
    papers = list(dict.fromkeys(data.get("papers", [])))
    if papers:
        known = set(s.scalars(select(Paper.id).where(Paper.id.in_(papers))))
        if missing := [x for x in papers if x not in known]:
            raise ValueError(f"Unknown paper: {', '.join(missing)}")
    att = data.get("attachment")
    if att is not None:
        if att.get("kind") not in ATTACH_KINDS or not TOKEN.match(att.get("ref", "")):
            raise ValueError("Attachment must be a scenario, mission or comparison with a valid share token")
        att = {"kind": att["kind"], "ref": att["ref"], "label": str(att.get("label", ""))[:200]}
    return {"title": title[:200], "body": data.get("body", ""), "tags": tags, "systems": systems, "papers": papers,
            "attachment": att}


def list_entries(s: Session, q: str = "", tag: str = "") -> list[dict]:
    t = q.strip().lower()
    out = []
    for e in s.scalars(select(NotebookEntry).order_by(NotebookEntry.updated_at.desc(), NotebookEntry.id.desc())):
        if t and t not in f"{e.title}\n{e.body}".lower():
            continue
        if tag and tag not in e.tags:
            continue
        out.append(entry_dict(e))
    return out


def get_entry(s: Session, eid: int) -> NotebookEntry:
    e = s.get(NotebookEntry, eid)
    if not e:
        raise LookupError(f"Unknown notebook entry: {eid}")
    return e


def create_entry(s: Session, data: dict) -> dict:
    e = NotebookEntry(**_clean(s, data))
    s.add(e)
    s.add(Activity(action="noted", subject=e.title[:80]))
    s.commit()
    return entry_dict(e)


def update_entry(s: Session, eid: int, data: dict) -> dict:
    e = get_entry(s, eid)
    for k, v in _clean(s, data).items():
        setattr(e, k, v)
    s.commit()
    return entry_dict(e)


def delete_entry(s: Session, eid: int) -> None:
    s.delete(get_entry(s, eid))
    s.commit()
