"use client";

import { useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { REACH, type Controls } from "./comandi";
import { ItemSlot, type Hud } from "./Schermo";

/** Un tasto che si tiene giù. */
const hold = (fn: (on: boolean) => void) => ({
  onPointerDown: (e: React.PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); fn(true); },
  onPointerUp: () => fn(false), onPointerCancel: () => fn(false), onLostPointerCapture: () => fn(false),
});

/**
 * I comandi per le dita: il pollice sinistro gira il volante, il destro derapa, usa l'oggetto e frena; il gas è sempre giù.
 * Misure e posizioni sono le stesse in verticale e in orizzontale: nessuno dei due ha comandi più comodi.
 */
export function TouchControls({ controls, hud }: { controls: Controls; hud: Hud }) {
  const [stick, setStick] = useState<{ x: number; y: number; k: number } | null>(null);
  const thumb = useRef<{ id: number; x: number } | null>(null);
  const letGo = (e: React.PointerEvent) => {
    if (thumb.current?.id !== e.pointerId) return;
    thumb.current = null;
    controls.steer(0);
    setStick(null);
  };
  const start = hud.phase === "via";
  return (
    <>
      <div
        data-testid="volante"
        className="absolute bottom-0 left-0 top-20 w-1/2 touch-none"
        onPointerDown={(e) => {
          if (thumb.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          thumb.current = { id: e.pointerId, x: e.clientX };
          setStick({ x: e.clientX, y: e.clientY, k: 0 });
        }}
        onPointerMove={(e) => {
          const t = thumb.current;
          if (t?.id !== e.pointerId) return;
          // Oltre il fine corsa il centro segue il pollice: per tornare indietro basta poco.
          const dx = e.clientX - t.x;
          if (Math.abs(dx) > REACH) t.x = e.clientX - Math.sign(dx) * REACH;
          const k = (e.clientX - t.x) / REACH;
          controls.steer(k);
          setStick((s) => s && { ...s, x: t.x, k });
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      />
      <div aria-hidden className={`pointer-events-none absolute h-16 w-40 rounded-full bg-black/25 ring-2 ring-white/25 ${stick ? "" : "bottom-[max(3rem,calc(env(safe-area-inset-bottom)+2rem))] left-[max(1rem,env(safe-area-inset-left))] opacity-60"}`} style={stick ? { left: stick.x - 80, top: stick.y - 32 } : undefined}>
        <span className="absolute inset-y-0 left-3 grid place-items-center text-xl text-white/60">‹</span><span className="absolute inset-y-0 right-3 grid place-items-center text-xl text-white/60">›</span>
        <span className="absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full bg-white/55" style={{ transform: `translateX(${(stick?.k ?? 0) * 50}px)` }} />
      </div>
      <div className="pointer-events-none absolute bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.5rem))] right-[max(1rem,env(safe-area-inset-right))] h-44 w-44">
        <button type="button" aria-label={start ? "Gas" : "Derapa"} {...hold((on) => controls.press("drift", on))} className="pointer-events-auto absolute bottom-0 right-0 grid h-[6.5rem] w-[6.5rem] touch-none place-items-center rounded-full bg-gold-400/80 text-center text-sm font-black uppercase leading-tight tracking-wide text-night-950 shadow-xl ring-4 ring-white/35 active:scale-95 active:bg-gold-400">
          {start ? "Gas" : "Derapa"}
        </button>
        <button type="button" aria-label={hud.item ? `Usa ${hud.item.label}` : "Nessun oggetto"} onPointerDown={() => controls.use()} className="pointer-events-auto absolute right-3 top-0 touch-none rounded-2xl active:scale-95">
          <ItemSlot hud={hud} />
        </button>
        <button type="button" aria-label="Frena" {...hold((on) => controls.press("brake", on))} className="pointer-events-auto absolute bottom-1 left-0 grid h-14 w-14 touch-none place-items-center rounded-full bg-night-950/65 ring-2 ring-white/25 active:scale-95">
          <ArrowDown size={22} />
        </button>
      </div>
    </>
  );
}
