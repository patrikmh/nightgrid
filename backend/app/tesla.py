"""Tesla Fleet API client. Tokens stay on the server."""

from __future__ import annotations

import asyncio
import base64
import json
import secrets
import time
from datetime import datetime, timezone

import httpx
import segno
from cryptography.fernet import Fernet, InvalidToken

from .mapping import map_vehicle_data
from .settings import (
    PUBLIC_ORIGIN,
    TESLA_ACCOUNT_ID,
    TESLA_AUDIENCE,
    TESLA_AUTH,
    TESLA_AUTHORIZE,
    TESLA_CLIENT_ID,
    TESLA_CLIENT_SECRET,
    TESLA_SCOPES,
    TESLA_VIN,
    TOKEN_ENCRYPTION_KEY,
    VEHICLE_DATA_ENDPOINTS,
)
from .store import load_secret, save_secret

refresh_lock = asyncio.Lock()
partner_token: dict | None = None
latest: dict | None = None
resolved_vin = ""
fleet_base = TESLA_AUDIENCE
region_checked = False
dashboard_seen = 0.0
wake_attempts: list[float] = []
pairs: dict[str, dict] = {}
oauth_states: dict[str, dict] = {}


def configured() -> bool:
    return bool(TESLA_CLIENT_ID and TESLA_CLIENT_SECRET and TESLA_VIN and TOKEN_ENCRYPTION_KEY and PUBLIC_ORIGIN)


def tokens_present() -> bool:
    return bool(load_secret("refresh_token"))


def registration_ready() -> bool:
    return bool(TESLA_CLIENT_ID and TESLA_CLIENT_SECRET and PUBLIC_ORIGIN)


def _fernet() -> Fernet:
    return Fernet(TOKEN_ENCRYPTION_KEY.encode())


