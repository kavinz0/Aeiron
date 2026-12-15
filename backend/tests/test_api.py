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
