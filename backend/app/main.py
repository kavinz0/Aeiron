from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from . import calc, migrate, services as svc
from . import notebook, reports, research
from .papers import ensure_papers
from .db import SessionLocal, get_session
from .models import SavedComparison, Source, Spec, System
from .seed import seed


_ready = False


def ensure_db() -> None:
    """Migrate the schema to head and load the curated dataset into an empty database, once per process.

    Called from lifespan and lazily per request, because serverless hosts may not run lifespan."""
    global _ready
    if _ready:
        return
    migrate.upgrade()
    with SessionLocal() as s:
        # Serverless cold starts arrive together: on Postgres, one instance seeds while the others wait on a
        # transaction-scoped lock (works through Neon's transaction pooler), then see the data and skip.
        if s.get_bind().dialect.name == "postgresql":
            s.execute(text("SELECT pg_advisory_xact_lock(724311)"))
        if s.scalar(select(System.id).limit(1)) is None:
            seed(s)
        if s.get_bind().dialect.name == "postgresql":
            s.execute(text("SELECT pg_advisory_xact_lock(724312)"))
        ensure_papers(s)
        s.commit()
    _ready = True


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_db()
    yield


def session():
    ensure_db()
    yield from get_session()


app = FastAPI(title="AERION API", version="1.0.0", lifespan=lifespan,
              description="Aerospace propulsion data with provenance. All values in SI units.")
app.add_middleware(CORSMiddleware, allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])
DB = Annotated[Session, Depends(session)]


@app.exception_handler(SQLAlchemyError)
async def db_error(_: Request, exc: SQLAlchemyError):
    return JSONResponse(status_code=503, content={"detail": "The database could not complete the request. Try again; if it persists, re-run the seed."})


def bad(e: Exception, code=400):
    raise HTTPException(status_code=code, detail=str(e))


@app.get("/api/health")
def health(db: DB):
    return {"status": "ok", "systems": len(db.scalars(select(System.id)).all())}


@app.get("/api/overview")
def overview(db: DB):
    return svc.overview(db)


@app.get("/api/notifications")
def notifications(db: DB, limit: int = Query(20, ge=1, le=100)):
    """Workspace events worth surfacing (imports, saved comparisons, seed refreshes); page views are excluded."""
    return svc.notifications(db, limit)


@app.get("/api/facets")
def facets(db: DB):
    return svc.facets(db)


