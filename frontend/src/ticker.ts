import { useEffect, useRef, useState } from "react";

/** En enda bildloop för alla instrument. Den stannar när ingen lyssnar eller när sidan är dold. */
type Frame = (now: number, dt: number) => void;

const listeners = new Set<Frame>();
let raf = 0;
let last = 0;
let strain = 0;

export const load = { slow: false };

function tick(now: number) {
  const gap = now - last;
  const dt = Math.min(80, gap);
  last = now;
  // Bilens webbläsare delar GPU med resten av bilen. Blir bilderna långa går ytorna ned i upplösning.
  // Långa hopp (dold flik, omladdning) räknas inte som belastning.
  if (gap > 40 && gap < 400) strain += 1;
  else strain = Math.max(0, strain - 0.5);
  if (strain > 90) load.slow = true;
  for (const listener of [...listeners]) listener(now, dt);
  raf = listeners.size > 0 && !document.hidden ? requestAnimationFrame(tick) : 0;
}

function wake() {
  if (raf || document.hidden || listeners.size === 0) return;
  last = performance.now();
  raf = requestAnimationFrame(tick);
}

document.addEventListener("visibilitychange", wake);

export function onFrame(listener: Frame): () => void {
  listeners.add(listener);
  wake();
  return () => { listeners.delete(listener); };
}

/** Låter ett värde glida mot målet. Komponenten ritas bara om när det avrundade värdet ändras. */
export function useGlide(target: number, decimals: number, still: boolean, ms = 520): number {
  const factor = 10 ** decimals;
  const snap = (value: number) => Math.round(value * factor) / factor;
  const [shown, setShown] = useState(() => snap(target));
  const from = useRef(target);
  useEffect(() => {
    if (still || !Number.isFinite(target) || !Number.isFinite(from.current)) {
      from.current = target;
      setShown(snap(target));
      return;
    }
    const start = from.current;
    if (start === target) return;
    const t0 = performance.now();
    const stop = onFrame((now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / ms));
      const value = start + (target - start) * (1 - (1 - p) ** 3);
      from.current = value;
      setShown(snap(value));
      if (p >= 1) stop();
    });
    return stop;
  }, [target, still, ms]);
  return shown;
}

/** Anpassar en canvas till sin yta och returnerar storleken i CSS-pixlar. */
export function fit(node: HTMLCanvasElement, maxDpr: number): { w: number; h: number; dpr: number; changed: boolean } {
  const w = Math.max(1, node.clientWidth);
  const h = Math.max(1, node.clientHeight);
  const dpr = load.slow ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr);
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  const changed = node.width !== pw || node.height !== ph;
  if (changed) {
    node.width = pw;
    node.height = ph;
  }
  return { w, h, dpr, changed };
}
