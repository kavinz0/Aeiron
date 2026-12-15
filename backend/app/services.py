from __future__ import annotations

import csv
import json
import hashlib
import io
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from statistics import median

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from . import calc
from .confidence import CONDITION_SENSITIVE, RULES, grade, summarize
from .models import Activity, Favorite, SavedComparison, Source, Spec, System
from .params import CATEGORIES, CONDITIONS, FAMILIES, KINDS, PARAMETERS, STATUSES
from .units import SI_UNIT, UnitError, quantity_of, to_si

THRUST_PREFERENCE = ["sea_level", "static_takeoff", "max_reheat", "dry", "vacuum", "altitude", "operating_point"]


# ---------------------------------------------------------------- serialization
def spec_dict(sp: Spec) -> dict:
    src = sp.source
    return {
        "id": sp.id, "parameter": sp.parameter, "label": PARAMETERS[sp.parameter]["label"],
        "value": sp.value, "unit": sp.unit, "original_value": sp.original_value, "original_unit": sp.original_unit,
        "condition": sp.condition, "condition_label": CONDITIONS.get(sp.condition, sp.condition),
        "condition_note": sp.condition_note, "operating_point": sp.operating_point, "kind": sp.kind,
        "bound": sp.bound, "uncertainty": sp.uncertainty, "note": sp.note, "flagged": sp.flagged,
        "source_id": sp.source_id, "source_type": src.source_type if src else None,
        "confidence": grade(sp.parameter, sp.kind, src.source_type if src else None, sp.condition, sp.flagged, sp.bound),
    }


def iso(dt: datetime) -> str:
    """UTC ISO string with offset; SQLite returns naive datetimes that were stored as UTC."""
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).isoformat()


def source_dict(s: Source, related: list[str] | None = None) -> dict:
    d = {k: getattr(s, k) for k in ("id", "title", "organization", "url", "source_type", "publication_date",
                                      "access_date", "notes", "origin")}
    if related is not None:
        d["related_systems"] = related
    return d


def headline(specs: list[Spec], parameter: str) -> Spec | None:
    cands = [s for s in specs if s.parameter == parameter and s.bound != "~"]
    if not cands:
        return None
    order = {c: i for i, c in enumerate(THRUST_PREFERENCE)}
    return sorted(cands, key=lambda s: (order.get(s.condition, 99), -s.value))[0]


def summary_dict(sys: System) -> dict:
    heads = {}
    for p in ("thrust", "isp", "mass", "power"):
        h = headline(sys.specs, p)
        heads[p] = None if h is None else {"value": h.value, "unit": h.unit, "condition": h.condition,
                                           "kind": h.kind, "bound": h.bound}
    grades = [spec_dict(s)["confidence"] for s in sys.specs]
    return {
        "slug": sys.slug, "name": sys.name, "manufacturer": sys.manufacturer, "country": sys.country,
        "family": sys.family, "family_label": FAMILIES[sys.family], "category": sys.category,
        "category_label": CATEGORIES[sys.category][1], "engine_type": sys.engine_type,
        "application": sys.application, "status": sys.status, "status_label": STATUSES.get(sys.status, sys.status),
        "first_operational": sys.first_operational, "propellants": sys.propellants, "origin": sys.origin,
        "headline": heads, "confidence": summarize(grades), "spec_count": len(sys.specs),
        "source_count": len({s.source_id for s in sys.specs if s.source_id}),
        "created_at": iso(sys.created_at) if sys.created_at else None,
        "updated_at": iso(sys.updated_at) if sys.updated_at else None, "last_verified": sys.last_verified,
    }


# ---------------------------------------------------------------- derived values
def _is_engine_mass(sp: Spec) -> bool:
    # shortcut: relies on seed notes naming non-dry masses; upgrade to a mass_basis column when imports need it
    n = (sp.note or "").lower()
    return not ("loaded" in n or "vehicle" in n)


