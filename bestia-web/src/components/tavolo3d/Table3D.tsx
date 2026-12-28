"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { activePlayers, formatCents, type PlayerId, type PlayerState } from "@/engine";
import { useDisplayName } from "@/lib/aliases";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { dealerBadgeOf } from "@/lib/avatar/special";
import { useCharacterStore } from "@/lib/avatar/store";
import { withSpecial } from "@/lib/avatar/special";
import type { Fan } from "@/lib/fans";
import { REACTIONS } from "@/lib/reactions";
import { loadAssets } from "./characters3d";
import { lookOf } from "./look";
import { createTable, type Shown, type TableStage } from "./tavolo";
import type { Table3DProps } from "./types";

const NOBODY: readonly Fan[] = [];

/** Il tavolo 3D della partita. Il movimento sta in tavolo.ts; qui i dati che gli arrivano e le etichette sopra le teste. */
export default function Table3D({ state, history, seatOf = null, zoom = 0, paused = false, fans = NOBODY, band = false, dancer = false, prize = false, onReady, onFail, onSlow }: Table3DProps) {
  const lookup = useCharacterLookup();
  // `lookup` legge anche i personaggi di questo dispositivo: così si aggiorna quando cambiano.
  useCharacterStore();
  const box = useRef<HTMLDivElement>(null), overlay = useRef<HTMLDivElement>(null);
  const [table, setTable] = useState<TableStage | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);

  const input = { state, history, seatOf, zoom, paused, band, dancer, prize, fans,
    lookOf: (p: PlayerState) => lookOf(lookup(p.name), p.joinOrder),
    // senza personaggio: vestiti a caso ma sempre gli stessi, da quando si è seduto
    lookOfFan: (f: Fan) => lookOf(withSpecial(f.name, f.character), Math.floor(Math.abs(f.since)) % 60),
  };
  const slow = useEffectEvent(() => onSlow?.());
  const fail = useEffectEvent(() => onFail());
  /** La scheda grafica può buttare via la scena (telefono in standby, memoria piena): si rifà da capo, ma non all'infinito. */
  const [round, setRound] = useState(0);
  const losses = useRef<number[]>([]);
  const lost = useEffectEvent(() => {
    const now = performance.now();
    losses.current = [...losses.current.filter((t) => now - t < 60_000), now];
    if (losses.current.length > 3) onFail();
    else setRound(round + 1);
  });
  const open = useEffectEvent((assets: Parameters<typeof createTable>[2]) =>
    createTable(box.current!, overlay.current!, assets, input, { show: setShown, slow: () => slow(), fail: () => fail(), lost: () => lost() }));
  const ready = useEffectEvent((t: TableStage | null) =>
    onReady?.(t && { react: (id, reaction) => { const r = REACTIONS.find((x) => x.id === reaction); if (r) t.gesture(id, r.gesture, r.emoji); } }));

  useEffect(() => {
    let alive = true, stage: TableStage | undefined, onStage = false;
    void (async () => {
      try {
        const assets = await loadAssets();
        await onScreen();
        if (!alive) return;
        stage = open(assets);
        await stage.ready;
        if (!alive) return;
        stage.start();
        setTable(stage);
        onStage = true;
        ready(stage);
      } catch (e) {
        console.error(e);
        if (alive) fail();
      }
    })();
    return () => {
      alive = false;
      stage?.dispose();
      setTable(null);
      if (onStage) ready(null);
    };
  }, [round]);

  useEffect(() => table?.sync(input));
  useLayoutEffect(() => table?.measure(), [table, shown]);

  const pot = formatCents(shown?.state.potCents ?? state.potCents);
  const dealer = shown?.state.players.find((p) => p.id === shown.dealerId);
  return (
    <div className="relative h-full w-full overflow-hidden bg-night-950 [container-type:size]">
      <div role="img" aria-label={`Tavolo 3D: piatto ${pot}${dealer ? `, fa le carte ${dealer.name}` : ""}`} className={`absolute inset-0 ${table ? "" : "invisible"}`}>
        <div ref={box} className="absolute inset-0" />
        <div ref={overlay} aria-hidden className="pointer-events-none absolute inset-0 text-[clamp(11px,2.7cqmin,34px)]">
          {shown && activePlayers(shown.state).map((p) => <Label key={p.id} player={p} dealer={p.id === shown.dealerId} net={shown.net[p.id]} hand={shown.hand} />)}
        </div>
      </div>
      {!table && <p className="grid h-full place-items-center text-white/60" role="status">Preparo il tavolo 3D…</p>}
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

/** Nome, saldo e simbolo del mazziere; dopo una mano, per qualche secondo, quanto ha vinto o pagato al posto del saldo. */
function Label({ player, dealer, net, hand }: { player: PlayerState; dealer: boolean; net: number | undefined; hand: number }) {
  const name = useDisplayName()(player.name), amount = player.balanceCents;
  return (
    <div
      data-player={player.id satisfies PlayerId}
      style={{ visibility: "hidden" }}
      className={`absolute left-0 top-0 max-w-[min(8.5em,22cqw)] rounded-[0.45em] bg-night-950/75 px-[0.45em] py-[0.15em] text-center leading-[1.2] ring-1 ${dealer ? "ring-gold-400" : "ring-white/10"}`}
    >
      <p className="flex items-center justify-center gap-[0.3em] font-bold text-white">
        {dealer && <span className="grid h-[1.25em] w-[1.25em] shrink-0 place-items-center rounded-full bg-gold-400 text-[0.8em] font-black text-black">{dealerBadgeOf(player.name)}</span>}
        <span className="truncate">{name}</span>
      </p>
      <p className="tabular grid justify-center font-black">
        <span className={`[grid-area:1/1] ${amount < 0 ? "text-loss" : amount > 0 ? "text-gain" : "text-white/60"}`}>{formatCents(amount, { signed: true })}</span>
        {!!net && (
          <span key={hand} className={`animate-seat-flash -mx-[0.4em] rounded-full px-[0.4em] [grid-area:1/1] ${net > 0 ? "bg-emerald-400 text-black" : "bg-red-500 text-white"}`}>
            {formatCents(net, { signed: true })}
          </span>
        )}
      </p>
    </div>
  );
}
