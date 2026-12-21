import { useEffect, useRef } from "react";
import { beam } from "./beam";
import { fit, load, onFrame } from "./ticker";

type RoadProps = { speed: number; lean: number; regen: boolean; still: boolean };

/** Var horisonten ligger, som andel av ytans höjd. CSS placerar siffrorna ovanför samma linje. */
export const HORIZON = 0.665;
const FAR = 15;
const HEIGHT = 1.0;
const DASH = 3;
const LAMP = 9;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Samma stad varje gång: ett litet fröat slumptal. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Himmel, stad och våt asfalt står still och ritas bara om när ytan eller läget ändras. */
function paintCity(node: HTMLCanvasElement, w: number, h: number, dpr: number, regen: boolean) {
  node.width = Math.round(w * dpr);
  node.height = Math.round(h * dpr);
  const ctx = node.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const line = h * HORIZON;
  const sky = ctx.createLinearGradient(0, 0, 0, line);
  sky.addColorStop(0, "#040406");
  sky.addColorStop(0.55, "#06070d");
  sky.addColorStop(1, regen ? "#0c2417" : "#141b33");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, line);
  const road = ctx.createLinearGradient(0, line, 0, h);
  road.addColorStop(0, regen ? "#0b1a12" : "#0d1222");
  road.addColorStop(0.35, "#07080d");
  road.addColorStop(1, "#050507");
  ctx.fillStyle = road;
  ctx.fillRect(0, line, w, h - line);

  const rnd = random(22);
  let x = -10;
  while (x < w + 10) {
    const bw = 9 + rnd() * 22;
    const centre = 1 - Math.min(1, Math.abs(x + bw / 2 - w / 2) / (w * 0.5));
    const bh = (0.05 + rnd() * 0.09 + centre * 0.05 * rnd()) * h;
    ctx.fillStyle = rnd() > 0.5 ? "#070914" : "#090c19";
    ctx.fillRect(x, line - bh, bw, bh);
    for (let wy = line - bh + 3; wy < line - 3; wy += 4) {
      for (let wx = x + 2.5; wx < x + bw - 2.5; wx += 4) {
        const p = rnd();
        if (p > 0.2) continue;
        ctx.fillStyle = p < 0.12 ? "rgba(255,190,110,.5)" : "rgba(140,170,255,.42)";
        ctx.fillRect(wx, wy, 1.4, 1.8);
      }
    }
    // Husens ljus dras ut i den våta vägbanan.
    if (rnd() > 0.45) {
      const warm = rnd() > 0.5;
      const smear = ctx.createLinearGradient(0, line, 0, line + bh * 1.9);
      smear.addColorStop(0, warm ? "rgba(255,170,90,.16)" : "rgba(110,140,255,.18)");
      smear.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = smear;
      ctx.fillRect(x + bw * 0.25, line, bw * 0.5, bh * 1.9);
    }
    x += bw + rnd() * 5;
  }
  ctx.fillStyle = regen ? "rgba(125,255,122,.55)" : "rgba(120,140,220,.35)";
  ctx.fillRect(0, line - 0.5, w, 1);
}

let lampSprite: HTMLCanvasElement | null = null;
function sprite(): HTMLCanvasElement {
  if (lampSprite) return lampSprite;
  const node = document.createElement("canvas");
  node.width = node.height = 64;
  const ctx = node.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,240,214,1)");
    g.addColorStop(0.12, "rgba(255,190,104,.8)");
    g.addColorStop(0.45, "rgba(255,140,50,.16)");
    g.addColorStop(1, "rgba(255,120,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  lampSprite = node;
  return node;
}

/**
 * Våt nattväg i perspektiv. Bara vägmarkeringar och gatlyktor rör sig, i takt med hastigheten.
 * Skannerns ljus faller på asfalten närmast bilen.
 */
