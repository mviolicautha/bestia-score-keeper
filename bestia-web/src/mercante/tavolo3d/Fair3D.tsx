"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { loadAssets } from "@/components/tavolo3d/characters3d";
import { lookOf } from "@/components/tavolo3d/look";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { useCharacterStore } from "@/lib/avatar/store";
import { formatCents } from "@/engine/money";
import type { Player } from "../engine";
import { Caption, NameTag, TopBar } from "./Scritte";
import type { Shown } from "./scena";
import { createStage, type FairInput, type FairStage } from "./tavolo";
import { Preparing, type Fair3DProps } from ".";

/** La fiera in 3D. Il movimento sta in tavolo.ts e scena.ts; qui i dati che gli arrivano e le scritte sopra. */
export default function Fair3D({ title, state, events, controls, corner, onFail, onSlow }: Fair3DProps) {
  const lookup = useCharacterLookup();
  // `lookup` legge anche i personaggi di questo dispositivo: così si aggiorna quando cambiano.
  useCharacterStore();
  const box = useRef<HTMLDivElement>(null), overlay = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<FairStage | null>(null);
  const [shown, setShown] = useState<Shown>({ state, moment: null, open: false, beat: 0 });

  const input: FairInput = { state, events, lookOf: (p: Player, seat) => lookOf(lookup(p.name), seat) };
  const slow = useEffectEvent(() => onSlow?.());
  const fail = useEffectEvent(() => onFail());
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
    createStage(box.current!, overlay.current!, assets, input, { show: setShown, slow: () => slow(), fail: () => fail(), lost: () => lost() }));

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
  }, [round]);

  useEffect(() => stage?.sync(input));
  // I nomi si rimettono a posto quando cambia quello che c'è scritto attorno: non a ogni offerta, se no ballano.
  const { phase, players } = shown.state, join = corner === null;
  useLayoutEffect(() => stage?.measure(), [stage, phase, players, join]);

  /** Con una carta in primo piano i nomi al tavolo si tolgono di mezzo. */
  const kind = shown.moment?.kind;
  const covered = kind === "uscita" || kind === "premio" || kind === "mostrate" || (phase === "premi" && shown.state.prizes.length === 3);
  return (
    <div className="absolute inset-0 overflow-hidden bg-night-950 text-white [container-type:size]">
      <div role="img" aria-label={`La fiera in 3D: ${players.length} giocatori al tavolo, piatto ${formatCents(shown.state.potCents)}`} className={`absolute inset-0 ${stage ? "" : "invisible"}`}>
        <div ref={box} className="absolute inset-0" />
      </div>
      <div className="absolute inset-0 text-[clamp(9px,min(2.15cqh,1.25cqw),44px)]">
        <div ref={overlay} aria-hidden className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${covered || !stage ? "opacity-0" : ""}`}>
          {players.map((p) => <NameTag key={p.id} s={shown.state} player={p} />)}
        </div>
        <TopBar s={shown.state} title={title} controls={controls} />
        {stage && <Caption shown={shown} />}
        {corner && <div data-taken className="absolute bottom-[1.2em] right-[21cqw] w-[9.5em]">{corner}</div>}
      </div>
      {!stage && <Preparing />}
    </div>
  );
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
