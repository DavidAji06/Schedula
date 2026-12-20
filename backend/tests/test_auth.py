def test_register_login_me(client):
    r = client.post("/auth/register", json={"username": "  amy  ", "email": "Amy@Example.COM", "password": "password123"})
    assert r.status_code == 201
    assert r.json()["username"] == "amy"
    assert r.json()["email"] == "amy@example.com"

    # Any capitalisation of the email logs in
    r = client.post("/auth/login", json={"email": "AMY@example.com", "password": "password123"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).json()["username"] == "amy"


def test_duplicate_email_any_case(client):
    client.post("/auth/register", json={"username": "a", "email": "a@example.com", "password": "password123"})
    r = client.post("/auth/register", json={"username": "b", "email": "A@EXAMPLE.com", "password": "password123"})
    assert r.status_code == 400
    assert r.json()["detail"] == "Email already registered"


def test_login_matches_mixed_case_email_stored_before_normalisation(client):
    from app.auth import hash_password
    from app.database import SessionLocal
    from app.models.user import User

    with SessionLocal() as db:
        db.add(User(username="old", email="Old.User@Example.com", hashed_password=hash_password("password123")))
        db.commit()
    assert client.post("/auth/login", json={"email": "old.user@example.com", "password": "password123"}).status_code == 200


def test_register_validation(client):
    def fields(body):
        r = client.post("/auth/register", json=body)
        assert r.status_code == 422
        return {e["loc"][-1] for e in r.json()["detail"]}

    assert fields({"username": "   ", "email": "x@example.com", "password": "password123"}) == {"username"}
    assert fields({"username": "x", "email": "not-an-email", "password": "password123"}) == {"email"}
    assert fields({"username": "x", "email": "x@example.com", "password": "short"}) == {"password"}
    assert fields({"username": "x", "email": "x@example.com", "password": "a" * 73}) == {"password"}


def test_wrong_password_and_bad_token(client, auth):
    assert client.post("/auth/login", json={"email": "nobody@example.com", "password": "password123"}).status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer junk"}).status_code == 401
    assert client.get("/events/").status_code == 401
