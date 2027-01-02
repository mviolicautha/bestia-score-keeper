"use client";

/** Come si tiene il telefono: lo sceglie chi gioca, e il gioco resta così anche se il telefono ha la rotazione bloccata. */
import { useEffect, useSyncExternalStore } from "react";
import { usePref } from "@/lib/prefs";

export const HOLDS = ["orizzontale", "verticale"] as const;
export type Hold = (typeof HOLDS)[number];
/** Di quanti gradi va girato il gioco dentro allo schermo. */
export type Turn = 0 | 90 | -90;

export const useHold = () => usePref<Hold>("sparatutto-verso", "orizzontale", HOLDS);

/** `wide`: il browser adesso è largo. `angle`: di quanto ha già girato la pagina rispetto al telefono. */
export function turnOf(hold: Hold, wide: boolean, angle: number): Turn {
  if (wide === (hold === "orizzontale")) return 0;
  // In orizzontale la cima del telefono va a sinistra; in verticale si torna alla sua, da qualunque parte sia finita.
  return hold === "orizzontale" || (angle + 360) % 360 === 270 ? 90 : -90;
}

/** Uno spostamento del dito sullo schermo, visto da dentro al gioco girato. */
export const turned = (turn: Turn, dx: number, dy: number): [number, number] => (turn === 90 ? [dy, 0 - dx] : turn === -90 ? [0 - dy, dx] : [dx, dy]);
/** Un punto dello schermo, misurato dall'angolo in alto a sinistra di un pezzo del gioco girato. */
export const within = (turn: Turn, box: { left: number; top: number; right: number; bottom: number }, x: number, y: number): [number, number] =>
  turned(turn, x - (turn === 90 ? box.right : box.left), y - (turn === -90 ? box.bottom : box.top));

const SIDES = ["top", "right", "bottom", "left"] as const;
/** I margini di tacca e barre (`--st`, `--sr`, `--sb`, `--sl`), ognuno sul lato del gioco dove cade davvero. */
export const insets = (turn: Turn) => Object.fromEntries(SIDES.map((side, i) => [`--s${side[0]}`, `env(safe-area-inset-${SIDES[(i + turn / 90 + 4) % 4]}, 0px)`])) as React.CSSProperties;

const WIDE = "(orientation: landscape)";
const watch = (fn: () => void) => {
  const m = window.matchMedia(WIDE), o = window.screen.orientation;
  m.addEventListener("change", fn);
  o?.addEventListener?.("change", fn);
  return () => { m.removeEventListener("change", fn); o?.removeEventListener?.("change", fn); };
};
const angle = () => window.screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;

/** Quanto girare il gioco adesso. Solo per chi gioca con le dita: un computer non si gira. */
export function useTurn(hold: Hold, touch: boolean): Turn {
  const turn = useSyncExternalStore(watch, () => turnOf(hold, window.matchMedia(WIDE).matches, angle()), () => 0 as Turn);
  useEffect(() => {
    if (!touch) return;
    // Dove si può (Android, app installata) gira proprio il telefono; se no ci pensa `turn`.
    const o = window.screen.orientation as (ScreenOrientation & { lock?: (to: string) => Promise<void> }) | undefined;
    try { void o?.lock?.(hold === "orizzontale" ? "landscape" : "portrait")?.catch(() => {}); } catch { /* ci pensa `turn` */ }
    return () => { try { o?.unlock?.(); } catch { /* non era bloccato */ } };
  }, [hold, touch]);
  return touch ? turn : 0;
}
