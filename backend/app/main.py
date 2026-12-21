from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import secrets
import time
from collections import deque

from fastapi import FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .catalog import catalog_payload
from .settings import COMMANDS_ENABLED, FRONTEND_DIST, PUBLIC_KEY_PATH, SESSION_SECRET, SIM_SCENARIO, VEHICLE_SOURCE
from .simulator import SCENARIOS, Simulator
from .store import delete_doc, get_doc, init_db, list_docs, prior_result, remember_request, save_doc
from .tesla import (
    authorize_url,
    configured,
    dashboard_open,
    exchange_code,
    mark_dashboard,
    month_cost,
    pair_status,
    poll_interval,
    poll_notice,
    poll_once,
    register_domain,
    registration_ready,
    start_pair,
    tokens_present,
    waiting_state,
    wake_car,
)
from .validate import command_or_none, validate_params, validate_widget

app = FastAPI(title="NIGHTGRID", docs_url=None, redoc_url=None)
sim = Simulator(SIM_SCENARIO)
clients: set[WebSocket] = set()
command_times: deque[float] = deque()
sessions: dict[str, float] = {}
csrf_tokens: dict[str, str] = {}
pin_failures = 0
pin_locked_until = 0.0
latest_state: dict | None = None
last_poll_error = ""

DEFAULT_LAYOUTS = {
    "drive": {
        "id": "drive",
        "mode": "drive",
        "views": ["KÖR", "MEDIA", "KLIMAT"],
        "widgets": [
            {"id": "w_speed", "x": 0, "y": 0, "w": 4, "h": 3, "template": "speed"},
            {"id": "w_trip", "x": 4, "y": 0, "w": 2, "h": 2, "template": "trip"},
            {"id": "w_power", "x": 4, "y": 2, "w": 2, "h": 1, "template": "power"},
        ],
    },
    "park": {
        "id": "park",
        "mode": "park",
        "views": ["Översikt", "Energi", "Klimat", "Media", "Resor", "Kontroll", "System"],
        "widgets": [
            {"id": "w_status", "x": 0, "y": 0, "w": 4, "h": 3, "template": "status"},
            {"id": "w_energy", "x": 4, "y": 0, "w": 4, "h": 3, "template": "energy"},
            {"id": "w_climate", "x": 8, "y": 0, "w": 4, "h": 3, "template": "climate"},
        ],
    },
}

DEFAULT_SCENES = [
    {"id": "natt", "name": "Natt", "steps": [{"command": "set_temps", "params": {"driver_temp": 20, "passenger_temp": 20}}, {"command": "media_toggle_playback", "params": {}}]},
    {"id": "langresa", "name": "Långresa", "steps": [{"command": "set_charge_limit", "params": {"percent": 90}}, {"command": "auto_conditioning_start", "params": {}}]},
    {"id": "kall", "name": "Kall morgon", "steps": [{"command": "auto_conditioning_start", "params": {}}, {"command": "set_temps", "params": {"driver_temp": 21, "passenger_temp": 21}}, {"command": "remote_seat_heater_request", "params": {"heater": 0, "level": 2}}]},
]


class CommandIn(BaseModel):
    name: str
    params: dict = Field(default_factory=dict)
    requestId: str
    confirm: bool = False
    pin: str | None = None


class SceneRun(BaseModel):
    requestId: str
    confirm: bool = False
    pin: str | None = None


def sign(value: str) -> str:
    return hmac.new(SESSION_SECRET.encode(), value.encode(), hashlib.sha256).hexdigest()


def request_is_secure(request: Request) -> bool:
    proto = request.headers.get("x-forwarded-proto", request.url.scheme)
    return proto == "https"


