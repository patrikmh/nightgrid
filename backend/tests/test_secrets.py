import os

os.environ.setdefault("VEHICLE_SOURCE", "sim")
os.environ.setdefault("DATABASE_URL", "sqlite:///./test-nightgrid.db")

from backend.app.main import poll_error_text
from backend.app.store import init_db, load_secret, save_secret


def test_secret_roundtrip_stays_on_the_server():
    init_db()
    save_secret("refresh_token", "encrypted-placeholder")
    assert load_secret("refresh_token") == "encrypted-placeholder"
    assert load_secret("missing_secret") is None


def test_poll_error_hides_transport_details():
    assert poll_error_text(RuntimeError("Tesla-inloggning saknas")) == "Tesla-inloggning saknas"
    assert poll_error_text(ConnectionError("https://example.invalid/secret")) == "ConnectionError"
