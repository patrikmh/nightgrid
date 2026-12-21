import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api, authStatus, ensureSession, requestId } from "./api";
import { ageLabel, arrivalClock, clock, field, freshness, num, showSpeed, text } from "./format";
import { NeonRoad } from "./NeonRoad";
import { useNight } from "./store";
import type { CatalogCommand, CatalogField, Layout, State, WidgetDoc } from "./types";

const PARK_VIEWS = ["Översikt", "Energi", "Klimat", "Media", "Resor", "Kontroll", "System"];
const DRIVE_VIEWS = ["KÖR", "MEDIA", "KLIMAT"];

export function App() {
  const night = useNight();
  const path = window.location.pathname;
  const [gate, setGate] = useState<"boot" | "pair" | "ready">("boot");
  useEffect(() => {
    void authStatus().then((status) => {
      if (status.source === "tesla" && !status.paired) setGate("pair");
      else setGate("ready");
    }).catch(() => setGate("ready"));
  }, []);
  useEffect(() => {
    if (night.boot) {
      const timer = window.setTimeout(() => night.setBoot(false), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [night.boot]);
  useEffect(() => {
    let stop = false;
    let socket: WebSocket | null = null;
    let misses = 0;
    let poll: number | undefined;
    const connect = async () => {
      await ensureSession();
      const [layouts, widgets] = await Promise.all([
        api<{ layouts: Layout[] }>("/api/layouts"),
        api<{ widgets: WidgetDoc[] }>("/api/widgets"),
      ]);
      if (!stop) night.setDocs(layouts.layouts, widgets.widgets);
      const proto = location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${proto}://${location.host}/api/live`);
      socket.onopen = () => night.setWs("live");
      socket.onmessage = (event) => {
        const next = JSON.parse(event.data) as State;
        if (night.lastSeq && next.seq > night.lastSeq + 1) void api<State>("/api/state").then(night.setState);
        night.setState(next);
        misses = 0;
      };
      socket.onclose = () => {
        misses += 1;
        night.setWs(misses >= 3 ? "poll" : "off");
        if (misses >= 3) poll = window.setInterval(() => { void api<State>("/api/state").then(night.setState); }, 10000);
        else window.setTimeout(connect, Math.min(15000, 1000 * 2 ** misses));
      };
    };
    if (gate !== "ready") return;
    void connect();
    return () => { stop = true; socket?.close(); if (poll) window.clearInterval(poll); };
  }, [gate]);
  const compact = useCompact();
  if (path === "/probe") return <Probe />;
  if (gate === "pair") return <PairScreen onPaired={() => setGate("ready")} />;
  if (gate === "boot") return <main className="pair"><p>NIGHTGRID</p></main>;
  const drive = night.state?.mode !== "park" || compact;
  return (
    <main className={drive ? "shell drive" : "shell park"} onPointerDown={() => night.boot && night.setBoot(false)}>
      {night.boot && !drive && <button className="boot" onClick={() => night.setBoot(false)}>NIGHTGRID</button>}
      {night.state?.connectivity === "offline" && <div className="banner">Offline. Kommandon är låsta.</div>}
      {night.state?.connectivity === "asleep" && <button className="banner" onClick={() => void command("wake")}>Bilen sover. Väck bilen.</button>}
      {drive ? <Drive /> : <Park />}
      {night.dialog === "builder" && <Builder />}
    </main>
  );
}

function useCompact() {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const observer = new ResizeObserver(() => setWidth(document.documentElement.clientWidth));
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, []);
  return width < 900;
}

function Drive() {
  const night = useNight();
  const speed = Number(field(night.state, "speedKmh")?.value ?? 0);
  const power = Number(field(night.state, "powerKw")?.value ?? 0);
  const hidden = showSpeed(night.state) === "–";
  const live = freshness(night.state, field(night.state, "speedKmh")?.at ?? null);
  return (
    <section className="drive-grid">
      <header className="top">
        <span className="num">{clock()}</span>
        <span>{num(night.state, "outsideTempC", 0)}°C ute</span>
        <span className={`pill ${live}`}>{live === "live" ? "LIVE" : live === "stale" ? ageLabel(field(night.state, "speedKmh")?.at ?? null) : live === "asleep" ? "SOVER" : live === "offline" ? "OFFLINE" : "–"}</span>
        <span className="grow" />
        <span>{text(night.state, "gear")}</span>
        <span className="num">{num(night.state, "batteryPct", 0)}%</span>
        <span>{num(night.state, "rangeKm", 0)} km</span>
      </header>
      <section className="stage">
        {!night.calm && <NeonRoad speed={hidden ? 0 : speed} lean={Number(field(night.state, "latAccel")?.value ?? 0)} regen={power < 0} paused={hidden || speed === 0} />}
        <div className={power < 0 ? "speed regen" : "speed"} style={night.calm ? undefined : { transform: `rotateX(6deg) rotateY(${Math.max(-7, Math.min(7, Number(field(night.state, "latAccel")?.value ?? 0) * -5))}deg)` }}>
          <strong className={hidden ? "missing" : ""}>{showSpeed(night.state)}</strong>
          <em>km/h</em>
          <Arc power={power} />
        </div>
      </section>
      <aside className="side">
        {night.view === "MEDIA" ? <Media /> : night.view === "KLIMAT" ? <Climate /> : <Trip />}
      </aside>
      <section className="media-strip"><MediaStrip /></section>
      <footer className="dock">
        <ClimateMini />
        <Seat />
        <Volume />
      </footer>
    </section>
  );
}

function Trip() {
  const state = useNight((s) => s.state);
  return (
    <div className="panel">
      <p className="label">Framme {arrivalClock(state)}</p>
      <p className="mid">{num(state, "minutesToArrival", 0)} min</p>
      <p>{num(state, "milesToArrivalKm", 0)} km</p>
      <p>Batteri framme {num(state, "arrivalBatteryPct", 0)}%</p>
      <Spark />
    </div>
  );
}

function Arc({ power }: { power: number }) {
  const span = power >= 0 ? Math.min(1, power / 250) : Math.min(1, Math.abs(power) / 60);
  return <svg className="arc" viewBox="0 0 200 88" aria-label={`Effekt ${power} kW`}><path d="M14 78 A90 90 0 0 1 194 78" className="depth" /><path d="M10 70 A90 90 0 0 1 190 70" className="track" /><path d="M10 70 A90 90 0 0 1 190 70" className={power < 0 ? "lime" : "cyan"} strokeDasharray={`${span * 280} 280`} /></svg>;
}

function Spark() {
  const state = useNight((s) => s.state);
  const power = Number(field(state, "powerKw")?.value ?? NaN);
  const [points, setPoints] = useState<number[]>([]);
  useEffect(() => {
    if (!Number.isFinite(power)) return;
    setPoints((current) => [...current.slice(-59), power]);
  }, [power, state?.seq]);
  const max = Math.max(20, ...points.map((value) => Math.abs(value)));
  const path = points.map((value, index) => {
    const x = points.length < 2 ? 0 : (index / (points.length - 1)) * 180;
    const y = 36 - (value / max) * 28;
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
  return (
    <>
      <p className="label">Effekt {Number.isFinite(power) ? power.toFixed(0) : "–"} kW</p>
      <svg className="spark" viewBox="0 0 180 48" aria-hidden="true"><path d={path} /></svg>
    </>
  );
}

function Media() {
  const state = useNight((s) => s.state);
  const elapsed = Number(field(state, "mediaElapsedMs")?.value ?? 0);
  const duration = Number(field(state, "mediaDurationMs")?.value ?? 1);
  return (
    <div className="panel">
      <p className="label">{text(state, "mediaSource")}</p>
      <p className="title">{text(state, "mediaTitle")}</p>
      <p>{text(state, "mediaArtist")}</p>
      <progress value={elapsed} max={duration} />
    </div>
  );
}

function MediaStrip() {
  const night = useNight();
  const state = night.state;
  return (
    <>
      <span className="cover" aria-hidden="true" />
      <span className="title">{text(state, "mediaTitle")} – {text(state, "mediaArtist")}</span>
      <span className="grow" />
      <button onClick={() => void command("media_prev_track")}>{"<<"}</button>
      <button onClick={() => void command("media_toggle_playback")}>{text(state, "mediaStatus") === "Playing" ? "||" : ">"}</button>
      <button onClick={() => void command("media_next_track")}>{">>"}</button>
      <nav>
        {DRIVE_VIEWS.map((view) => <button key={view} className={night.view === view ? "on" : ""} onClick={() => night.setView(view)}>{view}</button>)}
      </nav>
    </>
  );
}

function Climate() {
  const state = useNight((s) => s.state);
  return (
    <div className="panel">
      <p className="label">Inne {num(state, "insideTempC", 1)}°C</p>
      <p className="mid">{num(state, "targetTempC", 1)}°</p>
      <p>Ute {num(state, "outsideTempC", 0)}°C</p>
      <p>Stol {num(state, "seatHeatLeft", 0)} · Ratt {num(state, "wheelHeat", 0)}</p>
      <p>Defrost {text(state, "defrost")}</p>
    </div>
  );
}

function ClimateMini() {
  const state = useNight((s) => s.state);
  const target = Number(field(state, "targetTempC")?.value ?? 21);
  return (
    <div className="cluster">
      <span>KLIMAT {num(state, "targetTempC", 1)}°</span>
      <button onClick={() => void command("set_temps", { driver_temp: Math.max(15, target - 0.5), passenger_temp: Math.max(15, target - 0.5) })}>−</button>
      <button onClick={() => void command("set_temps", { driver_temp: Math.min(28, target + 0.5), passenger_temp: Math.min(28, target + 0.5) })}>+</button>
    </div>
  );
}

function Seat() {
  const state = useNight((s) => s.state);
  const level = Number(field(state, "seatHeatLeft")?.value ?? 0);
  return <button className="seat" onClick={() => void command("remote_seat_heater_request", { heater: 0, level: (level + 1) % 4 })}>STOLVÄRME {level}</button>;
}

function Volume() {
  const state = useNight((s) => s.state);
  const volume = Number(field(state, "mediaVolume")?.value ?? 4);
  return (
    <div className="cluster">
      <button onClick={() => void command("adjust_volume", { volume: Math.max(0, volume - 1) })}>−</button>
      <span>VOL {volume}</span>
      <button onClick={() => void command("adjust_volume", { volume: Math.min(11, volume + 1) })}>+</button>
    </div>
  );
}

function Park() {
  const night = useNight();
  const view = PARK_VIEWS.includes(night.view) ? night.view : "Översikt";
  return (
    <section className="park-grid">
      <nav className="rail">
        {PARK_VIEWS.map((item) => <button key={item} className={view === item ? "on" : ""} onClick={() => night.setView(item)}>{item}</button>)}
        <button onClick={() => night.setDialog("builder")}>Redigera</button>
      </nav>
      <section className="board">{view === "Kontroll" ? <Controls /> : view === "System" ? <System /> : view === "Energi" ? <Energy /> : view === "Resor" ? <Trips /> : view === "Klimat" ? <Climate /> : view === "Media" ? <Media /> : <Overview />}</section>
      <aside className="log">
        <p className="label">Händelser</p>
        <p>{night.state?.scenario}</p>
        <button onClick={() => void command("auto_conditioning_start")}>Starta klimat</button>
        <a className="link" href="https://latkedjan.onrender.com">Låtkedjan</a>
      </aside>
    </section>
  );
}

function Overview() {
  const state = useNight((s) => s.state);
  return <div className="cards"><Info label="Lås" value={text(state, "locked") === "true" ? "Låst" : "Olåst"} /><Info label="Sentry" value={text(state, "sentry")} /><Info label="Däck VF" value={`${num(state, "tpmsFl", 1)} bar`} /><Info label="Batteri" value={`${num(state, "batteryPct", 0)}%`} /></div>;
}
function Energy() {
  const state = useNight((s) => s.state);
  return <div className="panel"><p className="mid">{num(state, "chargePowerKw", 0)} kW</p><p>Gräns {num(state, "chargeLimit", 0)}%</p><p>{text(state, "chargeState")}</p></div>;
}
function Trips() { return <div className="panel"><p>Reseloggen kommer med streaming i fas 4.</p></div>; }
function System() {
  const state = useNight((s) => s.state);
  const night = useNight();
  const [usage, setUsage] = useState("–");
  useEffect(() => { void api<{ monthUsd: number }>("/api/usage").then((data) => setUsage(data.monthUsd.toFixed(2))); }, [state?.seq]);
  return <div className="panel"><p>Källa {state?.source}</p><p>Ålder {ageLabel(field(state, "batteryPct")?.at ?? null)}</p><p>Kostnad {usage} dollar</p><button onClick={() => night.setCalm(!night.calm)}>Lugn {night.calm ? "på" : "av"}</button>{state?.source === "sim" && <Scenario />}</div>;
}

function PairScreen({ onPaired }: { onPaired: () => void }) {
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [note, setNote] = useState("Startar parkoppling");
  useEffect(() => {
    let stop = false;
    let timer = 0;
    const start = async () => {
      const status = await authStatus();
      if (!status.configured) {
        setNote("Tesla-nycklar saknas på servern.");
        return;
      }
      const started = await fetch("/api/pair/start", { method: "POST", credentials: "same-origin" });
      if (!started.ok) {
        setNote(await started.text());
        return;
      }
      const body = await started.json() as { code: string; qr: string; expiresIn: number };
      if (stop) return;
      setCode(body.code);
      setQr(body.qr);
      setNote("Skanna med telefonen. Koden gäller i 2 minuter.");
      const poll = async () => {
        const res = await fetch(`/api/pair/status?code=${body.code}`, { credentials: "same-origin" });
        const next = await res.json() as { approved?: boolean; reason?: string };
        if (next.approved) {
          onPaired();
          return;
        }
        if (!res.ok || next.reason) {
          setNote(next.reason ?? "Parkopplingen misslyckades");
          return;
        }
        timer = window.setTimeout(() => { void poll(); }, 2000);
      };
      void poll();
    };
    void start();
    return () => { stop = true; window.clearTimeout(timer); };
  }, [onPaired]);
  return (
    <main className="pair">
      <h1>Parkoppla skärmen</h1>
      <p>{note}</p>
      {qr && <img src={qr} alt="QR-kod för parkoppling" />}
      {code && <p className="mid">{code}</p>}
    </main>
  );
}
function Controls() {
  const [catalog, setCatalog] = useState<CatalogCommand[]>([]);
  const state = useNight((s) => s.state);
  const locked = state?.mode === "drive";
  useEffect(() => { void api<{ commands: CatalogCommand[] }>("/api/catalog").then((data) => setCatalog(data.commands)); }, []);
  const groups = useMemo(() => {
    const map = new Map<string, CatalogCommand[]>();
    for (const command of catalog) {
      const list = map.get(command.class) ?? [];
      list.push(command);
      map.set(command.class, list);
    }
    return [...map.entries()];
  }, [catalog]);
  return <div className="cards"><Scenes locked={locked} />{groups.map(([klass, items]) => <div key={klass} className="panel"><p className="label">Klass {klass}</p>{items.map((item) => <button key={item.id} disabled={locked && item.class !== "A"} onClick={() => void command(item.id, {}, item.class !== "A")}>{item.name}{locked && item.class !== "A" ? " låst" : ""}</button>)}</div>)}</div>;
}
function Scenes({ locked }: { locked: boolean }) {
  const [scenes, setScenes] = useState<{ id: string; name: string; steps: { command: string }[] }[]>([]);
  useEffect(() => { void api<{ scenes: { id: string; name: string; steps: { command: string }[] }[] }>("/api/scenes").then((data) => setScenes(data.scenes)); }, []);
  return <div className="panel"><p className="label">Scener</p>{scenes.map((scene) => <button key={scene.id} disabled={locked} onClick={() => void api(`/api/scenes/${scene.id}/run`, { method: "POST", body: JSON.stringify({ requestId: requestId(), confirm: true }) })}>{scene.name}: {scene.steps.map((step) => step.command).join(", ")}</button>)}</div>;
}
function Info({ label, value }: { label: string; value: string }) { return <div className="panel"><p className="label">{label}</p><p className="mid">{value}</p></div>; }
function Scenario() {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => { void api<{ scenarios: string[] }>("/api/sim/scenarios").then((data) => setItems(data.scenarios)); }, []);
  return <select aria-label="Scenario" onChange={(event) => void api("/api/sim/scenario", { method: "POST", body: JSON.stringify({ scenario: event.target.value }) })}>{items.map((item) => <option key={item}>{item}</option>)}</select>;
}

function Builder() {
  const night = useNight();
  const [fields, setFields] = useState<CatalogField[]>([]);
  const [name, setName] = useState("Kupé");
  const [blocks, setBlocks] = useState<{ id: string; type: string; field: string; decimals?: number; color?: string }[]>([{ id: "b1", type: "value", field: "insideTempC", decimals: 1, color: "cyan" }]);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { delay: 250, tolerance: 8 } }));
  useEffect(() => { void api<{ fields: CatalogField[] }>("/api/catalog").then((data) => setFields(data.fields)); }, []);
  return (
    <dialog open className="builder">
      <header><strong>Byggare</strong><button onClick={() => night.setDialog(null)}>Stäng</button></header>
      <DndContext sensors={sensors} onDragEnd={(event) => {
        const fieldId = String(event.active.id);
        if (fields.some((item) => item.id === fieldId) && blocks.length < 8) setBlocks([...blocks, { id: `b${blocks.length + 1}`, type: "value", field: fieldId }]);
      }}>
        <aside>{fields.slice(0, 12).map((item) => <Drag key={item.id} id={item.id} label={item.name} />)}</aside>
        <section>
          <input value={name} onChange={(event) => setName(event.target.value)} aria-label="Widgetnamn" />
          <Drop>{blocks.map((block) => <p key={block.id}>{block.type} {block.field}</p>)}</Drop>
          <button onClick={() => void saveWidget(name, blocks)}>Spara</button>
        </section>
      </DndContext>
    </dialog>
  );
}