def derived(sys: System) -> list[dict]:
    out: list[dict] = []
    specs = sys.specs

    def add(metric, label, r: calc.Result, condition, inputs):
        out.append({"metric": metric, "label": label, "value": r.value, "unit": r.unit, "condition": condition,
                    "condition_label": CONDITIONS.get(condition, condition), "formula": r.formula,
                    "assumptions": list(r.assumptions), "kind": "calculated",
                    "inputs": [{"spec_id": s.id, "parameter": s.parameter, "value": s.value, "unit": s.unit,
                                "kind": s.kind, "source_id": s.source_id} for s in inputs]})

    masses = [s for s in specs if s.parameter == "mass" and _is_engine_mass(s) and s.bound in (None, "~")]
    if masses and sys.family != "electric":
        m = masses[0]
        for t in specs:
            if t.parameter == "thrust" and t.condition not in ("unspecified", "operating_point") and t.bound is None:
                add("thrust_to_weight", f"Thrust-to-weight ({CONDITIONS[t.condition].lower()})",
                    calc.thrust_to_weight(t.value, m.value), t.condition, [t, m])
    # rockets: mass flow from thrust and Isp at the same condition
    if sys.family == "chemical_rocket":
        for t in specs:
            if t.parameter != "thrust" or t.condition == "unspecified" or t.bound:
                continue
            isp = next((s for s in specs if s.parameter == "isp" and s.condition == t.condition and not s.flagged), None)
            if isp:
                add("mass_flow", f"Propellant mass flow ({CONDITIONS[t.condition].lower()})",
                    calc.mass_flow(t.value, isp.value), t.condition, [t, isp])
    for isp in specs:
        if isp.parameter == "isp" and isp.condition != "unspecified":
            add("exhaust_velocity", f"Effective exhaust velocity ({isp.operating_point or CONDITIONS[isp.condition].lower()})",
                calc.exhaust_velocity(isp.value), isp.condition, [isp])
    if sys.family == "electric":
        by_op = defaultdict(dict)
        for s in specs:
            if s.operating_point:
                by_op[s.operating_point][s.parameter] = s
        for op, d in by_op.items():
            if {"thrust", "isp", "power"} <= d.keys():
                try:
                    r = calc.electric_thruster_efficiency(d["thrust"].value, d["isp"].value, d["power"].value)
                except calc.CalcError:
                    continue
                add("efficiency", f"Thruster efficiency ({op})", r, "operating_point", [d["thrust"], d["isp"], d["power"]])
                add("jet_power", f"Jet power ({op})", calc.jet_power(d["thrust"].value, d["isp"].value),
                    "operating_point", [d["thrust"], d["isp"]])
    return out


def system_detail(session: Session, slug: str, record_view: bool = True) -> dict | None:
    sys = session.scalar(select(System).where(System.slug == slug).options(selectinload(System.specs).selectinload(Spec.source)))
    if sys is None:
        return None
    if record_view:
        session.add(Activity(action="viewed", subject=sys.slug))
        session.commit()
    srcs = {}
    for s in sys.specs:
        if s.source:
            srcs[s.source.id] = source_dict(s.source)
    if sys.first_operational_source and sys.first_operational_source not in srcs:
        fs = session.get(Source, sys.first_operational_source)
        if fs:
            srcs[fs.id] = source_dict(fs)
    present = {s.parameter for s in sys.specs}
    expected = RELEVANT[sys.family] if sys.category != "turboprop" else RELEVANT_TURBOPROP
    return {
        **summary_dict(sys), "description": sys.description, "limitations": sys.limitations, "cycle": sys.cycle,
        "first_operational_note": sys.first_operational_note, "first_operational_source": sys.first_operational_source,
        "specs": [spec_dict(s) for s in sys.specs], "derived": derived(sys), "sources": list(srcs.values()),
        "missing": [{"parameter": p, "label": PARAMETERS[p]["label"]} for p in expected if p not in present],
        "discrepancies": discrepancies(sys.specs),
        "confidence_rules": RULES,
    }


DISCREPANCY_TOL = 0.01  # values within 1% are treated as the same figure (rounding, unit conversion)


def discrepancies(specs: list[Spec]) -> list[dict]:
    """Same parameter, condition, operating point and condition note reported with materially different values.

    Values the sources themselves distinguish (installed vs uninstalled, different flights) are not discrepancies.

    Both values are kept; this only surfaces the disagreement so the reader can judge the sources."""
    groups: dict[tuple, list[Spec]] = defaultdict(list)
    for sp in specs:
        groups[(sp.parameter, sp.condition, sp.operating_point or "", sp.condition_note or "")].append(sp)
    out = []
    for (param, cond, op, _note), sps in groups.items():
        vals = [sp.value for sp in sps]
        lo, hi = min(vals), max(vals)
        if len(sps) > 1 and lo > 0 and (hi - lo) / lo > DISCREPANCY_TOL:
            out.append({"parameter": param, "label": PARAMETERS[param]["label"], "condition": cond,
                        "condition_label": CONDITIONS[cond], "operating_point": op or None,
                        "spread_pct": round((hi - lo) / lo * 100, 1), "spec_ids": [sp.id for sp in sps]})
    return out


# ---------------------------------------------------------------- search
SORTS = {"name", "manufacturer", "category", "thrust", "isp", "mass", "power", "created_at"}


def _load_all(session: Session) -> list[System]:
    return list(session.scalars(select(System).options(selectinload(System.specs).selectinload(Spec.source))))