def new_session(response: Response, secure: bool = False) -> str:
    token = secrets.token_urlsafe(24)
    csrf = sign(f"csrf:{token}")
    scope = "tesla" if VEHICLE_SOURCE == "tesla" else "sim"
    response.set_cookie("ng_session", f"{token}.{scope}.{sign(f'{token}:{scope}')}", httponly=True, samesite="strict", secure=secure, max_age=30 * 24 * 3600)
    response.set_cookie("ng_csrf", csrf, httponly=False, samesite="strict", secure=secure, max_age=30 * 24 * 3600)
    return token


def refresh_csrf(response: Response, token: str, secure: bool) -> None:
    response.set_cookie("ng_csrf", sign(f"csrf:{token}"), httponly=False, samesite="strict", secure=secure, max_age=30 * 24 * 3600)


def read_session(request: Request) -> str | None:
    raw = request.cookies.get("ng_session")
    if not raw or raw.count(".") != 2:
        return None
    token, scope, mac = raw.split(".")
    expected_scope = "tesla" if VEHICLE_SOURCE == "tesla" else "sim"
    if scope != expected_scope or not hmac.compare_digest(mac, sign(f"{token}:{scope}")):
        return None
    return token


def require_session(request: Request) -> str:
    token = read_session(request)
    if VEHICLE_SOURCE == "sim" and token is None:
        raise HTTPException(401, "session saknas")
    if token is None:
        raise HTTPException(401, "session saknas")
    return token


def check_origin(request: Request) -> None:
    origin = request.headers.get("origin")
    if not origin:
        return
    host = request.headers.get("host", "")
    if host and host not in origin:
        raise HTTPException(403, "origin nekad")


def check_csrf(request: Request, token: str) -> None:
    header = request.headers.get("x-csrf-token")
    cookie = request.cookies.get("ng_csrf")
    expected = sign(f"csrf:{token}")
    if not header or header != cookie or header != expected:
        raise HTTPException(403, "csrf nekad")


def current_state() -> dict:
    global latest_state
    if VEHICLE_SOURCE == "sim":
        latest_state = sim.snapshot()
        return latest_state
    if latest_state is None:
        state = waiting_state()
        notice = poll_notice(last_poll_error)
        if notice:
            state["notice"] = notice
        return state
    return latest_state


def gear_and_age(state: dict) -> tuple[str | None, float]:
    gear = (state.get("fields") or {}).get("gear") or {}
    at = gear.get("at")
    age = 999
    if at:
        age = time.time() - time.mktime(time.strptime(at.replace("Z", ""), "%Y-%m-%dT%H:%M:%S"))
        # timestamps are UTC; mktime is local. Use fromisoformat instead.
    return gear.get("value"), age


def field_age_seconds(field: dict | None) -> float:
    if not field or not field.get("at"):
        return 9999
    from datetime import datetime, timezone

    at = datetime.fromisoformat(field["at"].replace("Z", "+00:00"))
    return (datetime.now(timezone.utc) - at).total_seconds()


@app.on_event("startup")
async def startup() -> None:
    init_db()
    if not get_doc("layout", "drive"):
        save_doc("layout", "drive", DEFAULT_LAYOUTS["drive"])
    if not get_doc("layout", "park"):
        save_doc("layout", "park", DEFAULT_LAYOUTS["park"])
    for scene in DEFAULT_SCENES:
        if not get_doc("scene", scene["id"]):
            save_doc("scene", scene["id"], scene)
    asyncio.create_task(broadcast_loop())
    if registration_ready():
        asyncio.create_task(register_once())
    if VEHICLE_SOURCE == "tesla":
        asyncio.create_task(tesla_loop())


async def broadcast_loop() -> None:
    while True:
        try:
            state = current_state()
        except HTTPException:
            await asyncio.sleep(1)
            continue
        dead = []
        payload = json.dumps(state)
        for ws in list(clients):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            clients.discard(ws)
        await asyncio.sleep(1)


async def register_once() -> None:
    try:
        result = await register_domain()
    except Exception:
        logging.getLogger("uvicorn.error").warning("partnerregistrering misslyckades")
        return
    logging.getLogger("uvicorn.error").info("partnerregistrering: %s", result)


