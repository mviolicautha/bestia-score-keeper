"use client";

import { useRef, useState } from "react";
import { Crosshair, Megaphone, RotateCw, Wind } from "lucide-react";
import type { Controls } from "./comandi";
import { turned, within, type Turn } from "./verso";

/** Quanto si sposta il pollice per andare al massimo (pixel). */
const REACH = 46;

/** I comandi per le dita: a sinistra ci si muove, a destra si guarda e si spara. Il tasto del fuoco, trascinato, gira anche la mira. */
export function TouchControls({ controls, rest, turn = 0, car = false }: { controls: Controls; /** Al volante: clacson e freno a mano al posto di arma e capriola. */ car?: boolean; /** Manca ancora qualcosa alla prossima capriola. */ rest: boolean; turn?: Turn }) {
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const move = useRef<number | null>(null), last = useRef(new Map<number, [number, number]>());

  const steer = (e: React.PointerEvent) => {
    const from = last.current.get(e.pointerId);
    if (!from) return;
    controls.look(...turned(turn, e.clientX - from[0], e.clientY - from[1]), true);
    last.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const grab = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const leave = (e: React.PointerEvent) => last.current.delete(e.pointerId);
  const letGo = (e: React.PointerEvent) => {
    if (move.current !== e.pointerId) return;
    move.current = null;
    controls.lean(0, 0);
    setStick(null);
  };
  const stop = (e: React.PointerEvent) => { leave(e); controls.trigger(false); };
  return (
    <>
      <div
        data-testid="levetta"
        className="absolute inset-y-0 left-0 w-[42%] touch-none"
        onPointerDown={(e) => {
          if (move.current !== null) return;
          move.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const [x, y] = within(turn, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY);
          setStick({ x, y, dx: 0, dy: 0 });
        }}
        onPointerMove={(e) => {
          if (move.current !== e.pointerId || !stick) return;
          const [px, py] = within(turn, e.currentTarget.getBoundingClientRect(), e.clientX, e.clientY), x = px - stick.x, y = py - stick.y, far = Math.hypot(x, y), k = far > REACH ? REACH / far : 1;
          if (far < 6) controls.lean(0, 0);
          else controls.lean((x * k) / REACH, (-y * k) / REACH);
          setStick({ ...stick, dx: x * k, dy: y * k });
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      />
      <div data-testid="mira" className="absolute inset-y-0 right-0 w-[58%] touch-none" onPointerDown={grab} onPointerMove={steer} onPointerUp={leave} onPointerCancel={leave} />
      <div
        aria-hidden
        className={`pointer-events-none absolute h-28 w-28 rounded-full bg-black/25 ring-2 ring-white/25 ${stick ? "" : "bottom-[max(2rem,calc(var(--sb)+1rem))] left-[max(1.5rem,var(--sl))] opacity-60"}`}
        style={stick ? { left: stick.x - 56, top: stick.y - 56 } : undefined}
      >
        <span className="absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full bg-white/50" style={{ transform: `translate(${stick?.dx ?? 0}px, ${stick?.dy ?? 0}px)` }} />
      </div>
      <div className="pointer-events-none absolute bottom-[max(1.75rem,calc(var(--sb)+0.75rem))] right-[max(1.25rem,var(--sr))] h-44 w-44">
        <button
          type="button"
          aria-label={car ? "Clacson" : "Spara"}
          className={`pointer-events-auto absolute bottom-0 right-0 grid h-24 w-24 touch-none place-items-center rounded-full text-white shadow-xl ring-4 ring-white/30 active:scale-95 ${car ? "bg-amber-600/75 active:bg-amber-500" : "bg-red-600/75 active:bg-red-500"}`}
          onPointerDown={(e) => { grab(e); controls.trigger(true); }}
          onPointerMove={steer}
          onPointerUp={stop}
          onPointerCancel={stop}
        >
          {car ? <Megaphone size={36} /> : <Crosshair size={38} />}
        </button>
        <button type="button" aria-label={car ? "Freno a mano" : "Capriola"} onPointerDown={() => (car ? controls.brake(true) : controls.roll())} onPointerUp={() => controls.brake(false)} onPointerCancel={() => controls.brake(false)} className={`pointer-events-auto absolute bottom-1 left-0 grid h-16 w-16 touch-none place-items-center rounded-full bg-night-950/65 ring-2 ring-white/25 transition active:scale-95 ${rest && !car ? "opacity-40" : ""}`}>
          {car ? <span className="text-[0.65rem] font-black leading-none">FRENO</span> : <Wind size={26} />}
        </button>
        {!car && <button type="button" aria-label="Ricarica" onPointerDown={() => controls.reload()} className="pointer-events-auto absolute right-1 top-0 grid h-14 w-14 touch-none place-items-center rounded-full bg-night-950/65 ring-2 ring-white/25 active:scale-95">
          <RotateCw size={22} />
        </button>}
      </div>
    </>
  );
}
