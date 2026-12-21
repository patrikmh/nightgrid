import { useEffect, useRef } from "react";
import { onFrame } from "../ticker";

/** Effekt: nollan ligger till vänster om mitten. Återvinning tänds åt vänster i grönt, uttag åt höger i bärnsten och rött. */
const REGEN = 14;
const DRIVE = 34;
const REGEN_KW = 60;
const DRIVE_KW = 250;
const W = 480;
const gap = W / (REGEN + DRIVE);

const BARS = Array.from({ length: REGEN + DRIVE }, (_, i) => {
  const side = i < REGEN ? (REGEN - i) / REGEN : (i - REGEN + 1) / DRIVE;
  const mid = (i + 0.5) / (REGEN + DRIVE);
  const base = 78 - 26 * Math.sin(Math.PI * mid) ** 0.8;
  const tall = 11 + 27 * side;
  const tone = i < REGEN ? "green" : side < 0.62 ? "amber" : "red";
  return { x: i * gap, y: base - tall, tall, tone };
});

/** Rotskala: vardagskörning ligger på 10–40 kW och ska synas, inte bara fullgas. */
export function litBars(power: number): number {
  return power >= 0
    ? Math.min(DRIVE, Math.sqrt(power / DRIVE_KW) * DRIVE)
    : -Math.min(REGEN, Math.sqrt(-power / REGEN_KW) * REGEN);
}

const tick = (kw: number) => REGEN * gap + litBars(kw) * gap;

export function PowerSweep({ power, still, test }: { power: number | null; still: boolean; test: boolean }) {
  const group = useRef<SVGGElement>(null);
  const goal = useRef(0);
  const at = useRef(0);
  goal.current = test ? DRIVE : litBars(power ?? 0);
  const settle = useRef<() => void>(() => undefined);

  useEffect(() => {
    const nodes = group.current ? Array.from(group.current.children) : [];
    let painted = NaN;
    const paint = () => {
      const lit = Math.round(at.current);
      if (lit === painted) return;
      painted = lit;
      nodes.forEach((node, i) => {
        const on = i < REGEN ? REGEN - i <= -lit : i - REGEN < lit;
        node.classList.toggle("on", on);
      });
    };
    settle.current = () => { at.current = goal.current; paint(); };
    paint();
    if (still) { settle.current(); return; }
    return onFrame((_, dt) => {
      at.current += (goal.current - at.current) * (1 - Math.exp(-dt / 150));
      paint();
    });
  }, [still]);
  useEffect(() => { if (still) settle.current(); });

  return (
    <svg className="sweep" viewBox={`-6 0 ${W + 12} 106`} role="img" aria-label={power === null ? "Effekt saknas" : `Effekt ${Math.round(power)} kilowatt`}>
      <g ref={group}>
        {BARS.map((b, i) => <rect key={i} x={b.x + 1.4} y={b.y} width={gap - 2.8} height={b.tall} data-tone={b.tone} />)}
      </g>
      <g className="ticks">
        <text x={tick(-30)} y={104}>−30</text>
        <text x={tick(0)} y={92}>0</text>
        <text x={tick(20)} y={80}>20</text>
        <text x={tick(80)} y={81}>80</text>
        <text x={tick(180)} y={98}>180</text>
      </g>
    </svg>
  );
}
