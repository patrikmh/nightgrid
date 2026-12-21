import type { Field, State } from "./types";

export function field(state: State | null, id: string): Field | undefined {
  return state?.fields[id];
}

export function ageSeconds(at: string | null): number {
  if (!at) return 9999;
  return (Date.now() - Date.parse(at)) / 1000;
}

export function freshness(state: State | null, at: string | null): "live" | "stale" | "missing" | "asleep" | "offline" {
  if (!state) return "missing";
  if (state.connectivity === "offline") return "offline";
  if (state.connectivity === "asleep") return "asleep";
  if (!at) return "missing";
  const age = ageSeconds(at);
  const liveLimit = state.source === "stream" ? 5 : 20;
  return age <= liveLimit ? "live" : "stale";
}

export function showSpeed(state: State | null): string {
  const item = field(state, "speedKmh");
  if (!item || item.value === null) return "–";
  const age = ageSeconds(item.at);
  const hide = state?.source === "stream" ? 5 : 15;
  if (age > hide) return "–";
  return String(Math.round(Number(item.value)));
}

export function num(state: State | null, id: string, digits = 0): string {
  const item = field(state, id);
  if (!item || item.value === null || item.value === undefined) return "–";
  const value = Number(item.value);
  if (Number.isNaN(value)) return String(item.value);
  return value.toFixed(digits);
}

export function text(state: State | null, id: string): string {
  const item = field(state, id);
  if (!item || item.value === null) return "–";
  return String(item.value);
}

export function clock(date = new Date()): string {
  return date.toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function arrivalClock(state: State | null): string {
  const minutes = field(state, "minutesToArrival");
  if (!minutes || minutes.value === null) return "–";
  const at = new Date(Date.now() + Number(minutes.value) * 60_000);
  return clock(at);
}

export function ageLabel(at: string | null): string {
  const age = Math.round(ageSeconds(at));
  if (age > 9000) return "saknas";
  return `${age} s sedan`;
}
