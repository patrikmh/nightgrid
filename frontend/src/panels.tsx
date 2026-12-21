import { CommandKey, Key } from "./Key";
import { arrivalClock, field, minutes, num, reading, sv, text, word } from "./format";
import { Icon } from "./icons";
import { CellBar, Lamps, PowerHistory } from "./instruments/Bars";
import { SegNumber, Segments } from "./instruments/Segments";
import { VoiceBox, type VoiceMode } from "./instruments/VoiceBox";
import { command } from "./commands";
import { useNight } from "./store";

const HEAT = ["Av", "Låg", "Mellan", "Hög"];

/** Det valda värdet direkt vid tryck, annars det som bilen har rapporterat. */
export function useValue(id: string): number | null {
  const draft = useNight((s) => s.drafts[id]);
  const state = useNight((s) => s.state);
  return draft ?? reading(state, id);
}

export function useVoice(): VoiceMode {
  const reply = useNight((s) => s.reply);
  const playing = useNight((s) => text(s.state, "mediaStatus") === "Playing" && s.state?.connectivity === "online");
  if (reply) return reply.kind === "ok" ? "speak" : "fail";
  return playing ? "music" : "quiet";
}

export function Trip() {
  const state = useNight((s) => s.state);
  const calm = useNight((s) => s.calm);
  const boot = useNight((s) => s.boot);
  const at = arrivalClock(state);
  const left = reading(state, "arrivalBatteryPct");
  const now = reading(state, "batteryPct");
  if (at === "–") {
    return (
      <div className="panel trip">
        <h2>Ingen rutt</h2>
        <p className="dim">Starta navigeringen i bilen, så visas ankomst och batteri här.</p>
        <PowerPanel />
      </div>
    );
  }
  return (
    <div className="panel trip">
      <h2>{text(state, "destName") === "–" ? "Framme" : text(state, "destName")}</h2>
      <Segments text={boot ? "88:88" : at} label={`Framme ${at}`} tone="amber" className="arrive" />
      <p className="pair-line"><span><b>{num(state, "minutesToArrival")}</b> min</span><span><b>{num(state, "milesToArrivalKm")}</b> km</span></p>
      <div className="stack">
        <p className="pair-line"><span>Batteri framme</span><b>{num(state, "arrivalBatteryPct")} %</b></p>
        <CellBar value={now} max={100} cells={25} tone="amber" mark={left} still={calm} label={`Batteri ${num(state, "batteryPct")} procent, framme ${num(state, "arrivalBatteryPct")} procent`} />
      </div>
      <PowerPanel />
    </div>
  );
}

function PowerPanel() {
  return <div className="stack low"><p className="dim">Effekt, senaste 40 s</p><PowerHistory /></div>;
}

export function Progress() {
  const state = useNight((s) => s.state);
  const elapsed = reading(state, "mediaElapsedMs") ?? 0;
  const total = reading(state, "mediaDurationMs") ?? 0;
  const part = total > 0 ? Math.min(1, elapsed / total) : 0;
  return (
    <div className="progress" role="img" aria-label={`${minutes(elapsed)} av ${minutes(total)}`}>
      <span><i style={{ transform: `scaleX(${part})` }} /></span>
      <p><b>{minutes(elapsed)}</b><b>{minutes(total)}</b></p>
    </div>
  );
}

export function Media({ large = false }: { large?: boolean }) {
  const state = useNight((s) => s.state);
  const calm = useNight((s) => s.calm);
  const playing = text(state, "mediaStatus") === "Playing";
  return (
    <div className={large ? "panel media large" : "panel media"}>
      <VoiceBox mode={playing ? "music" : "quiet"} still={calm} rows={large ? 12 : 7} className="voice wide" />
      <div className="stack">
        <h2 className="song">{text(state, "mediaTitle")}</h2>
        <p className="dim">{text(state, "mediaArtist")}</p>
      </div>
      <Progress />
      <p className="dim">{text(state, "mediaSource")}, {text(state, "mediaAlbum")}</p>
      {large && <div className="row"><Transport /><Volume /></div>}
    </div>
  );
}

export function Transport() {
  const playing = useNight((s) => text(s.state, "mediaStatus") === "Playing");
  return (
    <div className="cluster">
      <CommandKey name="media_prev_track" label="Föregående låt"><Icon name="prev" /></CommandKey>
      <CommandKey name="media_toggle_playback" label={playing ? "Pausa" : "Spela"} on={playing}><Icon name={playing ? "pause" : "play"} /></CommandKey>
      <CommandKey name="media_next_track" label="Nästa låt"><Icon name="next" /></CommandKey>
    </div>
  );
}

