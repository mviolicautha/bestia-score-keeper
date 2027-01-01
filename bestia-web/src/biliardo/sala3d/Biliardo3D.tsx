"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { loadAssets } from "@/components/tavolo3d/characters3d";
import { lookOf } from "@/components/tavolo3d/look";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { useCharacterStore } from "@/lib/avatar/store";
import type { Hall3DProps } from ".";
import { createScene, type Scene, type SceneInput } from "./scena";

/** Accende la sala e la passa a chi la comanda con `onView`. */
export default function Biliardo3D({ regia, me, seen, onView, onFail, onSlow, preparing }: Hall3DProps & { preparing: React.ReactNode }) {
  const lookup = useCharacterLookup();
  // `lookup` legge anche i personaggi di questo dispositivo: così si aggiorna quando cambiano.
  useCharacterStore();
  const box = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const input: SceneInput = { me, seen, lookOf: (name, seat) => lookOf(lookup(name), seat) };
  const fail = useEffectEvent(() => onFail()), slow = useEffectEvent(() => onSlow()), show = useEffectEvent((s: Scene | null) => onView(s));
  /** La scheda grafica può buttare via la scena (memoria piena): si rifà da capo, ma non all'infinito. */
  const [round, setRound] = useState(0);
  const losses = useRef<number[]>([]);
  const lost = useEffectEvent(() => {
    const now = performance.now();
    losses.current = [...losses.current.filter((t) => now - t < 60_000), now];
    if (losses.current.length > 3) onFail();
    else setRound(round + 1);
  });
  const open = useEffectEvent((assets: Parameters<typeof createScene>[2]) => createScene(box.current!, names.current!, assets, regia, input, { slow: () => slow(), lost: () => lost() }));

  useEffect(() => {
    let alive = true, made: Scene | undefined;
    void (async () => {
      try {
        const assets = await loadAssets();
        if (!alive) return;
        made = open(assets);
        await made.ready;
        if (!alive) return;
        setScene(made);
        show(made);
      } catch (e) {
        console.error(e);
        if (alive) fail();
      }
    })();
    return () => {
      alive = false;
      show(null);
      setScene(null);
      made?.dispose();
    };
  }, [round, regia]);
  useEffect(() => scene?.sync(input));

  return (
    <>
      <div ref={box} className="absolute inset-0" />
      <div ref={names} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {!scene && preparing}
    </>
  );
}
