import httpx

from backend.app.mapping import map_vehicle_data
from backend.app.tesla import fleet_error, fleet_headers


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


def test_park_requires_fresh_gear_p():
    mapped = map_vehicle_data(
        {"drive_state": {"speed": 0, "shift_state": "P", "timestamp": 1_700_000_000_000}},
        "online",
    )
    assert mapped["mode"] == "park"