def search(session: Session, q: str | None = None, family: list[str] | None = None, category: list[str] | None = None,
           country: list[str] | None = None, status: list[str] | None = None, thrust_min: float | None = None,
           thrust_max: float | None = None, thrust_condition: str | None = None, isp_min: float | None = None,
           isp_max: float | None = None, power_min: float | None = None, power_max: float | None = None,
           sort: str = "name", order: str = "asc", favorites_only: bool = False) -> list[dict]:
    if sort not in SORTS:
        raise ValueError(f"Unsupported sort '{sort}'. Use one of: {', '.join(sorted(SORTS))}")
    rows = _load_all(session)
    terms = [t for t in re.split(r"\s+", (q or "").lower().strip()) if t]

    def text(s: System) -> str:
        return " ".join(filter(None, [s.name, s.slug, s.manufacturer, s.country, s.application, s.engine_type,
                                       s.propellants, s.cycle, CATEGORIES[s.category][1], FAMILIES[s.family]])).lower()

    def in_range(s: System, p: str, lo, hi, cond=None) -> bool:
        if lo is None and hi is None:
            return True
        vals = [x.value for x in s.specs if x.parameter == p and (cond is None or x.condition == cond)]
        return any((lo is None or v >= lo) and (hi is None or v <= hi) for v in vals)

    out = []
    for s in rows:
        if terms and not all(t in text(s) for t in terms):
            continue
        if family and s.family not in family or category and s.category not in category:
            continue
        if country and s.country not in country or status and s.status not in status:
            continue
        if not (in_range(s, "thrust", thrust_min, thrust_max, thrust_condition) and in_range(s, "isp", isp_min, isp_max)
                and in_range(s, "power", power_min, power_max)):
            continue
        out.append(summary_dict(s))

    def key(d):
        if sort in ("thrust", "isp", "mass", "power"):
            h = d["headline"][sort]
            return (h is None, (h["value"] if h else 0) * (-1 if order == "desc" else 1))
        v = d.get(sort) or ""
        return (v == "", v.lower() if isinstance(v, str) else v)

    out.sort(key=key, reverse=(order == "desc" and sort not in ("thrust", "isp", "mass", "power")))
    if order == "desc" and sort not in ("thrust", "isp", "mass", "power"):
        out.sort(key=lambda d: (d.get(sort) or "") == "")  # stable: keep blanks last
    favs = favorite_slugs(session)
    for d in out:
        d["favorite"] = d["slug"] in favs
    return [d for d in out if d["favorite"]] if favorites_only else out


# ---------------------------------------------------------------- favorites
def favorite_slugs(session: Session) -> set[str]:
    return set(session.scalars(select(System.slug).join(Favorite, Favorite.system_id == System.id)))


def set_favorite(session: Session, slug: str, on: bool) -> bool | None:
    sys = session.scalar(select(System).where(System.slug == slug))
    if sys is None:
        return None
    fav = session.scalar(select(Favorite).where(Favorite.system_id == sys.id))
    if on and fav is None:
        session.add(Favorite(system_id=sys.id))
    elif not on and fav is not None:
        session.delete(fav)
    session.commit()
    return on


def facets(session: Session) -> dict:
    rows = _load_all(session)
    count = lambda f: dict(sorted(((k, sum(1 for r in rows if f(r) == k)) for k in {f(r) for r in rows if f(r)}),
                                  key=lambda kv: -kv[1]))
    with_param = {p: sum(1 for r in rows if any(s.parameter == p for s in r.specs)) for p in ("thrust", "isp", "mass", "power")}
    sorts = [{"key": "name", "label": "Name"}, {"key": "manufacturer", "label": "Manufacturer"},
             {"key": "category", "label": "Category"}]
    sorts += [{"key": p, "label": PARAMETERS[p]["label"], "available": n} for p, n in with_param.items() if n >= 2]
    sorts.append({"key": "created_at", "label": "Date added"})
    return {
        "families": [{"key": k, "label": v, "count": sum(1 for r in rows if r.family == k)} for k, v in FAMILIES.items()],
        "categories": [{"key": k, "label": v[1], "family": v[0], "count": sum(1 for r in rows if r.category == k)}
                       for k, v in CATEGORIES.items()],
        "countries": [{"key": k, "count": v} for k, v in count(lambda r: r.country).items()],
        "statuses": [{"key": k, "label": STATUSES.get(k, k), "count": v} for k, v in count(lambda r: r.status).items()],
        "conditions": CONDITIONS, "kinds": KINDS, "sorts": sorts,
        "parameters": {k: {"label": v["label"], "quantity": v["quantity"], "si_unit": SI_UNIT[v["quantity"]],
                           "help": v["help"]} for k, v in PARAMETERS.items()},
    }


