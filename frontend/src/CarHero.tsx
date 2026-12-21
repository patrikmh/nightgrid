import { useEffect, useRef } from "react";
import { beam } from "./beam";
import { Scanner } from "./instruments/Scanner";
import { useNight } from "./store";
import { fit, load, onFrame } from "./ticker";

/** Markens bortre kant, som andel av höjden. Hjulen står en bit framför den. */
const GROUND = 0.585;

/** Gata i regn bakom och under bilen. Kulissen ritas en gång, regnet och det röda ljuset varje bild. */
function Street({ still }: { still: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const back = document.createElement("canvas");
    let key = "";
    let carry = 0;
    const drops = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.9 + Math.random() * 0.8, l: 10 + Math.random() * 16 }));
    const rings = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random(), t: Math.random() }));

    const scenery = (w: number, h: number, dpr: number) => {
      back.width = Math.round(w * dpr);
      back.height = Math.round(h * dpr);
      const c = back.getContext("2d");
      if (!c) return;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const line = h * GROUND;
      const sky = c.createLinearGradient(0, 0, 0, line);
      sky.addColorStop(0, "#040406");
      sky.addColorStop(1, "#10152a");
      c.fillStyle = sky;
      c.fillRect(0, 0, w, line);
      const floor = c.createLinearGradient(0, line, 0, h);
      floor.addColorStop(0, "#0d1120");
      floor.addColorStop(1, "#040406");
      c.fillStyle = floor;
      c.fillRect(0, line, w, h - line);
      let s = 7;
      const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
      let x = -20;
      while (x < w + 20) {
        const bw = 34 + rnd() * 62;
        const bh = h * (0.16 + rnd() * 0.36);
        c.fillStyle = rnd() > 0.5 ? "#070914" : "#090c1a";
        c.fillRect(x, line - bh, bw, bh);
        for (let wy = line - bh + 8; wy < line - 8; wy += 11) {
          for (let wx = x + 6; wx < x + bw - 8; wx += 10) {
            const p = rnd();
            if (p > 0.17) continue;
            c.fillStyle = p < 0.1 ? "rgba(255,184,104,.4)" : "rgba(130,156,255,.32)";
            c.fillRect(wx, wy, 4, 5);
          }
        }
        x += bw + rnd() * 12;
      }
      c.globalCompositeOperation = "lighter";
      // Neonskyltar och lyktor ur fokus, med spegling i asfalten.
      const lights: [number, number, number, string][] = [
        [0.07, 0.4, 46, "255,150,60"], [0.17, 0.5, 26, "110,140,255"], [0.27, 0.36, 20, "255,150,60"],
        [0.74, 0.38, 24, "110,140,255"], [0.85, 0.5, 40, "255,150,60"], [0.95, 0.34, 30, "255,70,60"],
      ];
      for (const [lx, ly, r, rgb] of lights) {
        const px = lx * w;
        const g = c.createRadialGradient(px, ly * h, 0, px, ly * h, r * 1.7);
        g.addColorStop(0, `rgba(${rgb},.62)`);
        g.addColorStop(0.35, `rgba(${rgb},.2)`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = g;
        c.fillRect(px - r * 2, ly * h - r * 2, r * 4, r * 4);
        const m = c.createLinearGradient(0, line, 0, h);
        m.addColorStop(0, `rgba(${rgb},.3)`);
        m.addColorStop(1, `rgba(${rgb},0)`);
        c.fillStyle = m;
        // Tunna, oregelbundna strimmor: så ser ljus ut i ett ytskikt av vatten.
        for (let yy = line; yy < h; yy += 1.5 + rnd() * 3) {
          const away = (yy - line) / (h - line);
          const ww = r * (0.5 + rnd() * 0.75) * (0.75 + away * 0.6);
          c.globalAlpha = 0.35 + rnd() * 0.65;
          c.fillRect(px - ww / 2 + (rnd() - 0.5) * (3 + away * 14), yy, ww, 1 + away * 1.6);
        }
        c.globalAlpha = 1;
      }
      // Motljus, så att bilens siluett syns.
      const halo = c.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, h * 0.72);
      halo.addColorStop(0, "rgba(86,108,196,.42)");
      halo.addColorStop(0.5, "rgba(60,78,160,.14)");
      halo.addColorStop(1, "rgba(40,50,120,0)");
      c.fillStyle = halo;
      c.fillRect(0, 0, w, line);
    };

    const draw = (step: number) => {
      const { w, h, dpr } = fit(node, 1.25);
      if (w < 2 || h < 2) return;
      const next = `${w}x${h}@${dpr}`;
      if (next !== key) {
        key = next;
        scenery(w, h, dpr);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      const line = h * GROUND;
      // Skannerns ljus på marken framför bilen.
      const spread = Math.min(w * 0.17, h * 0.34);
      const cx = w / 2 + (beam.x - 0.5) * 2 * spread;
      ctx.save();
      ctx.translate(cx, h * 0.72);
      ctx.scale(1, 0.3);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.55);
      pool.addColorStop(0, `rgba(255,46,30,${0.5 * beam.level})`);
      pool.addColorStop(0.4, `rgba(255,30,22,${0.15 * beam.level})`);
      pool.addColorStop(1, "rgba(255,20,20,0)");
      ctx.fillStyle = pool;
      ctx.fillRect(-h, -h * 0.55, h * 2, h * 1.2);
      ctx.restore();

      if (!still) {
        ctx.strokeStyle = "rgba(176,192,255,.2)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const drop of drops) {
          drop.y += (drop.v * step) / 620;
          if (drop.y > 1.05) { drop.y = -0.05; drop.x = Math.random(); }
          const x = drop.x * w;
          const y = drop.y * h;
          ctx.moveTo(x, y);
          ctx.lineTo(x - drop.l * 0.12, y + drop.l);
        }
        ctx.stroke();
        for (const ring of rings) {
          ring.t += step / 700;
          if (ring.t > 1) { ring.t = 0; ring.x = Math.random(); ring.y = Math.random(); }
          const near = 0.3 + ring.y * 0.7;
          ctx.strokeStyle = `rgba(176,192,255,${0.32 * (1 - ring.t)})`;
          ctx.beginPath();
          ctx.ellipse(ring.x * w, line + 8 + ring.y * (h - line - 12), 13 * ring.t * near + 0.5, 4 * ring.t * near + 0.2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-over";
    };

    if (still) {
      draw(0);
      const watch = new ResizeObserver(() => draw(0));
      watch.observe(node);
      return () => watch.disconnect();
    }
    return onFrame((_, dt) => {
      carry += dt;
      if (carry < (load.slow ? 60 : 30)) return;
      draw(carry);
      carry = 0;
    });
  }, [still]);
  return <canvas ref={canvas} className="street" aria-hidden="true" />;
}

