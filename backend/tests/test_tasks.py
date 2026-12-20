def test_task_crud_and_validation(client, auth):
    r = client.post("/tasks/", headers=auth, json={"title": "Essay", "priority": "high", "due": "2027-01-10"})
    assert r.status_code == 201
    task = r.json()

    assert client.post("/tasks/", headers=auth, json={"title": "x", "due": ""}).json()["due"] is None
    assert client.post("/tasks/", headers=auth, json={"title": " "}).status_code == 422
    assert client.post("/tasks/", headers=auth, json={"title": "x", "priority": "urgent"}).status_code == 422
    assert client.post("/tasks/", headers=auth, json={"title": "x", "due": "tomorrow"}).status_code == 422

    r = client.put(f"/tasks/{task['id']}", headers=auth, json={"due": None, "done": True})
    assert r.status_code == 200 and r.json()["due"] is None and r.json()["done"] is True
    assert client.put(f"/tasks/{task['id']}", headers=auth, json={"title": None}).status_code == 422

    assert client.delete(f"/tasks/{task['id']}", headers=auth).status_code == 204
    assert client.delete(f"/tasks/{task['id']}", headers=auth).status_code == 404