# ---------------------------------------------------------------- compare
def compare(session: Session, slugs: list[str]) -> dict:
    if len(slugs) < 2:
        raise ValueError("Select at least two systems to compare")
    if len(slugs) > 6:
        raise ValueError("Compare at most six systems at once")
    systems = {s.slug: s for s in _load_all(session) if s.slug in slugs}
    missing_slugs = [s for s in slugs if s not in systems]
    if missing_slugs:
        raise LookupError(f"Unknown system(s): {', '.join(missing_slugs)}")
    ordered = [systems[s] for s in slugs]
    rows: dict[tuple[str, str], dict] = {}
    for s in ordered:
        for sp in s.specs:
            key = (sp.parameter, sp.condition)
            row = rows.setdefault(key, {"parameter": sp.parameter, "label": PARAMETERS[sp.parameter]["label"],
                                        "condition": sp.condition, "condition_label": CONDITIONS[sp.condition],
                                        "unit": sp.unit, "cells": {x.slug: [] for x in ordered}})
            row["cells"][s.slug].append(spec_dict(sp))
    porder = list(PARAMETERS)
    table = sorted(rows.values(), key=lambda r: (porder.index(r["parameter"]),
                                                  list(CONDITIONS).index(r["condition"])))
    notes = []
    fams = {s.family for s in ordered}
    if len(fams) > 1:
        notes.append("These systems belong to different propulsion families. Thrust spans several orders of magnitude, "
                     "and specific impulse for air-breathing engines (if any) is not comparable to rocket Isp because "
                     "air-breathers do not carry their oxidizer.")
    thrust_conds = {sp.condition for s in ordered for sp in s.specs if sp.parameter == "thrust"}
    if len(thrust_conds) > 1:
        notes.append("Thrust is reported at different conditions (" + ", ".join(CONDITIONS[c].lower() for c in sorted(thrust_conds))
                     + "). Only values in the same row are directly comparable.")
    if any(s.category == "turboprop" for s in ordered) and any(s.family == "electric" for s in ordered):
        notes.append("Turboprop power is shaft output, while electric thruster power is electrical input. They measure different things.")
    if any(s.family == "electric" for s in ordered):
        notes.append("Electric thruster values belong to named operating points; thrust, Isp and power from different points must not be combined.")
    gaps = [{"slug": s.slug, "name": s.name, "missing": [PARAMETERS[p]["label"] for p in
            (RELEVANT_TURBOPROP if s.category == "turboprop" else RELEVANT[s.family]) if not any(x.parameter == p for x in s.specs)]}
            for s in ordered]
    session.add(Activity(action="compared", subject=",".join(slugs)))
    session.commit()
    return {"systems": [summary_dict(s) for s in ordered], "rows": table, "notes": notes, "gaps": gaps,
            "derived": {s.slug: derived(s) for s in ordered}}


def fmt(v: float) -> str:
    if v == 0:
        return "0"
    mag = math.floor(math.log10(abs(v)))
    return f"{v:,.{max(0, 3 - mag)}f}" if mag < 4 else f"{v:,.0f}"


def report_markdown(session: Session, slugs: list[str]) -> str:
    c = compare(session, slugs)
    names = {s["slug"]: s["name"] for s in c["systems"]}
    lines = ["# AERION comparison report", "", "Systems: " + ", ".join(names.values()), "",
             "Values are stored in SI units. Each cell gives value, unit, value kind and confidence grade. "
             "Kinds: published (official), measured, reported (secondary), calculated (by AERION), estimated.", "",
             "## Specifications", "", "| Parameter | Condition | " + " | ".join(names.values()) + " |",
             "|---|---|" + "---|" * len(names)]
    for r in c["rows"]:
        cells = []
        for slug in names:
            vals = r["cells"][slug]
            cells.append("; ".join(f"{(v['bound'] or '')}{fmt(v['value'])} {v['unit']} ({v['kind']}, {v['confidence']})"
                                   for v in vals) or "not available")
        lines.append(f"| {r['label']} | {r['condition_label']} | " + " | ".join(cells) + " |")
    lines += ["", "## Calculated values", ""]
    for slug, ds in c["derived"].items():
        for d in ds:
            lines.append(f"- {names[slug]}: {d['label']} = {fmt(d['value'])} {d['unit']} via {d['formula']}. "
                         f"Assumptions: {'; '.join(d['assumptions'])}")
    lines += ["", "## Assumptions and limitations", ""] + [f"- {n}" for n in c["notes"]]
    lines += ["", "## Missing data", ""] + [f"- {g['name']}: {', '.join(g['missing']) or 'none of the core parameters'}" for g in c["gaps"]]
    lines += ["", "## Engineering interpretation", "",
              "A higher number is not automatically better. High specific impulse trades against thrust and power "
              "(electric propulsion), engine mass and complexity (staged combustion), or density and storability "
              "(hydrogen). Compare values only within one row, and weigh confidence grades before drawing conclusions.",
              "", "## Sources", ""]
    seen = set()
    for r in c["rows"]:
        for vals in r["cells"].values():
            for v in vals:
                seen.add(v["source_id"])
    for sid in sorted(filter(None, seen)):
        s = session.get(Source, sid)
        lines.append(f"- {s.title}. {s.organization}. {s.url} (accessed {s.access_date})")
    lines += ["", "## Confidence method", ""] + [f"- {k}: {v}" for k, v in RULES.items()]
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- intelligence
RELEVANT = {
    "chemical_rocket": ["thrust", "isp", "mass", "chamber_pressure"],
    "electric": ["thrust", "isp", "power", "mass"],
    "air_breathing": ["thrust", "mass", "overall_pressure_ratio", "tsfc"],
}
RELEVANT_TURBOPROP = ["power", "mass", "overall_pressure_ratio", "bsfc"]


