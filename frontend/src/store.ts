import { create } from "zustand";
import type { Layout, State, WidgetDoc } from "./types";

type Night = {
  state: State | null;
  lastSeq: number;
  ws: "off" | "live" | "poll";
  view: string;
  dialog: string | null;
  calm: boolean;
  boot: boolean;
  pending: Record<string, string>;
  layouts: Layout[];
  widgets: WidgetDoc[];
  setState: (state: State) => void;
  setWs: (ws: Night["ws"]) => void;
  setView: (view: string) => void;
  setDialog: (dialog: string | null) => void;
  setCalm: (calm: boolean) => void;
  setBoot: (boot: boolean) => void;
  setPending: (key: string, value: string | null) => void;
  setDocs: (layouts: Layout[], widgets: WidgetDoc[]) => void;
};

export const useNight = create<Night>((set) => ({
  state: null,
  lastSeq: 0,
  ws: "off",
  view: "KÖR",
  dialog: null,
  calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  boot: true,
  pending: {},
  layouts: [],
  widgets: [],
  setState: (state) => set((current) => ({ state, lastSeq: state.seq, dialog: state.mode === "drive" ? null : current.dialog })),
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
  setDocs: (layouts, widgets) => set({ layouts, widgets }),
}));