@app.get("/api/systems")
def systems(db: DB, q: str | None = None, family: Annotated[list[str] | None, Query()] = None,
            category: Annotated[list[str] | None, Query()] = None, country: Annotated[list[str] | None, Query()] = None,
            status: Annotated[list[str] | None, Query()] = None, thrust_min: float | None = None,
            thrust_max: float | None = None, thrust_condition: str | None = None, isp_min: float | None = None,
            isp_max: float | None = None, power_min: float | None = None, power_max: float | None = None,
            sort: str = "name", order: Literal["asc", "desc"] = "asc", favorites: bool = False,
            page: int | None = Query(None, ge=1), page_size: int = Query(25, ge=1, le=200)):
    try:
        items = svc.search(db, q, family, category, country, status, thrust_min, thrust_max, thrust_condition,
                           isp_min, isp_max, power_min, power_max, sort, order, favorites)
    except ValueError as e:
        bad(e)
    total = len(items)
    if page is None:  # unpaged: callers that need every match (palette, charts)
        return {"items": items, "total": total}
    pages = max(1, -(-total // page_size))
    start = (min(page, pages) - 1) * page_size
    return {"items": items[start:start + page_size], "total": total, "page": min(page, pages), "pages": pages, "page_size": page_size}


@app.get("/api/favorites")
def favorites(db: DB):
    return sorted(svc.favorite_slugs(db))


@app.put("/api/favorites/{slug}")
def add_favorite(slug: str, db: DB):
    if svc.set_favorite(db, slug, True) is None:
        raise HTTPException(404, f"No propulsion system with id '{slug}'")
    return {"slug": slug, "favorite": True}


@app.delete("/api/favorites/{slug}")
def remove_favorite(slug: str, db: DB):
    if svc.set_favorite(db, slug, False) is None:
        raise HTTPException(404, f"No propulsion system with id '{slug}'")
    return {"slug": slug, "favorite": False}


@app.get("/api/systems/{slug}")
def system(slug: str, db: DB, track: bool = True):
    d = svc.system_detail(db, slug, record_view=track)
    if d is None:
        raise HTTPException(404, f"No propulsion system with id '{slug}'")
    return d


@app.get("/api/sources")
def sources(db: DB):
    rel: dict[str, set] = {}
    for sp, name in db.execute(select(Spec, System.name).join(System)):
        if sp.source_id:
            rel.setdefault(sp.source_id, set()).add(name)
    for s in db.scalars(select(System).where(System.first_operational_source.is_not(None))):
        rel.setdefault(s.first_operational_source, set()).add(s.name)
    return {"items": [svc.source_dict(s, sorted(rel.get(s.id, []))) for s in db.scalars(select(Source).order_by(Source.organization))]}


@app.get("/api/performance")
def performance(db: DB):
    return {"points": svc.performance_points(db)}


@app.get("/api/intelligence")
def intelligence(db: DB):
    return svc.intelligence(db)


class CompareIn(BaseModel):
    slugs: list[str] = Field(min_length=2, max_length=6)


@app.post("/api/compare")
def compare(body: CompareIn, db: DB):
    try:
        return svc.compare(db, body.slugs)
    except LookupError as e:
        bad(e, 404)
    except ValueError as e:
        bad(e)


@app.get("/api/compare/report", response_class=PlainTextResponse)
def report(db: DB, slugs: Annotated[list[str], Query()]):
    try:
        md = svc.report_markdown(db, slugs)
    except LookupError as e:
        bad(e, 404)
    except ValueError as e:
        bad(e)
    return PlainTextResponse(md, media_type="text/markdown",
                             headers={"Content-Disposition": 'attachment; filename="aerion-comparison.md"'})


class SaveIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slugs: list[str] = Field(min_length=2, max_length=6)


@app.get("/api/comparisons")
def comparisons(db: DB):
    return {"items": svc.list_comparisons(db)}


@app.post("/api/comparisons", status_code=201)
def save(body: SaveIn, db: DB):
    try:
        return svc.save_comparison(db, body.name, body.slugs)
    except ValueError as e:
        bad(e)


@app.delete("/api/comparisons/{cid}", status_code=204)
def delete(cid: int, db: DB):
    c = db.get(SavedComparison, cid)
    if c is None:
        raise HTTPException(404, "Saved comparison not found")
    db.delete(c)
    db.commit()


class CalcIn(BaseModel):
    relation: Literal["isp", "mass_flow", "exhaust_velocity", "thrust_to_weight", "electric_efficiency", "jet_power"]
    thrust_n: float | None = None
    mdot_kg_s: float | None = None
    isp_s: float | None = None
    mass_kg: float | None = None
    input_power_w: float | None = None


@app.post("/api/calc")
def calculate(body: CalcIn):
    fns = {
        "isp": lambda: calc.specific_impulse(body.thrust_n, body.mdot_kg_s),
        "mass_flow": lambda: calc.mass_flow(body.thrust_n, body.isp_s),
        "exhaust_velocity": lambda: calc.exhaust_velocity(body.isp_s),
        "thrust_to_weight": lambda: calc.thrust_to_weight(body.thrust_n, body.mass_kg),
        "electric_efficiency": lambda: calc.electric_thruster_efficiency(body.thrust_n, body.isp_s, body.input_power_w),
        "jet_power": lambda: calc.jet_power(body.thrust_n, body.isp_s),
    }
    try:
        r = fns[body.relation]()
    except calc.CalcError as e:
        raise HTTPException(422, str(e))
    return {"value": r.value, "unit": r.unit, "formula": r.formula, "assumptions": list(r.assumptions)}


@app.get("/api/export")
def export(db: DB, format: Literal["csv", "json"] = "csv"):
    if format == "csv":
        return PlainTextResponse(svc.export_csv(db), media_type="text/csv",
                                 headers={"Content-Disposition": 'attachment; filename="aerion-dataset.csv"'})
    return JSONResponse(svc.export_json(db), headers={"Content-Disposition": 'attachment; filename="aerion-dataset.json"'})


class ImportIn(BaseModel):
    csv: str = Field(max_length=2_000_000)


@app.post("/api/import/preview")
def import_preview(body: ImportIn, db: DB):
    return svc.validate_csv(db, body.csv)


@app.post("/api/import/commit")
def import_commit(body: ImportIn, db: DB):
    try:
        return svc.commit_csv(db, body.csv)
    except ValueError as e:
        bad(e, 422)


# ---------------------------------------------------------------- research library
@app.get("/api/papers")
def papers(db: DB, q: str = "", topic: str = "", system: str = "", collection: int | None = None):
    return {"items": research.list_papers(db, q, topic, system, collection)}


@app.get("/api/papers/{pid}")
def paper(pid: str, db: DB):
    try:
        return research.get_paper(db, pid)
    except LookupError as e:
        bad(e, 404)


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=4000)


@app.post("/api/papers/{pid}/notes", status_code=201)
def add_note(pid: str, body: NoteIn, db: DB):
    if not body.text.strip():
        bad(ValueError("Note is empty"))
    try:
        return research.add_note(db, pid, body.text)
    except LookupError as e:
        bad(e, 404)


@app.delete("/api/notes/{nid}", status_code=204)
def delete_note(nid: int, db: DB):
    try:
        research.delete_note(db, nid)
    except LookupError as e:
        bad(e, 404)


class CollectionIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


@app.get("/api/collections")
def collections(db: DB):
    return {"items": research.list_collections(db)}


@app.post("/api/collections", status_code=201)
def create_collection(body: CollectionIn, db: DB):
    if not body.name.strip():
        bad(ValueError("Name is empty"))
    try:
        return research.create_collection(db, body.name)
    except ValueError as e:
        bad(e, 409)


@app.delete("/api/collections/{cid}", status_code=204)
def delete_collection(cid: int, db: DB):
    try:
        research.delete_collection(db, cid)
    except LookupError as e:
        bad(e, 404)


@app.put("/api/collections/{cid}/papers/{pid}")
def add_to_collection(cid: int, pid: str, db: DB):
    try:
        return research.set_membership(db, cid, pid, True)
    except LookupError as e:
        bad(e, 404)


@app.delete("/api/collections/{cid}/papers/{pid}")
def remove_from_collection(cid: int, pid: str, db: DB):
    try:
        return research.set_membership(db, cid, pid, False)
    except LookupError as e:
        bad(e, 404)


@app.get("/api/graph")
def knowledge_graph(db: DB):
    return research.graph(db)


@app.get("/api/trends")
def publication_trends(db: DB):
    return research.trends(db)


# ---------------------------------------------------------------- engineering notebook
class AttachmentIn(BaseModel):
    kind: Literal["scenario", "mission", "comparison"]
    ref: str = Field(min_length=1, max_length=4000)
    label: str = Field("", max_length=200)


class EntryIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field("", max_length=50000)
    tags: list[str] = Field(default_factory=list, max_length=20)
    systems: list[str] = Field(default_factory=list, max_length=20)
    papers: list[str] = Field(default_factory=list, max_length=20)
    attachment: AttachmentIn | None = None


@app.get("/api/notebook")
def notebook_entries(db: DB, q: str = "", tag: str = ""):
    return {"items": notebook.list_entries(db, q, tag)}


@app.post("/api/notebook", status_code=201)
def create_entry(body: EntryIn, db: DB):
    try:
        return notebook.create_entry(db, body.model_dump())
    except ValueError as e:
        bad(e)


@app.get("/api/notebook/{eid}")
def get_entry(eid: int, db: DB):
    try:
        return notebook.entry_dict(notebook.get_entry(db, eid))
    except LookupError as e:
        bad(e, 404)


@app.put("/api/notebook/{eid}")
def update_entry(eid: int, body: EntryIn, db: DB):
    try:
        return notebook.update_entry(db, eid, body.model_dump())
    except LookupError as e:
        bad(e, 404)
    except ValueError as e:
        bad(e)


@app.delete("/api/notebook/{eid}", status_code=204)
def delete_entry(eid: int, db: DB):
    try:
        notebook.delete_entry(db, eid)
    except LookupError as e:
        bad(e, 404)


# ---------------------------------------------------------------- PDF reports
def _pdf(data: bytes, name: str) -> Response:
    return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@app.get("/api/reports/system/{slug}.pdf")
def system_report(slug: str, db: DB):
    try:
        return _pdf(reports.system_pdf(db, slug), f"aerion-{slug}.pdf")
    except LookupError as e:
        bad(e, 404)


@app.get("/api/reports/compare.pdf")
def comparison_report(db: DB, slugs: Annotated[list[str], Query()]):
    try:
        return _pdf(reports.comparison_pdf(db, slugs), "aerion-comparison.pdf")
    except LookupError as e:
        bad(e, 404)
    except ValueError as e:
        bad(e)


@app.get("/api/reports/notebook/{eid}.pdf")
def notebook_report(eid: int, db: DB):
    try:
        return _pdf(reports.notebook_pdf(notebook.get_entry(db, eid)), f"aerion-note-{eid}.pdf")
    except LookupError as e:
        bad(e, 404)
