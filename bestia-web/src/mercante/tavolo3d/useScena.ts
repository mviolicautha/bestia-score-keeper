"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { loadAssets } from "@/components/tavolo3d/characters3d";
import { lookOf } from "@/components/tavolo3d/look";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { useCharacterStore } from "@/lib/avatar/store";
import type { MercanteEvent, MercanteState, Player } from "../engine";
import type { Shown } from "./scena";
import { createStage, type FairInput, type FairStage, type Pointing } from "./tavolo";

/** Accende la scena dentro `box` e le passa i dati nuovi; `overlay` contiene i nomi, che la scena sposta sopra le teste. */
export function useScena({ state, events, me = null, zoom = 0, onFail, onSlow, onPoint }: {
  state: MercanteState;
  events: MercanteEvent[];
  me?: string | null;
  zoom?: number;
  onFail: () => void;
  onSlow?: () => void;
  onPoint?: (p: Pointing | null) => void;
}) {
  const lookup = useCharacterLookup();
  // `lookup` legge anche i personaggi di questo dispositivo: così si aggiorna quando cambiano.
  useCharacterStore();
  const box = useRef<HTMLDivElement>(null), overlay = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<FairStage | null>(null);
  const [shown, setShown] = useState<Shown>({ state, moment: null, open: false, beat: 0 });

  const input: FairInput = { state, events, me, zoom, lookOf: (p: Player, seat) => lookOf(lookup(p.name), seat) };
  const slow = useEffectEvent(() => onSlow?.());
  const fail = useEffectEvent(() => onFail());
  const point = useEffectEvent((p: Pointing | null) => onPoint?.(p));
  /** La scheda grafica può buttare via la scena (memoria piena): si rifà da capo, ma non all'infinito. */
  const [round, setRound] = useState(0);
  const losses = useRef<number[]>([]);
  const lost = useEffectEvent(() => {
    const now = performance.now();
    losses.current = [...losses.current.filter((t) => now - t < 60_000), now];
    if (losses.current.length > 3) onFail();
    else setRound(round + 1);
  });
  const open = useEffectEvent((assets: Parameters<typeof createStage>[2]) =>
    createStage(box.current!, overlay.current!, assets, input, { show: setShown, slow: () => slow(), fail: () => fail(), lost: () => lost(), point: (p) => point(p) }));

  useEffect(() => {
    let alive = true, made: FairStage | undefined;
    void (async () => {
      try {
        const assets = await loadAssets();
        await onScreen();
        if (!alive) return;
        made = open(assets);
        await made.ready;
        if (!alive) return;
        made.start();
        setStage(made);
      } catch (e) {
        console.error(e);
        if (alive) fail();
      }
    })();
    return () => {
      alive = false;
      made?.dispose();
      setStage(null);
    };
  }, [round, me]);

  useEffect(() => stage?.sync(input));
  return { box, overlay, stage, shown };
}

/** Quando la scheda del browser è in vista: prima non serve preparare niente, e potrebbe non riuscire. */
const onScreen = () =>
  new Promise<void>((resolve) => {
    if (!document.hidden) return resolve();
    const look = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", look);
      resolve();
    };
    document.addEventListener("visibilitychange", look);
  });