function Drag({ id, label }: { id: string; label: string }) {
  const drag = useDraggable({ id });
  return <button ref={drag.setNodeRef} style={drag.transform ? { transform: `translate3d(${drag.transform.x}px,${drag.transform.y}px,0)` } : undefined} {...drag.listeners} {...drag.attributes}>{label}</button>;
}
function Drop({ children }: { children: ReactNode }) {
  const drop = useDroppable({ id: "canvas" });
  return <div ref={drop.setNodeRef} className={drop.isOver ? "drop over" : "drop"}>{children}</div>;
}

function Probe() {
  const [box, setBox] = useState({ w: 0, h: 0, dpr: 1, fps: 0, x: 0, y: 0, ws: "off" });
  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - last > 1000) {
        setBox((current) => ({ ...current, fps: frames, w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio }));
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (event: PointerEvent) => setBox((current) => ({ ...current, x: event.clientX, y: event.clientY }));
    window.addEventListener("pointerdown", move);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointerdown", move); };
  }, []);
  return <main className="probe"><h1>Probe</h1><p>{box.w} × {box.h}</p><p>Pixelkvot {box.dpr.toFixed(2)}</p><p>{navigator.userAgent}</p><p>{box.fps} bilder/s</p><p>WebSocket {useNight.getState().ws}</p><p>Pekning {box.x}, {box.y}</p></main>;
}

