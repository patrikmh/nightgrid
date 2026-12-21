import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { CarHero } from "./CarHero";
import { NEEDS_VALUE, command, runScene } from "./commands";
import { ScenarioSheet, Status, useClock } from "./Drive";
import { ageLabel, field, num, reading, sv, text, word } from "./format";
import { Icon } from "./icons";
import { CellBar } from "./instruments/Bars";
import { SegNumber } from "./instruments/Segments";
import { VoiceBox } from "./instruments/VoiceBox";
import { CommandKey, Key } from "./Key";
import { ClimateKeys, Media, Seat, Step, useValue, useVoice } from "./panels";
import { useNight } from "./store";
import type { CatalogCommand } from "./types";
import { WidgetView } from "./WidgetView";

const VIEWS = ["Översikt", "Energi", "Klimat", "Media", "Resor", "Kontroll", "System"];

export function Park() {
  const night = useNight();
  const now = useClock();
  const view = VIEWS.includes(night.view) ? night.view : "Översikt";
  return (
    <section className="park-grid">
      <nav className="rail" aria-label="Vyer">
        <b className="time">{now}</b>
        {VIEWS.map((item) => <Key key={item} on={view === item} onPress={() => night.setView(item)}>{item}</Key>)}
        <Key onPress={() => night.setDialog("builder")}>Bygg widget</Key>
      </nav>
      <section className="board" key={view}>
        {view === "Kontroll" ? <Controls /> : view === "System" ? <System /> : view === "Energi" ? <Energy /> : view === "Resor" ? <Trips /> : view === "Klimat" ? <ClimateBoard /> : view === "Media" ? <Media large /> : <Overview />}
      </section>
      <Voice />
      {night.dialog === "scenario" && <ScenarioSheet />}
    </section>
  );
}

/** Röstmodulen: det systemet säger och vad som har hänt. */
function Voice() {
  const calm = useNight((s) => s.calm);
  const reply = useNight((s) => s.reply);
  const events = useNight((s) => s.events);
  const climateOn = useNight((s) => field(s.state, "climateOn")?.value === true);
  const mode = useVoice();
  return (
    <aside className="log">
      <header><Status /></header>
      <VoiceBox mode={mode === "music" ? "quiet" : mode} still={calm} rows={11} className="voice tall" />
      <p className="saying" key={reply?.id ?? 0} data-kind={reply?.kind} role="status">{reply?.text ?? "Redo"}</p>
      <ol>
        {events.length === 0 && <li className="dim">Kommandon och svar från bilen visas här.</li>}
        {events.map((event) => <li key={event.id} data-kind={event.kind}><time>{event.at}</time>{event.text}</li>)}
      </ol>
      <CommandKey name={climateOn ? "auto_conditioning_stop" : "auto_conditioning_start"} on={climateOn}>{climateOn ? "Stäng av klimat" : "Starta klimat"}</CommandKey>
      <a className="key" data-lamp="off" href="https://latkedjan.onrender.com"><span className="legend">Låtkedjan <Icon name="link" /></span></a>
    </aside>
  );
}

function Tyres() {
  const state = useNight((s) => s.state);
  const all: [string, string][] = [["tpmsFl", "Vänster fram"], ["tpmsFr", "Höger fram"], ["tpmsRl", "Vänster bak"], ["tpmsRr", "Höger bak"]];
  return (
    <div className="tyres">
      <svg viewBox="0 0 60 100" aria-hidden="true"><path d="M14 22Q14 6 30 6Q46 6 46 22V80Q46 94 30 94Q14 94 14 80Z" /><path d="M19 34Q30 28 41 34L38 46H22ZM22 74H38L41 82Q30 87 19 82Z" /><path className="w" d="M8 20h6v16H8zM46 20h6v16h-6zM8 66h6v16H8zM46 66h6v16h-6z" /></svg>
      {all.map(([id, name]) => {
        const value = reading(state, id);
        return <b key={id} aria-label={`${name} ${num(state, id, 1)} bar`} data-low={(value !== null && value < 2.5) || undefined}>{num(state, id, 1)}</b>;
      })}
    </div>
  );
}

