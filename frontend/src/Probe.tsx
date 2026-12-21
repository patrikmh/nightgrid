import { useEffect, useState } from "react";
import { useNight } from "./store";

export function Probe() {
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
