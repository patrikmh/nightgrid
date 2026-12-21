import httpx

from backend.app.mapping import map_vehicle_data
import base64
import json

from backend.app.tesla import (
    allowed_fleet_base,
    choose_vehicle,
    fleet_error,
    fleet_headers,
    list_rows,
    looks_like_vin,
    match_vehicle,
    poll_notice,
    token_note,
)


def test_vehicle_data_converts_miles_and_leaves_unknown_fields_empty():
    mapped = map_vehicle_data(
        {
            "drive_state": {"speed": 50, "shift_state": "D", "timestamp": 1_700_000_000_000},
            "charge_state": {"battery_level": 82, "battery_range": 200, "timestamp": 1_700_000_000_000},
            "vehicle_state": {"odometer": 1000, "tpms_pressure_fr": 2.9, "timestamp": 1_700_000_000_000},
        },
        "online",
    )
    assert mapped["fields"]["speedKmh"]["value"] == 80
    assert mapped["fields"]["rangeKm"]["value"] == 322
    assert mapped["fields"]["odometerKm"]["value"] == 1609
    assert mapped["fields"]["powerKw"]["value"] is None
    assert mapped["fields"]["tpmsRr"]["value"] is None
    assert mapped["fields"]["tpmsFr"]["value"] == 2.9
    assert mapped["mode"] == "drive"


def test_fleet_headers_mark_json_requests():
    headers = fleet_headers("token")
    assert headers["Authorization"] == "Bearer token"
    assert headers["Content-Type"] == "application/json"
    assert headers["Accept"] == "application/json"


def test_fleet_error_keeps_status_and_short_code():
    response = httpx.Response(406, json={"error": "not_a_JSON_request", "error_description": "do-not-log"})
    assert fleet_error(response) == "406 not_a_JSON_request"
    unsafe = httpx.Response(404, json={"error": "vin ABC123 is missing"})
    assert fleet_error(unsafe) == "404"


def test_vehicle_list_matches_vin_or_id_without_exposing_them():
    rows = [{"vin": "5YJ3E1EA0KF000001", "id": 42, "id_s": "42"}]
    assert looks_like_vin("5YJ3E1EA0KF000001")
    assert not looks_like_vin("42")
    assert match_vehicle(rows, "5yj3e1ea0kf000001")["id_s"] == "42"
    assert match_vehicle(rows, "42")["vin"] == "5YJ3E1EA0KF000001"
    assert match_vehicle(rows, "MISSING") is None


def test_empty_vehicle_list_keeps_tesla_error_and_null_apart():
    assert list_rows({"response": [], "count": 0}) == ([], "lista")
    assert list_rows({"response": None}) == ([], "null")
    assert list_rows({"response": None, "error": "missing scopes"}) == ([], "missing scopes")
    rows, kind = list_rows({"response": {"vehicles": [{"vin": "5YJ3E1EA0KF000001"}]}})
    assert kind == "objekt"
    assert rows[0]["vin"] == "5YJ3E1EA0KF000001"


def test_only_vehicle_is_used_when_configured_value_does_not_match():
    rows = [{"vin": "5YJ3E1EA0KF000001", "id_s": "42"}]
    assert choose_vehicle(rows, "MISSING")["vin"] == "5YJ3E1EA0KF000001"
    assert choose_vehicle(rows + [{"vin": "5YJ3E1EA0KF000002"}], "MISSING") is None
    assert allowed_fleet_base("https://fleet-api.prd.eu.vn.cloud.tesla.com/") == "https://fleet-api.prd.eu.vn.cloud.tesla.com"
    assert allowed_fleet_base("https://example.com") == ""


def test_token_note_reports_scopes_without_account_id():
    payload = base64.urlsafe_b64encode(json.dumps({"sub": "secret-account", "scp": ["openid", "vehicle_device_data"]}).encode()).decode().rstrip("=")
    note = token_note(f"aaa.{payload}.bbb")
    assert note == "konto=ja, fordonsdata=ja"
    assert "secret-account" not in note
    assert poll_notice("bilen kunde inte läsas (404 not_found, bilar=0, lista=lista, konto=ja, fordonsdata=ja, vin)") == "Tesla ser ingen bil på det inloggade kontot."


def test_park_requires_fresh_gear_p():
    mapped = map_vehicle_data(
        {"drive_state": {"speed": 0, "shift_state": "P", "timestamp": 1_700_000_000_000}},
        "online",
    )
    assert mapped["mode"] == "park"