function Overview() {
  const state = useNight((s) => s.state);
  const calm = useNight((s) => s.calm);
  const boot = useNight((s) => s.boot);
  const widgets = useNight((s) => s.widgets);
  const locked = field(state, "locked")?.value === true;
  const sentry = text(state, "sentry") === "on";
  return (
    <div className="overview">
      <div className="scene">
        <CarHero />
        <div className="charge">
          <SegNumber value={reading(state, "batteryPct")} digits={3} unit="procent batteri" tone="amber" still={calm} test={boot} />
          <p><b>% batteri</b><span>{num(state, "rangeKm")} km räckvidd</span></p>
        </div>
      </div>
      <div className="facts">
        <section><h2>Däck, bar</h2><Tyres /></section>
        <section><h2>Kupé</h2><p className="figure">{num(state, "insideTempC", 1)}°</p><p className="dim">{num(state, "outsideTempC")}° ute</p></section>
        <section><h2>Fönster</h2><p className="figure">{word(state, "windowFd")}</p><p className="dim">Dörrar: {word(state, "doorDriver").toLowerCase()}</p></section>
        <div className="keys">
          <CommandKey name={locked ? "door_unlock" : "door_lock"} arm={locked} confirm on={locked} label={locked ? "Lås upp" : "Lås"}><Icon name={locked ? "lock" : "unlock"} />{locked ? "Låst" : "Olåst"}</CommandKey>
          <CommandKey name="set_sentry_mode" confirm on={sentry}>Sentry</CommandKey>
          <CommandKey name="flash_lights" confirm>Blinka</CommandKey>
          <CommandKey name="window_control" confirm on={text(state, "windowFd") === "vent"}>Vädra</CommandKey>
        </div>
      </div>
      {widgets.length > 0 && <div className="widgets">{widgets.map((widget) => <WidgetView key={widget.id} doc={widget} />)}</div>}
    </div>
  );
}

function Energy() {
  const state = useNight((s) => s.state);
  const calm = useNight((s) => s.calm);
  const limit = useValue("chargeLimit");
  const charging = text(state, "chargeState") === "Charging";
  const open = field(state, "chargePortOpen")?.value === true;
  const top = limit ?? 80;
  const set = (percent: number) => void command("set_charge_limit", { percent }, true);
  return (
    <div className="energy">
      <div className="lead">
        <SegNumber value={reading(state, "batteryPct")} digits={3} unit="procent batteri" tone="amber" still={calm} />
        <p><b>% batteri</b><span>{num(state, "rangeKm")} km, {num(state, "energyKwh", 1)} kWh kvar</span></p>
      </div>
      <CellBar value={reading(state, "batteryPct")} max={100} cells={50} tone="amber" mark={limit} markLabel={`Gräns ${sv(top)} %`} still={calm} flow={charging && !calm} label={`Batteri ${num(state, "batteryPct")} procent, laddgräns ${sv(top)} procent`} />
      <div className="facts">
        <section><h2>Laddeffekt</h2><p className="figure">{num(state, "chargePowerKw")} kW</p><p className="dim">{word(state, "chargeState")}</p></section>
        <section><h2>Laddström</h2><p className="figure">{num(state, "chargeAmps")} A</p><p className="dim">Vald gräns i bilen</p></section>
        <section><h2>Kupé</h2><p className="figure">{num(state, "insideTempC", 1)}°</p><p className="dim">{num(state, "outsideTempC")}° ute</p></section>
      </div>
      <div className="row">
        <div className="cluster">
          <Step name="set_charge_limit" label="Sänk laddgränsen" icon="minus" stop={top <= 50} go={() => set(Math.max(50, top - 5))} />
          <span className="readout big"><SegNumber value={limit} digits={3} unit="procent laddgräns" tone="amber" still={calm} /><em>Laddgräns</em></span>
          <Step name="set_charge_limit" label="Höj laddgränsen" icon="plus" stop={top >= 100} go={() => set(Math.min(100, top + 5))} />
        </div>
        <CommandKey name={charging ? "charge_stop" : "charge_start"} confirm on={charging}><Icon name="bolt" />{charging ? "Stoppa laddning" : "Starta laddning"}</CommandKey>
        <CommandKey name={open ? "charge_port_door_close" : "charge_port_door_open"} confirm on={open}>{open ? "Stäng laddlucka" : "Öppna laddlucka"}</CommandKey>
      </div>
    </div>
  );
}

