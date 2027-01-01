"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import type { Point } from "./table";

/** I comandi di chi tira, appoggiati sopra al tavolo. */

const glass = "bg-night-950/70 ring-1 ring-white/15 backdrop-blur-sm";

/** La stecca da tirare indietro: si trascina in giù, e lasciandola parte il tiro. Riportata in cima non succede niente. */
export function Power({ disabled, onPull, onShoot }: { disabled: boolean; onPull: (pull: number) => void; onShoot: (pull: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; from: number; pull: number } | null>(null);
  const [pull, setPull] = useState(0);
  const set = (v: number) => {
    setPull(v);
    onPull(v);
  };
  const end = (shoot: boolean) => {
    const d = drag.current;
    drag.current = null;
    setPull(0);
    if (!d) return;
    if (shoot && d.pull > 0.04) onShoot(d.pull);
    else onPull(0);
  };
  // Il turno può finire con il dito ancora giù.
  const stop = useEffectEvent(() => drag.current && end(false));
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  return (
    <div
      ref={track}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Forza del tiro: trascina in giù e lascia"
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pull * 100)}
      aria-disabled={disabled}
      onPointerDown={(e) => {
        if (disabled || drag.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { id: e.pointerId, from: e.clientY, pull: 0 };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        d.pull = Math.max(0, Math.min(1, (e.clientY - d.from) / (track.current!.clientHeight * 0.78)));
        set(d.pull);
      }}
      onPointerUp={(e) => drag.current?.id === e.pointerId && end(true)}
      onPointerCancel={(e) => drag.current?.id === e.pointerId && end(false)}
      // Il dito se n'è andato senza dirlo (una notifica, un gesto del telefono): la stecca torna libera.
      onLostPointerCapture={(e) => drag.current?.id === e.pointerId && end(false)}
      onKeyDown={(e) => {
        const step = { ArrowDown: 0.05, ArrowUp: -0.05 }[e.key];
        if (disabled) return;
        if (step) {
          e.preventDefault();
          set(Math.max(0, Math.min(1, pull + step)));
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          drag.current = { id: -1, from: 0, pull };
          end(true);
        }
      }}
      className={`relative h-full w-14 touch-none select-none overflow-hidden rounded-full outline-none transition-opacity focus-visible:ring-4 focus-visible:ring-gold-400 ${glass} ${disabled ? "opacity-30" : "cursor-grab active:cursor-grabbing"}`}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 bg-gradient-to-b from-emerald-500 via-amber-400 to-red-500 opacity-80" style={{ height: `${pull * 100}%`, backgroundSize: `100% ${100 / Math.max(0.01, pull)}%` }} />
      {[0.25, 0.5, 0.75].map((t) => <span key={t} aria-hidden className="absolute inset-x-3 h-px bg-white/25" style={{ top: `${t * 100}%` }} />)}
      <svg aria-hidden viewBox="0 0 20 300" className="absolute left-1/2 top-2 h-[86%] -translate-x-1/2" style={{ transform: `translate(-50%, ${pull * 78}%)` }}>
        <rect x="7.6" y="0" width="4.8" height="6" rx="1.5" fill="#3d78a8" />
        <rect x="7.4" y="6" width="5.2" height="8" fill="#f5f0e4" />
        <path d="M7.4 14h5.2l1.6 150H5.8z" fill="#dcb77c" />
        <path d="M5.8 164h8.4l1.4 130a3 3 0 0 1-3 3H7.4a3 3 0 0 1-3-3z" fill="#3b1a10" />
        <rect x="5.7" y="164" width="8.6" height="5" fill="#c9a14a" />
      </svg>
      {pull > 0 && <span className="tabular absolute inset-x-0 bottom-3 text-center text-sm font-black drop-shadow">{Math.round(pull * 100)}</span>}
    </div>
  );
}

