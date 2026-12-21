import os
import uuid

os.environ["VEHICLE_SOURCE"] = "sim"
os.environ["DATABASE_URL"] = "sqlite:///./test-nightgrid.db"

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.store import init_db

init_db()
client = TestClient(app)


def session_headers():
    client.cookies.clear()
    res = client.post("/api/session")
    assert res.status_code == 200
    csrf = client.cookies.get("ng_csrf")
    return {"X-CSRF-Token": csrf, "Origin": "http://testserver"}


def test_stale_csrf_cookie_is_replaced():
    client.cookies.clear()
    client.post("/api/session")
    session = client.cookies.get("ng_session")
    client.cookies.clear()
    client.cookies.set("ng_session", session, domain="testserver.local", path="/")
    client.cookies.set("ng_csrf", "stale-token", domain="testserver.local", path="/")
    res = client.get("/")
    assert res.status_code == 200
    csrf = client.cookies.get("ng_csrf")
    assert csrf != "stale-token"
    assert len(csrf or "") == 64
    client.cookies.clear()


def test_healthz_has_no_vehicle_data():
    res = client.get("/healthz")
    assert res.status_code == 200
    assert "speed" not in res.text


def test_public_key_is_served_as_pem():
    res = client.get("/.well-known/appspecific/com.tesla.3p.public-key.pem")
    assert res.status_code == 200
    assert "BEGIN PUBLIC KEY" in res.text
    assert "PRIVATE" not in res.text


def test_forbidden_command_is_denied():
    headers = session_headers()
    res = client.post("/api/commands", json={"name": "set_pin_to_drive", "params": {}, "requestId": f"forbid-{uuid.uuid4()}"}, headers=headers)
    assert res.status_code == 403


def test_duplicate_request_id_runs_once():
    headers = session_headers()
    body = {"name": "media_next_track", "params": {}, "requestId": f"dup-{uuid.uuid4()}"}
    first = client.post("/api/commands", json=body, headers=headers)
    second = client.post("/api/commands", json=body, headers=headers)
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["duplicate"] is True


def test_widget_import_rejects_unknown_field():
    headers = session_headers()
    res = client.post(
        "/api/widgets",
        json={"schemaVersion": 1, "id": "bad", "name": "Bad", "blocks": [{"id": "b1", "type": "value", "field": "nope"}]},
        headers=headers,
    )
    assert res.status_code == 400


def test_class_b_requires_park():
    headers = session_headers()
    client.post("/api/sim/scenario", json={"scenario": "highway"}, headers=headers)
    client.get("/api/state")
    res = client.post("/api/commands", json={"name": "door_lock", "params": {}, "requestId": f"lock-{uuid.uuid4()}", "confirm": True}, headers=headers)
    assert res.status_code == 403