def _encrypt(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def _decrypt(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise RuntimeError("token kunde inte läsas") from exc


def mark_dashboard() -> None:
    global dashboard_seen
    dashboard_seen = time.time()


def dashboard_open() -> bool:
    return time.time() - dashboard_seen < 30


def _month() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


def _usage() -> dict:
    month = _month()
    if load_secret("usage_month") != month:
        save_secret("usage_month", month)
        save_secret("usage_polls", "0")
        save_secret("usage_wakes", "0")
    return {
        "polls": int(load_secret("usage_polls") or "0"),
        "wakes": int(load_secret("usage_wakes") or "0"),
    }


def month_cost() -> float:
    usage = _usage()
    return round(usage["polls"] / 500 + usage["wakes"] / 50, 2)


def _count(kind: str) -> None:
    usage = _usage()
    key = "usage_polls" if kind == "poll" else "usage_wakes"
    current = usage["polls"] if kind == "poll" else usage["wakes"]
    save_secret(key, str(current + 1))


def token_payload(token: str) -> dict:
    parts = token.split(".")
    if len(parts) < 2:
        return {}
    payload = parts[1] + "=" * (-len(parts[1]) % 4)
    try:
        data = json.loads(base64.urlsafe_b64decode(payload.encode()))
    except (ValueError, json.JSONDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def token_subject(token: str) -> str:
    subject = token_payload(token).get("sub")
    if not subject:
        raise RuntimeError("konto-id saknas")
    return str(subject)


def granted_scopes(token: str) -> list[str]:
    raw = token_payload(token).get("scp")
    if isinstance(raw, str):
        items = raw.split()
    elif isinstance(raw, list):
        items = [str(item) for item in raw]
    else:
        items = []
    return [item for item in items if item.replace("_", "").isalnum() and len(item) <= 40]


def token_note(token: str) -> str:
    payload = token_payload(token)
    scopes = granted_scopes(token)
    account = "ja" if payload.get("sub") else "nej"
    vehicle = "ja" if "vehicle_device_data" in scopes else "nej"
    return f"konto={account}, fordonsdata={vehicle}"


def allowed_account(subject: str) -> bool:
    pinned = TESLA_ACCOUNT_ID or load_secret("account_id")
    if not pinned:
        save_secret("account_id", subject)
        return True
    return secrets.compare_digest(pinned, subject)


def authorize_url(pair_code: str) -> str:
    item = pairs.get(pair_code)
    if not item or item["expires"] < time.time():
        raise RuntimeError("koden har gått ut")
    state = secrets.token_urlsafe(24)
    oauth_states[state] = {"pair": pair_code, "expires": time.time() + 600}
    query = httpx.QueryParams({
        "response_type": "code",
        "client_id": TESLA_CLIENT_ID,
        "redirect_uri": f"{PUBLIC_ORIGIN}/auth/callback",
        "scope": TESLA_SCOPES,
        "state": state,
        "prompt_missing_scopes": "true",
        "require_requested_scopes": "true",
    })
    return f"{TESLA_AUTHORIZE}?{query}"


def start_pair() -> dict:
    code = f"{secrets.randbelow(1000000):06d}"
    pair_url = f"{PUBLIC_ORIGIN}/pair?code={code}"
    pairs[code] = {"expires": time.time() + 120, "approved": False}
    return {
        "code": code,
        "expiresIn": 120,
        "pairUrl": pair_url,
        "qr": segno.make(pair_url).svg_data_uri(scale=4),
        "mode": "tesla",
    }


def pair_status(code: str) -> dict:
    item = pairs.get(code)
    if not item or item["expires"] < time.time():
        return {"ok": False, "approved": False, "reason": "koden har gått ut"}
    return {"ok": True, "approved": bool(item["approved"])}


async def exchange_code(code: str, state: str) -> str:
    pending = oauth_states.pop(state, None)
    if not pending or pending["expires"] < time.time():
        raise RuntimeError("state ogiltig")
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(TESLA_AUTH, data={
            "grant_type": "authorization_code",
            "client_id": TESLA_CLIENT_ID,
            "client_secret": TESLA_CLIENT_SECRET,
            "code": code,
            "audience": TESLA_AUDIENCE,
            "redirect_uri": f"{PUBLIC_ORIGIN}/auth/callback",
            "scope": TESLA_SCOPES,
        })
    if response.status_code >= 400:
        raise RuntimeError("kodbyte misslyckades")
    body = response.json()
    subject = token_subject(body["access_token"])
    if not allowed_account(subject):
        raise RuntimeError("fel Tesla-konto")
    save_tokens(body)
    pair = pairs.get(pending["pair"])
    if pair and pair["expires"] >= time.time():
        pair["approved"] = True
    return pending["pair"]


def save_tokens(body: dict) -> None:
    save_secret("access_token", _encrypt(body["access_token"]))
    if body.get("refresh_token"):
        save_secret("refresh_token", _encrypt(body["refresh_token"]))
    expires = int(body.get("expires_in") or 3600)
    save_secret("expires_at", str(int(time.time()) + expires))


async def access_token() -> str:
    expires_at = int(load_secret("expires_at") or "0")
    stored = load_secret("access_token")
    if stored and expires_at - 60 > time.time():
        return _decrypt(stored)
    async with refresh_lock:
        expires_at = int(load_secret("expires_at") or "0")
        stored = load_secret("access_token")
        if stored and expires_at - 60 > time.time():
            return _decrypt(stored)
        refresh = load_secret("refresh_token")
        if not refresh:
            raise RuntimeError("Tesla-inloggning saknas")
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(TESLA_AUTH, data={
                "grant_type": "refresh_token",
                "client_id": TESLA_CLIENT_ID,
                "refresh_token": _decrypt(refresh),
                "scope": TESLA_SCOPES,
            })
        if response.status_code >= 400:
            raise RuntimeError("förnyelse misslyckades")
        body = response.json()
        save_tokens(body)
        return body["access_token"]


async def partner_access() -> str:
    global partner_token
    if partner_token and partner_token["expires"] - 60 > time.time():
        return partner_token["token"]
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(TESLA_AUTH, data={
            "grant_type": "client_credentials",
            "client_id": TESLA_CLIENT_ID,
            "client_secret": TESLA_CLIENT_SECRET,
            "audience": TESLA_AUDIENCE,
            "scope": TESLA_SCOPES,
        })
    response.raise_for_status()
    body = response.json()
    partner_token = {"token": body["access_token"], "expires": time.time() + int(body.get("expires_in") or 3600)}
    return partner_token["token"]


async def register_domain() -> str:
    if not registration_ready():
        return "saknar nycklar"
    domain = PUBLIC_ORIGIN.removeprefix("https://").removeprefix("http://").lower()
    token = await partner_access()
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            f"{TESLA_AUDIENCE}/api/1/partner_accounts",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json={"domain": domain},
        )
    if response.status_code >= 400:
        return f"registrering misslyckades ({response.status_code})"
    return "registrerad"


def fleet_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }


def fleet_error(response: httpx.Response) -> str:
    code = ""
    try:
        body = response.json()
    except ValueError:
        body = None
    raw = body.get("error") if isinstance(body, dict) else None
    if isinstance(raw, str) and raw.replace("_", "").isalnum() and len(raw) <= 40:
        code = raw
    return f"{response.status_code} {code}".strip()


async def _get(path: str, params: dict | None = None) -> httpx.Response:
    token = await access_token()
    async with httpx.AsyncClient(timeout=20) as client:
        return await client.get(
            f"{fleet_base}{path}",
            headers=fleet_headers(token),
            params=params,
        )


def allowed_fleet_base(url: str) -> str:
    cleaned = url.strip().rstrip("/")
    if not cleaned.startswith("https://"):
        return ""
    host = cleaned.removeprefix("https://").split("/", 1)[0].lower()
    if host.startswith("fleet-api.") and (host.endswith(".tesla.com") or host.endswith(".tesla.cn")) and "/" not in host:
        return f"https://{host}"
    return ""


def safe_code(value: object) -> str:
    if not isinstance(value, str):
        return ""
    text = value.strip()
    if 0 < len(text) <= 48 and all(ch.isalnum() or ch in {"_", " ", "-"} for ch in text):
        return text
    return ""


def list_rows(body: object) -> tuple[list, str]:
    if not isinstance(body, dict):
        return [], "svar"
    raw = body.get("response")
    if isinstance(raw, list):
        return [row for row in raw if isinstance(row, dict)], "lista"
    if isinstance(raw, dict):
        nested = raw.get("vehicles")
        if isinstance(nested, list):
            return [row for row in nested if isinstance(row, dict)], "objekt"
        if raw.get("vin") or raw.get("id") or raw.get("id_s"):
            return [raw], "objekt"
        return [], "objekt"
    code = safe_code(body.get("error"))
    if raw is None and code:
        return [], code
    if raw is None:
        return [], "null"
    return [], "okänt"


def choose_vehicle(rows: list, wanted: str) -> dict | None:
    matched = match_vehicle(rows, wanted)
    if matched:
        return matched
    found = [row for row in rows if isinstance(row, dict) and looks_like_vin(str(row.get("vin") or "").upper())]
    if len(found) == 1:
        return found[0]
    return None


async def align_region() -> None:
    global fleet_base, region_checked
    if region_checked:
        return
    region_checked = True
    response = await _get("/api/1/users/region")
    if response.status_code >= 400:
        return
    try:
        body = response.json()
    except ValueError:
        return
    info = body.get("response") if isinstance(body, dict) else None
    if not isinstance(info, dict):
        return
    base = allowed_fleet_base(str(info.get("fleet_api_base_url") or ""))
    if base:
        fleet_base = base


async def account_vehicles() -> tuple[list, str]:
    listed = await _get("/api/1/vehicles")
    if listed.status_code >= 400:
        raise RuntimeError(f"bilen kunde inte läsas ({fleet_error(listed)})")
    try:
        body = listed.json()
    except ValueError as exc:
        raise RuntimeError("bilen kunde inte läsas (lista)") from exc
    rows, kind = list_rows(body)
    if rows:
        return rows, kind
    products = await _get("/api/1/products")
    if products.status_code >= 400:
        return rows, kind
    try:
        product_body = products.json()
    except ValueError:
        return rows, kind
    product_rows, product_kind = list_rows(product_body)
    vehicles = [row for row in product_rows if looks_like_vin(str(row.get("vin") or "").upper())]
    if vehicles:
        return vehicles, f"produkter-{product_kind}"
    return rows, kind


def looks_like_vin(value: str) -> bool:
    return len(value) == 17 and value.isalnum()


def vehicle_tag() -> str:
    return resolved_vin or TESLA_VIN


def match_vehicle(rows: list, wanted: str) -> dict | None:
    target = wanted.strip().upper()
    for row in rows:
        if not isinstance(row, dict):
            continue
        ids = {
            str(row.get("vin") or "").upper(),
            str(row.get("id_s") or ""),
            str(row.get("id") or ""),
        }
        if target in ids or wanted.strip() in ids:
            return row
    return None


async def read_vehicle() -> httpx.Response:
    global resolved_vin
    await align_region()
    response = await _get(f"/api/1/vehicles/{vehicle_tag()}")
    if response.status_code != 404:
        return response
    rows, list_kind = await account_vehicles()
    match = choose_vehicle(rows, TESLA_VIN)
    kind = "vin" if looks_like_vin(TESLA_VIN) else "inte-vin"
    if match is None:
        note = token_note(await access_token())
        raise RuntimeError(
            f"bilen kunde inte läsas (404 not_found, bilar={len(rows)}, lista={list_kind}, {note}, {kind})"
        )
    vin = str(match.get("vin") or "").upper()
    if not looks_like_vin(vin):
        raise RuntimeError(f"bilen kunde inte läsas (404 not_found, bilar={len(rows)}, {kind})")
    if vin == vehicle_tag():
        raise RuntimeError(f"bilen kunde inte läsas (404 not_found, listan har bilen, {kind})")
    resolved_vin = vin
    return await _get(f"/api/1/vehicles/{resolved_vin}")


def poll_notice(reason: str) -> str:
    if "fordonsdata=nej" in reason:
        return "Inloggningen saknar behörighet att läsa bilen."
    if "konto=nej" in reason:
        return "Tesla-inloggningen saknar ett användarkonto."
    if "bilar=0" in reason:
        return "Tesla ser ingen bil på det inloggade kontot."
    if reason:
        return "Bilen kunde inte läsas."
    return ""


def waiting_state() -> dict:
    return {
        "v": 1,
        "seq": 0,
        "serverTime": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": "poll",
        "connectivity": "offline",
        "mode": "drive",
        "scenario": "tesla",
        "fields": {},
    }


async def poll_once() -> dict:
    global latest
    if month_cost() >= 9:
        return latest or waiting_state()
    vehicle = await read_vehicle()
    if vehicle.status_code >= 400:
        raise RuntimeError(f"bilen kunde inte läsas ({fleet_error(vehicle)})")
    info = vehicle.json().get("response") or {}
    vin = str(info.get("vin") or "").upper()
    if vin != vehicle_tag():
        raise RuntimeError("fel bil")
    state = info.get("state") or "offline"
    connectivity = state if state in {"online", "asleep", "offline"} else "offline"
    if connectivity != "online":
        latest = await _cached_state(connectivity)
        return latest
    if month_cost() >= 9:
        return latest or waiting_state()
    data_response = await _get(
        f"/api/1/vehicles/{vehicle_tag()}/vehicle_data",
        {"endpoints": VEHICLE_DATA_ENDPOINTS},
    )
    _count("poll")
    if data_response.status_code >= 400:
        latest = _state_from_cache("offline" if data_response.status_code == 408 else connectivity)
        return latest
    mapped = map_vehicle_data(data_response.json().get("response") or {}, "online")
    latest = {
        "v": 1,
        "seq": int(time.time()),
        "serverTime": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": "poll",
        "connectivity": "online",
        "mode": mapped["mode"],
        "scenario": "tesla",
        "fields": mapped["fields"],
    }
    return latest


async def _cached_state(connectivity: str) -> dict:
    cached = await _get(f"/api/1/vehicles/{vehicle_tag()}/vehicle_data_cached")
    if cached.status_code >= 400:
        return _state_from_cache(connectivity)
    mapped = map_vehicle_data(cached.json().get("response") or {}, connectivity)
    fields = dict((latest or {}).get("fields") or {})
    fields.update({key: value for key, value in mapped["fields"].items() if value.get("value") is not None})
    return {
        "v": 1,
        "seq": int(time.time()),
        "serverTime": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": "poll",
        "connectivity": connectivity,
        "mode": "drive",
        "scenario": "tesla",
        "fields": fields,
    }


def _state_from_cache(connectivity: str) -> dict:
    return {
        "v": 1,
        "seq": int(time.time()),
        "serverTime": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "source": "poll",
        "connectivity": connectivity,
        "mode": "drive",
        "scenario": "tesla",
        "fields": (latest or {}).get("fields") or {},
    }


def poll_interval(state: dict | None) -> float:
    if state and state.get("mode") == "park" and state.get("connectivity") == "online":
        return 60
    return 10


async def wake_car() -> dict:
    now = time.time()
    wake_attempts[:] = [stamp for stamp in wake_attempts if now - stamp < 3600]
    if len(wake_attempts) >= 3:
        return {"result": "failed", "reason": "högst 3 väckningar per timme"}
    token = await access_token()
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.post(
            f"{fleet_base}/api/1/vehicles/{vehicle_tag()}/wake_up",
            headers=fleet_headers(token),
        )
    wake_attempts.append(now)
    _count("wake")
    if response.status_code >= 400:
        return {"result": "failed", "reason": "väckning misslyckades"}
    return {"result": "accepted"}
