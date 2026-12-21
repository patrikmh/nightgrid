import { useEffect, useState } from "react";
import { command, setScenario } from "./commands";
import { ageLabel, clock, field, freshness, liveSpeed, num, reading, sv, text } from "./format";
import { CellBar } from "./instruments/Bars";
import { PowerSweep } from "./instruments/PowerSweep";
import { Scanner } from "./instruments/Scanner";
import { SegNumber } from "./instruments/Segments";
import { VoiceBox } from "./instruments/VoiceBox";
import { Key } from "./Key";
import { NeonRoad } from "./NeonRoad";
import { Climate, ClimateKeys, Media, Progress, Seat, Transport, Trip, Volume, useVoice } from "./panels";
import { useNight } from "./store";

const VIEWS: [string, string][] = [["KÖR", "Kör"], ["MEDIA", "Media"], ["KLIMAT", "Klimat"]];

export const SCENARIOS: Record<string, string> = {
  city: "Stad", highway: "Motorväg", regen: "Återvinning", supercharge: "Supercharger", parked: "Parkerad",
  asleep: "Bilen sover", offline: "Offline", missing: "Värden saknas", command_fail: "Kommandofel",
};

export function useClock() {
  const [now, setNow] = useState(clock());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clock()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** Hur färsk bildatan är. I simulatorn är det också vägen till scenarierna. */
export function Status() {
  const state = useNight((s) => s.state);
  const setDialog = useNight((s) => s.setDialog);
  const dialog = useNight((s) => s.dialog);
  const at = field(state, "speedKmh")?.at ?? field(state, "gear")?.at ?? null;
  const live = freshness(state, at);
  const words = { live: "Direkt", stale: `För ${ageLabel(at)}`, asleep: "Sover", offline: "Offline", missing: "Ingen data" };
  const body = <><i />{state?.source === "sim" && live === "live" ? "Simulator" : words[live]}</>;
  if (state?.source !== "sim") return <span className="pill" data-live={live}>{body}</span>;
  return <button className="pill" data-live={live} aria-expanded={dialog === "scenario"} onClick={() => setDialog(dialog === "scenario" ? null : "scenario")}>{body}</button>;
}

export function ScenarioSheet() {
  const scenario = useNight((s) => s.state?.scenario);
  const setDialog = useNight((s) => s.setDialog);
  return (
    <div className="sheet" role="dialog" aria-label="Välj scenario">
      {Object.entries(SCENARIOS).map(([id, name]) => (
        <Key key={id} on={id === scenario} onPress={() => { void setScenario(id); setDialog(null); }}>{name}</Key>
      ))}
    </div>
  );
}

function Gear() {
  const gear = useNight((s) => text(s.state, "gear"));
  return <span className="gear" role="img" aria-label={`Växel ${gear}`}>{["P", "R", "N", "D"].map((item) => <b key={item} className={item === gear ? "on" : ""}>{item}</b>)}</span>;
}

/** Vad systemet säger, annars vad som spelas. */
export function Line() {
  const state = useNight((s) => s.state);
  const reply = useNight((s) => s.reply);
  if (reply) return <div className="line said" key={reply.id} data-kind={reply.kind} role="status"><strong>{reply.text}</strong></div>;
  return <div className="line" key="media"><strong>{text(state, "mediaTitle")}</strong><span>{text(state, "mediaArtist")}</span><Progress /></div>;
}

export function Drive() {
  const { state, calm, boot, view, dialog, setView } = useNight();
  const speed = liveSpeed(state);
  const power = reading(state, "powerKw");
  const regen = (power ?? 0) < -0.5;
  const voice = useVoice();
  const now = useClock();
  const connectivity = state?.connectivity;
  const shown = VIEWS.some(([id]) => id === view) ? view : "KÖR";
  return (
    <section className={regen ? "drive-grid regen" : "drive-grid"}>
      <header className="top">
        <b className="time">{now}</b>
        <span>{num(state, "outsideTempC")}° ute</span>
        <Status />
        <span className="grow" />
        <Gear />
        <CellBar value={reading(state, "batteryPct")} max={100} cells={12} tone="amber" still={calm} label={`Batteri ${num(state, "batteryPct")} procent`} />
        <b>{num(state, "batteryPct")} %</b>
        <b>{num(state, "rangeKm")} km</b>
      </header>
      <section className="stage">
        <NeonRoad speed={speed ?? 0} lean={reading(state, "latAccel") ?? 0} regen={regen} still={calm} />
        <PowerSweep power={power} still={calm} test={boot} />
        <div className="speed">
          <SegNumber value={speed} digits={3} unit="kilometer i timmen" tone={regen ? "green" : "red"} still={calm} test={boot} />
          <p><b>km/h</b><span data-regen={regen || undefined}>{power === null ? "– kW" : `${sv(Math.abs(power))} kW`}</span></p>
        </div>
        {connectivity === "asleep" && <div className="notice"><h2>Bilen sover</h2><p>Värdena är från senaste körningen.</p><Key watch="wake" onPress={() => void command("wake")}>Väck bilen</Key></div>}
        {connectivity === "offline" && <div className="notice"><h2>Ingen kontakt med bilen</h2><p>{state?.notice || "Knapparna är låsta tills bilen är online igen."}</p></div>}
        {dialog === "scenario" && <ScenarioSheet />}
      </section>
      <aside className="side" key={shown}>
        {shown === "MEDIA" ? <Media /> : shown === "KLIMAT" ? <Climate /> : <Trip />}
      </aside>
      <Scanner />
      <section className="media-strip">
        <VoiceBox mode={voice} still={calm} rows={8} />
        <Line />
        <Transport />
        <nav className="cluster" aria-label="Vyer">
          {VIEWS.map(([id, name]) => <Key key={id} on={shown === id} onPress={() => setView(id)}>{name}</Key>)}
        </nav>
      </section>
      <footer className="dock"><ClimateKeys /><Seat /><Volume /></footer>
    </section>
  );
}
