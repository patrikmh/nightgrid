const PATHS: Record<string, string> = {
  prev: "M7 5v14M19 5.5v13L9.5 12z",
  next: "M17 5v14M5 5.5v13L14.5 12z",
  play: "M7 4.5v15L19.5 12z",
  pause: "M8 5v14M16 5v14",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  close: "M6 6l12 12M18 6L6 18",
  lock: "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
  unlock: "M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 6.7-1.4",
  bolt: "M13 3L5.5 13.5H11L10.5 21 18.5 10H13z",
  seat: "M8 4l1.5 10H17v6M9.5 14L8 20",
  link: "M9 7h8v8M17 7L7 17",
};
const FILLED = new Set(["prev", "next", "play"]);

export function Icon({ name }: { name: string }) {
  return <svg className={FILLED.has(name) ? "icon full" : "icon"} viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name] ?? ""} /></svg>;
}
