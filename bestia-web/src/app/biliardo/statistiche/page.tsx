"use client";

import { useEffect, useMemo, useState } from "react";
import { careerOf, type BiliardoCareer, type Versus } from "@/biliardo/stats";
import { getStore, type FinishedGame } from "@/biliardo/store";
import { GameSwitch } from "@/components/GameSwitch";
import { Loading } from "@/components/Loading";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { BackLink } from "@/components/nav";
import { Heading, Stat, pct } from "@/components/statsUi";
import { useKept } from "@/lib/kept";
import { tableNameOf, useAccount } from "@/lib/useAccount";

/** Le mie statistiche del biliardo. Quelle di Bestia e Mercante stanno a parte. */
export default function BiliardoStatsPage() {
  const { account } = useAccount();
  const registered = !!account?.username;
  const [games, setGames] = useKept<FinishedGame[] | null>("statistiche:biliardo", null);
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

  const career = useMemo(() => (games ? careerOf(games, tableNameOf(account)) : null), [games, account]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback="/account" />
      <h1 className="mb-4 text-3xl font-black">Statistiche</h1>
      <GameSwitch current="biliardo" page="statistiche" className="mb-6" />

      {account === undefined ? (
        <Loading />
      ) : account === null ? (
        <p className="text-white/60">Le statistiche funzionano solo con il backend online.</p>
      ) : !registered ? (
        <AccountRequired next="/biliardo/statistiche" text="Le statistiche si calcolano dalle partite del tuo account, lo stesso degli altri giochi." />
      ) : error && !career ? (
        <p className="text-sm text-red-300">{error}</p>
      ) : !career ? (
        <Loading label="Rigioco le tue partite…" />
      ) : career.matches === 0 ? (
        <p className="mt-10 text-center text-white/45">
          Ancora nessuna partita finita di biliardo.
          <br />
          Quelle contro il computer non contano.
        </p>
      ) : (
        <Career career={career} />
      )}
    </main>
  );
}

function Career({ career: c }: { career: BiliardoCareer }) {
  return (
    <>
      <section className="flex items-center justify-between rounded-3xl bg-gradient-to-br from-felt-600 to-felt-700 p-5 shadow-lg">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Vittorie</p>
          <p className="tabular text-5xl font-black text-gold-400">{c.won}</p>
          <p className="text-sm text-white/75">su {c.matches} {c.matches === 1 ? "incontro" : "incontri"}</p>
        </div>
        <p className="tabular text-4xl font-black">{pct(c.won, c.matches)}</p>
      </section>
      {Math.abs(c.streak) > 1 && <p className="mt-3 text-center text-sm font-semibold text-white/75">{c.streak > 0 ? `${c.streak} vittorie di fila 🔥` : `${-c.streak} sconfitte di fila 🥶`}</p>}

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Stat label="In buca" value={String(c.potted)} />
        <Stat label="A tiro" value={pct(c.potted, c.shots)} />
        <Stat label="Di fila" value={String(c.best)} className="text-gold-400" />
      </div>

      <Heading>Al tavolo</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        <Line icon="🎱" label="Chiuse con la nera" value={String(c.blacksWon)} />
        <Line icon="💀" label="Buttate con la nera" value={String(c.blacksLost)} />
        <Line icon="🧽" label="Falli" value={String(c.fouls)} note={`${(c.fouls / c.matches).toLocaleString("it-IT", { maximumFractionDigits: 1 })} a incontro`} />
        <Line icon="🏁" label="Partite vinte e perse" value={`${c.framesWon}–${c.framesLost}`} />
        <Line icon="📈" label="Vittorie di fila, il record" value={String(c.longestStreak)} />
      </ul>

      <People title="Testa a testa" before="contro" list={c.rivals} />
      <People title="In coppia" before="con" list={c.mates} />
    </>
  );
}

function People({ title, before, list }: { title: string; before: string; list: Versus[] }) {
  if (list.length === 0) return null;
  return (
    <>
      <Heading>{title}</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {list.map((v) => (
          <li key={v.key} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{before} {v.name}</span>
              <span className="block text-xs text-white/45">{v.won + v.lost} {v.won + v.lost === 1 ? "incontro" : "incontri"}</span>
            </span>
            <span aria-label={`${v.won} vinti, ${v.lost} persi`} className={`tabular font-black ${v.won > v.lost ? "text-gain" : v.won < v.lost ? "text-loss" : "text-white/60"}`}>{v.won}–{v.lost}</span>
          </li>
        ))}
      </ul>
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
