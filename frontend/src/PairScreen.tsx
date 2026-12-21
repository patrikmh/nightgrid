import { useEffect, useState } from "react";
import { authStatus } from "./api";
import { Scanner } from "./instruments/Scanner";

export function PairScreen({ onPaired }: { onPaired: () => void }) {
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
      <Scanner />
      <h1>Parkoppla skärmen</h1>
      <p>{note}</p>
      {qr && <img src={qr} alt="QR-kod för parkoppling" />}
      {code && <p className="code">{code}</p>}
    </main>
  );
}
