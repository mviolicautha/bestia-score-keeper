"use client";

import { useEffect } from "react";
import { useKept } from "./kept";
import { getOnline, type GameToWatch } from "./online";
import { onWake } from "./resilience";

const NONE: GameToWatch[] = [];

/** Le partite in diretta delle mie compagnie che posso guardare. Si ricontrolla quando si riapre l'app. */
export function useGamesToWatch(enabled: boolean): GameToWatch[] {
  const [games, setGames] = useKept("partite:guardo", NONE);
  useEffect(() => {
    const online = getOnline();
    if (!online || !enabled) return;
    let alive = true;
    const load = async () => {
      try {
        const list = await online.gamesToWatch();
        if (alive) setGames(list);
      } catch {
        /* senza rete resta l'elenco di prima */
      }
    };
    void load();
    const stop = onWake(() => void load());
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, setGames]);
  return enabled ? games : NONE;
}