def intelligence(session: Session) -> dict:
    rows = _load_all(session)
    all_specs = [(s, sp) for s in rows for sp in s.specs]
    # performance by category: only same-condition values are pooled
    stats = []
    for cat, (fam, label) in CATEGORIES.items():
        members = [s for s in rows if s.category == cat]
        for p in ("thrust", "isp", "power"):
            by_cond = defaultdict(list)
            for s in members:
                for sp in s.specs:
                    if sp.parameter == p and sp.condition != "unspecified" and sp.bound is None:
                        by_cond[sp.condition].append((sp.value, s.slug))
            for cond, vals in by_cond.items():
                v = [x for x, _ in vals]
                stats.append({"category": cat, "category_label": label, "parameter": p, "condition": cond,
                              "condition_label": CONDITIONS[cond], "unit": SI_UNIT[PARAMETERS[p]["quantity"]],
                              "n": len(v), "min": min(v), "median": median(v), "max": max(v),
                              "systems": sorted({sl for _, sl in vals}), "summarisable": len({sl for _, sl in vals}) >= 3})
    completeness = []
    for cat, (fam, label) in CATEGORIES.items():
        members = [s for s in rows if s.category == cat]
        expected = RELEVANT_TURBOPROP if cat == "turboprop" else RELEVANT[fam]
        cells = {p: sum(1 for s in members if any(sp.parameter == p for sp in s.specs)) for p in expected}
        completeness.append({"category": cat, "category_label": label, "family": fam, "systems": len(members),
                             "parameters": [{"parameter": p, "label": PARAMETERS[p]["label"], "have": n} for p, n in cells.items()],
                             "score": (sum(cells.values()) / (len(members) * len(expected))) if members else None})
    kinds = defaultdict(int)
    grades = defaultdict(int)
    stypes = defaultdict(int)
    for s, sp in all_specs:
        d = spec_dict(sp)
        kinds[sp.kind] += 1
        grades[d["confidence"]] += 1
        stypes[d["source_type"] or "none"] += 1
    manu = defaultdict(lambda: {"systems": 0, "specs": 0, "categories": set()})
    for s in rows:
        m = manu[s.manufacturer or "Unknown"]
        m["systems"] += 1
        m["specs"] += len(s.specs)
        m["categories"].add(CATEGORIES[s.category][1])
    timeline = sorted(({"slug": s.slug, "name": s.name, "year": int(s.first_operational[:4]), "category": s.category,
                        "category_label": CATEGORIES[s.category][1], "note": s.first_operational_note}
                       for s in rows if s.first_operational), key=lambda d: d["year"])
    gaps = []
    for c in completeness:
        if c["systems"] == 0:
            gaps.append({"type": "empty_category", "text": f"No {c['category_label'].lower()} systems with verifiable sources yet"})
        elif c["systems"] < 3:
            gaps.append({"type": "thin_category", "text": f"{c['category_label']}: only {c['systems']} system(s), too few for category statistics"})
    for c in completeness:
        for p in c["parameters"]:
            if c["systems"] and p["have"] / c["systems"] < 0.5:
                gaps.append({"type": "missing_parameter",
                             "text": f"{c['category_label']}: {p['label'].lower()} known for {p['have']} of {c['systems']}"})
    secondary_only = [s.name for s in rows if s.specs and all(spec_dict(sp)["confidence"] in "CD" for sp in s.specs)]
    if secondary_only:
        gaps.append({"type": "secondary_only", "text": "Only secondary sources for: " + ", ".join(secondary_only)})
    return {
        "category_stats": stats, "completeness": completeness, "timeline": timeline,
        "provenance": {"kinds": dict(kinds), "grades": dict(grades), "source_types": dict(stypes)},
        "manufacturers": sorted(({"name": k, "systems": v["systems"], "specs": v["specs"],
                                  "categories": sorted(v["categories"])} for k, v in manu.items()), key=lambda d: -d["specs"]),
        "distribution": [{"category": c["category"], "label": c["category_label"], "family": c["family"],
                          "count": c["systems"]} for c in completeness],
        "gaps": gaps, "method": "Statistics pool only values with the same parameter and condition. Categories "
        "with fewer than three systems are listed but not summarised. Missing values are treated as unknown, never as zero.",
    }


def performance_points(session: Session) -> list[dict]:
    """Every (thrust, isp, mass, power) observation with its system, for charts."""
    out = []
    for s in _load_all(session):
        for sp in s.specs:
            if sp.parameter in ("thrust", "isp", "mass", "power"):
                out.append({"slug": s.slug, "name": s.name, "family": s.family, "category": s.category,
                            "category_label": CATEGORIES[s.category][1], **spec_dict(sp)})
    return out