def poll_error_text(exc: Exception) -> str:
    if isinstance(exc, RuntimeError):
        return str(exc)
    return type(exc).__name__


async def tesla_loop() -> None:
    global latest_state, last_poll_error
    while True:
        if clients:
            mark_dashboard()
        if dashboard_open() and configured():
            try:
                latest_state = await poll_once()
                last_poll_error = ""
            except Exception as exc:
                reason = poll_error_text(exc)
                if reason != last_poll_error:
                    logging.getLogger("uvicorn.error").warning("billäsning misslyckades: %s", reason)
                    last_poll_error = reason
                if reason == "Tesla-inloggning saknas":
                    latest_state = waiting_state()
        await asyncio.sleep(poll_interval(latest_state))


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    secure = request_is_secure(request)
    token = read_session(request)
    if VEHICLE_SOURCE == "sim" and token is None and request.url.path in {"/", "/probe"}:
        new_session(response, secure)
    elif token is not None and request.cookies.get("ng_csrf") != sign(f"csrf:{token}"):
        refresh_csrf(response, token, secure)
    response.headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'"
    response.headers["X-Frame-Options"] = "DENY"
    return response


@app.get("/healthz")
def healthz():
    return {"ok": True, "source": VEHICLE_SOURCE}


@app.get("/.well-known/appspecific/com.tesla.3p.public-key.pem")
def public_key():
    if not PUBLIC_KEY_PATH.exists():
        raise HTTPException(404, "nyckel saknas")
    return PlainTextResponse(PUBLIC_KEY_PATH.read_text(), media_type="application/x-pem-file")


def session_paired(request: Request) -> bool:
    if read_session(request) is None:
        return False
    if VEHICLE_SOURCE == "tesla" and not tokens_present():
        return False
    return True


@app.get("/api/auth/status")
def auth_status(request: Request):
    return {"source": VEHICLE_SOURCE, "paired": session_paired(request), "configured": configured() if VEHICLE_SOURCE == "tesla" else True}


@app.post("/api/session")
def create_session(request: Request, response: Response):
    if VEHICLE_SOURCE != "sim":
        raise HTTPException(403, "parkoppling krävs")
    new_session(response, request_is_secure(request))
    return {"ok": True}


@app.get("/api/catalog")
def catalog():
    return catalog_payload()


@app.get("/api/state")
def state(request: Request):
    require_session(request)
    mark_dashboard()
    return current_state()


@app.get("/api/usage")
def usage(request: Request):
    require_session(request)
    spent = 0 if VEHICLE_SOURCE == "sim" else month_cost()
    return {"monthUsd": spent, "warnAt": 7, "stopPollAt": 9, "source": VEHICLE_SOURCE}


@app.get("/api/trips")
def trips(request: Request):
    require_session(request)
    return {"trips": []}


@app.get("/api/trips/{trip_id}")
def trip(trip_id: str, request: Request):
    require_session(request)
    raise HTTPException(404, "resa saknas")


@app.post("/api/pair/start")
def pair_start():
    if VEHICLE_SOURCE == "tesla":
        if not configured():
            raise HTTPException(503, "Tesla-nycklar saknas")
        return start_pair()
    code = f"{secrets.randbelow(1000000):06d}"
    return {"code": code, "expiresIn": 120, "mode": VEHICLE_SOURCE}


@app.get("/api/pair/status")
def pair_status_route(code: str, request: Request, response: Response):
    status = pair_status(code)
    if status.get("approved"):
        new_session(response, request_is_secure(request))
    return status


@app.get("/pair")
def pair_page(code: str):
    if VEHICLE_SOURCE != "tesla" or not configured():
        raise HTTPException(503, "Tesla-inloggning är inte aktiv")
    try:
        return RedirectResponse(authorize_url(code))
    except RuntimeError as exc:
        raise HTTPException(400, str(exc)) from exc


