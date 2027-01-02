"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { loadAssets } from "@/components/tavolo3d/characters3d";
import { lookOf } from "@/components/tavolo3d/look";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import type { Square3DProps } from ".";
import { createScene, type Scene } from "./scena";

/** Accende la piazza e la passa a chi comanda il gioco con `onScene`. */
export default function Sparatutto3D({ world, paese, onScene, onFail, onSlow, preparing }: Square3DProps & { preparing: React.ReactNode }) {
  const lookup = useCharacterLookup(), faces = useRef(lookup);
  // In rete può arrivare qualcuno a partita cominciata: la scena chiede sempre i volti di adesso.
  useLayoutEffect(() => { faces.current = lookup; }, [lookup]);
  const box = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const fail = useEffectEvent(() => onFail()), slow = useEffectEvent(() => onSlow()), show = useEffectEvent((s: Scene | null) => onScene(s));
  /** La scheda grafica può buttare via la scena (memoria piena): si rifà da capo, ma non all'infinito. */
  const [round, setRound] = useState(0);
  const losses = useRef<number[]>([]);
  const lost = useEffectEvent(() => {
    const now = performance.now();
    losses.current = [...losses.current.filter((t) => now - t < 60_000), now];
    if (losses.current.length > 3) onFail();
    else setRound(round + 1);
  });
  const open = useEffectEvent((assets: Parameters<typeof createScene>[2], town: Parameters<typeof createScene>[3]["town"], life: Parameters<typeof createScene>[3]["life"]) =>
    createScene(box.current!, names.current!, assets, { world, town, life, lookOf: (name, seat) => lookOf(faces.current(name), seat), slow: () => slow(), lost: () => lost() }));

  useEffect(() => {
    let alive = true, made: Scene | undefined;
    void (async () => {
      try {
        const [assets, town, life] = await Promise.all([loadAssets(), paese && import("./camucia").then((m) => m.createTown), paese && import("@/paese/scena").then((m) => m.createLife)]);
        if (!alive) return;
        made = open(assets, town, paese && life && ((own, names, garage, arms) => life(own, names, paese, garage, arms)));
        await made.ready;
        if (!alive) return;
        setReady(true);
        show(made);
      } catch (e) {
        console.error(e);
        if (alive) fail();
      }
    })();
    return () => {
      alive = false;
      show(null);
      setReady(false);
      made?.dispose();
    };
  }, [round, world, paese]);

  return (
    <>
      <div ref={box} className="absolute inset-0" />
      <div ref={names} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {!ready && preparing}
    </>
  );
}