def overview(session: Session) -> dict:
    rows = _load_all(session)
    sources_used = {sp.source_id for s in rows for sp in s.specs if sp.source_id}
    primary = session.scalar(select(func.count()).select_from(Source).where(
        Source.id.in_(sources_used), Source.source_type.in_(["agency", "regulator", "manufacturer"]))) if sources_used else 0
    recent_views = list(session.scalars(select(Activity).where(Activity.action == "viewed").order_by(Activity.at.desc()).limit(60)))
    seen, recent_slugs = set(), []
    for a in recent_views:
        if a.subject not in seen:
            seen.add(a.subject)
            recent_slugs.append(a.subject)
    by_slug = {s.slug: s for s in rows}
    activity = list(session.scalars(select(Activity).order_by(Activity.at.desc()).limit(12)))
    return {
        "systems": len(rows), "categories": len({s.category for s in rows}), "category_total": len(CATEGORIES),
        "families": len({s.family for s in rows}),
        "sources": session.scalar(select(func.count()).select_from(Source)), "primary_sources": primary,
        "specs": sum(len(s.specs) for s in rows),
        "saved_comparisons": session.scalar(select(func.count()).select_from(SavedComparison)),
        "recently_explored": [summary_dict(by_slug[s]) for s in recent_slugs if s in by_slug][:6],
        "recently_updated": [summary_dict(s) for s in sorted(rows, key=lambda s: s.updated_at, reverse=True)[:6]],
        "activity": [{"action": a.action, "subject": a.subject, "at": iso(a.at)} for a in activity],
        "by_family": [{"key": k, "label": v, "count": sum(1 for s in rows if s.family == k)} for k, v in FAMILIES.items()],
        "favorites": len(favorite_slugs(session)),
        "health": dataset_health(rows),
        "technologies": [{"key": k, "label": lab, "family": fam, "count": sum(1 for s in rows if s.category == k)}
                         for k, (fam, lab) in CATEGORIES.items()],
        "isp_points": [{"slug": s.slug, "name": s.name, "family": s.family, "value": sp.value, "condition": sp.condition,
                        "operating_point": sp.operating_point, "bound": sp.bound}
                       for s in rows for sp in s.specs
                       if sp.parameter == "isp" and sp.condition in ("vacuum", "operating_point") and sp.bound != "~"],
    }


def dataset_health(rows: list[System]) -> dict:
    """Counts behind the Overview's dataset health panel; every number is derivable from the records."""
    expected = present = 0
    missing = unverified = unsourced = unspecified = discrepant = 0
    for s in rows:
        want = RELEVANT[s.family] if s.category != "turboprop" else RELEVANT_TURBOPROP
        have = {sp.parameter for sp in s.specs}
        expected += len(want)
        present += sum(1 for p in want if p in have)
        missing += sum(1 for p in want if p not in have)
        discrepant += len(discrepancies(s.specs))
        for sp in s.specs:
            g = grade(sp.parameter, sp.kind, sp.source.source_type if sp.source else None, sp.condition, sp.flagged, sp.bound)
            unverified += g == "D"
            unsourced += sp.source_id is None
            unspecified += sp.parameter in CONDITION_SENSITIVE and sp.condition == "unspecified"
    total = sum(len(s.specs) for s in rows)
    cutoff = datetime.now(timezone.utc).timestamp() - 30 * 86400
    recent = sum(1 for s in rows if (s.updated_at if s.updated_at.tzinfo else s.updated_at.replace(tzinfo=timezone.utc)).timestamp() >= cutoff)
    return {"completeness_pct": round(100 * present / expected, 1) if expected else 0.0,
            "missing_specs": missing, "unverified_values": unverified, "recently_updated": recent,
            "source_coverage_pct": round(100 * (total - unsourced) / total, 1) if total else 0.0,
            "validation_issues": discrepant + unspecified, "discrepancies": discrepant, "unspecified_condition": unspecified}


# ---------------------------------------------------------------- import / export
CSV_FIELDS = ["system_slug", "system_name", "manufacturer", "country", "category", "parameter", "value", "unit",
              "condition", "kind", "operating_point", "bound", "note", "source_title", "source_organization", "source_url"]
URL_RE = re.compile(r"^https?://[^\s/$.?#].[^\s]*$", re.I)


def export_rows(session: Session) -> list[dict]:
    out = []
    for s in _load_all(session):
        for sp in s.specs:
            src = sp.source
            out.append({"system_slug": s.slug, "system_name": s.name, "manufacturer": s.manufacturer or "",
                        "country": s.country or "", "category": s.category, "parameter": sp.parameter,
                        "value": repr(sp.original_value if sp.original_value is not None else sp.value),
                        "unit": sp.original_unit or sp.unit, "condition": sp.condition, "kind": sp.kind,
                        "operating_point": sp.operating_point or "", "bound": sp.bound or "", "note": sp.note or "",
                        "source_title": src.title if src else "", "source_organization": src.organization if src else "",
                        "source_url": src.url if src else ""})
    return out


def export_csv(session: Session) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=CSV_FIELDS, lineterminator="\n")
    w.writeheader()
    w.writerows(export_rows(session))
    return buf.getvalue()


def export_json(session: Session) -> dict:
    systems = []
    for s in _load_all(session):
        d = system_detail(session, s.slug, record_view=False)
        d.pop("confidence_rules", None)
        systems.append(d)
    return {"format": "aerion/1", "units": "SI; original_value/original_unit preserve the source figure",
            "confidence_rules": RULES, "systems": systems,
            "sources": [source_dict(s) for s in session.scalars(select(Source))]}


