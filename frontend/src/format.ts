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
  return sv(value, digits);
}

/** Svenskt decimaltecken och riktigt minustecken. */
export function sv(value: number, digits = 0): string {
  return value.toFixed(digits).replace(".", ",").replace("-", "−");
}

/** Fältets värde som tal, eller null när bilen inte har skickat det. */
export function reading(state: State | null, id: string): number | null {
  const value = field(state, id)?.value;
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isNaN(number) ? null : number;
}

/** Hastigheten, eller null när den är för gammal för att visas. */
export function liveSpeed(state: State | null): number | null {
  return showSpeed(state) === "–" ? null : reading(state, "speedKmh");
}

const WORDS: Record<string, string> = {
  true: "Ja", false: "Nej", on: "På", off: "Av", closed: "Stängd", open: "Öppen", vent: "Vädring",
  Playing: "Spelar", Paused: "Pausad", Stopped: "Stoppad",
  Charging: "Laddar", Disconnected: "Inte ansluten", Complete: "Klar", NoPower: "Ingen ström", Starting: "Startar",
};

/** Bilens egna ord på svenska. Okända ord visas som de är. */
export function word(state: State | null, id: string): string {
  const raw = text(state, id);
  return WORDS[raw] ?? raw;
}

export function minutes(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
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
