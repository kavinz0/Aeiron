def test_health_and_overview(client):
    assert client.get("/api/health").json()["systems"] == 24
    o = client.get("/api/overview").json()
    assert o["systems"] == 24 and o["sources"] >= 20 and o["saved_comparisons"] == 0
    client.get("/api/systems/f-1")
    assert client.get("/api/overview").json()["recently_explored"][0]["slug"] == "f-1"


def test_systems_endpoint(client):
    r = client.get("/api/systems", params={"family": "electric", "sort": "thrust", "order": "desc"}).json()
    assert r["total"] == 5 and r["items"][0]["slug"] == "aeps"
    assert client.get("/api/systems", params={"sort": "colour"}).status_code == 400
    assert client.get("/api/systems/nope").status_code == 404
    assert client.get("/api/systems", params={"q": "zzzz"}).json()["total"] == 0


def test_compare_and_saved(client):
    assert client.post("/api/compare", json={"slugs": ["f-1"]}).status_code == 422
    assert client.post("/api/compare", json={"slugs": ["f-1", "nope"]}).status_code == 404
    assert client.post("/api/compare", json={"slugs": ["f-1", "rs-25"]}).status_code == 200
    r = client.post("/api/comparisons", json={"name": "Apollo vs SLS", "slugs": ["f-1", "rs-25"]})
    assert r.status_code == 201
    assert client.get("/api/comparisons").json()["items"][0]["name"] == "Apollo vs SLS"
    assert client.delete(f"/api/comparisons/{r.json()['id']}").status_code == 204
    rep = client.get("/api/compare/report", params=[("slugs", "f-1"), ("slugs", "rs-25")])
    assert rep.status_code == 200 and rep.text.startswith("# AERION")


def test_calc_endpoint(client):
    r = client.post("/api/calc", json={"relation": "isp", "thrust_n": 9.80665, "mdot_kg_s": 1}).json()
    assert abs(r["value"] - 1) < 1e-12 and r["unit"] == "s"
    assert client.post("/api/calc", json={"relation": "isp", "thrust_n": 1}).status_code == 422


def test_export_import(client):
    assert client.get("/api/export", params={"format": "csv"}).text.startswith("system_slug,")
    j = client.get("/api/export", params={"format": "json"}).json()
    assert j["format"] == "aerion/1" and len(j["systems"]) == 24
    bad = client.post("/api/import/commit", json={"csv": "nonsense"})
    assert bad.status_code == 422


def test_intelligence(client):
    i = client.get("/api/intelligence").json()
    assert any(g["type"] == "empty_category" and "hybrid" in g["text"] for g in i["gaps"])
    assert all(not s["summarisable"] or len(s["systems"]) >= 3 for s in i["category_stats"])
    assert sum(d["count"] for d in i["distribution"]) == 24


def test_notifications_exclude_views(client):
    assert client.get("/api/systems/f-1").status_code == 200  # records a "viewed" activity
    rows = client.get("/api/notifications").json()
    assert rows and all(r["action"] != "viewed" for r in rows)
    assert rows[0]["action"] == "seeded"


def test_pagination_and_favorites(client):
    r = client.get("/api/systems", params={"page": 2, "page_size": 10}).json()
    assert r["total"] == 24 and r["pages"] == 3 and r["page"] == 2 and len(r["items"]) == 10
    assert client.get("/api/systems", params={"page": 9, "page_size": 10}).json()["page"] == 3  # clamps
    assert client.put("/api/favorites/rs-25").status_code == 200
    assert client.put("/api/favorites/rs-25").status_code == 200  # idempotent
    assert client.put("/api/favorites/nope").status_code == 404
    assert client.get("/api/favorites").json() == ["rs-25"]
    favs = client.get("/api/systems", params={"favorites": True}).json()
    assert [s["slug"] for s in favs["items"]] == ["rs-25"] and favs["items"][0]["favorite"] is True
    client.delete("/api/favorites/rs-25")
    assert client.get("/api/favorites").json() == []


ROW = {"system_slug": "test-thruster", "system_name": "Test thruster", "category": "hall", "parameter": "thrust",
       "value": "0.09", "unit": "N", "condition": "operating_point", "kind": "measured", "operating_point": "1.35 kW",
       "source_url": "https://example.org/paper"}


def test_json_import_and_discrepancy(client):
    import json
    r = client.post("/api/import/preview", json={"csv": json.dumps([ROW])}).json()
    assert r["ok"], r["errors"]
    assert client.post("/api/import/commit", json={"csv": json.dumps({"rows": [ROW]})}).json()["added_specs"] == 1
    other = {**ROW, "value": "0.1", "source_url": "https://example.org/other"}
    prev = client.post("/api/import/preview", json={"csv": json.dumps([other])}).json()
    assert any("discrepancy" in w["message"] for w in prev["warnings"])
    client.post("/api/import/commit", json={"csv": json.dumps([other])})
    d = client.get("/api/systems/test-thruster").json()
    assert len(d["specs"]) == 2 and d["discrepancies"][0]["spread_pct"] == 11.1


def test_json_import_rejects_bad_shapes(client):
    for bad, msg in [("{not json", "Invalid JSON"), ('{"a": 1}', "list of row objects"), ('[{"colour": "red"}]', "Unknown field")]:
        r = client.post("/api/import/preview", json={"csv": bad}).json()
        assert not r["ok"] and msg in r["errors"][0]["message"]
    assert client.post("/api/import/commit", json={"csv": "{not json"}).status_code == 422


def test_near_duplicate_name_warns(client):
    import json
    row = {**ROW, "system_slug": "rs25-copy", "system_name": "RS 25", "category": "liquid_rocket"}
    r = client.post("/api/import/preview", json={"csv": json.dumps([row])}).json()
    assert any("rs-25" in w["message"] for w in r["warnings"])


def test_overview_health_is_consistent(client):
    o = client.get("/api/overview").json()
    h = o["health"]
    assert 0 < h["completeness_pct"] <= 100 and h["source_coverage_pct"] == 100.0
    assert h["validation_issues"] == h["discrepancies"] + h["unspecified_condition"]
    assert sum(t["count"] for t in o["technologies"]) == o["systems"]
    assert all(p["condition"] in ("vacuum", "operating_point") for p in o["isp_points"])