export function Climate() {
  const state = useNight((s) => s.state);
  const calm = useNight((s) => s.calm);
  const target = useValue("targetTempC");
  const rows: [string, string, number | null][] = [
    ["Stolvärme", "seatHeatLeft", reading(state, "seatHeatLeft")],
    ["Rattvärme", "wheelHeat", reading(state, "wheelHeat")],
  ];
  return (
    <div className="panel climate">
      <h2>{field(state, "climateOn")?.value === false ? "Klimatet är av" : "Klimatet är på"}</h2>
      <SegNumber value={target} digits={3} decimals={1} unit="grader" tone="amber" className="arrive" still={calm} />
      <p className="pair-line"><span>Inne <b>{num(state, "insideTempC", 1)}°</b></span><span>Ute <b>{num(state, "outsideTempC")}°</b></span></p>
      <div className="stack low">
        {rows.map(([name, id, level]) => <p key={id} className="pair-line"><span>{name}</span><Lamps level={level ?? 0} max={3} tone="amber" /></p>)}
        <p className="pair-line"><span>Avimning</span><b>{word(state, "defrost")}</b></p>
      </div>
    </div>
  );
}

export function ClimateKeys({ large = false }: { large?: boolean }) {
  const calm = useNight((s) => s.calm);
  const value = useValue("targetTempC");
  const target = value ?? 21;
  const set = (next: number) => void command("set_temps", { driver_temp: next, passenger_temp: next });
  return (
    <div className="cluster">
      <Step name="set_temps" label="Kallare" icon="minus" stop={target <= 15} go={() => set(Math.max(15, target - 0.5))} />
      <span className={large ? "readout big" : "readout"}><SegNumber value={value} digits={3} decimals={1} unit="grader" tone="amber" still={calm} /><em>Klimat</em></span>
      <Step name="set_temps" label="Varmare" icon="plus" stop={target >= 28} go={() => set(Math.min(28, target + 0.5))} />
    </div>
  );
}

/** Vilken av plus och minus som trycktes senast, så att bara den knappens lampa svarar. */
const lastStep: Record<string, string> = {};

export function Step({ name, label, icon, stop, go }: { name: string; label: string; icon: string; stop: boolean; go: () => void }) {
  const online = useNight((s) => s.state?.connectivity === "online");
  return <Key watch={lastStep[name] === icon ? name : undefined} label={label} disabled={stop || !online} onPress={() => { lastStep[name] = icon; go(); }}><Icon name={icon} /></Key>;
}

export function Seat({ wheel = false }: { wheel?: boolean }) {
  const state = useNight((s) => s.state);
  const level = reading(state, wheel ? "wheelHeat" : "seatHeatLeft") ?? 0;
  const next = (level + 1) % 4;
  const title = wheel ? "Rattvärme" : "Stolvärme";
  return (
    <CommandKey
      name={wheel ? "remote_steering_wheel_heat_level_request" : "remote_seat_heater_request"}
      params={wheel ? { level: next } : { heater: 0, level: next }}
      label={`${title}: ${HEAT[level] ?? level}. Byt till ${HEAT[next]}`}
      className="seat"
      on={level > 0}
    >
      <span>{title}</span><Lamps level={level} max={3} tone="amber" />
    </CommandKey>
  );
}

export function Volume() {
  const value = useValue("mediaVolume");
  const volume = value ?? 4;
  return (
    <div className="cluster volume">
      <Step name="adjust_volume" label="Sänk volymen" icon="minus" stop={volume <= 0} go={() => void command("adjust_volume", { volume: Math.max(0, volume - 1) })} />
      <span className="readout"><span className="ramp" role="img" aria-label={`Volym ${sv(volume)} av 11`}>{Array.from({ length: 11 }, (_, i) => <i key={i} className={i < Math.round(volume) ? "on" : ""} style={{ height: `${28 + i * 7.2}%` }} />)}</span><em>Volym {sv(volume)}</em></span>
      <Step name="adjust_volume" label="Höj volymen" icon="plus" stop={volume >= 11} go={() => void command("adjust_volume", { volume: Math.min(11, volume + 1) })} />
    </div>
  );
}