@app.get("/auth/callback")
async def auth_callback(code: str = "", state: str = ""):
    if VEHICLE_SOURCE != "tesla":
        raise HTTPException(404, "Tesla-inloggning är inte aktiv")
    try:
        await exchange_code(code, state)
    except RuntimeError as exc:
        return HTMLResponse(f"<p>{exc}</p>", status_code=400)
    return HTMLResponse("<p>Godkänt. Gå tillbaka till bilens skärm.</p>")


@app.post("/api/pair/approve")
def pair_approve():
    if VEHICLE_SOURCE != "sim":
        raise HTTPException(400, "godkänn på telefonen via Tesla-inloggning")
    return {"ok": True}


@app.post("/api/wake")
async def wake(request: Request):
    token = require_session(request)
    check_origin(request)
    check_csrf(request, token)
    if VEHICLE_SOURCE != "sim":
        return await wake_car()
    return sim.wake()


@app.get("/api/sim/scenarios")
def scenarios(request: Request):
    require_session(request)
    return {"scenarios": SCENARIOS, "current": sim.scenario}


@app.post("/api/sim/scenario")
async def set_scenario(request: Request):
    token = require_session(request)
    check_origin(request)
    check_csrf(request, token)
    body = await request.json()
    try:
        sim.set_scenario(body.get("scenario", ""))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"scenario": sim.scenario}


@app.post("/api/commands")
async def commands(payload: CommandIn, request: Request):
    token = require_session(request)
    check_origin(request)
    check_csrf(request, token)
    prior = prior_result(payload.requestId)
    if prior:
        return {"result": prior, "duplicate": True}
    command = command_or_none(payload.name)
    if command is None:
        remember_request(payload.requestId, payload.name, "failed")
        raise HTTPException(403, "kommandot är inte tillåtet")
    errors = validate_params(command, payload.params)
    if errors:
        raise HTTPException(400, "; ".join(errors))
    now = time.time()
    while command_times and now - command_times[0] > 60:
        command_times.popleft()
    if len(command_times) >= 20:
        raise HTTPException(429, "högst 20 kommandon per minut")
    state = current_state()
    gear = ((state.get("fields") or {}).get("gear") or {}).get("value")
    gear_age = field_age_seconds((state.get("fields") or {}).get("gear"))
    if command["class"] in {"B", "C"}:
        if gear != "P" or gear_age > 10:
            raise HTTPException(403, "klass B och C kräver färsk växel P")
        if not payload.confirm:
            raise HTTPException(409, "bekräftelse krävs")
    if command["class"] == "C":
        global pin_failures, pin_locked_until
        if time.time() < pin_locked_until:
            raise HTTPException(423, "PIN låst")
        if payload.pin != "0000" and VEHICLE_SOURCE == "sim":
            pin_failures += 1
            if pin_failures >= 5:
                pin_locked_until = time.time() + 15 * 60
                pin_failures = 0
            raise HTTPException(403, "fel PIN")
        pin_failures = 0
    if VEHICLE_SOURCE != "sim" and not COMMANDS_ENABLED:
        raise HTTPException(403, "styrning är avstängd")
    resolved = command["id"]
    params = dict(payload.params)
    if payload.name == "climate.setTemp" and "driver_temp" not in params:
        params["driver_temp"] = params.get("value", sim.target_temp)
        params["passenger_temp"] = params["driver_temp"]
    result = sim.apply(resolved, params) if VEHICLE_SOURCE == "sim" else "failed"
    command_times.append(now)
    remember_request(payload.requestId, resolved, result)
    return {"result": result, "command": resolved}


@app.get("/api/widgets")
def widgets(request: Request):
    require_session(request)
    return {"widgets": list_docs("widget")}


@app.post("/api/widgets")
async def create_widget(request: Request):
    token = require_session(request)
    check_csrf(request, token)
    body = await request.json()
    errors = validate_widget(body)
    if errors:
        raise HTTPException(400, errors)
    return save_doc("widget", body["id"], body)


