"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { canPlace, type BiliardoState } from "./engine";
import { createTop } from "./alto";
import type { Aim, Regia } from "./regia";
import { HALF_L, HALF_W, HEAD_X, R, type Point } from "./table";
import type { TableView } from "./vista";

/** Il tavolo dall'alto. */
export function Top({ regia, aiming, onView, className = "" }: { regia: Regia; aiming: boolean; onView: (view: TableView | null) => void; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const can = useEffectEvent(() => aiming), show = useEffectEvent((v: TableView | null) => onView(v));
  useEffect(() => {
    const el = canvas.current!, top = createTop(el, regia, () => can()), ro = new ResizeObserver(top.resize);
    ro.observe(el);
    top.resize();
    show(top);
    return () => {
      ro.disconnect();
      show(null);
    };
  }, [regia]);
  return <canvas ref={canvas} aria-hidden className={className} />;
}

/** Un passo della mira: quello che cambia. */
export type Steer = (change: Partial<Aim>) => void;
/** Gira la mira di `by` radianti. */
export function turned([x, y]: Point, by: number): Point {
  const a = Math.atan2(y, x) + by;
  return [Math.cos(a), Math.sin(a)];
}
/** Il posto valido più vicino al dito per la bianca in mano; null se lì c'è un'altra bilia. */
export function settle(s: BiliardoState, [x, y]: Point): Point | null {
  const keep = (v: number, max: number) => Math.max(-max, Math.min(max, v)), edge = R + 0.0005;
  const p: Point = [Math.min(keep(x, HALF_L - edge), s.hand === "testa" ? HEAD_X : Infinity), keep(y, HALF_W - edge)];
  return canPlace(s, p) ? p : null;
}

type Mode = "gira" | "punta" | "posa" | "orbita";

/**
 * Le dita sul tavolo. Chi tira: dagli occhi un dito gira la mira (in verticale alza la testa); dalla sala e dall'alto la mira
 * segue il dito attorno alla bianca; con la bilia in mano si trascina la bianca. Fuori dal tavolo si gira la camera.
 */
export function useTouch({ regia, view, can, eyes, steer }: { regia: Regia; view: React.RefObject<TableView | null>; can: boolean; /** La camera è negli occhi di chi tira. */ eyes: boolean; steer: Steer }) {
  const fingers = useRef(new Map<number, [number, number]>());
  const mode = useRef<Mode>("orbita");
  const drag = useRef({ x: 0, y: 0, moved: 0, axis: "" as "" | "x" | "y", angle: null as number | null, gap: 0 });
  const around = (x: number, y: number) => {
    const p = view.current?.pick(x, y), [cx, cy] = regia.cue;
    return p && Math.hypot(p[0] - cx, p[1] - cy) > 0.05 ? Math.atan2(p[1] - cy, p[0] - cx) : null;
  };
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    const v = view.current;
    if (!v) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Il primo dito: se ne risultano altri, il telefono non ha detto che si erano alzati.
    if (e.isPrimary) fingers.current.clear();
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const d = drag.current;
    if (fingers.current.size === 2) {
      d.gap = spread();
      return;
    }
    Object.assign(d, { x: e.clientX, y: e.clientY, moved: 0, axis: "", angle: around(e.clientX, e.clientY) });
    const p = v.pick(e.clientX, e.clientY), [cx, cy] = regia.cue;
    mode.current = !can ? "orbita" : p && regia.state.hand && Math.hypot(p[0] - cx, p[1] - cy) < 0.11 ? "posa" : eyes ? "gira" : p ? "punta" : "orbita";
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const was = fingers.current.get(e.pointerId), v = view.current, box = e.currentTarget.getBoundingClientRect();
    if (!was || !v) return;
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const d = drag.current;
    if (fingers.current.size > 1) {
      const gap = spread();
      if (gap > 20 && d.gap > 20) v.zoom(d.gap / gap);
      d.gap = gap;
      return;
    }
    const [dx, dy] = [e.clientX - was[0], e.clientY - was[1]];
    if (mode.current === "orbita" || !can) return v.orbit(dx / box.width, dy / box.height);
    if (mode.current === "posa") {
      const p = v.pick(e.clientX, e.clientY), place = p && settle(regia.state, p);
      if (place) steer({ place });
      return;
    }
    if (mode.current === "punta") {
      const a = around(e.clientX, e.clientY);
      if (a !== null && d.angle !== null) steer({ dir: turned(regia.aim.dir, a - d.angle) });
      d.angle = a;
      return;
    }
    if (!d.axis) {
      const [ax, ay] = [Math.abs(e.clientX - d.x), Math.abs(e.clientY - d.y)];
      if (Math.max(ax, ay) < 5) return;
      d.axis = ay > ax * 1.3 ? "y" : "x";
    }
    if (d.axis === "y") v.orbit(0, dy / box.height);
    // Piano si regola fine, veloce si gira.
    else steer({ dir: turned(regia.aim.dir, (-dx / box.width) * v.sweep() * Math.min(1.9, 0.45 + Math.abs(dx) / 9)) });
  };
  const onPointerUp = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onLostPointerCapture: onPointerUp, onWheel: (e: React.WheelEvent) => view.current?.zoom(Math.exp(e.deltaY * 0.001)) };
}

/**
 * Il tempo che passa: fa andare la regia e ridisegna la vista accesa. Un errore non deve lasciare un'immagine ferma: se è nel
 * tiro si salta a com'è finito, se è nel disegno lo si dice (`onBroken`) e si cambia vista.
 */
export function useClock(regia: Regia, view: React.RefObject<TableView | null>, each: (dt: number) => void, onBroken: () => void) {
  const step = useEffectEvent(each), broken = useEffectEvent(onBroken);
  useEffect(() => {
    let last = performance.now(), id = 0;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        regia.tick(dt);
        step(dt);
      } catch (e) {
        console.error(e);
        regia.recover();
      }
      try {
        view.current?.frame(now, dt);
      } catch (e) {
        console.error(e);
        broken();
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [regia, view]);
}
