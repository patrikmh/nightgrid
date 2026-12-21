import { api, requestId } from "./api";
import { reading, sv, text } from "./format";
import { useNight } from "./store";
import type { State, WidgetDoc } from "./types";

const night = () => useNight.getState();
type Params = Record<string, unknown>;

/** Det systemet svarar när bilen har tagit emot kommandot. */
const SAID: Record<string, (params: Params) => string> = {
  set_temps: (p) => `Klimatet är satt till ${sv(Number(p.driver_temp), 1)}°`,
  adjust_volume: (p) => `Volymen är ${p.volume}`,
  remote_seat_heater_request: (p) => (p.level ? `Stolvärmen är på nivå ${p.level}` : "Stolvärmen är av"),
  remote_steering_wheel_heat_level_request: (p) => (p.level ? `Rattvärmen är på nivå ${p.level}` : "Rattvärmen är av"),
  auto_conditioning_start: () => "Klimatet är igång",
  auto_conditioning_stop: () => "Klimatet är avstängt",
  media_toggle_playback: () => "Uppspelningen är växlad",
  media_next_track: () => "Nästa låt",
  media_prev_track: () => "Föregående låt",
  door_lock: () => "Bilen är låst",
  door_unlock: () => "Bilen är upplåst",
  set_sentry_mode: (p) => (p.on ? "Sentry är på" : "Sentry är av"),
  window_control: (p) => (p.command === "vent" ? "Fönstren vädrar" : "Fönstren är stängda"),
  set_charge_limit: (p) => `Laddgränsen är ${p.percent} %`,
  charge_start: () => "Laddningen har startat",
  charge_stop: () => "Laddningen är stoppad",
  charge_port_door_open: () => "Laddluckan är öppen",
  charge_port_door_close: () => "Laddluckan är stängd",
  flash_lights: () => "Bilen blinkar",
  honk_horn: () => "Bilen tutar",
};

/** Kommandon som växlar ett läge behöver veta vilket läge bilen har nu. */
export function defaultParams(name: string, state: State | null): Params {
  if (name === "set_sentry_mode") return { on: text(state, "sentry") !== "on" };
  if (name === "window_control") return { command: text(state, "windowFd") === "vent" ? "close" : "vent" };
  if (name === "remote_seat_heater_request") return { heater: 0, level: ((reading(state, "seatHeatLeft") ?? 0) + 1) % 4 };
  if (name === "remote_steering_wheel_heat_level_request") return { level: ((reading(state, "wheelHeat") ?? 0) + 1) % 4 };
  if (name === "remote_steering_wheel_heater_request") return { on: !reading(state, "wheelHeat") };
  if (name === "set_preconditioning_max" || name === "set_bioweapon_mode") return { on: true };
  if (name === "set_cabin_overheat_protection") return { on: true, fan_only: false };
  if (name === "remote_boombox") return { sound: 2000 };
  if (name === "actuate_trunk") return { which_trunk: "rear" };
  return {};
}

/** Kommandon som är meningslösa utan ett valt värde. De har egna reglage, eller saknar reglage än. */
export const NEEDS_VALUE = new Set([
  "set_temps", "adjust_volume", "set_charge_limit", "set_charging_amps", "remote_seat_cooler_request", "set_climate_keeper_mode", "set_cop_temp",
  "navigation_gps_request", "navigation_sc_request", "navigation_waypoints_request", "add_charge_schedule", "remove_charge_schedule",
  "add_precondition_schedule", "remove_precondition_schedule", "schedule_software_update",
]);

/** Klass C i katalogen: kräver två tryck var knappen än sitter. */
export const TWO_STEP = new Set(["door_unlock", "actuate_trunk", "remote_start_drive", "schedule_software_update", "cancel_software_update"]);

let replyId = 0;
let replyTimer = 0;
let signalTimer = 0;

function answer(message: string, kind: "ok" | "fail") {
  replyId += 1;
  night().setReply({ id: replyId, text: message, kind });
  night().log(message, kind);
  night().setSignal(kind === "ok" ? "ack" : "fail");
  window.clearTimeout(replyTimer);
  window.clearTimeout(signalTimer);
  replyTimer = window.setTimeout(() => night().setReply(null), kind === "ok" ? 2600 : 5000);
  signalTimer = window.setTimeout(() => night().setSignal(null), kind === "ok" ? 840 : 1200);
}

