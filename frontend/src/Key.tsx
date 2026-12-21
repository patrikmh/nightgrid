import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { command } from "./commands";
import { useNight } from "./store";

type KeyProps = {
  children: ReactNode;
  label?: string;
  onPress: () => void;
  /** Kommandot som knappen skickar. Lampan visar då om bilen har svarat. */
  watch?: string;
  on?: boolean;
  /** Kräver ett andra tryck inom tre sekunder. */
  arm?: boolean;
  disabled?: boolean;
  className?: string;
};

/** Baklyst knapp. Lampan överst: släckt, på, väntar, klart eller fel. */
export function Key({ children, label, onPress, watch, on = false, arm = false, disabled = false, className = "" }: KeyProps) {
  const pending = useNight((s) => (watch ? s.pending[watch] : undefined));
  const calm = useNight((s) => s.calm);
  const [armed, setArmed] = useState(false);
  const spark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  const light = (event: PointerEvent<HTMLButtonElement>) => {
    const node = spark.current;
    if (!node || disabled || calm) return;
    const box = event.currentTarget.getBoundingClientRect();
    node.style.left = `${((event.clientX - box.left) / box.width) * 100}%`;
    node.style.top = `${((event.clientY - box.top) / box.height) * 100}%`;
    node.animate(
      [{ opacity: 0.75, transform: "translate(-50%,-50%) scale(.15)" }, { opacity: 0, transform: "translate(-50%,-50%) scale(1)" }],
      { duration: 460, easing: "cubic-bezier(.2,.7,.3,1)" },
    );
  };
  const press = () => {
    if (arm && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    onPress();
  };
  return (
    <button
      type="button"
      className={`key ${className}`}
      data-lamp={pending ?? (armed ? "armed" : on ? "on" : "off")}
      aria-label={armed ? `Tryck igen: ${label ?? ""}` : label}
      disabled={disabled}
      onPointerDown={light}
      onClick={press}
    >
      <span className="spark" ref={spark} />
      <span className="legend">{armed ? "Tryck igen" : children}</span>
    </button>
  );
}

/** Knapp som skickar ett kommando till bilen. Låst när bilen inte är online. */
export function CommandKey({ name, params, confirm = false, ...rest }: Omit<KeyProps, "onPress" | "watch"> & { name: string; params?: Record<string, unknown>; confirm?: boolean }) {
  const online = useNight((s) => s.state?.connectivity === "online");
  return <Key {...rest} watch={name} disabled={rest.disabled || !online} onPress={() => void command(name, params, confirm)} />;
}

export const vars = (values: Record<string, string | number>) => values as CSSProperties;
