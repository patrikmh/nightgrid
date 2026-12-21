import { onFrame } from "./ticker";

/**
 * Skannerns läge. Ett enda svep delas av skannern, vägens reflex och bilens nos,
 * så att allt rött ljus på skärmen kommer från samma lampa.
 */
export type BeamMode = "idle" | "drive" | "charge" | "busy" | "ack" | "fail" | "sleep" | "dark" | "still";

const PERIOD: Record<BeamMode, number> = {
  idle: 2600, drive: 3400, charge: 1700, busy: 760, ack: 420, fail: 420, sleep: 5200, dark: 0, still: 0,
};
const LEVEL: Record<BeamMode, number> = {
  idle: 1, drive: 0.72, charge: 1, busy: 1, ack: 1, fail: 1, sleep: 0.35, dark: 0, still: 0.7,
};

export const beam = {
  mode: "idle" as BeamMode,
  /** 0–2: ut och tillbaka. */
  phase: 0,
  x: 0,
  level: 1,
};

export function setBeam(mode: BeamMode) {
  beam.mode = mode;
}

/** Ljusstyrka 0–1 för en punkt (0–1) längs skannern, med eftersläckning bakom ljuset. */
export function glowAt(c: number, now: number): number {
  const { mode, phase, level } = beam;
  if (mode === "dark") return 0;
  if (mode === "still") return Math.exp(-((c - 0.5) ** 2) / 0.02) * level;
  if (mode === "sleep") return Math.exp(-((c - 0.5) ** 2) / 0.012) * level * (0.55 + 0.45 * Math.sin(now / 1100));
  if (mode === "fail") {
    const edge = Math.min(c, 1 - c);
    return edge < 0.16 && Math.floor(now / 170) % 2 === 0 ? level : 0.06;
  }
  const out = (phase - c + 2) % 2;
  const back = (phase - (2 - c) + 4) % 2;
  const since = Math.min(out, back);
  const until = Math.min(2 - out, 2 - back);
  return Math.max(Math.exp(-since * 5.2), Math.exp(-((until / 0.035) ** 2))) * level;
}

onFrame((_, dt) => {
  const period = PERIOD[beam.mode];
  if (period) beam.phase = (beam.phase + (dt / period) * 2) % 2;
  beam.x = period ? (beam.phase < 1 ? beam.phase : 2 - beam.phase) : 0.5;
  beam.level += (LEVEL[beam.mode] - beam.level) * Math.min(1, dt / 220);
});
