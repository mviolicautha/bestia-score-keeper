"use client";

import { useLayoutEffect, useState } from "react";
import { ArrowLeftRight, Minus, Plus } from "lucide-react";
import { ZOOM } from "@/components/tavolo3d/types";
import { formatCents } from "@/engine/money";
import { usePref } from "@/lib/prefs";
import { balanceOf } from "../engine";
import { hushedBy, SoundButton, useShownSounds } from "../Suoni";
import { countOf, rankingOf } from "../parts";
import { inHand } from "./mano";
import { NameTag } from "./Scritte";
import { BidBar, Pointed, SeatCaption, SeatTop } from "./ScrittePosto";
import type { Pointing } from "./tavolo";
import { useScena } from "./useScena";
import { Preparing, type Seat3DProps } from ".";

/** La fiera dal proprio posto, a tutto schermo sul telefono: le proprie carte in mano, e il dito che ingrandisce quello che indica. */
export default function Seat3D({ state, events, me, busy, sounds, onBid, onShow, onTrade, trades, onClose, onFail, onSlow }: Seat3DProps) {
  const [at, setAt] = useState<Pointing | null>(null);
  const [zoom, setZoom] = useState(START);
  const [hint, setHint] = usePref("mercante-dito", "da dire", ["da dire", "detto"] as const);
  const { box, overlay, stage, shown } = useScena({
    state, events, me, zoom, onFail, onSlow,
    onPoint: (p) => {
      setAt(p);
      if (p && !p.held) setHint("detto");
    },
  });
  useShownSounds(shown);
  const s = shown.state, still = !shown.moment, kind = shown.moment?.kind, bidding = state.phase === "asta", hand = inHand(s, me).length;
  // Le zone delle carte e i nomi si rimisurano quando cambia quello che c'è attorno.
  useLayoutEffect(() => stage?.measure(), [stage, s.phase, bidding, s.players, hint, still]);
  const covered = kind === "uscita" || kind === "premio" || kind === "mostrate" || (kind === "vendita" && shown.open && shown.moment?.kind === "vendita" && shown.moment.sale.playerId === me);
  const clear = () => stage?.release();
  return (
    <div className="absolute inset-0 touch-none select-none overflow-hidden bg-night-950 text-white [-webkit-touch-callout:none] [container-type:size]">
      <div role="img" aria-label={`La fiera dal tuo posto: ${s.players.length} giocatori al tavolo, piatto ${formatCents(s.potCents)}`} className={`absolute inset-0 ${stage ? "" : "invisible"}`}>
        <div ref={box} className="absolute inset-0" />
      </div>
      <div ref={overlay} aria-hidden className={`pointer-events-none absolute inset-0 text-[12px] transition-opacity [&>div]:max-w-[7.5rem] duration-300 ${covered || !stage ? "opacity-0" : ""}`}>
        {s.players.filter((p) => p.id !== me).map((p) => <NameTag key={p.id} s={s} player={p} />)}
      </div>
      <SeatTop s={s} onClose={onClose} sound={<SoundButton where={sounds} hushed={hushedBy(shown)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-night-950/75 ring-1 ring-white/15 active:scale-95" />} />
      <div data-frame="primo piano" aria-hidden className="pointer-events-none invisible absolute inset-x-[5%] bottom-[34%] top-[max(26%,11rem)] landscape:bottom-[8%] landscape:top-28" />
      {stage && !at && <SeatCaption shown={shown} me={me} />}
      {stage && !at && !covered && state.count > 0 && (
        <p key={`${state.lot}:${state.count}`} role="status" className="pointer-events-none absolute inset-x-0 top-[24%] mx-auto w-fit max-w-[80vw] animate-pop-in rounded-2xl bg-white/95 px-4 py-2 text-center text-lg font-black text-night-950 shadow-xl motion-reduce:animate-none landscape:top-24">
          {countOf(state)}
        </p>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] landscape:flex-row landscape:items-end">
        {s.phase !== "fine" || shown.moment ? (
          <div className="min-w-0 landscape:flex-1">
            {hint === "da dire" && stage && hand > 0 && !at && !shown.moment && (
              <p className="mx-auto mb-1 w-fit rounded-full bg-night-950/75 px-3 py-1 text-center text-xs font-semibold text-white/85">Scorri il dito sulle carte per vederle grandi, sullo sfondo per guardarti attorno</p>
            )}
            <div data-frame="mano" data-taken aria-hidden className="invisible h-[17cqh] landscape:h-[34cqh]" />
          </div>
        ) : (
          <ol aria-label="Com'è finita" data-taken className="mx-auto max-h-[30cqh] w-full max-w-xs overflow-y-auto rounded-2xl bg-night-950/85 px-4 py-2 ring-1 ring-white/15 pointer-events-auto touch-pan-y">
            {rankingOf(s).map((p) => {
              const b = balanceOf(s, p.id);
              return (
                <li key={p.id} className={`flex justify-between gap-3 py-0.5 ${p.id === me ? "font-black" : "font-semibold text-white/80"}`}>
                  <span className="truncate">{p.id === me ? "Tu" : p.name}</span>
                  <span className={`tabular font-black ${b < 0 ? "text-loss" : b > 0 ? "text-gain" : "text-white/60"}`}>{formatCents(b, { signed: true })}</span>
                </li>
              );
            })}
          </ol>
        )}
        {bidding && (
          <div data-taken className="pointer-events-auto landscape:w-[21rem]">
            <BidBar key={state.lot} s={state} me={me} busy={busy} onBid={onBid} />
          </div>
        )}
      </div>

      <div data-taken className={`absolute right-2 top-[42%] flex flex-col gap-2 transition-opacity landscape:top-[30%] ${covered ? "pointer-events-none opacity-0" : ""}`} role="group" aria-label="Zoom">
        <button onClick={() => setZoom(zoom + 1)} disabled={zoom >= ZOOM.max} aria-label="Avvicina la visuale" className={round}><Plus size={20} /></button>
        <button onClick={() => setZoom(zoom - 1)} disabled={zoom <= ZOOM.min} aria-label="Allarga la visuale" className={round}><Minus size={20} /></button>
      </div>
      {trades && !covered && (
        <button data-taken onClick={trades.onOpen} className="absolute left-2 top-[42%] flex min-h-11 items-center gap-1.5 rounded-full bg-gold-400 px-3 text-sm font-black text-night-950 shadow-xl active:scale-95 landscape:top-[30%]">
          <ArrowLeftRight size={17} /> {trades.waiting > 0 ? (trades.waiting === 1 ? "Una proposta per te" : `${trades.waiting} proposte per te`) : "Scambi"}
        </button>
      )}
      {at && (
        <Pointed
          s={state}
          at={at}
          busy={busy}
          onShow={(cards, on) => {
            clear();
            onShow(cards, on);
          }}
          onTrade={(start) => {
            clear();
            onTrade(start);
          }}
        />
      )}
      {!stage && <Preparing />}
    </div>
  );
}

/** Appena dietro le proprie spalle: si vedono il banco e le carte di tutti. */
const START = -1;
const round = "grid h-11 w-11 place-items-center rounded-full bg-night-950/75 ring-1 ring-white/15 transition active:scale-95 disabled:opacity-35";
