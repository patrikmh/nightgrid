import { useEffect, useRef } from "react";
import { fit, onFrame } from "../ticker";

export type VoiceMode = "quiet" | "music" | "speak" | "fail";

/** Tre ljuspelare som växer från mitten. Rött när systemet svarar, bärnsten när musiken spelar. */
export function VoiceBox({ mode, still, rows = 9, className = "voice" }: { mode: VoiceMode; still: boolean; rows?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(mode);
  live.current = mode;
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const level = [0, 0, 0];
    const goal = [0, 0, 0];
    let next = 0;
    let since = 0;
    const paint = () => {
      const { w, h, dpr } = fit(node, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const amber = live.current === "music";
      const total = rows * 2 + 1;
      const cell = h / total;
      const colW = w * 0.27;
      const space = (w - colW * 3) / 2;
      for (let c = 0; c < 3; c += 1) {
        const reach = c === 1 ? rows : Math.round(rows * 0.68);
        const lit = level[c] * reach;
        for (let r = -reach; r <= reach; r += 1) {
          const on = Math.abs(r) <= lit;
          const edge = Math.abs(r) / Math.max(1, reach);
          ctx.fillStyle = on
            ? amber ? `rgb(255,${190 - 60 * edge | 0},${70 - 50 * edge | 0})` : `rgb(255,${96 - 50 * edge | 0},${72 - 40 * edge | 0})`
            : amber ? "#2a1c05" : "#2b0b08";
          const gapY = Math.min(2, cell * 0.28);
          ctx.fillRect(c * (colW + space), (r + rows) * cell + gapY / 2, colW, cell - gapY);
        }
      }
    };
    if (still) {
      const base = live.current === "quiet" ? 0 : 0.5;
      level[0] = level[2] = base * 0.7;
      level[1] = base;
      paint();
      const watch = new ResizeObserver(paint);
      watch.observe(node);
      return () => watch.disconnect();
    }
    return onFrame((now, dt) => {
      since += dt;
      if (since < 40) return;
      const step = since;
      since = 0;
      const m = live.current;
      if (now > next) {
        // Tal kommer i stavelser med korta pauser. Musik håller en jämnare takt.
        const speak = m === "speak" || m === "fail";
        const pause = speak && Math.random() < 0.16;
        const peak = m === "quiet" || pause ? 0 : speak ? 0.45 + Math.random() * 0.55 : 0.18 + Math.random() * 0.5;
        goal[1] = peak;
        goal[0] = goal[2] = peak * (0.5 + Math.random() * 0.45);
        next = now + (speak ? 70 + Math.random() * 90 : 130 + Math.random() * 110);
      }
      for (let c = 0; c < 3; c += 1) {
        const rate = goal[c] > level[c] ? 45 : 130;
        level[c] += (goal[c] - level[c]) * (1 - Math.exp(-step / rate));
      }
      paint();
    });
  }, [still, rows, still ? mode : ""]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
