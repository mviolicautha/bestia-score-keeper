"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { loadAssets } from "@/components/tavolo3d/characters3d";
import { lookOf } from "@/components/tavolo3d/look";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import type { Track3DProps } from ".";
import type { Place } from "./citta";
import { PLACES } from "./posti";
import { createScene, type Scene } from "./scena";

/** Accende la pista e la passa a chi comanda il gioco con `onScene`. */
export default function Kart3D({ world, onScene, onFail, onSlow, preparing }: Track3DProps & { preparing: React.ReactNode }) {
  const lookup = useCharacterLookup(), faces = useRef(lookup);
  // La scena chiede sempre i volti di adesso.
  useLayoutEffect(() => { faces.current = lookup; }, [lookup]);
  const box = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const fail = useEffectEvent(() => onFail()), slow = useEffectEvent(() => onSlow()), show = useEffectEvent((s: Scene | null) => onScene(s));
  /** La scheda grafica può buttare via la scena (memoria piena): si rifà da capo, ma non all'infinito. */
  const [round, setRound] = useState(0);
  const losses = useRef<number[]>([]);
  const lost = useEffectEvent(() => {
    // A gara finita non si rifà niente: resta la foto dell'arrivo dietro alla classifica.
    if (world.phase === "fine") return show(null);
    const now = performance.now();
    losses.current = [...losses.current.filter((t) => now - t < 60_000), now];
    if (losses.current.length > 3) onFail();
    else setRound(round + 1);
  });
  const open = useEffectEvent((assets: Parameters<typeof createScene>[2], place: Place) =>
    createScene(box.current!, names.current!, assets, { world, place, lookOf: (name, seat) => lookOf(faces.current(name), seat), slow: () => slow(), lost: () => lost() }));

  useEffect(() => {
    let alive = true, made: Scene | undefined;
    void (async () => {
      try {
        // Di case e strade si scarica solo il paese dove si corre.
        const [assets, place] = await Promise.all([loadAssets(), PLACES[world.setup.track]()]);
        if (!alive) return;
        made = open(assets, place);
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
  }, [round, world]);

  return (
    <>
      <div ref={box} className="absolute inset-0" />
      <div ref={names} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" />
      {!ready && preparing}
    </>
  );
}