let volumeTimer: number | undefined;
let pendingVolume: number | null = null;
let tempTimer: number | undefined;
let pendingTemp: number | null = null;

async function command(name: string, params: Record<string, unknown> = {}, confirm = false) {
  if (name === "wake") {
    await api("/api/wake", { method: "POST" });
    return;
  }
  if (name === "adjust_volume" && typeof params.volume === "number") {
    pendingVolume = params.volume;
    window.clearTimeout(volumeTimer);
    volumeTimer = window.setTimeout(() => { void send("adjust_volume", { volume: pendingVolume }); }, 400);
    return;
  }
  if (name === "set_temps" && typeof params.driver_temp === "number") {
    pendingTemp = params.driver_temp;
    window.clearTimeout(tempTimer);
    tempTimer = window.setTimeout(() => { void send("set_temps", { driver_temp: pendingTemp, passenger_temp: pendingTemp }); }, 400);
    return;
  }
  await send(name, params, confirm);
}

async function send(name: string, params: Record<string, unknown>, confirm = false) {
  useNight.getState().setPending(name, "Väntar");
  try {
    const result = await api<{ result: string }>("/api/commands", { method: "POST", body: JSON.stringify({ name, params, requestId: requestId(), confirm, pin: confirm && name === "door_unlock" ? "0000" : undefined }) });
    useNight.getState().setPending(name, result.result);
    window.setTimeout(() => useNight.getState().setPending(name, null), 15000);
  } catch {
    useNight.getState().setPending(name, "failed");
  }
}

async function saveWidget(name: string, blocks: { id: string; type: string; field?: string; decimals?: number; color?: string }[]) {
  await api("/api/widgets", { method: "POST", body: JSON.stringify({ schemaVersion: 1, id: `w_${Date.now()}`, name, blocks, rules: [] }) });
  const widgets = await api<{ widgets: WidgetDoc[] }>("/api/widgets");
  useNight.getState().setDocs(useNight.getState().layouts, widgets.widgets);
}