/** Högra halvan av en egen, låg crossover framifrån. Den speglas till en hel bil. */
function Half() {
  return (
    <>
      <path d="M150 262h44q8 0 8 10v36q0 10-9 10h-34q-9 0-9-10z" fill="#030304" stroke="#20263a" />
      <path d="M0 44C54 44 88 47 104 55C126 78 143 104 156 130C178 137 196 148 203 166C210 190 211 226 206 262C203 280 196 290 184 292L0 296Z" fill="url(#body)" />
      <path d="M0 56C50 56 80 58 95 64C113 84 128 106 139 128C100 133 50 135 0 135Z" fill="url(#glass)" />
      <path d="M40 56L74 60L30 134L0 135V120Z" fill="#7f93e0" opacity=".07" />
      <path d="M0 44C54 44 88 47 104 55C126 78 143 104 156 130C178 137 196 148 203 166" fill="none" stroke="#8b9ce0" strokeWidth="1.8" opacity=".85" />
      <path d="M156 130C178 137 196 148 203 166C210 190 211 226 206 262" fill="none" stroke="#4d5a94" strokeWidth="1.3" />
      <path d="M0 141C60 141 112 139 146 135C158 146 170 154 188 160" fill="none" stroke="#3b4674" strokeWidth="1.2" />
      <path d="M34 143C52 158 70 170 92 178" fill="none" stroke="#2b3356" strokeWidth="1.2" />
      <path d="M155 122C160 108 174 102 196 103C205 104 208 112 206 120C204 128 190 131 168 131Z" fill="#090b13" stroke="#5a69ad" strokeWidth="1.2" />
      <path d="M0 184C44 184 78 185 104 189L110 211C76 214 40 215 0 215Z" fill="#020203" stroke="#232a45" />
      <path d="M0 236C44 236 84 235 118 232L134 268C96 274 50 276 0 276Z" fill="#030305" stroke="#1c2238" />
      <path d="M0 250C48 250 88 249 126 246M0 262C50 262 92 260 131 257" fill="none" stroke="#12162a" strokeWidth="2" />
      <path d="M148 236C164 233 182 226 196 216L193 246C182 254 166 258 152 258Z" fill="#050609" stroke="#1c2238" />
      <path d="M118 184C146 182 174 174 199 162C201 170 201 176 199 182C178 192 150 198 122 198Z" fill="#06070d" stroke="#3a4570" />
      <path className="lamp" d="M124 190C150 189 175 182 197 171" fill="none" strokeWidth="3.4" strokeLinecap="round" />
    </>
  );
}