class ImportFormatError(ValueError):
    pass


def to_csv_text(text: str) -> str:
    """Accept CSV as-is, or JSON rows ([{...}] or {"rows": [...]}) using the CSV column names."""
    t = text.lstrip("\ufeff").lstrip()
    if not t.startswith(("[", "{")):
        return text
    try:
        data = json.loads(t)
    except json.JSONDecodeError as e:
        raise ImportFormatError(f"Invalid JSON at line {e.lineno}, column {e.colno}: {e.msg}") from e
    rows = data.get("rows") if isinstance(data, dict) else data
    if isinstance(data, dict) and "systems" in data and rows is None:
        raise ImportFormatError("This looks like a full Aerion export. Import takes rows: a list of objects with the template's column names")
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise ImportFormatError('JSON must be a list of row objects, or {"rows": [...]}')
    unknown = sorted({k for r in rows for k in r} - set(CSV_FIELDS))
    if unknown:
        raise ImportFormatError(f"Unknown field(s): {', '.join(unknown)}. Allowed: {', '.join(CSV_FIELDS)}")
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=CSV_FIELDS, lineterminator="\n")
    w.writeheader()
    w.writerows({k: "" if v is None else str(v) for k, v in r.items()} for r in rows)
    return buf.getvalue()


def _norm_name(n: str) -> str:
    return re.sub(r"[^a-z0-9]", "", n.lower())


def validate_csv(session: Session, text: str) -> dict:
    try:
        text = to_csv_text(text)
    except ImportFormatError as e:
        return {"ok": False, "rows": [], "summary": {}, "warnings": [], "errors": [{"row": 0, "field": None, "message": str(e)}]}
    if not text.strip():
        return {"ok": False, "errors": [{"row": 0, "field": None, "message": "File is empty"}], "rows": [], "summary": {}}
    reader = csv.DictReader(io.StringIO(text.lstrip("﻿")))
    header = reader.fieldnames or []
    required = ["system_slug", "system_name", "category", "parameter", "value", "unit", "condition", "kind", "source_url"]
    missing_cols = [c for c in required if c not in header]
    if missing_cols:
        return {"ok": False, "rows": [], "summary": {},
                "errors": [{"row": 0, "field": c, "message": f"Missing required column '{c}'"} for c in missing_cols]}
    everything = _load_all(session)
    existing = {(sp.system.slug, sp.parameter, sp.condition, round(sp.value, 9)) for s in everything for sp in s.specs}
    by_point = defaultdict(list)
    for s_ in everything:
        for sp in s_.specs:
            by_point[(s_.slug, sp.parameter, sp.condition, sp.operating_point or "")].append(sp.value)
    seed_slugs = {s.slug for s in everything if s.origin == "seed"}
    names = {_norm_name(s.name): s for s in everything}
    name_warned = set()
    rows, errors, warnings, seen = [], [], [], set()
    for i, r in enumerate(reader, start=2):  # row 1 is the header
        r = {k: (v or "").strip() for k, v in r.items() if k}
        errs = []

        def err(field, msg):
            errs.append({"row": i, "field": field, "message": msg})

        for c in required:
            if not r.get(c):
                err(c, f"{c} is required")
        slug = r.get("system_slug", "")
        if slug and not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,79}", slug):
            err("system_slug", "Use lowercase letters, digits and hyphens")
        if slug in seed_slugs:
            err("system_slug", f"'{slug}' is a curated record; use a new slug for your data")
        if r.get("category") and r["category"] not in CATEGORIES:
            err("category", f"Unknown category '{r['category']}'. Allowed: {', '.join(CATEGORIES)}")
        p = r.get("parameter")
        if p and p not in PARAMETERS:
            err("parameter", f"Unknown parameter '{p}'. Allowed: {', '.join(PARAMETERS)}")
        if r.get("condition") and r["condition"] not in CONDITIONS:
            err("condition", f"Unknown condition '{r['condition']}'. Allowed: {', '.join(CONDITIONS)}")
        if r.get("kind") and (r["kind"] not in KINDS or r["kind"] == "calculated"):
            err("kind", "kind must be published, measured, reported, estimated or simulated")
        if r.get("bound") and r["bound"] not in ("<=", ">=", "~"):
            err("bound", "bound must be empty, <=, >= or ~")
        value = None
        try:
            value = float(r.get("value", ""))
            if not math.isfinite(value) or value <= 0:
                err("value", "value must be a finite positive number")
        except ValueError:
            if r.get("value"):
                err("value", f"'{r['value']}' is not a number")
        si = None
        if p in PARAMETERS and r.get("unit"):
            try:
                if quantity_of(r["unit"]) != PARAMETERS[p]["quantity"]:
                    err("unit", f"Unit '{r['unit']}' does not measure {PARAMETERS[p]['quantity']} (needed for {p})")
                elif value is not None and not errs:
                    si = to_si(value, r["unit"])
            except UnitError as e:
                err("unit", str(e))
        if r.get("source_url") and not URL_RE.match(r["source_url"]):
            err("source_url", "source_url must be an http(s) URL")
        if si is not None:
            key = (slug, p, r["condition"], round(si, 9))
            if key in seen:
                warnings.append({"row": i, "field": None, "message": "Duplicate of an earlier row in this file; it will be skipped"})
            elif key in existing:
                warnings.append({"row": i, "field": None, "message": "Already in the database; it will be skipped"})
            else:
                others = by_point.get((slug, p, r["condition"], r.get("operating_point", "")), [])
                if any(abs(si - v) / v > DISCREPANCY_TOL for v in others if v > 0):
                    warnings.append({"row": i, "field": "value", "message": "Differs from a value already stored for this point; both will be kept and shown as a discrepancy"})
            seen.add(key)
        twin = names.get(_norm_name(r.get("system_name", "")))
        if twin is not None and twin.slug != slug and slug not in name_warned:
            name_warned.add(slug)
            warnings.append({"row": i, "field": "system_name", "message": f"Same name as existing record '{twin.slug}'; check this is not a duplicate system"})
        if p in ("thrust", "isp", "power") and r.get("condition") == "unspecified":
            warnings.append({"row": i, "field": "condition", "message": "Condition not specified; value will be excluded from same-condition comparisons"})
        errors += errs
        rows.append({"row": i, **r, "si_value": si, "valid": not errs})
    return {"ok": not errors and bool(rows), "rows": rows, "errors": errors, "warnings": warnings,
            "summary": {"rows": len(rows), "valid": sum(1 for r in rows if r["valid"]),
                        "systems": len({r["system_slug"] for r in rows}), "errors": len(errors), "warnings": len(warnings)}}