function reason(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  try {
    const detail = (JSON.parse(raw) as { detail?: unknown }).detail;
    if (typeof detail === "string") return `${detail.charAt(0).toUpperCase()}${detail.slice(1)}`;
  } catch {
    // Svaret var inte JSON, till exempel vid avbrott i nätet.
  }
  return "Bilen svarade inte";
}

const timers: Record<string, number> = {};

/** Flera snabba tryck på plus eller minus blir ett kommando, men siffran följer varje tryck. */
function later(key: string, value: number, go: () => void) {
  night().setDraft(key, value);
  window.clearTimeout(timers[key]);
  timers[key] = window.setTimeout(() => {
    go();
    timers[key] = window.setTimeout(() => night().setDraft(key, null), 1800);
  }, 400);
}

export async function command(name: string, params?: Params, confirm = false): Promise<void> {
  const full = params ?? defaultParams(name, night().state);
  if (name === "wake") {
    night().setPending("wake", "wait");
    try {
      const result = await api<{ result: string; reason?: string }>("/api/wake", { method: "POST" });
      if (result.result === "failed") throw new Error(JSON.stringify({ detail: result.reason ?? "Bilen vaknade inte" }));
      answer("Bilen vaknar", "ok");
    } catch (error) {
      answer(reason(error), "fail");
    }
    night().setPending("wake", null);
    return;
  }
  if (name === "adjust_volume" && typeof full.volume === "number") {
    later("mediaVolume", full.volume, () => { void send(name, full); });
    return;
  }
  if (name === "set_temps" && typeof full.driver_temp === "number") {
    later("targetTempC", full.driver_temp, () => { void send(name, full); });
    return;
  }
  if (name === "set_charge_limit" && typeof full.percent === "number") {
    later("chargeLimit", full.percent, () => { void send(name, full, true); });
    return;
  }
  await send(name, full, confirm);
}

async function send(name: string, params: Params, confirm = false) {
  night().setPending(name, "wait");
  let ok = false;
  try {
    const result = await api<{ result: string }>("/api/commands", {
      method: "POST",
      body: JSON.stringify({ name, params, requestId: requestId(), confirm, pin: confirm && name === "door_unlock" ? "0000" : undefined }),
    });
    ok = result.result === "accepted";
    answer(ok ? SAID[name]?.(params) ?? "Klart" : "Kommandot gick inte igenom", ok ? "ok" : "fail");
    if (ok && (name === "flash_lights" || name === "door_lock" || name === "door_unlock")) night().flash();
  } catch (error) {
    answer(reason(error), "fail");
  }
  night().setPending(name, ok ? "ok" : "fail");
  window.setTimeout(() => night().setPending(name, null), ok ? 900 : 3000);
}

export async function runScene(id: string, name: string) {
  night().setPending(`scene:${id}`, "wait");
  let ok = false;
  try {
    const { results } = await api<{ results: { result: string }[] }>(`/api/scenes/${id}/run`, { method: "POST", body: JSON.stringify({ requestId: requestId(), confirm: true }) });
    const done = results.filter((step) => step.result === "accepted").length;
    ok = done === results.length;
    answer(ok ? `${name} är klar` : `${name} stannade efter steg ${done}`, ok ? "ok" : "fail");
  } catch (error) {
    answer(reason(error), "fail");
  }
  night().setPending(`scene:${id}`, ok ? "ok" : "fail");
  window.setTimeout(() => night().setPending(`scene:${id}`, null), ok ? 900 : 3000);
}

export async function setScenario(scenario: string) {
  await api("/api/sim/scenario", { method: "POST", body: JSON.stringify({ scenario }) });
  night().setState(await api<State>("/api/state"));
}

async function reloadWidgets() {
  const widgets = await api<{ widgets: WidgetDoc[] }>("/api/widgets");
  night().setDocs(night().layouts, widgets.widgets);
}

export async function saveWidget(name: string, blocks: WidgetDoc["blocks"]): Promise<boolean> {
  try {
    await api("/api/widgets", { method: "POST", body: JSON.stringify({ schemaVersion: 1, id: `w_${Date.now()}`, name, blocks, rules: [] }) });
    await reloadWidgets();
    answer(`${name} är sparad`, "ok");
    return true;
  } catch (error) {
    answer(reason(error), "fail");
    return false;
  }
}

export async function removeWidget(id: string, name: string) {
  try {
    await api(`/api/widgets/${id}`, { method: "DELETE" });
    await reloadWidgets();
    answer(`${name} är borttagen`, "ok");
  } catch (error) {
    answer(reason(error), "fail");
  }
}