function Body() {
  return <><g transform="translate(440 0)"><Half /></g><g transform="translate(440 0) scale(-1 1)"><Half /></g></>;
}

export function CarHero() {
  const calm = useNight((s) => s.calm);
  const flashes = useNight((s) => s.flashes);
  const lamps = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!flashes || !lamps.current) return;
    lamps.current.querySelectorAll(".beamglow, .lamp").forEach((node) => {
      node.animate([{ opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }, { opacity: 0.1 }, { opacity: 1 }], { duration: 760 });
    });
  }, [flashes]);
  return (
    <div className="hero">
      <Street still={calm} />
      <div className="car">
        <svg ref={lamps} viewBox="0 0 880 440" aria-hidden="true">
          <defs>
            <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1a2140" /><stop offset=".36" stopColor="#101429" /><stop offset=".62" stopColor="#0a0c17" /><stop offset="1" stopColor="#040507" />
            </linearGradient>
            <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#0a0d1a" /><stop offset="1" stopColor="#161d3c" />
            </linearGradient>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#000" /><stop offset=".3" stopColor="#000" /><stop offset="1" stopColor="#aaa" />
            </linearGradient>
            <mask id="wet" maskUnits="userSpaceOnUse" x="0" y="0" width="880" height="320"><rect width="880" height="320" fill="url(#fade)" /></mask>
            <radialGradient id="flare"><stop offset="0" stopColor="#e6f6ff" stopOpacity=".8" /><stop offset=".25" stopColor="#a8d4ff" stopOpacity=".26" /><stop offset="1" stopColor="#86b8ff" stopOpacity="0" /></radialGradient>
          </defs>
          <ellipse cx="440" cy="316" rx="236" ry="15" fill="#000" opacity=".8" />
          <g transform="translate(0 634) scale(1 -1)" opacity=".85"><g mask="url(#wet)"><Body /></g></g>
          <Body />
          <g className="beamglow"><ellipse cx="604" cy="181" rx="86" ry="42" fill="url(#flare)" /><ellipse cx="276" cy="181" rx="86" ry="42" fill="url(#flare)" /></g>
        </svg>
        <Scanner cells={26} pad={5} className="nose" />
      </div>
    </div>
  );
}