def commit_csv(session: Session, text: str) -> dict:
    text = to_csv_text(text)
    report = validate_csv(session, text)
    if not report["ok"]:
        raise ValueError("Import has errors; fix them and preview again")
    dupes = {w["row"] for w in report["warnings"] if w["message"].startswith(("Duplicate", "Already"))}
    added_specs, new_systems = 0, set()
    for r in report["rows"]:
        if r["row"] in dupes:
            continue
        sid = "user-" + hashlib.sha1(r["source_url"].encode()).hexdigest()[:12]
        if session.get(Source, sid) is None:
            session.add(Source(id=sid, title=r.get("source_title") or r["source_url"], organization=r.get("source_organization") or "Unspecified",
                               url=r["source_url"], source_type="user", access_date=_today(), origin="user"))
            session.flush()
        sys = session.scalar(select(System).where(System.slug == r["system_slug"]))
        if sys is None:
            sys = System(slug=r["system_slug"], name=r["system_name"], manufacturer=r.get("manufacturer") or None,
                         country=r.get("country") or None, category=r["category"], family=CATEGORIES[r["category"]][0],
                         status="flight_proven", origin="user")
            session.add(sys)
            new_systems.add(r["system_slug"])
        q = PARAMETERS[r["parameter"]]["quantity"]
        sys.specs.append(Spec(parameter=r["parameter"], value=r["si_value"], unit=SI_UNIT[q], original_value=float(r["value"]),
                              original_unit=r["unit"], condition=r["condition"], kind=r["kind"],
                              operating_point=r.get("operating_point") or None, bound=r.get("bound") or None,
                              note=r.get("note") or None, source_id=sid))
        added_specs += 1
    session.add(Activity(action="imported", subject=f"{added_specs} values, {len(new_systems)} new systems"))
    session.commit()
    return {"added_specs": added_specs, "new_systems": sorted(new_systems), "skipped_duplicates": len(dupes)}


def _today() -> str:
    from datetime import date
    return date.today().isoformat()


# ---------------------------------------------------------------- saved comparisons
def save_comparison(session: Session, name: str, slugs: list[str]) -> dict:
    name = name.strip()
    if not name:
        raise ValueError("Name the comparison")
    known = set(session.scalars(select(System.slug).where(System.slug.in_(slugs))))
    if len(slugs) < 2 or known != set(slugs):
        raise ValueError("A saved comparison needs at least two existing systems")
    c = SavedComparison(name=name[:120], slugs=slugs)
    session.add(c)
    session.commit()
    return {"id": c.id, "name": c.name, "slugs": c.slugs, "created_at": iso(c.created_at)}


def list_comparisons(session: Session) -> list[dict]:
    return [{"id": c.id, "name": c.name, "slugs": c.slugs, "created_at": iso(c.created_at)}
            for c in session.scalars(select(SavedComparison).order_by(SavedComparison.created_at.desc()))]


def notifications(session: Session, limit: int = 20) -> list[dict]:
    rows = session.scalars(select(Activity).where(Activity.action != "viewed").order_by(Activity.at.desc()).limit(limit))
    return [{"id": a.id, "action": a.action, "subject": a.subject, "at": iso(a.at)} for a in rows]
