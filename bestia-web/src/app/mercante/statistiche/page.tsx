"use client";

import { useEffect, useMemo, useState } from "react";
import { useKept } from "@/lib/kept";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { Loading } from "@/components/Loading";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { GameSwitch } from "@/components/GameSwitch";
import { BackLink } from "@/components/nav";
import { Heading, Record, Rivals, Stat, fmt, pct, streakText, tone } from "@/components/statsUi";
import { CARDS } from "@/mercante/cards";
import { Card } from "@/mercante/Card";
import { PRIZES, PRIZE_LABEL } from "@/mercante/engine";
import { countCards, prizeMark } from "@/mercante/parts";
import { mercanteCareerOf, type MercanteCareer } from "@/mercante/stats";
import { getStore, type FinishedGame } from "@/mercante/store";

/** Le mie statistiche del Mercante in Fiera. Quelle della Bestia stanno a parte, in /statistiche. */
export default function MercanteStatsPage() {
  const { account } = useAccount();
  const registered = !!account?.username;
  const [games, setGames] = useKept<FinishedGame[] | null>("statistiche:mercante", null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!registered) return;
    let alive = true;
    getStore()
      .then((s) => s.finished())
      .then(
        (g) => alive && setGames(g),
        (e) => alive && setError(messageOf(e)),
      );
    return () => {
      alive = false;
    };
  }, [registered, setGames]);

  const career = useMemo(() => (games ? mercanteCareerOf(games, tableNameOf(account)) : null), [games, account]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback="/account" />
      <h1 className="mb-4 text-3xl font-black">Statistiche</h1>
      <GameSwitch current="mercante" page="statistiche" className="mb-6" />

      {account === undefined ? (
        <Loading />
      ) : account === null ? (
        <p className="text-white/60">Le statistiche funzionano solo con il backend online.</p>
      ) : !registered ? (
        <AccountRequired next="/mercante/statistiche" text="Le statistiche si calcolano dalle partite del tuo account, lo stesso della Bestia." />
      ) : error && !career ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : !career ? (
        <Loading label="Rigioco le tue partite…" />
      ) : career.games === 0 ? (
        <p className="mt-10 text-center text-white/45">
          Ancora nessuna partita finita di Mercante.
          <br />
          Contano quelle in cui apri le tue carte dal telefono.
        </p>
      ) : (
        <Career career={career} />
      )}
    </main>
  );
}

function Career({ career: c }: { career: MercanteCareer }) {
  const streak = streakText(c.streak);
  return (
    <>
      {c.luckyCard && (
        <section className="flex items-center gap-5 rounded-3xl bg-gradient-to-br from-felt-600 to-felt-700 p-4 shadow-lg">
          <Card card={c.luckyCard.card} className="w-24 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-white/60">La tua carta fortunata</p>
            <p className="text-2xl font-black text-gold-400">{CARDS[c.luckyCard.card - 1].name}</p>
            <p className="text-sm text-white/75">
              {fmt(c.luckyCard.cents)} vinti{c.luckyCard.times > 1 && ` in ${c.luckyCard.times} serate`}
            </p>
          </div>
        </section>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Serate" value={String(c.games)} />
        <Stat label="In attivo" value={pct(c.gamesWon, c.games)} />
        <Stat label="Saldo" value={fmt(c.totalCents, true)} className={tone(c.totalCents)} />
        <Stat label="Primi premi" value={String(c.prizes.primo)} />
        <Stat label="Carte a segno" value={pct(c.winningCards, c.cards)} />
        <Stat label="A serata" value={fmt(Math.round(c.totalCents / c.games), true)} className={tone(c.totalCents)} />
      </div>
      {streak && <p className="mt-3 text-center text-sm font-semibold text-white/75">{streak}</p>}

      <Heading>Premi presi</Heading>
      <ul className="grid grid-cols-5 gap-2 text-center">
        {PRIZES.map((p) => (
          <li key={p} aria-label={`${PRIZE_LABEL[p]}: ${c.prizes[p]}`} className="rounded-2xl bg-night-800 px-1 py-3 ring-1 ring-white/5">
            <p className={`tabular text-2xl font-black ${c.prizes[p] === 0 ? "text-white/30" : p === "primo" ? "text-gold-400" : ""}`}>{c.prizes[p]}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/45">{p === "tonto" ? "Tonto" : `${prizeMark(p)}°`}</p>
          </li>
        ))}
      </ul>

      <Heading>Record</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {c.best && c.best.cents > 0 && <Record icon="🏆" label="Serata migliore" night={c.best} signed />}
        {c.worst && c.worst.cents < 0 && <Record icon="💸" label="Serata peggiore" night={c.worst} signed />}
        {c.priciestLot && <Record icon="🔨" label={`Lotto più caro (${countCards(c.priciestLot.cards)})`} night={c.priciestLot} />}
        <Line icon="📈" label="Serate in attivo di fila" value={String(c.longestWinStreak)} />
      </ul>

      <Heading>Aste e scambi</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        <Line icon="🛒" label="Speso alle aste" value={fmt(c.auctionCents)} />
        <Line icon="🃏" label="Carte comprate" value={String(c.cardsBought)} note={c.lotsBought === 1 ? "in 1 lotto" : `in ${c.lotsBought} lotti`} />
        {c.cardsBought > 0 && <Line icon="🏷️" label="Quanto paghi una carta" value={fmt(Math.round(c.auctionCents / c.cardsBought))} />}
        <Line icon="🤝" label="Scambi conclusi" value={String(c.trades)} />
      </ul>

      <Rivals rivals={c.rivals} />
    </>
  );
}

function Line({ icon, label, value, note }: { icon: string; label: string; value: string; note?: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span aria-hidden>{icon}</span>
      <span className="flex-1 font-semibold">{label}</span>
      <span className="tabular font-black">
        {value} {note && <span className="font-normal text-white/45">{note}</span>}
      </span>
    </li>
  );
}
