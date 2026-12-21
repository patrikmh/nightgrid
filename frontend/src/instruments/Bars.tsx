import { useEffect, useRef, useState } from "react";
import { field } from "../format";
import { useNight } from "../store";
import { useGlide } from "../ticker";

type CellProps = { value: number | null; max: number; cells: number; tone?: string; mark?: number | null; label: string; still?: boolean; flow?: boolean; markLabel?: string };

/** Segmenterad stapel. Cellerna mellan `mark` och värdet visar det som går åt på vägen, eller det som ska laddas. */
export function CellBar({ value, max, cells, tone = "red", mark = null, label, still = false, flow = false, markLabel }: CellProps) {
  const shown = useGlide(value ?? 0, 1, still);
  const lit = (shown / max) * cells;
  const target = mark === null ? null : (mark / max) * cells;
  return (
    <div className="cells" role="img" aria-label={label} data-flow={flow || undefined}>
      {Array.from({ length: cells }, (_, i) => {
        const on = value !== null && i < Math.round(lit);
        const between = target !== null && value !== null && (on ? i >= Math.round(target) : i < Math.round(target));
        return <i key={i} className={`${on ? "on" : ""} ${between ? (on ? "spent" : "coming") : ""}`} data-tone={tone} style={flow && between ? { animationDelay: `${(i - lit) * 70}ms` } : undefined} />;
      })}
      {target !== null && <b className="mark" style={{ left: `${(target / cells) * 100}%` }}>{markLabel}</b>}
    </div>
  );
}

/** Nivå 0–max som lampor. */
export function Lamps({ level, max, tone = "red" }: { level: number; max: number; tone?: string }) {
  return <span className="lamps" aria-hidden="true">{Array.from({ length: max }, (_, i) => <i key={i} className={i < level ? "on" : ""} data-tone={tone} />)}</span>;
}

/** Effekten den senaste minuten. Uttag uppåt i bärnsten, återvinning nedåt i grönt. */
export function PowerHistory({ bars = 40 }: { bars?: number }) {
  const state = useNight((s) => s.state);
  const raw = field(state, "powerKw")?.value;
  const power = raw === null || raw === undefined ? NaN : Number(raw);
  const [points, setPoints] = useState<number[]>([]);
  const seen = useRef(-1);
  useEffect(() => {
    if (!Number.isFinite(power) || !state || seen.current === state.seq) return;
    seen.current = state.seq;
    setPoints((current) => [...current.slice(1 - bars), power]);
  }, [power, state, bars]);
  const max = Math.max(30, ...points.map(Math.abs));
  const pad = bars - points.length;
  return (
    <svg className="history" viewBox={`0 0 ${bars * 5} 48`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const value = i < pad ? 0 : points[i - pad];
        const tall = Math.max(1.5, (Math.abs(value) / max) * (value < 0 ? 18 : 28));
        return <rect key={i} x={i * 5} y={value < 0 ? 30 : 30 - tall} width="3.6" height={tall} data-tone={i < pad ? "off" : value < 0 ? "green" : "amber"} />;
      })}
    </svg>
  );
}
