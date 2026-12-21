import { useEffect, useRef } from "react";
import { beam, glowAt } from "../beam";
import { fit, onFrame } from "../ticker";

/** Glöd → rött → vitglödgat. En färg per ljusnivå räknas ut en gång. */
const HEAT = Array.from({ length: 65 }, (_, i) => {
  const t = i / 64;
  const hot = Math.max(0, (t - 0.72) / 0.28);
  const r = 40 + 215 * Math.min(1, t * 1.5);
  const g = 9 + 46 * t + 165 * hot * hot;
  const b = 9 + 30 * t + 140 * hot * hot;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
});

type Props = { cells?: number; pad?: number; className?: string };

export function Scanner({ cells = 0, pad = 6, className = "scanner" }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    return onFrame((now) => {
      const { w, h, dpr } = fit(node, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const count = cells || Math.max(16, Math.round(w / 13));
      const step = (w - pad * 2) / count;
      const top = pad;
      const tall = h - pad * 2;

      if (beam.mode !== "dark" && beam.mode !== "fail") {
        const cx = pad + beam.x * (w - pad * 2);
        const reach = Math.max(60, w * 0.16);
        const halo = ctx.createRadialGradient(cx, h / 2, 0, cx, h / 2, reach);
        halo.addColorStop(0, `rgba(255,50,36,${0.42 * beam.level})`);
        halo.addColorStop(1, "rgba(255,50,36,0)");
        ctx.fillStyle = halo;
        ctx.fillRect(cx - reach, 0, reach * 2, h);
      }
      for (let i = 0; i < count; i += 1) {
        const glow = glowAt((i + 0.5) / count, now);
        ctx.fillStyle = HEAT[Math.round(Math.min(1, glow) * 64)];
        ctx.fillRect(pad + i * step + 1, top, step - 2, tall);
      }
    });
  }, [cells, pad]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
