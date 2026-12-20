import httpx
import pytest


def test_parse_requires_key(client, auth):
    r = client.post("/ai/parse-event", headers=auth, json={"text": "gym at 6"})
    assert r.status_code == 500


@pytest.mark.parametrize("exc, status", [
    (httpx.ReadTimeout("slow"), 504),
    (httpx.ConnectError("down"), 502),
])
def test_network_errors_are_reported(client, auth, monkeypatch, exc, status):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")

    async def fail(*args, **kwargs):
        raise exc

    monkeypatch.setattr(httpx.AsyncClient, "post", fail)
    r = client.post("/ai/parse-event", headers=auth, json={"text": "gym at 6"})
    assert r.status_code == status


def test_key_goes_in_header_and_local_date_is_used(client, auth, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    seen = {}

    async def fake_post(self, url, headers=None, json=None, timeout=None):
        seen.update(url=url, headers=headers, prompt=json["contents"][0]["parts"][0]["text"])
        body = {"candidates": [{"content": {"parts": [{"text": '```json\n{"title": "Gym"}\n```'}]}}]}
        return httpx.Response(200, json=body)

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    r = client.post("/ai/parse-event", headers=auth,
                    json={"text": 'gym "at" 6', "today": "2027-03-01", "weekday": "Monday", "time": "23:30"})
    assert r.status_code == 200 and r.json() == {"title": "Gym"}
    assert "test-key" not in seen["url"] and seen["headers"]["x-goog-api-key"] == "test-key"
    assert "Monday, 2027-03-01" in seen["prompt"] and "23:30" in seen["prompt"]
    assert '"gym \\"at\\" 6"' in seen["prompt"]
