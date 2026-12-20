from tests.conftest import event


def test_create_and_validate(client, auth):
    r = client.post("/events/", headers=auth, json=event(title="  Lec  "))
    assert r.status_code == 201
    assert r.json()["title"] == "Lec"

    bad = [
        event(title=""),
        event(category="party"),
        event(repeat="yearly"),
        event(start="next tuesday"),
        event(end="2027-01-04T09:00:00Z"),  # before start
        event(repeat_until="25/01/2027"),
    ]
    for body in bad:
        assert client.post("/events/", headers=auth, json=body).status_code == 422, body


def test_update_rules(client, auth):
    ev = client.post("/events/", headers=auth, json=event(recurring_id="s1", repeat="weekly")).json()

    r = client.put(f"/events/{ev['id']}", headers=auth, json={"recurring_id": None, "repeat": "none"})
    assert r.status_code == 200 and r.json()["recurring_id"] is None

    assert client.put(f"/events/{ev['id']}", headers=auth, json={"title": None}).status_code == 422
    # Moving only the end before the (stored) start is rejected, and nothing is saved
    assert client.put(f"/events/{ev['id']}", headers=auth, json={"end": "2027-01-04T09:00:00Z"}).status_code == 422
    assert client.get("/events/", headers=auth).json()[0]["end"] == ev["end"]


def test_bulk_create_is_all_or_nothing(client, auth):
    good = [event(start=f"2027-01-{d:02d}T10:00:00Z", end=f"2027-01-{d:02d}T11:00:00Z", recurring_id="s") for d in range(4, 8)]
    r = client.post("/events/bulk", headers=auth, json=good)
    assert r.status_code == 201 and len(r.json()) == 4

    r = client.post("/events/bulk", headers=auth, json=good + [event(title="")])
    assert r.status_code == 422
    assert len(client.get("/events/", headers=auth).json()) == 4


def test_bulk_update_is_all_or_nothing(client, auth):
    created = client.post("/events/bulk", headers=auth, json=[event(), event()]).json()
    ids = [e["id"] for e in created]

    # One invalid change: nothing is saved
    r = client.put("/events/bulk", headers=auth, json=[
        {"id": ids[0], "title": "Changed"},
        {"id": ids[1], "end": "2027-01-04T09:00:00Z"},
    ])
    assert r.status_code == 422
    assert {e["title"] for e in client.get("/events/", headers=auth).json()} == {"Lecture"}

    r = client.put("/events/bulk", headers=auth, json=[{"id": i, "title": "Changed"} for i in ids])
    assert r.status_code == 200
    assert {e["title"] for e in client.get("/events/", headers=auth).json()} == {"Changed"}

    assert client.put("/events/bulk", headers=auth, json=[{"id": 99999, "title": "x"}]).status_code == 404


def test_replace_series(client, auth):
    client.post("/events/bulk", headers=auth, json=[event(recurring_id="old"), event(recurring_id="old"), event(title="Other")])

    # Invalid replacement leaves the old series in place
    r = client.put("/events/series/old", headers=auth, json=[event(recurring_id="new", title="")])
    assert r.status_code == 422
    assert sum(e["recurring_id"] == "old" for e in client.get("/events/", headers=auth).json()) == 2

    r = client.put("/events/series/old", headers=auth, json=[event(recurring_id="new")] * 3)
    assert r.status_code == 200
    rids = [e["recurring_id"] for e in client.get("/events/", headers=auth).json()]
    assert rids.count("old") == 0 and rids.count("new") == 3 and rids.count(None) == 1


def test_users_cannot_touch_each_others_events(client, auth):
    ev = client.post("/events/", headers=auth, json=event()).json()
    client.post("/auth/register", json={"username": "eve", "email": "eve@example.com", "password": "password123"})
    token = client.post("/auth/login", json={"email": "eve@example.com", "password": "password123"}).json()["access_token"]
    eve = {"Authorization": f"Bearer {token}"}

    assert client.get("/events/", headers=eve).json() == []
    assert client.put(f"/events/{ev['id']}", headers=eve, json={"title": "x"}).status_code == 404
    assert client.put("/events/bulk", headers=eve, json=[{"id": ev["id"], "title": "x"}]).status_code == 404
    assert client.delete(f"/events/{ev['id']}", headers=eve).status_code == 404
