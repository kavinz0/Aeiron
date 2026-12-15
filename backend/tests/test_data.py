from sqlalchemy import select

from app import services as svc
from app.confidence import grade, summarize
from app.models import Source, Spec, System
from app.params import CATEGORIES, PARAMETERS
from app.seed import seed
from app.units import quantity_of


def test_every_record_is_traceable(session):
    systems = session.scalars(select(System)).all()
    assert 20 <= len(systems) <= 30
    for s in systems:
        assert s.category in CATEGORIES and s.name
        assert s.specs, s.slug
        for sp in s.specs:
            assert sp.source_id, f"{s.slug}.{sp.parameter} has no source"
            assert quantity_of(sp.original_unit) == PARAMETERS[sp.parameter]["quantity"]
    for src in session.scalars(select(Source)):
        assert src.url.startswith("https://")


def test_reseed_is_idempotent_and_preserves_user_data(session):
    before = session.scalar(select(System).where(System.slug == "rs-25")).specs[0].value
    session.add(System(slug="my-thruster", name="Mine", category="hall", family="electric", origin="user"))
    seed_user = session.scalar(select(System).where(System.slug == "spt-100"))
    seed_user.origin = "user"  # simulate a user-owned record that collides with a seed slug
    seed_user.name = "Edited by user"
    session.commit()
    r = seed(session)
    assert r["added"] == 0 and r["skipped_user_owned"] == 1
    assert session.scalar(select(System).where(System.slug == "my-thruster")) is not None
    assert session.scalar(select(System).where(System.slug == "spt-100")).name == "Edited by user"
    assert session.scalar(select(System).where(System.slug == "rs-25")).specs[0].value == before
    assert session.scalar(select(Spec.id).where(Spec.system_id == None)) is None  # noqa: E711 no orphans


def test_confidence_rule():
    assert grade("thrust", "published", "manufacturer", "vacuum", False, None) == "A"
    assert grade("thrust", "published", "agency", "unspecified", False, None) == "B"
    assert grade("mass", "published", "agency", "unspecified", False, None) == "A"
    assert grade("thrust", "reported", "encyclopedia", "vacuum", False, None) == "C"
    assert grade("isp", "reported", "encyclopedia", "vacuum", True, None) == "D"
    assert grade("mass", "estimated", "encyclopedia", "unspecified", False, "~") == "D"
    assert summarize(["A", "A", "C", "D"])["overall"] == "A"
    assert summarize(["A", "C", "C", "D"])["overall"] == "C"


def test_search_filter_sort(session):
    assert [s["slug"] for s in svc.search(session, q="hydrogen")] == ["x-43a"]  # LH2 engines list "LH2", not the word
    assert {s["slug"] for s in svc.search(session, q="LH2")} == {"j-2", "rs-25", "rl10b-2", "vulcain-2"}
    assert {s["slug"] for s in svc.search(session, q="fakel")} == {"spt-100"}
    elec = svc.search(session, family=["electric"], sort="isp", order="desc")
    assert elec[0]["slug"] in {"next-c"} and all(s["family"] == "electric" for s in elec)
    hall = svc.search(session, category=["hall"], power_min=10_000)
    assert [s["slug"] for s in hall] == ["aeps"]
    sl = svc.search(session, thrust_min=5e6, thrust_condition="sea_level")
    assert [s["slug"] for s in sl] == ["f-1"]
    names = [s["name"] for s in svc.search(session, sort="name")]
    assert names == sorted(names, key=str.lower)
    by_mass = svc.search(session, sort="mass", order="asc")
    with_mass = [s for s in by_mass if s["headline"]["mass"]]
    assert [s["headline"]["mass"]["value"] for s in with_mass] == sorted(s["headline"]["mass"]["value"] for s in with_mass)
    assert by_mass[-1]["headline"]["mass"] is None  # missing values sort last


def test_derived_values_only_from_compatible_inputs(session):
    pps = svc.system_detail(session, "pps-1350", record_view=False)
    assert not [d for d in pps["derived"] if d["metric"] == "efficiency"]  # power is at a different operating point
    be4 = svc.system_detail(session, "be-4", record_view=False)
    assert not [d for d in be4["derived"] if d["metric"] == "mass_flow"]  # Isp condition unspecified
    sls = svc.system_detail(session, "sls-five-segment-booster", record_view=False)
    assert not [d for d in sls["derived"] if d["metric"] == "thrust_to_weight"]  # loaded mass, unstated condition
    rs25 = svc.system_detail(session, "rs-25", record_view=False)
    mf = [d for d in rs25["derived"] if d["metric"] == "mass_flow"]
    assert len(mf) == 1 and mf[0]["condition"] == "vacuum"


def test_compare(session):
    c = svc.compare(session, ["rs-25", "spt-100"])
    assert any("different propulsion families" in n for n in c["notes"])
    row = next(r for r in c["rows"] if r["parameter"] == "thrust" and r["condition"] == "vacuum")
    assert row["cells"]["spt-100"] == []
    md = svc.report_markdown(session, ["rs-25", "f-1"])
    assert "## Missing data" in md and "l3harris" in md.lower()


def test_csv_round_trip_and_validation(session):
    text = svc.export_csv(session)
    # curated slugs are refused on import, so exporting and re-importing is rejected loudly, not merged silently
    assert not svc.validate_csv(session, text)["ok"]
    good = ("system_slug,system_name,category,parameter,value,unit,condition,kind,source_url\n"
            "test-hall,Test Hall,hall,thrust,50,mN,operating_point,published,https://example.org/a\n"
            "test-hall,Test Hall,hall,thrust,50,mN,operating_point,published,https://example.org/a\n")
    rep = svc.validate_csv(session, good)
    assert rep["ok"] and len(rep["warnings"]) == 1
    res = svc.commit_csv(session, good)
    assert res["added_specs"] == 1 and res["new_systems"] == ["test-hall"]
    assert "test-hall" in svc.export_csv(session)
    bad = ("system_slug,system_name,category,parameter,value,unit,condition,kind,source_url\n"
           "x,X,warp,thrust,-3,kg,moon,calculated,ftp://nope\n")
    errs = {e["field"] for e in svc.validate_csv(session, bad)["errors"]}
    assert {"category", "value", "condition", "kind", "source_url", "unit"} <= errs
    assert not svc.validate_csv(session, "a,b\n1,2\n")["ok"]


def test_normalize_postgres_urls():
    from app.db import normalize
    assert normalize("postgres://u:p@h/db?sslmode=require") == "postgresql+psycopg://u:p@h/db?sslmode=require"
    assert normalize("postgresql://u@h/db").startswith("postgresql+psycopg://")
    assert normalize("sqlite:///x.db") == "sqlite:///x.db"


def test_discrepancies_only_flag_comparable_values(client):
    # RD-180 mass: two sources disagree; J58 installed vs uninstalled thrust is a stated difference, not a discrepancy.
    assert [d["parameter"] for d in client.get("/api/systems/rd-180").json()["discrepancies"]] == ["mass"]
    assert client.get("/api/systems/j58").json()["discrepancies"] == []
