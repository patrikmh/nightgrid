"""Map Tesla vehicle_data blocks onto the NIGHTGRID catalog."""

from __future__ import annotations

from datetime import datetime, timezone

from .settings import MILES_TO_KM

# REST paths confirmed as Vehicle Data Equivalent on Tesla's available-data page.
# Pack voltage, pack current, energy remaining and detailed charge state have no
# published vehicle_data path, so they stay empty until a test drive confirms them.
PATHS = {
    "speedMph": ("drive_state", "speed"),
    "gear": ("drive_state", "shift_state"),
    "heading": ("drive_state", "heading"),
    "latitude": ("drive_state", "latitude"),
    "longitude": ("drive_state", "longitude"),
    "destName": ("drive_state", "active_route_destination"),
    "milesToArrival": ("drive_state", "active_route_miles_to_arrival"),
    "minutesToArrival": ("drive_state", "active_route_minutes_to_arrival"),
    "arrivalBatteryPct": ("drive_state", "active_route_energy_at_arrival"),
    "batteryPct": ("charge_state", "battery_level"),
    "rangeMiles": ("charge_state", "battery_range"),
    "chargeLimit": ("charge_state", "charge_limit_soc"),
    "chargeAmps": ("charge_state", "charge_current_request"),
    "chargePowerKw": ("charge_state", "charger_power"),
    "chargePortOpen": ("charge_state", "charge_port_door_open"),
    "insideTempC": ("climate_state", "inside_temp"),
    "outsideTempC": ("climate_state", "outside_temp"),
    "targetTempC": ("climate_state", "driver_temp_setting"),
    "climateOn": ("climate_state", "is_climate_on"),
    "seatHeatLeft": ("climate_state", "seat_heater_left"),
    "seatHeatRight": ("climate_state", "seat_heater_right"),
    "wheelHeat": ("climate_state", "steering_wheel_heat_level"),
    "defrost": ("climate_state", "defrost_mode"),
    "rearDefrost": ("climate_state", "is_rear_defroster_on"),
    "locked": ("vehicle_state", "locked"),
    "sentry": ("vehicle_state", "sentry_mode"),
    "doorDriver": ("vehicle_state", "df"),
    "doorPassenger": ("vehicle_state", "pf"),
    "windowFd": ("vehicle_state", "fd_window"),
    "windowFp": ("vehicle_state", "fp_window"),
    "tpmsFl": ("vehicle_state", "tpms_pressure_fl"),
    "tpmsFr": ("vehicle_state", "tpms_pressure_fr"),
    "tpmsRl": ("vehicle_state", "tpms_pressure_rl"),
    # Tesla's available-data table lists Tpms Pressure Rr as vehicle_state.tpms_pressure_fr.
    # That repeats the front-right path, so the rear-right value stays unmapped.
    "odometerMiles": ("vehicle_state", "odometer"),
    "vehicleName": ("vehicle_state", "vehicle_name"),
    "firmware": ("vehicle_state", "car_version"),
    "carType": ("vehicle_config", "car_type"),
    "mediaTitle": ("media_info", "now_playing_title"),
    "mediaArtist": ("media_info", "now_playing_artist"),
    "mediaAlbum": ("media_info", "now_playing_album"),
    "mediaSource": ("media_info", "now_playing_source"),
    "mediaStatus": ("media_info", "media_playback_status"),
    "mediaElapsedMs": ("media_info", "now_playing_elapsed"),
    "mediaDurationMs": ("media_info", "now_playing_duration"),
    "mediaVolume": ("media_info", "audio_volume"),
}


def _stamp(block: dict | None) -> str | None:
    if not block:
        return None
    raw = block.get("timestamp")
    if raw is None:
        return None
    try:
        millis = int(raw)
    except (TypeError, ValueError):
        return None
    return datetime.fromtimestamp(millis / 1000, timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _read(data: dict, block_name: str, key: str):
    block = data.get(block_name)
    if block_name == "media_info" and not isinstance(block, dict):
        vehicle_state = data.get("vehicle_state")
        block = vehicle_state.get("media_info") if isinstance(vehicle_state, dict) else None
    if not isinstance(block, dict) or key not in block or block.get(key) is None:
        return None, None
    return block.get(key), _stamp(block)


def _field(value, at):
    return {"value": value, "at": at}


def map_vehicle_data(data: dict, connectivity: str) -> dict:
    fields: dict[str, dict] = {}
    for field_id, (block_name, key) in PATHS.items():
        value, at = _read(data, block_name, key)
        fields[field_id] = _field(value, at)

    speed, speed_at = fields["speedMph"]["value"], fields["speedMph"]["at"]
    fields["speedKmh"] = _field(None if speed is None else round(float(speed) * MILES_TO_KM), speed_at)
    range_mi, range_at = fields["rangeMiles"]["value"], fields["rangeMiles"]["at"]
    fields["rangeKm"] = _field(None if range_mi is None else round(float(range_mi) * MILES_TO_KM), range_at)
    odo, odo_at = fields["odometerMiles"]["value"], fields["odometerMiles"]["at"]
    fields["odometerKm"] = _field(None if odo is None else round(float(odo) * MILES_TO_KM), odo_at)
    miles, miles_at = fields["milesToArrival"]["value"], fields["milesToArrival"]["at"]
    fields["milesToArrivalKm"] = _field(None if miles is None else round(float(miles) * MILES_TO_KM, 1), miles_at)

    gear = fields["gear"]["value"]
    for missing in ("powerKw", "packVoltage", "packCurrent", "energyKwh", "latAccel", "longAccel", "chargeState", "tpmsRr"):
        fields.setdefault(missing, _field(None, None))

    mode = "drive"
    if gear == "P" and speed in (None, 0) and connectivity == "online":
        mode = "park"
    return {"fields": fields, "mode": mode, "gear": gear}
