import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = ROOT / "frontend" / "dist"

VEHICLE_SOURCE = os.getenv("VEHICLE_SOURCE", "sim")
COMMANDS_ENABLED = os.getenv("COMMANDS_ENABLED", "false").lower() == "true"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{ROOT / 'nightgrid.db'}")
SESSION_SECRET = os.getenv("SESSION_SECRET", "dev-session-secret-change-me")
SIM_SCENARIO = os.getenv("SIM_SCENARIO", "highway")
PUBLIC_ORIGIN = os.getenv("PUBLIC_ORIGIN", "")
