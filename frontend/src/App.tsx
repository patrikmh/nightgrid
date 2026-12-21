import { useEffect, useState } from "react";
import { api, authStatus, ensureSession } from "./api";
import { setBeam, type BeamMode } from "./beam";
import { Builder } from "./Builder";
import { Drive } from "./Drive";
import { liveSpeed, text } from "./format";
import { Scanner } from "./instruments/Scanner";
import { PairScreen } from "./PairScreen";
import { Park } from "./Park";
import { Probe } from "./Probe";
import { useNight } from "./store";
import type { Layout, State, WidgetDoc } from "./types";

const BOOT_MS = 1700;

export function App() {
  const night = useNight();
  const path = window.location.pathname;
  const [gate, setGate] = useState<"boot" | "pair" | "ready">("boot");
  const known = night.state !== null;
  useEffect(() => {
    void authStatus().then((status) => {
      if (status.source === "tesla" && !status.paired) setGate("pair");
      else setGate("ready");
    }).catch(() => setGate("ready"));
  }, []);
  const offline = night.state?.connectivity === "offline";
  useEffect(() => {
    if (gate !== "ready" || !offline) return;
    void authStatus().then((status) => {
      if (status.source === "tesla" && !status.paired) setGate("pair");
    }).catch(() => undefined);
  }, [gate, offline]);
  useEffect(() => {
    // Lamptestet börjar först när det finns värden att landa på.
    if (!night.boot || !known) return;
    const timer = window.setTimeout(() => night.setBoot(false), BOOT_MS);
    return () => window.clearTimeout(timer);
  }, [night.boot, known]);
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
      if (stop) return;
      night.setDocs(layouts.layouts, widgets.widgets);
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
        if (stop) return;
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
  useBeam();
  const compact = useCompact();
  if (path === "/probe") return <Probe />;
  if (gate === "pair") return <PairScreen onPaired={() => setGate("ready")} />;
  if (gate === "boot" || !known) return <main className="pair"><Scanner /><p>Ansluter till bilen</p></main>;
  const drive = night.state?.mode !== "park" || compact;
  return (
    <main className={`shell ${drive ? "drive" : "park"}`} data-boot={night.boot || undefined} data-calm={night.calm || undefined} onPointerDown={() => night.boot && night.setBoot(false)}>
      {drive ? <Drive /> : <Park />}
      {night.dialog === "builder" && <Builder />}
    </main>
  );
}

/** Skannern visar vad bilen gör. Senaste händelsen vinner över det löpande läget. */
function useBeam() {
  const mode = useNight((s): BeamMode => {
    if (s.calm) return s.state?.connectivity === "offline" ? "dark" : "still";
    if (s.signal) return s.signal;
    if (Object.values(s.pending).includes("wait") || s.boot) return "busy";
    if (s.state?.connectivity === "offline") return "dark";
    if (s.state?.connectivity === "asleep") return "sleep";
    if (text(s.state, "chargeState") === "Charging") return "charge";
    return (liveSpeed(s.state) ?? 0) > 1 ? "drive" : "idle";
  });
  useEffect(() => setBeam(mode), [mode]);
}

function useCompact() {
  const root = document.getElementById("root") ?? document.documentElement;
  const [width, setWidth] = useState(root.clientWidth);
  useEffect(() => {
    const observer = new ResizeObserver(() => setWidth(root.clientWidth));
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);
  return width < 900;
}
