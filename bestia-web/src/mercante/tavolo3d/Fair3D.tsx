"use client";

import { useLayoutEffect } from "react";
import { formatCents } from "@/engine/money";
import { cardsLeft } from "../engine";
import { hushedBy, SoundButton, useShownSounds } from "../Suoni";
import { chip } from "./interruttore";
import { Caption, NameTag, TopBar } from "./Scritte";
import { useScena } from "./useScena";
import { Preparing, type Fair3DProps } from ".";

/** La fiera in 3D. Il movimento sta in tavolo.ts e scena.ts; qui i dati che gli arrivano e le scritte sopra. */
export default function Fair3D({ title, state, events, controls, corner, onFail, onSlow }: Fair3DProps) {
  const { box, overlay, stage, shown } = useScena({ state, events, onFail, onSlow });
  useShownSounds(shown);
  // I nomi si rimettono a posto quando cambia quello che c'è scritto attorno: non a ogni offerta, se no ballano.
  const { phase, players } = shown.state, join = corner === null;
  useLayoutEffect(() => stage?.measure(), [stage, phase, players, join]);

  /** Con una carta in primo piano i nomi al tavolo si tolgono di mezzo. */
  const kind = shown.moment?.kind;
  const covered = kind === "uscita" || kind === "premio" || kind === "mostrate" || (phase === "premi" && cardsLeft(shown.state).length === 2);
  return (
    <div className="absolute inset-0 overflow-hidden bg-night-950 text-white [container-type:size]">
      <div role="img" aria-label={`La fiera in 3D: ${players.length} giocatori al tavolo, piatto ${formatCents(shown.state.potCents)}`} className={`absolute inset-0 ${stage ? "" : "invisible"}`}>
        <div ref={box} className="absolute inset-0" />
      </div>
      <div className="absolute inset-0 text-[clamp(9px,min(2.15cqh,1.25cqw),44px)]">
        <div ref={overlay} aria-hidden className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${covered || !stage ? "opacity-0" : ""}`}>
          {players.map((p) => <NameTag key={p.id} s={shown.state} player={p} />)}
        </div>
        <TopBar s={shown.state} title={title} controls={<>{controls}<SoundButton where="tv" label hushed={hushedBy(shown)} className={`${chip} text-white`} /></>} />
        {stage && <Caption shown={shown} />}
        {corner && <div data-taken className="absolute bottom-[1.2em] right-[21cqw] w-[9.5em]">{corner}</div>}
      </div>
      {!stage && <Preparing />}
    </div>
  );
}
