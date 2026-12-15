def test_notebook_crud_and_links(client):
    r = client.post("/api/notebook", json={"title": " RS-25 nozzle notes ", "body": "# Heading\n- point", "tags": ["Nozzle", "nozzle", " "],
                                         "systems": ["rs-25"], "papers": ["ntrs-20020046693"],
                                         "attachment": {"kind": "scenario", "ref": "eyJyIjoiaXNwIn0", "label": "Isp check"}})
    assert r.status_code == 201
    e = r.json()
    assert e["title"] == "RS-25 nozzle notes" and e["tags"] == ["nozzle"] and e["attachment"]["kind"] == "scenario"
    eid = e["id"]
    assert client.get("/api/notebook?q=nozzle").json()["items"][0]["id"] == eid
    assert client.get("/api/notebook?tag=other").json()["items"] == []
    # links must point at real records and papers
    assert client.post("/api/notebook", json={"title": "x", "systems": ["not-a-record"]}).status_code == 400
    assert client.post("/api/notebook", json={"title": "x", "papers": ["ntrs-0"]}).status_code == 400
    assert client.post("/api/notebook", json={"title": "x", "attachment": {"kind": "scenario", "ref": "<script>"}}).status_code == 400
    assert client.post("/api/notebook", json={"title": "x", "attachment": {"kind": "photo", "ref": "abc"}}).status_code == 422
    assert client.post("/api/notebook", json={"title": "   "}).status_code == 400
    u = client.put(f"/api/notebook/{eid}", json={"title": "Edited", "body": "b", "tags": [], "systems": [], "papers": []}).json()
    assert u["title"] == "Edited" and u["attachment"] is None and u["systems"] == []
    assert client.put("/api/notebook/99999", json={"title": "x"}).status_code == 404
    assert client.delete(f"/api/notebook/{eid}").status_code == 204
    assert client.get(f"/api/notebook/{eid}").status_code == 404


def test_pdf_reports(client):
    r = client.get("/api/reports/system/rs-25.pdf")
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf" and r.content.startswith(b"%PDF")
    assert client.get("/api/reports/system/nope.pdf").status_code == 404
    slugs = [s["slug"] for s in client.get("/api/systems").json()["items"][:5]]
    r = client.get("/api/reports/compare.pdf?" + "&".join(f"slugs={s}" for s in slugs))
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    assert client.get("/api/reports/compare.pdf?slugs=rs-25").status_code == 400
    eid = client.post("/api/notebook", json={"title": "Δv budget — LEO", "body": "## Steps\n- **3.9 km/s**\n\nplain"}).json()["id"]
    r = client.get(f"/api/reports/notebook/{eid}.pdf")
    assert r.status_code == 200 and r.content.startswith(b"%PDF")


def test_every_system_pdf_renders(client):
    for s in client.get("/api/systems?page_size=200").json()["items"]:
        assert client.get(f"/api/reports/system/{s['slug']}.pdf").status_code == 200, s["slug"]
