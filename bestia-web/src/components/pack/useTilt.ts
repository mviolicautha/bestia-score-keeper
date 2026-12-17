"use client";

import { useEffect, useRef } from "react";

/**
 * Inclinazione 3D che segue il dito (o il mouse); da ferma ondeggia piano da sola.
 * Scrive sull'elemento le variabili CSS usate dai riflessi:
 * --rx / --ry (rotazioni) e --mx / --my (dove cade la luce, in %).
 * Niente re-render: tutto passa dallo stile dell'elemento a ogni fotogramma.
 */
export function useTilt<T extends HTMLElement>(enabled = true, max = 14) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let target: { x: number; y: number } | null = null;
    let x = 0;
    let y = 0;
    let raf = 0;
    const t0 = performance.now();
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      target = { x: clamp((e.clientX - (r.left + r.width / 2)) / r.width), y: clamp((e.clientY - (r.top + r.height / 2)) / r.height) };
    };
    const onEnd = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") target = null; // col dito, staccato si torna a ondeggiare
    };
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) target = null; // mouse fuori dalla finestra
    };

    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      const goal = target ?? { x: Math.sin(t * 0.8) * 0.35, y: Math.cos(t * 0.55) * 0.25 };
      x += (goal.x - x) * 0.1;
      y += (goal.y - y) * 0.1;
      el.style.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${(50 + x * 60).toFixed(1)}%`);
      el.style.setProperty("--my", `${(50 + y * 60).toFixed(1)}%`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    document.addEventListener("mouseout", onOut);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.removeEventListener("mouseout", onOut);
      for (const v of ["--rx", "--ry", "--mx", "--my"]) el.style.removeProperty(v);
    };
  }, [enabled, max]);
  return ref;
}

/** Lo stile dell'elemento che si inclina (dentro un genitore con la prospettiva). */
export const TILT_STYLE: React.CSSProperties = {
  transform: "rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
  transformStyle: "preserve-3d",
};
