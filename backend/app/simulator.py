from __future__ import annotations

import math
import time
from datetime import datetime, timezone

SCENARIOS = [
    "city",
    "highway",
    "regen",
    "supercharge",
    "parked",
    "asleep",
    "offline",
    "missing",
    "command_fail",
]

TRACKS = [
    ("Nattlinje", "Nordljus", "Grid"),
    ("Regn över E4", "Kalla spår", "Grid"),
    ("En mycket lång låttitel som inte får klippas av i körläget", "Lång artist som också ska få plats", "Natt"),
]


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


class Simulator:
    def __init__(self, scenario: str = "highway") -> None:
        self.scenario = scenario if scenario in SCENARIOS else "highway"
        self.t0 = time.time()
        self.seq = 1
        self.climate_on = True
        self.target_temp = 21.0
        self.seat_heat = 1
        self.wheel_heat = 0
        self.volume = 4.0
        self.playing = True
        self.track = 0
        self.locked = True
        self.sentry = "off"
        self.charge_limit = 80
        self.charge_amps = 16
        self.charge_port = False
        self.charging = False
        self.windows = "closed"
        self.wake_attempts: list[float] = []
        self.fail_commands = scenario == "command_fail"
        self.missing = scenario == "missing"
        self.asleep = scenario == "asleep"
        self.offline = scenario == "offline"
        self.elapsed_ms = 42_000

    def set_scenario(self, scenario: str) -> None:
        if scenario not in SCENARIOS:
            raise ValueError("okänt scenario")
        self.scenario = scenario
        self.fail_commands = scenario == "command_fail"
        self.missing = scenario == "missing"
        self.asleep = scenario == "asleep"
        self.offline = scenario == "offline"
        self.t0 = time.time()

    def wake(self) -> dict:
        now = time.time()
        self.wake_attempts = [t for t in self.wake_attempts if now - t < 3600]
        if len(self.wake_attempts) >= 3:
            return {"result": "failed", "reason": "högst 3 väckningar per timme"}
        self.wake_attempts.append(now)
        self.asleep = False
        if self.scenario == "asleep":
            self.scenario = "parked"
        return {"result": "accepted"}

    def _drive_profile(self, t: float) -> dict:
        if self.scenario == "parked" or self.asleep or self.scenario == "supercharge":
            return {"speed": 0.0, "gear": "P", "power": -11.0 if self.scenario == "supercharge" else 0.0, "lat": 0.0}
        if self.scenario == "city":
            speed = 28 + 18 * math.sin(t / 7)
            power = 12 + 10 * math.sin(t / 5)
            return {"speed": max(0, speed), "gear": "D", "power": power, "lat": 0.8 * math.sin(t / 4)}
        if self.scenario == "regen":
            speed = 70 + 8 * math.sin(t / 9)
            power = -35 + 8 * math.sin(t / 3)
            return {"speed": speed, "gear": "D", "power": power, "lat": 0.3 * math.sin(t / 6)}
        speed = 87 + 6 * math.sin(t / 11)
        power = 18 + 7 * math.sin(t / 8)
        return {"speed": speed, "gear": "D", "power": power, "lat": 0.4 * math.sin(t / 5)}

    def snapshot(self) -> dict:
        t = time.time() - self.t0
        profile = self._drive_profile(t)
        stamp = now_iso()
        title, artist, album = TRACKS[self.track % len(TRACKS)]
        if self.playing:
            self.elapsed_ms = int((self.elapsed_ms + 1000) % 214_000)
        voltage = 352.0
        current = 0.0 if voltage == 0 else (profile["power"] * 1000) / voltage
        battery = 82 - (t / 600)
        charging = self.scenario == "supercharge" or self.charging
        fields = {
            "speedKmh": profile["speed"],
            "gear": profile["gear"],
            "powerKw": round(voltage * current / 1000, 1),
            "packVoltage": voltage,
            "packCurrent": round(current, 1),
            "batteryPct": round(max(8, battery), 1),
            "rangeKm": round(max(20, battery) * 4.15, 0),
            "energyKwh": round(max(8, battery) * 0.75, 1),
            "odometerKm": 18422 + t / 40,
            "latAccel": round(profile["lat"], 2),
            "longAccel": round(0.2 * math.sin(t / 3), 2),
            "heading": (t * 3) % 360,
            "latitude": 59.3293,
            "longitude": 18.0686,
            "destName": None if profile["gear"] == "P" else "Stockholm C",
            "milesToArrivalKm": None if profile["gear"] == "P" else max(0, 61 - t / 30),
            "minutesToArrival": None if profile["gear"] == "P" else max(0, 44 - t / 60),
            "arrivalBatteryPct": None if profile["gear"] == "P" else 64,
            "insideTempC": 20.4,
            "outsideTempC": -3.0,
            "targetTempC": self.target_temp,
            "climateOn": self.climate_on,
            "seatHeatLeft": self.seat_heat,
            "seatHeatRight": self.seat_heat,
            "wheelHeat": self.wheel_heat,
            "defrost": "off",
            "rearDefrost": False,
            "mediaTitle": title,
            "mediaArtist": artist,
            "mediaAlbum": album,
            "mediaSource": "Spotify",
            "mediaStatus": "Playing" if self.playing else "Paused",
            "mediaElapsedMs": self.elapsed_ms,
            "mediaDurationMs": 214_000,
            "mediaVolume": self.volume,
            "locked": self.locked,
            "sentry": self.sentry,
            "doorDriver": "closed",
            "doorPassenger": "closed",
            "windowFd": self.windows,
            "windowFp": self.windows,
            "tpmsFl": 2.9,
            "tpmsFr": 2.9,
            "tpmsRl": 2.8,
            "tpmsRr": 2.8,
            "chargeLimit": self.charge_limit,
            "chargeState": "Charging" if charging else "Disconnected",
            "chargePowerKw": 118 if charging else 0,
            "chargeAmps": self.charge_amps,
            "chargePortOpen": self.charge_port or charging,
            "vehicleName": "NIGHTGRID",
            "firmware": "2026.26",
            "carType": "modely",
        }
        if self.missing:
            fields["arrivalBatteryPct"] = None
            fields["destName"] = None
            fields["tpmsRr"] = None
        packed = {}
        for key, value in fields.items():
            packed[key] = {"value": None if value is None else value, "at": None if value is None else stamp}
        connectivity = "offline" if self.offline else ("asleep" if self.asleep else "online")
        mode = "drive"
        if profile["gear"] == "P" and profile["speed"] == 0 and not self.offline and not self.asleep:
            mode = "park"
        if self.offline or self.asleep:
            mode = "drive"
        self.seq += 1
        return {
            "v": 1,
            "seq": self.seq,
            "serverTime": stamp,
            "source": "sim",
            "connectivity": connectivity,
            "mode": mode,
            "scenario": self.scenario,
            "fields": packed,
        }

    def apply(self, name: str, params: dict) -> str:
        if self.fail_commands:
            return "failed"
        if self.asleep or self.offline:
            return "failed"
        if name == "set_temps":
            self.target_temp = float(params.get("driver_temp", params.get("passenger_temp", self.target_temp)))
        elif name == "auto_conditioning_start":
            self.climate_on = True
        elif name == "auto_conditioning_stop":
            self.climate_on = False
        elif name == "remote_seat_heater_request":
            self.seat_heat = int(params.get("level", self.seat_heat))
        elif name == "remote_steering_wheel_heat_level_request":
            self.wheel_heat = int(params.get("level", self.wheel_heat))
        elif name == "remote_steering_wheel_heater_request":
            self.wheel_heat = 1 if params.get("on") else 0
        elif name == "media_toggle_playback":
            self.playing = not self.playing
        elif name in {"media_next_track", "media_next_fav"}:
            self.track += 1
            self.elapsed_ms = 0
        elif name in {"media_prev_track", "media_prev_fav"}:
            self.track -= 1
            self.elapsed_ms = 0
        elif name == "adjust_volume":
            self.volume = float(params.get("volume", self.volume))
        elif name == "door_lock":
            self.locked = True
        elif name == "door_unlock":
            self.locked = False
        elif name == "set_sentry_mode":
            self.sentry = "on" if params.get("on") else "off"
        elif name == "set_charge_limit":
            self.charge_limit = int(params.get("percent", self.charge_limit))
        elif name == "set_charging_amps":
            self.charge_amps = int(params.get("charging_amps", self.charge_amps))
        elif name == "charge_port_door_open":
            self.charge_port = True
        elif name == "charge_port_door_close":
            self.charge_port = False
        elif name == "charge_start":
            self.charging = True
        elif name == "charge_stop":
            self.charging = False
        elif name == "window_control":
            self.windows = "vent" if params.get("command") == "vent" else "closed"
        elif name in {"flash_lights", "honk_horn", "trigger_homelink", "remote_boombox", "actuate_trunk", "remote_start_drive", "navigation_gps_request", "navigation_sc_request", "navigation_waypoints_request", "set_preconditioning_max", "set_bioweapon_mode", "remote_seat_cooler_request", "set_climate_keeper_mode", "set_cabin_overheat_protection", "set_cop_temp", "add_charge_schedule", "remove_charge_schedule", "add_precondition_schedule", "remove_precondition_schedule", "schedule_software_update", "cancel_software_update"}:
            return "accepted"
        else:
            return "failed"
        return "accepted"
