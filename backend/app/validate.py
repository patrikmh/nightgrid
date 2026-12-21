from __future__ import annotations

from .catalog import COMMAND_BY_ID, FIELD_IDS, resolve_command

BLOCK_TYPES = {"value", "gauge", "graph", "status", "button", "switch", "stepper", "choice", "text"}
COLORS = {"cyan", "magenta", "amber", "lime", "red", "text", "muted"}
OPS = {"lt", "gt", "eq", "neq"}


def validate_widget(widget: dict) -> list[str]:
    errors: list[str] = []
    if widget.get("schemaVersion") != 1:
        errors.append("schemaVersion måste vara 1")
    if not widget.get("id") or not widget.get("name"):
        errors.append("id och name krävs")
    blocks = widget.get("blocks") or []
    if not isinstance(blocks, list) or len(blocks) > 8:
        errors.append("en widget rymmer högst 8 byggblock")
        return errors
    ids = set()
    for block in blocks:
        if block.get("type") not in BLOCK_TYPES:
            errors.append(f"okänd blocktyp {block.get('type')}")
        if block.get("id") in ids:
            errors.append("block-id måste vara unika")
        ids.add(block.get("id"))
        field = block.get("field")
        if field and field not in FIELD_IDS:
            errors.append(f"okänt fält {field}")
        command = block.get("command")
        if command and resolve_command(command) is None:
            errors.append(f"okänt kommando {command}")
        color = block.get("color")
        if color and color not in COLORS:
            errors.append(f"okänd färg {color}")
        if block.get("html") or block.get("code") or block.get("url"):
            errors.append("egen kod, HTML och externa adresser är inte tillåtna")
    for rule in widget.get("rules") or []:
        when = rule.get("when") or {}
        if when.get("field") not in FIELD_IDS:
            errors.append("villkor pekar på okänt fält")
        if when.get("op") not in OPS:
            errors.append("okänd villkorsoperator")
        if rule.get("command"):
            errors.append("villkor får aldrig skicka kommandon")
    return errors


def validate_params(command: dict, params: dict) -> list[str]:
    errors: list[str] = []
    spec = command.get("params") or {}
    for key, rules in spec.items():
        if key not in params:
            continue
        value = params[key]
        if "min" in rules and float(value) < rules["min"]:
            errors.append(f"{key} under {rules['min']}")
        if "max" in rules and float(value) > rules["max"]:
            errors.append(f"{key} över {rules['max']}")
        if "enum" in rules and value not in rules["enum"]:
            errors.append(f"{key} är inte tillåtet")
    if command["id"] == "set_temps":
        for key in ("driver_temp", "passenger_temp"):
            if key in params and not (15 <= float(params[key]) <= 28):
                errors.append("temperatur måste vara 15–28 °C")
    if command["id"] == "set_charge_limit":
        percent = params.get("percent")
        if percent is None or not (50 <= float(percent) <= 100):
            errors.append("laddgräns måste vara 50–100 %")
    return errors


def command_or_none(name: str) -> dict | None:
    resolved = resolve_command(name)
    if resolved is None:
        return None
    return COMMAND_BY_ID[resolved["id"]]
