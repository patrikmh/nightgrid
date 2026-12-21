import type { CSSProperties } from "react";
import { useGlide } from "../ticker";

/** Sjusegmentssiffror. Släckta segment syns svagt, som på en riktig display. */
const ON: Record<string, string> = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd",
  "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "",
};
const T = 13;
const W = 60;
const H = 108;
const G = 1.6;
const half = T / 2;

function bar(x: number, y: number, length: number, vertical: boolean): string {
  const a = half + G;
  return vertical
    ? `M${x} ${y + a}l${half} ${-half}l${half} ${half}V${y + length - a}l${-half} ${half}l${-half} ${-half}Z`
    : `M${x + a} ${y}l${-half} ${half}l${half} ${half}H${x + length - a}l${half} ${-half}l${-half} ${-half}Z`;
}
const span = W - T;
const rise = (H - T) / 2;
const PATHS: Record<string, string> = {
  a: bar(half, 0, span, false),
  g: bar(half, rise, span, false),
  d: bar(half, rise * 2, span, false),
  f: bar(0, half, rise, true),
  b: bar(W - T, half, rise, true),
  e: bar(0, half + rise, rise, true),
  c: bar(W - T, half + rise, rise, true),
};
const NAMES = Object.keys(PATHS);

type SegProps = { text: string; label: string; tone?: string; className?: string };

/** Visar siffror, bindestreck, kolon, punkt och komma. */
export function Segments({ text, label, tone = "red", className = "" }: SegProps) {
  const glyphs: { char: string; point: boolean; colon: boolean }[] = [];
  for (const char of text) {
    if (char === "." || char === ",") {
      const before = glyphs[glyphs.length - 1];
      if (before) before.point = true;
    } else glyphs.push({ char, point: false, colon: char === ":" });
  }
  let x = 0;
  const placed = glyphs.map((glyph) => {
    const at = x;
    x += glyph.colon ? 26 : W + 15 + (glyph.point ? 9 : 0);
    return { ...glyph, at };
  });
  const width = Math.max(1, x - 15);
  const lean = H * 0.14;
  return (
    <svg
      className={`seg ${className}`}
      data-tone={tone}
      viewBox={`0 0 ${width + lean + 4} ${H}`}
      style={{ "--ratio": (width + lean + 4) / H } as CSSProperties}
      role="img"
      aria-label={label}
    >
      <g transform={`translate(${lean} 0) skewX(-8)`}>
        {placed.map((glyph, index) => {
          // Nyckeln räknas från höger, så att entalet behåller sina segment när ett tiotal tillkommer.
          const key = placed.length - index;
          if (glyph.colon) return <g key={key} transform={`translate(${glyph.at} 0)`} className="lit"><rect x="1" y="30" width="11" height="11" /><rect x="1" y="67" width="11" height="11" /></g>;
          const on = ON[glyph.char] ?? "";
          return (
            <g key={key} transform={`translate(${glyph.at} 0)`}>
              {NAMES.map((name) => <path key={name} d={PATHS[name]} className={on.includes(name) ? "s on" : "s"} />)}
              {glyph.point && <rect className="s on" x={W + 3} y={H - 12} width="12" height="12" />}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

type NumberProps = { value: number | null; digits: number; decimals?: number; unit: string; tone?: string; className?: string; still?: boolean; test?: boolean };

/** Ett mätvärde som glider till nästa värde. `test` tänder alla segment, som bilens lamptest. */
export function SegNumber({ value, digits, decimals = 0, unit, tone, className, still = false, test = false }: NumberProps) {
  const known = value !== null && Number.isFinite(value);
  const shown = useGlide(known ? (value as number) : 0, decimals, still || !known);
  const width = digits + (decimals ? 1 : 0);
  let text: string;
  if (test) text = decimals ? `${"8".repeat(digits - decimals)}.${"8".repeat(decimals)}` : "8".repeat(digits);
  else if (!known) text = "-".repeat(Math.min(2, digits)).padStart(digits, " ");
  else text = shown.toFixed(decimals).padStart(width, " ");
  const label = known ? `${(value as number).toFixed(decimals).replace(".", ",")} ${unit}` : `${unit} saknas`;
  return <Segments text={text} label={label} tone={tone} className={className} />;
}
