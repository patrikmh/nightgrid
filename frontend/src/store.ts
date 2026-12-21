import { create } from "zustand";
import type { Layout, State, WidgetDoc } from "./types";

export type Reply = { id: number; text: string; kind: "ok" | "fail" };
export type NightEvent = { id: number; at: string; text: string; kind: "ok" | "fail" | "info" };
export type Pending = "wait" | "ok" | "fail";

type Night = {
  state: State | null;
  lastSeq: number;
  ws: "off" | "live" | "poll";
  view: string;
  dialog: string | null;
  calm: boolean;
  boot: boolean;
  pending: Record<string, Pending>;
  /** Värden som användaren nyss har valt men som bilen inte har bekräftat ännu. */
  drafts: Record<string, number>;
  reply: Reply | null;
  signal: "ack" | "fail" | null;
  /** Räknas upp när bilen blinkar, så att bilden av den kan blinka med. */
  flashes: number;
  events: NightEvent[];
  layouts: Layout[];
  widgets: WidgetDoc[];
  setState: (state: State) => void;
  setWs: (ws: Night["ws"]) => void;
  setView: (view: string) => void;
  setDialog: (dialog: string | null) => void;
  setCalm: (calm: boolean) => void;
  setBoot: (boot: boolean) => void;
  setPending: (key: string, value: Pending | null) => void;
  setDraft: (key: string, value: number | null) => void;
  setReply: (reply: Reply | null) => void;
  setSignal: (signal: Night["signal"]) => void;
  flash: () => void;
  log: (text: string, kind: NightEvent["kind"]) => void;
  setDocs: (layouts: Layout[], widgets: WidgetDoc[]) => void;
};

const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let eventId = 0;

export const useNight = create<Night>((set) => ({
  state: null,
  lastSeq: 0,
  ws: "off",
  view: "KÖR",
  dialog: null,
  calm: still,
  boot: !still,
  pending: {},
  drafts: {},
  reply: null,
  signal: null,
  flashes: 0,
  events: [],
  layouts: [],
  widgets: [],
  setState: (state) => set((current) => ({
    state,
    lastSeq: state.seq,
    dialog: state.mode === "drive" && current.dialog === "builder" ? null : current.dialog,
  })),
  setWs: (ws) => set({ ws }),
  setView: (view) => set({ view }),
  setDialog: (dialog) => set({ dialog }),
  setCalm: (calm) => set({ calm }),
  setBoot: (boot) => set({ boot }),
  setPending: (key, value) => set((current) => {
    const pending = { ...current.pending };
    if (value === null) delete pending[key];
    else pending[key] = value;
    return { pending };
  }),
  setDraft: (key, value) => set((current) => {
    const drafts = { ...current.drafts };
    if (value === null) delete drafts[key];
    else drafts[key] = value;
    return { drafts };
  }),
  setReply: (reply) => set({ reply }),
  setSignal: (signal) => set({ signal }),
  flash: () => set((current) => ({ flashes: current.flashes + 1 })),
  log: (text, kind) => set((current) => {
    eventId += 1;
    const at = new Date().toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit" });
    return { events: [{ id: eventId, at, text, kind }, ...current.events].slice(0, 30) };
  }),
  setDocs: (layouts, widgets) => set({ layouts, widgets }),
}));