export function NeonRoad(props: RoadProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  live.current = props;

  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const city = document.createElement("canvas");
    let cityKey = "";
    let offset = 0;
    let carry = 0;
    let bend = 0;
    let still = "";

    const draw = () => {
      const { regen } = live.current;
      const { w, h, dpr } = fit(node, 1.5);
      if (w < 2 || h < 2) return;
      const key = `${w}x${h}@${dpr}${regen}`;
      if (key !== cityKey) {
        cityKey = key;
        paintCity(city, w, h, dpr, regen);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(city, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const line = h * HORIZON;
      const drop = h - line;
      const wide = Math.min(w * 0.46, drop * 2.1);
      const at = (lane: number, z: number) => ({
        x: w / 2 + (lane * wide) / z + bend * wide * 0.32 * (1 - 1 / z) ** 2,
        y: line + (HEIGHT * drop) / z,
      });
      const fade = (z: number) => clamp(1.15 - z / FAR, 0, 1);

      ctx.globalCompositeOperation = "lighter";

      // Skannerns rött på vägen, närmast bilen.
      if (beam.level > 0.02) {
        const cx = w * (0.08 + 0.84 * beam.x);
        const reach = w * 0.34;
        ctx.save();
        ctx.translate(cx, h);
        ctx.scale(1, drop / reach * 0.95);
        const spill = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
        spill.addColorStop(0, `rgba(255,44,30,${0.42 * beam.level})`);
        spill.addColorStop(0.4, `rgba(255,30,24,${0.14 * beam.level})`);
        spill.addColorStop(1, "rgba(255,20,20,0)");
        ctx.fillStyle = spill;
        ctx.fillRect(-reach, -reach, reach * 2, reach);
        ctx.restore();
      }

      // Kantlinjer.
      ctx.lineCap = "butt";
      for (const lane of [-1.12, 1.12]) {
        let from = at(lane, 1);
        for (let i = 1; i <= 16; i += 1) {
          const z = 1 + (FAR - 1) * (i / 16) ** 2;
          const to = at(lane, z);
          ctx.strokeStyle = regen ? `rgba(125,255,122,${0.6 * fade(z)})` : `rgba(168,184,255,${0.5 * fade(z)})`;
          ctx.lineWidth = Math.max(0.7, 3.4 / z);
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
          from = to;
        }
      }

      // Mittlinje.
      for (let z = DASH - (offset % DASH); z < FAR; z += DASH) {
        const near = Math.max(1, z);
        const far = z + 1;
        if (far <= 1) continue;
        const a = at(-0.022, near);
        const b = at(0.022, near);
        const c = at(0.022, far);
        const d = at(-0.022, far);
        ctx.fillStyle = regen ? `rgba(150,255,140,${0.9 * fade(z)})` : `rgba(226,232,255,${0.85 * fade(z)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.fill();
      }

      // Gatlyktor med spegling i vägen.
      const glow = sprite();
      for (let z = LAMP - (offset % LAMP); z < FAR + 6; z += LAMP / 2) {
        if (z < 0.7) continue;
        const side = Math.round((z + (offset % LAMP)) / (LAMP / 2)) % 2 ? 1 : -1;
        const foot = at(side * 1.75, z);
        const tall = (drop * 1.05) / z;
        const size = Math.min(70, 46 / z + 5);
        const power = clamp(1.4 - z / (FAR + 6), 0, 1) * clamp((z - 0.7) * 2, 0, 1);
        const top = foot.y - tall;
        const headX = foot.x - side * tall * 0.26;
        ctx.globalAlpha = 0.5 * power;
        ctx.strokeStyle = "#2c3350";
        ctx.lineWidth = Math.max(0.6, 2.2 / z);
        ctx.beginPath();
        ctx.moveTo(foot.x, foot.y);
        ctx.lineTo(foot.x, top + 2);
        ctx.lineTo(headX, top);
        ctx.stroke();
        ctx.globalAlpha = power;
        ctx.drawImage(glow, headX - size / 2, top - size / 2, size, size);
        ctx.globalAlpha = 0.36 * power;
        ctx.drawImage(glow, headX - size * 0.22, foot.y - size * 0.2, size * 0.44, tall * 1.25 + size * 0.5);
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = "source-over";
    };

    return onFrame((_, dt) => {
      const { speed, lean, regen, still: frozen } = live.current;
      if (frozen) {
        const key = `${node.clientWidth}x${node.clientHeight}${regen}${beam.level > 0.6}`;
        if (key !== still) {
          still = key;
          bend = 0;
          offset = 1.2;
          draw();
        }
        return;
      }
      still = "";
      carry += dt;
      if (carry < (load.slow ? 60 : 30)) return;
      const step = carry;
      carry = 0;
      offset += (step / 1000) * (speed / 3.6) * 0.24;
      bend += (clamp(lean, -1.4, 1.4) - bend) * (1 - Math.exp(-step / 500));
      draw();
    });
  }, []);

  return <canvas ref={canvas} className="road" aria-hidden="true" />;
}
