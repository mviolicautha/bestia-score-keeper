"use client";

import { useEffect, useMemo, useState } from "react";
import { careerOf, NICKNAMES, type CareerGame } from "@/lib/stats";
import { getStats } from "@/lib/statsData";
import { useKept } from "@/lib/kept";
import { useAccount } from "@/lib/useAccount";
import { Loading } from "@/components/Loading";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { GameSwitch } from "@/components/GameSwitch";
import { BackLink } from "@/components/nav";
import { Heading, Record, Rivals, Stat, day, fmt, pct, streakText, tone } from "@/components/statsUi";

/** Statistiche della Bestia per l'account, rivalità con gli amici e soprannomi raccolti. */
export default function StatsPage() {
  const stats = getStats();
  const { account } = useAccount();
  const registered = !!account?.username;
  const [games, setGames] = useKept<CareerGame[] | null>("statistiche:bestia", null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!stats || !registered) return;
    let alive = true;
    stats.myGames().then(
      (g) => alive && setGames(g),
      (e) => alive && setError(messageOf(e)),
    );
    return () => {
      alive = false;
    };
  }, [stats, registered, setGames]);

  const career = useMemo(() => (games ? careerOf(games, fmt) : null), [games]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback="/account" />
      <h1 className="mb-4 text-3xl font-black">Statistiche</h1>
      <GameSwitch current="bestia" page="statistiche" className="mb-6" />

      {!stats ? (
        <p className="text-white/60">Le statistiche funzionano solo con il backend online.</p>
      ) : account === undefined ? (
        <Loading />
      ) : !registered ? (
        <AccountRequired next="/statistiche" text="Le statistiche si calcolano dalle partite del tuo account." />
      ) : error && !career ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : !career ? (
        <Loading label="Rigioco le tue partite…" />
      ) : career.games === 0 ? (
        <p className="mt-10 text-center text-white/45">
          Ancora nessuna partita terminata.
          <br />
          Gioca una serata e qui compaiono numeri, rivali e soprannomi.
        </p>
      ) : (
        <Career career={career} />
      )}
    </main>
  );
}

function Career({ career: c }: { career: ReturnType<typeof careerOf> }) {
  const streak = streakText(c.streak);

  return (
    <>
      {c.lastNickname && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-felt-600 to-felt-700 p-5 shadow-lg">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Il tuo soprannome</p>
          <div className="mt-2 flex items-center gap-4">
            <span className="text-5xl leading-none" aria-hidden>
              {c.lastNickname.emoji}
            </span>
            <div className="min-w-0">
              <p className="text-2xl font-black text-gold-400">{c.lastNickname.title}</p>
              <p className="text-sm text-white/75">{c.lastNickname.reason}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-white/50">Dall&apos;ultima serata ({day(c.lastNickname.endedAt)}): resta tuo fino alla prossima.</p>
        </section>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="Serate" value={String(c.games)} />
        <Stat label="In attivo" value={pct(c.gamesWon, c.games)} />
        <Stat label="Saldo" value={fmt(c.totalCents, true)} className={tone(c.totalCents)} />
        <Stat label="Mani vinte" value={pct(c.handsWon, c.handsPresent)} />
        <Stat label="Bestie" value={String(c.bestie)} />
        <Stat label="A serata" value={fmt(Math.round(c.totalCents / c.games), true)} className={tone(c.totalCents)} />
      </div>
      {streak && <p className="mt-3 text-center text-sm font-semibold text-white/75">{streak}</p>}

      <Heading>Record</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {c.best && c.best.cents > 0 && <Record icon="🏆" label="Serata migliore" night={c.best} signed />}
        {c.worst && c.worst.cents < 0 && <Record icon="💸" label="Serata peggiore" night={c.worst} signed />}
        {c.richestPot && <Record icon="💰" label="Piatto più ricco vinto" night={c.richestPot} />}
        <li className="flex items-center gap-3 px-4 py-3">
          <span aria-hidden>📈</span>
          <span className="flex-1 font-semibold">Serate in attivo di fila</span>
          <span className="tabular font-black">{c.longestWinStreak}</span>
        </li>
        <li className="flex items-center gap-3 px-4 py-3">
          <span aria-hidden>🃏</span>
          <span className="flex-1 font-semibold">Mani vinte</span>
          <span className="tabular font-black">
            {c.handsWon} <span className="font-normal text-white/45">su {c.handsPresent}</span>
          </span>
        </li>
      </ul>

      <Rivals rivals={c.rivals} />

      {c.nicknameCounts.length > 0 && (
        <>
          <Heading>Soprannomi raccolti</Heading>
          <ul className="flex flex-wrap gap-2">
            {c.nicknameCounts.map((n) => (
              <li key={n.id} className="flex items-center gap-1.5 rounded-full bg-night-800 py-1.5 pl-2.5 pr-3 text-sm ring-1 ring-white/5" title={NICKNAMES[n.id].hint}>
                <span aria-hidden>{NICKNAMES[n.id].emoji}</span>
                <span className="font-semibold">{NICKNAMES[n.id].title}</span>
                {n.count > 1 && <span className="tabular text-white/45">×{n.count}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
