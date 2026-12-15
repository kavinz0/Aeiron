from app.papers import PAPERS


def test_papers_list_and_filters(client):
    items = client.get("/api/papers").json()["items"]
    assert len(items) == len(PAPERS)
    assert all(p["url"].startswith("https://ntrs.nasa.gov/citations/") for p in items)
    assert [p["id"] for p in client.get("/api/papers?topic=hall").json()["items"]] == ["ntrs-19940019157"]
    assert client.get("/api/papers?system=rs-25").json()["items"][0]["title"].startswith("Space Shuttle Main Engine")
    assert client.get("/api/papers?q=nanotubes").json()["items"][0]["topics"] == ["hybrid_rocket"]


def test_papers_reference_real_systems(client):
    slugs = {s["slug"] for s in client.get("/api/systems").json()["items"]}
    for p in PAPERS:
        assert set(p["systems"]) <= slugs, p["id"]


def test_notes_and_collections(client):
    pid = "ntrs-20140016766"
    r = client.post(f"/api/papers/{pid}/notes", json={"text": "  Grid erosion section  "})
    assert r.status_code == 201 and r.json()["text"] == "Grid erosion section"
    assert client.post(f"/api/papers/{pid}/notes", json={"text": "   "}).status_code == 400
    assert client.post("/api/papers/nope/notes", json={"text": "x"}).status_code == 404
    d = client.get(f"/api/papers/{pid}").json()
    assert d["notes"] == 1 and d["note_items"][0]["created_at"].endswith("+00:00")
    c = client.post("/api/collections", json={"name": "Electric"}).json()
    assert client.post("/api/collections", json={"name": "Electric"}).status_code == 409
    client.put(f"/api/collections/{c['id']}/papers/{pid}")
    client.put(f"/api/collections/{c['id']}/papers/{pid}")  # idempotent
    assert client.get("/api/collections").json()["items"][0]["paper_ids"] == [pid]
    assert [p["id"] for p in client.get(f"/api/papers?collection={c['id']}").json()["items"]] == [pid]
    client.delete(f"/api/collections/{c['id']}/papers/{pid}")
    assert client.get(f"/api/papers?collection={c['id']}").json()["items"] == []
    assert client.delete(f"/api/notes/{d['note_items'][0]['id']}").status_code == 204


def test_graph_edges_point_at_nodes(client):
    g = client.get("/api/graph").json()
    ids = {n["id"] for n in g["nodes"]}
    assert all(e["source"] in ids and e["target"] in ids for e in g["edges"])
    assert {"system", "category", "source", "paper", "manufacturer"} <= {n["kind"] for n in g["nodes"]}
    assert any(e["rel"] == "studies" and e["target"] == "sys:rs-25" for e in g["edges"])


def test_trends(client):
    t = client.get("/api/trends").json()
    assert dict(map(tuple, t["papers"]))[1954] == 1
    assert t["undated_sources"] > 0
