"""Idempotent seeding. Re-running updates seed-origin records in place
and never touches records whose origin is 'user'."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import seed_data as D
from .models import Activity, SeedMeta, Source, Spec, System
from .params import CATEGORIES, PARAMETERS
from .units import SI_UNIT, to_si

SEED_VERSION = "2026-12-15.1"


def spec_row(s: dict) -> dict:
    q = PARAMETERS[s["parameter"]]["quantity"]
    val = to_si(s["value"], s["unit"])
    return dict(parameter=s["parameter"], value=val, unit=SI_UNIT[q], original_value=s["value"],
                original_unit=s["unit"], condition=s["condition"], condition_note=s.get("condition_note"),
                operating_point=s.get("operating_point"), kind=s["kind"], bound=s.get("bound"),
                source_id=s.get("source"), note=s.get("note"), flagged=s.get("flagged", False))


def seed(session: Session) -> dict:
    """Load the curated dataset. The schema must already exist (see app.migrate)."""
    added = updated = skipped = 0
    for sid, title, org, url, typ, pub, notes in D.SOURCES:
        src = session.get(Source, sid)
        if src is None:
            session.add(Source(id=sid, title=title, organization=org, url=url, source_type=typ,
                               publication_date=pub, access_date=D.ACCESS, notes=notes, origin="seed"))
        elif src.origin == "seed":
            src.title, src.organization, src.url, src.source_type = title, org, url, typ
            src.publication_date, src.notes, src.access_date = pub, notes, D.ACCESS
    session.flush()
    for rec in D.SYSTEMS:
        rec = dict(rec)
        specs = rec.pop("specs")
        family = CATEGORIES[rec["category"]][0]
        sysobj = session.scalar(select(System).where(System.slug == rec["slug"]))
        if sysobj is not None and sysobj.origin != "seed":
            skipped += 1  # user-owned record with the same slug: leave it alone
            continue
        if sysobj is None:
            sysobj = System(**rec, family=family, origin="seed", last_verified=D.ACCESS)
            session.add(sysobj)
            added += 1
        else:
            for k, v in rec.items():
                setattr(sysobj, k, v)
            sysobj.family, sysobj.last_verified = family, D.ACCESS
            sysobj.specs.clear()
            updated += 1
        sysobj.specs.extend(Spec(**spec_row(s)) for s in specs)
    meta = session.scalar(select(SeedMeta).where(SeedMeta.key == "version"))
    if meta is None:
        session.add(SeedMeta(key="version", value=SEED_VERSION))
    else:
        meta.value = SEED_VERSION
    if added or updated:
        session.add(Activity(action="seeded", subject=f"Seed {SEED_VERSION}: {added} added, {updated} refreshed"))
    session.commit()
    return {"added": added, "updated": updated, "skipped_user_owned": skipped, "version": SEED_VERSION}


if __name__ == "__main__":
    from . import migrate
    from .db import SessionLocal
    migrate.upgrade()
    with SessionLocal() as s:
        print(seed(s))
