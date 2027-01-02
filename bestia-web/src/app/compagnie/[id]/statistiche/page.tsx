"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { GroupStatsSwitch } from "@/components/GameSwitch";
import { BackLink } from "@/components/nav";
import { formatCents } from "@/engine";
import { getGroups, type GroupDetail } from "@/lib/groups";
import { groupStatsOf, type GroupNight, type GroupPerson, type GroupRecord, type GroupStats, type Roast } from "@/lib/groupStats";
import { getStats } from "@/lib/statsData";
import { inStuff } from "@/lib/tvFacts";
import { useKept } from "@/lib/kept";
import { useAccount } from "@/lib/useAccount";
import { Loading } from "@/components/Loading";
import { AccountRequired, MemberFace, messageOf } from "@/components/groupUi";

const fmt = (cents: number, signed = false) => formatCents(cents, { signed });
const tone = (cents: number) => (cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-white/60");
const TONES: Record<GroupRecord["tone"], string> = { gain: "text-gain", loss: "text-loss", gold: "text-gold-400", plain: "text-white" };
const day = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

/** Statistiche della compagnia: premi per prendersi in giro, classifica di sempre, chi mantiene chi e record. */
export default function GroupStatsPage() {
  const { id } = useParams<{ id: string }>();
  const { account } = useAccount();
  const registered = !!account?.username;
  const [data, setData] = useKept<{ group: GroupDetail; nights: GroupNight[] } | null>(`statistiche:${id}:bestia`, null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const groups = getGroups();
    const stats = getStats();
    if (!groups || !stats) return setError("Le statistiche funzionano solo con il backend online.");
    try {
      const [group, games] = await Promise.all([groups.get(id), groups.listGames(id)]);
      if (!group) return setError("Questa compagnia non esiste o non ne fai parte.");
      const nights = await stats.groupNights(games.filter((g) => g.status === "ended"));
      setData({ group, nights });
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [id, setData]);

  useEffect(() => {
    if (registered) void Promise.resolve().then(load);
  }, [registered, load]);

  const stats = useMemo(() => (data ? groupStatsOf(data.nights, data.group.members, fmt) : null), [data]);

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback={`/compagnie/${id}`} />
      <h1 className="text-3xl font-black">Statistiche</h1>
      {data && <p className="mt-1 text-sm text-white/50">{data.group.name}</p>}
      <GroupStatsSwitch groupId={id} current="bestia" />

      <div className="mt-6">
        {account !== undefined && !registered ? (
          <AccountRequired next={`/compagnie/${id}/statistiche`} text="Le statistiche della compagnia si vedono con un account." />
        ) : error && !data ? (
          <p className="text-sm text-red-300">{error}</p>
        ) : !data || !stats ? (
          <Loading label="Rigioco le serate della compagnia…" />
        ) : stats.nights === 0 ? (
          <p className="mt-10 text-center text-white/45">
            Ancora nessuna serata terminata.
            <br />
            Giocate una partita e qui si comincia a ridere.
          </p>
        ) : (
          <Board stats={stats} group={data.group} />
        )}
      </div>
    </main>
  );
}

function Board({ stats: s, group }: { stats: GroupStats; group: GroupDetail }) {
  const member = (p: { key: string }) => (p.key.startsWith("m:") ? group.members.find((m) => m.id === p.key.slice(2)) ?? null : null);
  const roastOf = new Map(s.roasts.map((r) => [r.key, r]));

  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Serate" value={String(s.nights)} />
        <Stat label="Mani" value={String(s.hands)} />
        <Stat label="Passati di mano" value={fmt(s.movedCents)} className="text-gold-400" />
      </div>
      {s.movedCents > 0 && <p className="mt-2 text-center text-xs text-white/45">Cioè circa {inStuff(s.movedCents)} spostati da una tasca all&apos;altra.</p>}

      {s.roasts.length > 0 && (
        <>
          <Heading>Il tribunale della compagnia</Heading>
          <ul className="grid gap-2.5">
            {s.roasts.map((r) => (
              <RoastCard key={r.id} roast={r} face={<MemberFace name={r.name} character={member(r)?.character ?? null} />} />
            ))}
          </ul>
        </>
      )}

      <Heading>Classifica di sempre</Heading>
      <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {s.people.map((p, i) => (
          <PersonRow
            key={p.key}
            rank={i + 1}
            person={p}
            roast={roastOf.get(p.key)}
            note={s.pagella[p.key]}
            href={member(p) ? `/compagnie/${group.id}/vetrina/${member(p)!.id}` : null}
            face={<MemberFace name={p.name} character={member(p)?.character ?? null} />}
          />
        ))}
      </ol>
      <p className="mt-2 text-xs text-white/40">
        Le mani contano da quando uno è seduto al tavolo: giocate se ha preso qualcosa o è andato in bestia, lasciate tutte le altre. Le vinte sono sul totale delle giocate. Le mani passate da tutti non contano.
      </p>

      {s.sponsors.length > 0 && (
        <>
          <Heading>Chi mantiene chi</Heading>
          <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
            {s.sponsors.map((x) => (
              <li key={`${x.fromKey}|${x.toKey}`} className="flex items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {x.fromName} <span className="font-normal text-white/45">ha mantenuto</span> {x.toName}
                  </span>
                  <span className="block text-xs text-white/45">
                    in {x.together} {x.together === 1 ? "serata" : "serate"} insieme · {inStuff(x.cents)}
                  </span>
                </span>
                <span className="tabular font-black text-gold-400">{fmt(x.cents)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-white/40">
            In ogni serata chi perde paga chi vince, in proporzione a quanto ha vinto ognuno: qui c&apos;è quanto si sono passati, al netto.
          </p>
        </>
      )}

      {s.records.length > 0 && (
        <>
          <Heading>Record</Heading>
          <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
            {s.records.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <span aria-hidden>{r.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.label}</span>
                  <span className="block truncate text-xs text-white/45">
                    {r.id === "longest" ? day(r.night!.endedAt) : r.night ? `${r.name} · ${r.night.title} · ${day(r.night.endedAt)}` : r.name}
                  </span>
                </span>
                <span className={`tabular shrink-0 font-black ${TONES[r.tone]}`}>{r.value}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function RoastCard({ roast: r, face }: { roast: Roast; face: React.ReactNode }) {
  return (
    <li className="rounded-3xl bg-night-800 p-4 ring-1 ring-white/10">
      <div className="flex items-center gap-3">
        <span className="text-4xl leading-none" aria-hidden>
          {r.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-gold-400">{r.title}</p>
          <p className="truncate text-xl font-black">{r.name}</p>
        </div>
        {face}
      </div>
      <p className="mt-2 text-sm text-white/70">{r.line}</p>
    </li>
  );
}

function PersonRow({
  rank,
  person: p,
  roast,
  note,
  href,
  face,
}: {
  rank: number;
  person: GroupPerson;
  roast: Roast | undefined;
  note: string | undefined;
  href: string | null;
  face: React.ReactNode;
}) {
  const body = (
    <>
      <span className="tabular w-5 shrink-0 text-center text-sm font-bold text-white/40">{rank}</span>
      {face}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{p.name}</span>
          {roast && (
            <span className="shrink-0" title={roast.title} aria-label={roast.title}>
              {roast.emoji}
            </span>
          )}
        </span>
        <span className="block text-xs text-white/45">
          {p.nights} {p.nights === 1 ? "serata" : "serate"} · {p.bestie} {p.bestie === 1 ? "bestia" : "bestie"}
        </span>
        {p.handsPresent > 0 && (
          <span className="tabular mt-0.5 block text-xs text-white/65">
            <HandsLine label="Giocate" n={p.handsPlayed} of={p.handsPresent} />
            <HandsLine label="Lasciate" n={p.handsPresent - p.handsPlayed} of={p.handsPresent} />
            <HandsLine label="Vinte" n={p.handsWon} of={p.handsPlayed} />
          </span>
        )}
        {note && <span className="mt-0.5 block text-xs italic text-white/55">{note}</span>}
      </span>
      <span className={`tabular shrink-0 font-black ${tone(p.totalCents)}`}>{fmt(p.totalCents, true)}</span>
      {href && <ChevronRight size={16} className="shrink-0 text-white/25" />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex items-center gap-3 px-3 py-3 hover:bg-white/5" aria-label={`${p.name}: vetrina degli obiettivi`}>
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-3 py-3">{body}</div>
      )}
    </li>
  );
}

/** "Giocate 40 su 100 · 40%" */
function HandsLine({ label, n, of }: { label: string; n: number; of: number }) {
  return (
    <span className="block">
      {label} {n} su {of} · <b className="text-white/90">{pct(n, of)}</b>
    </span>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-8 text-xs font-semibold uppercase tracking-widest text-white/40">{children}</h2>;
}

function Stat({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-2xl bg-night-800 px-2 py-3 ring-1 ring-white/5">
      <p className={`tabular truncate text-lg font-black ${className}`}>{value}</p>
      <p className="truncate text-[11px] uppercase tracking-wider text-white/45">{label}</p>
    </div>
  );
}
