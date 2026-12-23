"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef } from "react";

/** L'orologio della schermata: millisecondi trascorsi, fermo quando si tiene premuto. */
export interface Clock {
  now: () => number;
}

export const ClockContext = createContext<Clock>({ now: () => 0 });

const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
export const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Chiama `draw(0..1)` a ogni fotogramma per `ms` millisecondi, rispettando la pausa.
 * Con "riduci movimento" salta subito alla fine.
 */
export function useProgress(draw: (p: number) => void, ms: number, delay = 0) {
  const clock = useContext(ClockContext);
  const latest = useRef(draw);
  useBrowserLayoutEffect(() => {
    latest.current = draw;
  });
  useBrowserLayoutEffect(() => {
    if (reducedMotion()) return latest.current(1);
    const start = clock.now() + delay;
    let raf = 0;
    let p = 0;
    const tick = () => {
      // mai indietro: cambiando schermata l'orologio riparte, e quella vecchia è ancora in vista
      p = Math.max(p, Math.min(1, (clock.now() - start) / ms));
      latest.current(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [clock, ms, delay]);
}

/** Un numero che sale da 0 a `value`. */
export function CountUp({ value, format = String, ms = 1300, delay = 0 }: { value: number; format?: (n: number) => string; ms?: number; delay?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useProgress((p) => {
    if (el.current) el.current.textContent = format(Math.round(value * (1 - Math.pow(1 - p, 4))));
  }, ms, delay);
  return (
    <span ref={el} className="tabular">
      {format(value)}
    </span>
  );
}
