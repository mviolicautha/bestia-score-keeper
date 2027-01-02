/** Il tempo che passa, e mouse e tastiera: uguali per la partita in piazza e per il giro in paese. */
import { useEffect, useEffectEvent, useSyncExternalStore, type RefObject } from "react";
import type { Controls } from "./comandi";
import { turned, type Turn } from "./verso";

const coarse = "(pointer: coarse)";
const watchTouch = (fn: () => void) => {
  const m = window.matchMedia(coarse);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
/** Si gioca con le dita? */
export const useTouch = () => useSyncExternalStore(watchTouch, () => window.matchMedia(coarse).matches, () => false);

/** Un colpo per ogni fotogramma. Se qualcosa si rompe si ferma, e lo dice una volta. */
export function useTempo(onTick: (now: number, dt: number) => void, onBroken: () => void) {
  const tick = useEffectEvent(onTick), broken = useEffectEvent(onBroken);
  useEffect(() => {
    let id = 0, last = performance.now();
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        tick(now, dt);
      } catch (e) {
        console.error(e);
        cancelAnimationFrame(id);
        broken();
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
}

/** Mouse e tastiera, finché `on`. `first`: i tasti che servono alla pagina, prima che al personaggio. */
export function useMouseKeys({ on, controls, turn, area, onPause, first }: { on: boolean; controls: Controls; turn: Turn; area: RefObject<HTMLElement | null>; onPause: () => void; first?: (code: string) => boolean }) {
  const pause = useEffectEvent(onPause), mine = useEffectEvent((code: string) => first?.(code) ?? false);
  useEffect(() => {
    if (!on) return;
    let locked = document.pointerLockElement !== null;
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (down && !e.repeat && mine(e.code)) return e.preventDefault();
      if (down && (e.code === "Escape" || e.code === "KeyP")) return pause();
      if (controls.key(e.code, down && !e.repeat, e.repeat) || (down && e.code === "Tab")) e.preventDefault();
    };
    const [down, up] = [key(true), key(false)];
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") controls.look(...turned(turn, e.movementX, e.movementY), false); };
    const press = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button === 0 && area.current?.contains(e.target as Node)) controls.trigger(true); };
    const release = (e: PointerEvent) => { if (e.pointerType === "mouse") controls.trigger(false); };
    const wheel = (e: WheelEvent) => controls.cycle(e.deltaY > 0 ? 1 : -1);
    // Uscire dal blocco del mouse (Esc) è la pausa.
    const lock = () => { if (document.pointerLockElement) locked = true; else if (locked) pause(); };
    const hide = () => { if (document.hidden) pause(); };
    const blur = () => pause();
    const list: [EventTarget, string, EventListener][] = [
      [window, "keydown", down as EventListener], [window, "keyup", up as EventListener], [window, "pointermove", move as EventListener], [window, "pointerdown", press as EventListener],
      [window, "pointerup", release as EventListener], [window, "wheel", wheel as EventListener], [window, "blur", blur], [document, "pointerlockchange", lock], [document, "visibilitychange", hide],
    ];
    for (const [where, type, fn] of list) where.addEventListener(type, fn, type === "wheel" ? { passive: true } : undefined);
    return () => { for (const [where, type, fn] of list) where.removeEventListener(type, fn); };
  }, [on, controls, turn, area]);
}

/** Lo schermo resta acceso: se si spegne, per gli altri si è usciti. */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, over = false;
    const ask = () => { if (!document.hidden) void navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => {}); };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); void lock?.release(); };
  }, []);
}