@app.put("/api/widgets/{widget_id}")
async def update_widget(widget_id: str, request: Request):
    token = require_session(request)
    check_csrf(request, token)
    body = await request.json()
    body["id"] = widget_id
    errors = validate_widget(body)
    if errors:
        raise HTTPException(400, errors)
    return save_doc("widget", widget_id, body)


@app.delete("/api/widgets/{widget_id}")
def remove_widget(widget_id: str, request: Request):
    token = require_session(request)
    check_csrf(request, token)
    if not delete_doc("widget", widget_id):
        raise HTTPException(404, "widget saknas")
    return {"ok": True}


@app.get("/api/layouts")
def layouts(request: Request):
    require_session(request)
    return {"layouts": list_docs("layout")}


@app.put("/api/layouts/{layout_id}")
async def update_layout(layout_id: str, request: Request):
    token = require_session(request)
    check_csrf(request, token)
    body = await request.json()
    body["id"] = layout_id
    return save_doc("layout", layout_id, body)


@app.get("/api/scenes")
def scenes(request: Request):
    require_session(request)
    return {"scenes": list_docs("scene")}


@app.put("/api/scenes/{scene_id}")
async def update_scene(scene_id: str, request: Request):
    token = require_session(request)
    check_csrf(request, token)
    body = await request.json()
    steps = body.get("steps") or []
    if len(steps) > 10:
        raise HTTPException(400, "högst 10 steg")
    for step in steps:
        if command_or_none(step.get("command", "")) is None:
            raise HTTPException(400, "okänt kommando i scen")
    body["id"] = scene_id
    return save_doc("scene", scene_id, body)


@app.post("/api/scenes/{scene_id}/run")
async def run_scene(scene_id: str, payload: SceneRun, request: Request):
    token = require_session(request)
    check_origin(request)
    check_csrf(request, token)
    scene = get_doc("scene", scene_id)
    if not scene:
        raise HTTPException(404, "scen saknas")
    results = []
    for index, step in enumerate(scene.get("steps") or []):
        command = command_or_none(step["command"])
        if command is None:
            results.append({"step": index, "result": "failed"})
            break
        step_id = f"{payload.requestId}:{index}"
        fake = CommandIn(name=command["id"], params=step.get("params") or {}, requestId=step_id, confirm=payload.confirm or command["class"] == "A", pin=payload.pin)
        try:
            outcome = await commands(fake, request)
            results.append({"step": index, "result": outcome["result"]})
            if outcome["result"] != "accepted":
                break
        except HTTPException as exc:
            results.append({"step": index, "result": "failed", "detail": exc.detail})
            break
    return {"results": results}


@app.websocket("/api/live")
async def live(ws: WebSocket):
    origin = ws.headers.get("origin")
    host = ws.headers.get("host", "")
    if origin and host and host not in origin:
        await ws.close(code=1008)
        return
    if VEHICLE_SOURCE != "sim":
        raw = ws.cookies.get("ng_session")
        if not raw or raw.count(".") != 2:
            await ws.close(code=1008)
            return
        token, scope, mac = raw.split(".")
        if scope != "tesla" or not hmac.compare_digest(mac, sign(f"{token}:{scope}")):
            await ws.close(code=1008)
            return
    await ws.accept()
    mark_dashboard()
    clients.add(ws)
    try:
        await ws.send_text(json.dumps(current_state()))
        while True:
            await ws.receive_text()
            mark_dashboard()
    except WebSocketDisconnect:
        clients.discard(ws)


if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/{full_path:path}")
def spa(full_path: str):
    index = FRONTEND_DIST / "index.html"
    file_path = (FRONTEND_DIST / full_path).resolve()
    if full_path and file_path.is_file() and FRONTEND_DIST.resolve() in file_path.parents:
        return FileResponse(file_path)
    if index.exists():
        return FileResponse(index)
    return JSONResponse({"ok": True, "hint": "bygg frontend först"})
