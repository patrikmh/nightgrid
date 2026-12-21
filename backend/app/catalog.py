"""Server catalog: data fields and allowed commands."""

from __future__ import annotations

FIELDS: list[dict] = [
    {"id": "speedKmh", "name": "Hastighet", "type": "number", "unit": "km/h", "group": "Körning", "source": "Vehicle Speed", "refresh": "1 s", "cost": "streaming"},
    {"id": "gear", "name": "Växel", "type": "text", "unit": "", "group": "Körning", "source": "Gear", "refresh": "1 s", "cost": "streaming"},
    {"id": "powerKw", "name": "Effekt", "type": "number", "unit": "kW", "group": "Körning", "source": "Pack Voltage × Pack Current", "refresh": "1 s", "cost": "streaming"},
    {"id": "packVoltage", "name": "Packspänning", "type": "number", "unit": "V", "group": "Batteri", "source": "Pack Voltage", "refresh": "1 s", "cost": "streaming"},
    {"id": "packCurrent", "name": "Packström", "type": "number", "unit": "A", "group": "Batteri", "source": "Pack Current", "refresh": "1 s", "cost": "streaming"},
    {"id": "batteryPct", "name": "Batteri", "type": "number", "unit": "%", "group": "Batteri", "source": "Battery Level", "refresh": "30 s", "cost": "poll"},
    {"id": "rangeKm", "name": "Räckvidd", "type": "number", "unit": "km", "group": "Batteri", "source": "Rated Range", "refresh": "30 s", "cost": "poll"},
    {"id": "energyKwh", "name": "Energi kvar", "type": "number", "unit": "kWh", "group": "Batteri", "source": "Energy Remaining", "refresh": "30 s", "cost": "poll"},
    {"id": "odometerKm", "name": "Mätarställning", "type": "number", "unit": "km", "group": "Körning", "source": "Odometer", "refresh": "30 s", "cost": "poll"},
    {"id": "latAccel", "name": "Sidacceleration", "type": "number", "unit": "m/s²", "group": "Körning", "source": "Lateral Acceleration", "refresh": "1 s", "cost": "streaming"},
    {"id": "longAccel", "name": "Längsacceleration", "type": "number", "unit": "m/s²", "group": "Körning", "source": "Longitudinal Acceleration", "refresh": "1 s", "cost": "streaming"},
    {"id": "heading", "name": "Kurs", "type": "number", "unit": "°", "group": "Navigation", "source": "Gps Heading", "refresh": "5 s", "cost": "streaming"},
    {"id": "latitude", "name": "Latitud", "type": "number", "unit": "", "group": "Navigation", "source": "Location", "refresh": "5 s", "cost": "streaming"},
    {"id": "longitude", "name": "Longitud", "type": "number", "unit": "", "group": "Navigation", "source": "Location", "refresh": "5 s", "cost": "streaming"},
    {"id": "destName", "name": "Destination", "type": "text", "unit": "", "group": "Navigation", "source": "Destination Name", "refresh": "30 s", "cost": "poll"},
    {"id": "milesToArrivalKm", "name": "Sträcka kvar", "type": "number", "unit": "km", "group": "Navigation", "source": "Miles To Arrival", "refresh": "30 s", "cost": "poll"},
    {"id": "minutesToArrival", "name": "Minuter kvar", "type": "number", "unit": "min", "group": "Navigation", "source": "Minutes To Arrival", "refresh": "30 s", "cost": "poll"},
    {"id": "arrivalBatteryPct", "name": "Batteri vid ankomst", "type": "number", "unit": "%", "group": "Navigation", "source": "Expected Energy Percent At Trip Arrival", "refresh": "30 s", "cost": "poll"},
    {"id": "insideTempC", "name": "Innetemperatur", "type": "number", "unit": "°C", "group": "Klimat", "source": "Inside Temp", "refresh": "30 s", "cost": "poll"},
    {"id": "outsideTempC", "name": "Utetemperatur", "type": "number", "unit": "°C", "group": "Klimat", "source": "Outside Temp", "refresh": "30 s", "cost": "poll"},
    {"id": "targetTempC", "name": "Måltemperatur", "type": "number", "unit": "°C", "group": "Klimat", "source": "Hvac Left Temperature Request", "refresh": "30 s", "cost": "poll"},
    {"id": "climateOn", "name": "Klimat", "type": "bool", "unit": "", "group": "Klimat", "source": "Hvac Power", "refresh": "30 s", "cost": "poll"},
    {"id": "seatHeatLeft", "name": "Stolvärme vänster", "type": "number", "unit": "", "group": "Klimat", "source": "Seat Heater Left", "refresh": "30 s", "cost": "poll"},
    {"id": "seatHeatRight", "name": "Stolvärme höger", "type": "number", "unit": "", "group": "Klimat", "source": "Seat Heater Right", "refresh": "30 s", "cost": "poll"},
    {"id": "wheelHeat", "name": "Rattvärme", "type": "number", "unit": "", "group": "Klimat", "source": "Hvac Steering Wheel Heat Level", "refresh": "30 s", "cost": "poll"},
    {"id": "defrost", "name": "Defrost", "type": "text", "unit": "", "group": "Klimat", "source": "Defrost Mode", "refresh": "30 s", "cost": "poll"},
    {"id": "rearDefrost", "name": "Bakruta", "type": "bool", "unit": "", "group": "Klimat", "source": "Rear Defrost Enabled", "refresh": "30 s", "cost": "poll"},
    {"id": "mediaTitle", "name": "Låttitel", "type": "text", "unit": "", "group": "Media", "source": "Media Now Playing Title", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaArtist", "name": "Artist", "type": "text", "unit": "", "group": "Media", "source": "Media Now Playing Artist", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaAlbum", "name": "Album", "type": "text", "unit": "", "group": "Media", "source": "Media Now Playing Album", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaSource", "name": "Mediakälla", "type": "text", "unit": "", "group": "Media", "source": "Media Playback Source", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaStatus", "name": "Uppspelning", "type": "text", "unit": "", "group": "Media", "source": "Media Playback Status", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaElapsedMs", "name": "Förlopp", "type": "number", "unit": "ms", "group": "Media", "source": "Media Now Playing Elapsed", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaDurationMs", "name": "Längd", "type": "number", "unit": "ms", "group": "Media", "source": "Media Now Playing Duration", "refresh": "5 s", "cost": "streaming"},
    {"id": "mediaVolume", "name": "Volym", "type": "number", "unit": "", "group": "Media", "source": "Media Audio Volume", "refresh": "5 s", "cost": "streaming"},
    {"id": "locked", "name": "Låst", "type": "bool", "unit": "", "group": "Säkerhet", "source": "Locked", "refresh": "60 s", "cost": "poll"},
    {"id": "sentry", "name": "Sentry", "type": "text", "unit": "", "group": "Säkerhet", "source": "Sentry Mode", "refresh": "60 s", "cost": "poll"},
    {"id": "doorDriver", "name": "Förardörr", "type": "text", "unit": "", "group": "Säkerhet", "source": "Door State", "refresh": "60 s", "cost": "poll"},
    {"id": "doorPassenger", "name": "Passagerardörr", "type": "text", "unit": "", "group": "Säkerhet", "source": "Door State", "refresh": "60 s", "cost": "poll"},
    {"id": "windowFd", "name": "Fönster förare", "type": "text", "unit": "", "group": "Säkerhet", "source": "Fd Window", "refresh": "60 s", "cost": "poll"},
    {"id": "windowFp", "name": "Fönster passagerare", "type": "text", "unit": "", "group": "Säkerhet", "source": "Fp Window", "refresh": "60 s", "cost": "poll"},
    {"id": "tpmsFl", "name": "Däck VF", "type": "number", "unit": "bar", "group": "Däck", "source": "Tpms Pressure Fl", "refresh": "60 s", "cost": "poll"},
    {"id": "tpmsFr", "name": "Däck HF", "type": "number", "unit": "bar", "group": "Däck", "source": "Tpms Pressure Fr", "refresh": "60 s", "cost": "poll"},
    {"id": "tpmsRl", "name": "Däck VB", "type": "number", "unit": "bar", "group": "Däck", "source": "Tpms Pressure Rl", "refresh": "60 s", "cost": "poll"},
    {"id": "tpmsRr", "name": "Däck HB", "type": "number", "unit": "bar", "group": "Däck", "source": "Tpms Pressure Rr", "refresh": "60 s", "cost": "poll"},
    {"id": "chargeLimit", "name": "Laddgräns", "type": "number", "unit": "%", "group": "Laddning", "source": "Charge Limit Soc", "refresh": "30 s", "cost": "poll"},
    {"id": "chargeState", "name": "Laddstatus", "type": "text", "unit": "", "group": "Laddning", "source": "Detailed Charge State", "refresh": "30 s", "cost": "poll"},
    {"id": "chargePowerKw", "name": "Laddeffekt", "type": "number", "unit": "kW", "group": "Laddning", "source": "DC Charging Power", "refresh": "30 s", "cost": "poll"},
    {"id": "chargeAmps", "name": "Laddström", "type": "number", "unit": "A", "group": "Laddning", "source": "Charge Current Request", "refresh": "30 s", "cost": "poll"},
    {"id": "chargePortOpen", "name": "L lucka", "type": "bool", "unit": "", "group": "Laddning", "source": "Charge Port Door Open", "refresh": "30 s", "cost": "poll"},
    {"id": "vehicleName", "name": "Bilnamn", "type": "text", "unit": "", "group": "System", "source": "Vehicle Name", "refresh": "60 s", "cost": "poll"},
    {"id": "firmware", "name": "Mjukvara", "type": "text", "unit": "", "group": "System", "source": "Version", "refresh": "60 s", "cost": "poll"},
    {"id": "carType", "name": "Modell", "type": "text", "unit": "", "group": "System", "source": "Car Type", "refresh": "60 s", "cost": "poll"},
]

