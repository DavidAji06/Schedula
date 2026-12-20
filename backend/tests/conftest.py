import os
import sys
import tempfile
from pathlib import Path

import pytest

# Point the app at a throwaway SQLite database before it is imported.
_db_dir = tempfile.mkdtemp(prefix="schedula-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_db_dir) / 'test.db'}"
os.environ["SECRET_KEY"] = "test-secret"
# Set (even to empty) so load_dotenv() never fills them from a developer's real backend/.env.
os.environ["GEMINI_API_KEY"] = ""
os.environ["ALGORITHM"] = "HS256"
os.environ["ACCESS_TOKEN_EXPIRE_MINUTES"] = "480"
os.environ["RUN_MIGRATIONS"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.database import engine  # noqa: E402


@pytest.fixture()
def client():
    with engine.begin() as conn:  # start every test from an empty database
        for table in ("tasks", "events", "users", "alembic_version"):
            conn.exec_driver_sql(f'DROP TABLE IF EXISTS "{table}"')
    with TestClient(app) as c:  # runs startup, which applies the migrations
        yield c


_counter = iter(range(1_000_000))


@pytest.fixture()
def auth(client):
    """Registers a fresh user and returns their Authorization header."""
    n = next(_counter)
    email = f"user{n}@example.com"
    r = client.post("/auth/register", json={"username": f"user{n}", "email": email, "password": "password123"})
    assert r.status_code == 201, r.text
    token = client.post("/auth/login", json={"email": email, "password": "password123"}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def event(**overrides):
    body = {"title": "Lecture", "category": "lecture", "start": "2027-01-04T10:00:00.000Z", "end": "2027-01-04T11:00:00.000Z"}
    return {**body, **overrides}