function ClimateBoard() {
  const state = useNight((s) => s.state);
  const on = field(state, "climateOn")?.value === true;
  return (
    <div className="climate-board">
      <ClimateKeys large />
      <div className="facts">
        <section><h2>Inne</h2><p className="figure">{num(state, "insideTempC", 1)}°</p></section>
        <section><h2>Ute</h2><p className="figure">{num(state, "outsideTempC")}°</p></section>
        <section><h2>Avimning</h2><p className="figure">{word(state, "defrost")}</p></section>
      </div>
      <div className="row">
        <Seat /><Seat wheel />
        <CommandKey name={on ? "auto_conditioning_stop" : "auto_conditioning_start"} on={on}>{on ? "Stäng av klimat" : "Starta klimat"}</CommandKey>
      </div>
    </div>
  );
}

function Trips() {
  return <div className="empty"><h2>Inga resor än</h2><p>Reseloggen kommer med streaming i fas 4.</p></div>;
}

function System() {
  const state = useNight((s) => s.state);
  const night = useNight();
  const [usage, setUsage] = useState("–");
  useEffect(() => {
    void api<{ monthUsd: number }>("/api/usage").then((data) => setUsage(sv(data.monthUsd, 2))).catch(() => setUsage("–"));
  }, [state?.seq]);
  return (
    <div className="system">
      <dl>
        <div><dt>Källa</dt><dd>{state?.source === "sim" ? "Simulator" : state?.source}</dd></div>
        <div><dt>Senaste värde</dt><dd>{ageLabel(field(state, "batteryPct")?.at ?? null)}</dd></div>
        <div><dt>Kostnad den här månaden</dt><dd>{usage} dollar</dd></div>
        <div><dt>Mjukvara i bilen</dt><dd>{text(state, "firmware")}</dd></div>
      </dl>
      <div className="row"><Key on={night.calm} onPress={() => night.setCalm(!night.calm)}>Lugnt läge: {night.calm ? "på" : "av"}</Key></div>
      <p className="dim">Lugnt läge stänger av all rörelse. Värden och knappar fungerar som vanligt.</p>
      {state?.source === "sim" && <div className="row"><Key onPress={() => night.setDialog("scenario")}>Byt scenario</Key></div>}
    </div>
  );
}

type Scene = { id: string; name: string; steps: { command: string }[] };

function Controls() {
  const [catalog, setCatalog] = useState<CatalogCommand[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const state = useNight((s) => s.state);
  const online = state?.connectivity === "online";
  useEffect(() => {
    void api<{ commands: CatalogCommand[] }>("/api/catalog").then((data) => setCatalog(data.commands));
    void api<{ scenes: Scene[] }>("/api/scenes").then((data) => setScenes(data.scenes));
  }, []);
  const names = useMemo(() => new Map(catalog.map((item) => [item.id, item.name])), [catalog]);
  const groups: [CatalogCommand["class"], string][] = [["A", "Alltid"], ["B", "När bilen står i P"], ["C", "I P, med två tryck"]];
  return (
    <div className="controls">
      <section><h2>Scener</h2><div className="grid">{scenes.map((scene) => <Key key={scene.id} watch={`scene:${scene.id}`} disabled={!online} className="tall" onPress={() => void runScene(scene.id, scene.name)}><b>{scene.name}</b><small>{scene.steps.map((step) => names.get(step.command) ?? step.command).join(", ")}</small></Key>)}</div></section>
      {groups.map(([klass, title]) => (
        <section key={klass}><h2>{title}</h2><div className="grid">
          {catalog.filter((item) => item.class === klass && !NEEDS_VALUE.has(item.id)).map((item) => <CommandKey key={item.id} name={item.id} confirm={klass !== "A"} arm={klass === "C"} disabled={klass !== "A" && state?.mode === "drive"}>{item.name}</CommandKey>)}
        </div></section>
      ))}
    </div>
  );
}