# Fix a typo in the charge port label after construction.
for field in FIELDS:
    if field["id"] == "chargePortOpen":
        field["name"] = "Laddlucka"

COMMANDS: list[dict] = [
    {"id": "set_temps", "name": "Sätt temperatur", "class": "A", "confirm": "insideTempC", "params": {"driver_temp": {"min": 15, "max": 28}, "passenger_temp": {"min": 15, "max": 28}}},
    {"id": "auto_conditioning_start", "name": "Starta klimat", "class": "A", "confirm": "climateOn", "params": {}},
    {"id": "auto_conditioning_stop", "name": "Stoppa klimat", "class": "A", "confirm": "climateOn", "params": {}},
    {"id": "set_preconditioning_max", "name": "Maximal förkonditionering", "class": "A", "confirm": "climateOn", "params": {"on": {"type": "bool"}}},
    {"id": "set_bioweapon_mode", "name": "Bioweapon", "class": "A", "confirm": "climateOn", "params": {"on": {"type": "bool"}}},
    {"id": "remote_seat_heater_request", "name": "Stolvärme", "class": "A", "confirm": "seatHeatLeft", "params": {"heater": {"min": 0, "max": 5}, "level": {"min": 0, "max": 3}}},
    {"id": "remote_seat_cooler_request", "name": "Stolkyla", "class": "A", "confirm": "seatHeatLeft", "params": {"seat_position": {"min": 0, "max": 1}, "seat_cooler_level": {"min": 0, "max": 3}}},
    {"id": "remote_steering_wheel_heat_level_request", "name": "Rattvärme", "class": "A", "confirm": "wheelHeat", "params": {"level": {"min": 0, "max": 3}}},
    {"id": "remote_steering_wheel_heater_request", "name": "Rattvärme av/på", "class": "A", "confirm": "wheelHeat", "params": {"on": {"type": "bool"}}},
    {"id": "media_toggle_playback", "name": "Spela/pausa", "class": "A", "confirm": "mediaStatus", "params": {}},
    {"id": "media_next_track", "name": "Nästa låt", "class": "A", "confirm": "mediaTitle", "params": {}, "retry": False},
    {"id": "media_prev_track", "name": "Föregående låt", "class": "A", "confirm": "mediaTitle", "params": {}, "retry": False},
    {"id": "media_next_fav", "name": "Nästa favorit", "class": "A", "confirm": "mediaTitle", "params": {}, "retry": False},
    {"id": "media_prev_fav", "name": "Föregående favorit", "class": "A", "confirm": "mediaTitle", "params": {}, "retry": False},
    {"id": "adjust_volume", "name": "Volym", "class": "A", "confirm": "mediaVolume", "params": {"volume": {"min": 0, "max": 11}}},
    {"id": "navigation_gps_request", "name": "Navigera till koordinat", "class": "A", "confirm": "destName", "params": {"lat": {"min": -90, "max": 90}, "lon": {"min": -180, "max": 180}}},
    {"id": "navigation_sc_request", "name": "Navigera till Supercharger", "class": "A", "confirm": "destName", "params": {"id": {"type": "number"}}},
    {"id": "navigation_waypoints_request", "name": "Navigera via waypoints", "class": "A", "confirm": "destName", "params": {}},
    {"id": "door_lock", "name": "Lås", "class": "B", "confirm": "locked", "params": {}},
    {"id": "charge_start", "name": "Starta laddning", "class": "B", "confirm": "chargeState", "params": {}},
    {"id": "charge_stop", "name": "Stoppa laddning", "class": "B", "confirm": "chargeState", "params": {}},
    {"id": "set_charge_limit", "name": "Laddgräns", "class": "B", "confirm": "chargeLimit", "params": {"percent": {"min": 50, "max": 100}}},
    {"id": "set_charging_amps", "name": "Laddström", "class": "B", "confirm": "chargeAmps", "params": {"charging_amps": {"min": 0, "max": 48}}},
    {"id": "charge_port_door_open", "name": "Öppna laddlucka", "class": "B", "confirm": "chargePortOpen", "params": {}},
    {"id": "charge_port_door_close", "name": "Stäng laddlucka", "class": "B", "confirm": "chargePortOpen", "params": {}},
    {"id": "add_charge_schedule", "name": "Lägg till laddschema", "class": "B", "confirm": "chargeState", "params": {}},
    {"id": "remove_charge_schedule", "name": "Ta bort laddschema", "class": "B", "confirm": "chargeState", "params": {"id": {"type": "number"}}},
    {"id": "add_precondition_schedule", "name": "Lägg till förkonditionering", "class": "B", "confirm": "climateOn", "params": {}},
    {"id": "remove_precondition_schedule", "name": "Ta bort förkonditionering", "class": "B", "confirm": "climateOn", "params": {"id": {"type": "number"}}},
    {"id": "set_sentry_mode", "name": "Sentry", "class": "B", "confirm": "sentry", "params": {"on": {"type": "bool"}}},
    {"id": "set_climate_keeper_mode", "name": "Climate keeper", "class": "B", "confirm": "climateOn", "params": {"climate_keeper_mode": {"min": 0, "max": 3}}},
    {"id": "set_cabin_overheat_protection", "name": "Överhettningsskydd", "class": "B", "confirm": "climateOn", "params": {"on": {"type": "bool"}, "fan_only": {"type": "bool"}}},
    {"id": "set_cop_temp", "name": "COP-temperatur", "class": "B", "confirm": "climateOn", "params": {"cop_temp": {"min": 0, "max": 2}}},
    {"id": "window_control", "name": "Fönster", "class": "B", "confirm": "windowFd", "params": {"command": {"enum": ["vent", "close"]}}},
    {"id": "trigger_homelink", "name": "HomeLink", "class": "B", "confirm": "locked", "params": {}},
    {"id": "flash_lights", "name": "Blinka", "class": "B", "confirm": "locked", "params": {}},
    {"id": "honk_horn", "name": "Tuta", "class": "B", "confirm": "locked", "params": {}, "retry": False},
    {"id": "remote_boombox", "name": "Boombox", "class": "B", "confirm": "locked", "params": {"sound": {"enum": [0, 2000]}}},
    {"id": "door_unlock", "name": "Lås upp", "class": "C", "confirm": "locked", "params": {}, "retry": False},
    {"id": "actuate_trunk", "name": "Bagage", "class": "C", "confirm": "locked", "params": {"which_trunk": {"enum": ["front", "rear"]}}, "retry": False},
    {"id": "remote_start_drive", "name": "Fjärrstart", "class": "C", "confirm": "gear", "params": {}},
    {"id": "schedule_software_update", "name": "Schemalägg uppdatering", "class": "C", "confirm": "firmware", "params": {"offset_sec": {"min": 0, "max": 86400}}},
    {"id": "cancel_software_update", "name": "Avbryt uppdatering", "class": "C", "confirm": "firmware", "params": {}},
]

ALIASES = {
    "climate.setTemp": "set_temps",
    "climate.start": "auto_conditioning_start",
    "climate.stop": "auto_conditioning_stop",
}

FIELD_IDS = {f["id"] for f in FIELDS}
COMMAND_BY_ID = {c["id"]: c for c in COMMANDS}


def resolve_command(name: str) -> dict | None:
    return COMMAND_BY_ID.get(ALIASES.get(name, name))


def catalog_payload() -> dict:
    return {"fields": FIELDS, "commands": COMMANDS, "aliases": ALIASES}
