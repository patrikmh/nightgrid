import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { TWO_STEP } from "./commands";
import { field, num, reading, text, word } from "./format";
import { CellBar } from "./instruments/Bars";
import { CommandKey } from "./Key";
import { useNight } from "./store";
import type { CatalogField, WidgetBlock, WidgetDoc } from "./types";

/** Rimliga ändlägen för mätare. Övriga fält skalas mot sitt högsta värde hittills. */
const TOP: Record<string, number> = {
  speedKmh: 180, powerKw: 250, batteryPct: 100, arrivalBatteryPct: 100, chargeLimit: 100, rangeKm: 500, energyKwh: 75,
  insideTempC: 35, outsideTempC: 35, targetTempC: 28, mediaVolume: 11, tpmsFl: 4, tpmsFr: 4, tpmsRl: 4, tpmsRr: 4,
  chargePowerKw: 250, chargeAmps: 48, packVoltage: 420, packCurrent: 700, seatHeatLeft: 3, seatHeatRight: 3, wheelHeat: 3, heading: 360,
};

function Graph({ id }: { id: string }) {
  const state = useNight((s) => s.state);
  const value = reading(state, id);
  const [points, setPoints] = useState<number[]>([]);
  const seen = useRef(-1);
  useEffect(() => {
    if (value === null || !state || seen.current === state.seq) return;
    seen.current = state.seq;
    setPoints((current) => [...current.slice(-47), value]);
  }, [value, state]);
  const low = Math.min(...points);
  const high = Math.max(...points);
  const range = Math.max(1, high - low);
  const line = points.map((point, i) => `${i ? "L" : "M"}${(i / 47) * 200} ${36 - ((point - low) / range) * 30}`).join("");
  return <svg className="graph" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d={line} vectorEffect="non-scaling-stroke" /></svg>;
}

export function Block({ block, names }: { block: WidgetBlock; names?: Map<string, CatalogField> }) {
  const state = useNight((s) => s.state);
  if (block.command) return <CommandKey name={block.command} confirm arm={TWO_STEP.has(block.command)}>{block.label ?? block.command}</CommandKey>;
  const id = block.field ?? "";
  const info = names?.get(id);
  const label = block.label ?? info?.name ?? id;
  const value = reading(state, id);
  const plain = typeof field(state, id)?.value === "string" || typeof field(state, id)?.value === "boolean";
  return (
    <div className="block" data-color={block.color ?? "text"}>
      <p><span>{label}</span><b>{plain ? word(state, id) : num(state, id, block.decimals ?? 0)}{!plain && info?.unit ? ` ${info.unit}` : ""}</b></p>
      {block.type === "gauge" && !plain && <CellBar value={value === null ? null : Math.max(0, value)} max={TOP[id] ?? Math.max(1, Math.abs(value ?? 1))} cells={24} tone={block.color ?? "text"} label={`${label} ${text(state, id)}`} />}
      {block.type === "graph" && !plain && <Graph id={id} />}
    </div>
  );
}

let catalog: Promise<Map<string, CatalogField>> | null = null;

/** Katalogen ger namn och enhet. Den hämtas en gång och delas av alla widgets. */
function useFields() {
  const [fields, setFields] = useState<Map<string, CatalogField> | undefined>(undefined);
  useEffect(() => {
    let stop = false;
    catalog ??= api<{ fields: CatalogField[] }>("/api/catalog").then((data) => new Map(data.fields.map((item) => [item.id, item])));
    catalog.then((map) => { if (!stop) setFields(map); }).catch(() => { catalog = null; });
    return () => { stop = true; };
  }, []);
  return fields;
}

export function WidgetView({ doc }: { doc: WidgetDoc }) {
  const names = useFields();
  return <section className="widget"><h2>{doc.name}</h2>{doc.blocks.map((block) => <Block key={block.id} block={block} names={names} />)}</section>;
}
