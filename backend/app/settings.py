import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = ROOT / "frontend" / "dist"
PUBLIC_KEY_PATH = Path(__file__).resolve().parents[1] / "public-key.pem"


def sqlalchemy_url(url: str) -> str:
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


VEHICLE_SOURCE = os.getenv("VEHICLE_SOURCE", "sim")
COMMANDS_ENABLED = os.getenv("COMMANDS_ENABLED", "false").lower() == "true"
DATABASE_URL = sqlalchemy_url(os.getenv("DATABASE_URL", f"sqlite:///{ROOT / 'nightgrid.db'}"))
REDIS_URL = os.getenv("REDIS_URL", "")
SESSION_SECRET = os.getenv("SESSION_SECRET", "dev-session-secret-change-me")
SIM_SCENARIO = os.getenv("SIM_SCENARIO", "highway")
PUBLIC_ORIGIN = os.getenv("PUBLIC_ORIGIN", "").rstrip("/")
TESLA_CLIENT_ID = os.getenv("TESLA_CLIENT_ID", "")
TESLA_CLIENT_SECRET = os.getenv("TESLA_CLIENT_SECRET", "")
TESLA_VIN = os.getenv("TESLA_VIN", "").strip().upper()
TESLA_PRIVATE_KEY = os.getenv("TESLA_PRIVATE_KEY", "")
TOKEN_ENCRYPTION_KEY = os.getenv("TOKEN_ENCRYPTION_KEY", "")
TESLA_ACCOUNT_ID = os.getenv("TESLA_ACCOUNT_ID", "")
TESLA_AUDIENCE = os.getenv("TESLA_AUDIENCE", "https://fleet-api.prd.eu.vn.cloud.tesla.com")
TESLA_AUTH = "https://fleet-auth.prd.vn.cloud.tesla.com/oauth2/v3/token"
TESLA_AUTHORIZE = "https://auth.tesla.com/oauth2/v3/authorize"
TESLA_SCOPES = "openid offline_access vehicle_device_data vehicle_location vehicle_cmds vehicle_charging_cmds"
MILES_TO_KM = 1.609344
VEHICLE_DATA_ENDPOINTS = "location_data;charge_state;climate_state;drive_state;gui_settings;vehicle_config;vehicle_state"