/** Spostamenti piccolissimi della mira; tenendo premuto continua. */
export function Nudge({ disabled, onTurn }: { disabled: boolean; /** Radianti, + verso sinistra. */ onTurn: (by: number) => void }) {
  /** Da che parte si sta tenendo premuto. */
  const [held, setHeld] = useState(0);
  // Un bottone che si spegne sotto il dito non dice quando lo si lascia.
  if (disabled && held) setHeld(0);
  const turn = useEffectEvent(onTurn);
  useEffect(() => {
    if (!held || disabled) return;
    let ticks = 0;
    const timer = setInterval(() => {
      if (++ticks > 8) turn(held * Math.min(0.006, 0.0008 * (1 + ticks / 12)));
    }, 33);
    return () => clearInterval(timer);
  }, [held, disabled]);
  const start = (sign: number) => {
    onTurn(sign * 0.0012);
    setHeld(sign);
  };
  const stop = () => setHeld(0);
  return (
    <div role="group" aria-label="Mira fine" className={`flex rounded-full ${glass} ${disabled ? "opacity-30" : ""}`}>
      {([["Un filo a sinistra", 1, ChevronLeft], ["Un filo a destra", -1, ChevronRight]] as const).map(([label, sign, Icon]) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          disabled={disabled}
          onPointerDown={() => start(sign)}
          onPointerUp={stop}
          onPointerLeave={stop}
          onPointerCancel={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => e.key === "Enter" && onTurn(sign * 0.0012)}
          className="grid h-12 w-12 touch-none select-none place-items-center rounded-full outline-none active:bg-white/15 focus-visible:ring-4 focus-visible:ring-gold-400"
        >
          <Icon size={24} />
        </button>
      ))}
    </div>
  );
}

/** Dove si colpisce la bianca: un pallino, che toccato si apre in grande. */
export function Spin({ value, disabled, onChange }: { value: Point; disabled: boolean; onChange: (spin: Point) => void }) {
  const [open, setOpen] = useState(false);
  const ball = useRef<HTMLDivElement>(null);
  const shown = open && !disabled;
  const move = (e: React.PointerEvent) => {
    const box = ball.current!.getBoundingClientRect(), x = ((e.clientX - box.left) / box.width) * 2 - 1, y = 1 - ((e.clientY - box.top) / box.height) * 2, d = Math.hypot(x, y) / 0.62;
    onChange(d > 1 ? [x / 0.62 / d, y / 0.62 / d] : [x / 0.62, y / 0.62]);
  };
  const dot = (size: string) => (
    <span aria-hidden className={`absolute ${size} -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 ring-2 ring-white/70`} style={{ left: `${50 + value[0] * 31}%`, top: `${50 - value[1] * 31}%` }} />
  );
  const face = "bg-[radial-gradient(circle_at_35%_30%,#fff,#efe6cf_60%,#b9ac8c)]";
  return (
    <div className="relative">
      <button type="button" disabled={disabled} aria-expanded={shown} aria-label={`Effetto: ${spinName(value)}`} onClick={() => setOpen(!open)} className={`grid h-14 w-14 place-items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-gold-400 ${glass} disabled:opacity-30`}>
        <span className={`relative block h-10 w-10 rounded-full ${face}`}>{dot("h-2.5 w-2.5")}</span>
      </button>
      {shown && (
        <div className={`absolute bottom-16 left-0 z-10 w-52 rounded-3xl landscape:bottom-0 landscape:left-16 p-4 text-center ${glass} bg-night-950/90`}>
          <div
            ref={ball}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(e);
            }}
            onPointerMove={(e) => e.buttons > 0 && move(e)}
            className={`relative mx-auto h-40 w-40 cursor-crosshair touch-none rounded-full ${face}`}
          >
            <span aria-hidden className="absolute inset-[19%] rounded-full border border-dashed border-black/25" />
            {dot("h-5 w-5")}
          </div>
          <p className="mt-3 text-sm font-bold">{spinName(value)}</p>
          <div className="mt-2 flex justify-center gap-2">
            <button type="button" onClick={() => onChange([0, 0])} aria-label="Togli l'effetto" className="grid h-11 w-11 place-items-center rounded-full bg-white/10">
              <RotateCcw size={18} />
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-11 rounded-full bg-gold-400 px-5 font-bold text-night-950">
              Fatto
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** L'effetto a parole: sopra la bianca prosegue, sotto torna indietro. */
export function spinName([x, y]: Point): string {
  const up = y > 0.2 ? "segue" : y < -0.2 ? "torna indietro" : "", side = x > 0.2 ? "a destra" : x < -0.2 ? "a sinistra" : "";
  return up || side ? [up && up[0].toUpperCase() + up.slice(1), side && (up ? side : `Effetto ${side}`)].filter(Boolean).join(", ") : "Al centro";
}
