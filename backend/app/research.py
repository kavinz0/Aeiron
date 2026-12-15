"""Research library (papers, notes, collections), the knowledge graph and publication trends."""
from __future__ import annotations

from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .models import Activity, Collection, Paper, PaperNote, System
from .params import CATEGORIES
from .services import iso


def paper_dict(p: Paper, notes: int = 0, collections: list[int] | None = None) -> dict:
    return {"id": p.id, "title": p.title, "authors": p.authors, "year": p.year, "venue": p.venue, "doc_type": p.doc_type,
            "url": p.url, "report_number": p.report_number, "topics": p.topics,
            "topic_labels": [CATEGORIES[t][1] for t in p.topics if t in CATEGORIES], "systems": p.systems,
            "verified": p.verified, "origin": p.origin, "notes": notes, "collections": collections or []}


def list_papers(s: Session, q: str = "", topic: str = "", system: str = "", collection: int | None = None) -> list[dict]:
    notes = Counter(pid for (pid,) in s.execute(select(PaperNote.paper_id)))
    cols = s.scalars(select(Collection)).all()
    member = {c.id: set(c.paper_ids) for c in cols}
    t = q.strip().lower()
    out = []
    for p in s.scalars(select(Paper).order_by(Paper.year.desc(), Paper.title)):
        if t and t not in f"{p.title} {' '.join(p.authors)} {p.venue or ''}".lower():
            continue
        if topic and topic not in p.topics:
            continue
        if system and system not in p.systems:
            continue
        if collection is not None and p.id not in member.get(collection, set()):
            continue
        out.append(paper_dict(p, notes[p.id], [cid for cid, ids in member.items() if p.id in ids]))
    return out


def get_paper(s: Session, pid: str) -> dict:
    p = s.get(Paper, pid)
    if not p:
        raise LookupError(f"Unknown paper: {pid}")
    notes = s.scalars(select(PaperNote).where(PaperNote.paper_id == pid).order_by(PaperNote.created_at)).all()
    cols = [c.id for c in s.scalars(select(Collection)) if pid in c.paper_ids]
    d = paper_dict(p, len(notes), cols)
    d["note_items"] = [{"id": n.id, "text": n.text, "created_at": iso(n.created_at)} for n in notes]
    return d


def add_note(s: Session, pid: str, text: str) -> dict:
    if not s.get(Paper, pid):
        raise LookupError(f"Unknown paper: {pid}")
    n = PaperNote(paper_id=pid, text=text.strip())
    s.add(n)
    s.add(Activity(action="annotated", subject=pid))
    s.commit()
    return {"id": n.id, "text": n.text, "created_at": iso(n.created_at)}


def delete_note(s: Session, nid: int) -> None:
    n = s.get(PaperNote, nid)
    if not n:
        raise LookupError("Unknown note")
    s.delete(n)
    s.commit()


def list_collections(s: Session) -> list[dict]:
    return [{"id": c.id, "name": c.name, "paper_ids": c.paper_ids, "created_at": iso(c.created_at)}
            for c in s.scalars(select(Collection).order_by(Collection.name))]


def create_collection(s: Session, name: str) -> dict:
    name = name.strip()
    if s.scalar(select(Collection).where(Collection.name == name)):
        raise ValueError(f"A collection named '{name}' already exists")
    c = Collection(name=name, paper_ids=[])
    s.add(c)
    s.commit()
    return {"id": c.id, "name": c.name, "paper_ids": [], "created_at": iso(c.created_at)}


def delete_collection(s: Session, cid: int) -> None:
    c = s.get(Collection, cid)
    if not c:
        raise LookupError("Unknown collection")
    s.delete(c)
    s.commit()


def set_membership(s: Session, cid: int, pid: str, on: bool) -> dict:
    c, p = s.get(Collection, cid), s.get(Paper, pid)
    if not c or not p:
        raise LookupError("Unknown collection or paper")
    ids = [x for x in c.paper_ids if x != pid] + ([pid] if on else [])
    c.paper_ids = ids  # reassign so the JSON column is marked dirty
    s.commit()
    return {"id": c.id, "name": c.name, "paper_ids": c.paper_ids}


def graph(s: Session) -> dict:
    """Nodes and edges taken only from stored relationships: a system's category and manufacturer,
    the sources its values cite, and the systems and categories a paper is tagged with."""
    nodes: dict[str, dict] = {}
    edges: list[dict] = []

    def node(nid: str, kind: str, label: str, **extra):
        nodes.setdefault(nid, {"id": nid, "kind": kind, "label": label, **extra})

    systems = s.scalars(select(System).options(selectinload(System.specs))).all()
    for sy in systems:
        sid = f"sys:{sy.slug}"
        node(sid, "system", sy.name, family=sy.family, slug=sy.slug)
        node(f"cat:{sy.category}", "category", CATEGORIES[sy.category][1], family=sy.family)
        edges.append({"source": sid, "target": f"cat:{sy.category}", "rel": "is a"})
        if sy.manufacturer:
            mid = f"mfr:{sy.manufacturer}"
            node(mid, "manufacturer", sy.manufacturer)
            edges.append({"source": sid, "target": mid, "rel": "built by"})
        for src in sorted({sp.source_id for sp in sy.specs if sp.source_id}):
            node(f"src:{src}", "source", src)
            edges.append({"source": sid, "target": f"src:{src}", "rel": "cites"})
    from .models import Source
    for src in s.scalars(select(Source)):
        if f"src:{src.id}" in nodes:
            nodes[f"src:{src.id}"]["label"] = src.title
            nodes[f"src:{src.id}"]["organization"] = src.organization
    slugs = {sy.slug for sy in systems}
    for p in s.scalars(select(Paper)):
        pid = f"pap:{p.id}"
        node(pid, "paper", p.title, year=p.year, url=p.url)
        for t in p.topics:
            if t in CATEGORIES:
                node(f"cat:{t}", "category", CATEGORIES[t][1], family=CATEGORIES[t][0])
                edges.append({"source": pid, "target": f"cat:{t}", "rel": "about"})
        for sl in p.systems:
            if sl in slugs:
                edges.append({"source": pid, "target": f"sys:{sl}", "rel": "studies"})
    degree = Counter([e["source"] for e in edges] + [e["target"] for e in edges])
    for n in nodes.values():
        n["degree"] = degree[n["id"]]
    return {"nodes": list(nodes.values()), "edges": edges}


def trends(s: Session) -> dict:
    """Counts by year of publication for papers and dated sources. Undated sources are counted separately."""
    from .models import Source
    papers = Counter(p.year for p in s.scalars(select(Paper)) if p.year)
    srcs = Counter()
    undated = 0
    for src in s.scalars(select(Source)):
        y = (src.publication_date or "")[:4]
        if y.isdigit():
            srcs[int(y)] += 1
        else:
            undated += 1
    return {"papers": sorted(papers.items()), "sources": sorted(srcs.items()), "undated_sources": undated}
