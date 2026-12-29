"use client";

import type { GroupDetail } from "@/lib/groups";
import { MemberFace } from "@/components/groupUi";
import { Heading, Record, Stat, fmt, tone } from "@/components/statsUi";
import { GroupStatsShell } from "@/mercante/GroupStatsShell";
import { mercanteGroupStatsOf, type GroupAward, type MercanteGroupStats } from "@/mercante/groupStats";
import { getStore } from "@/mercante/store";

const load = async (group: GroupDetail) => mercanteGroupStatsOf(await (await getStore()).finished(group.id), group.members);

const AWARD_NOTE: { [K in GroupAward["id"]]: (a: GroupAward) => string } = {
  acchiappa: ({ person: p }) => `${p.firstPrizes} ${p.firstPrizes === 1 ? "primo premio" : "primi premi"}`,
  tonto: ({ person: p }) => `${p.fools} ${p.fools === 1 ? "volta" : "volte"} il premio del tonto`,
  manibucate: ({ person: p }) => `${fmt(Math.round(p.auctionCents / p.nights))} a serata alle aste`,
};

/** Statistiche di Mercante della compagnia. Quelle di Bestia sono nella pagina accanto e non c'entrano. */
export default function MercanteGroupStatsPage() {
  return (
    <GroupStatsShell current="mercante" load={load}>
      {(stats, group) =>
        stats.nights === 0 ? <p className="mt-10 text-center text-white/45">Ancora nessuna serata di Mercante terminata.</p> : <Board stats={stats} group={group} />
      }
    </GroupStatsShell>
  );
}

function Board({ stats: s, group }: { stats: MercanteGroupStats; group: GroupDetail }) {
  const face = (p: { key: string; name: string }) => <MemberFace name={p.name} character={group.members.find((m) => `m:${m.id}` === p.key)?.character ?? null} />;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Serate" value={String(s.nights)} />
        <Stat label="Lotti venduti" value={String(s.lots)} />
        <Stat label="Nei piatti" value={fmt(s.potCents)} className="text-gold-400" />
      </div>

      {s.awards.length > 0 && (
        <>
          <Heading>Premi della compagnia</Heading>
          <ul className="grid gap-2">
            {s.awards.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-2xl bg-night-800 p-3 pl-4 ring-1 ring-white/5">
                <span className="text-3xl leading-none" aria-hidden>
                  {a.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-gold-400">{a.title}</span>
                  <span className="block truncate text-lg font-black">{a.person.name}</span>
                  <span className="block truncate text-xs text-white/50">{AWARD_NOTE[a.id](a)}</span>
                </span>
                {face(a.person)}
              </li>
            ))}
          </ul>
        </>
      )}

      <Heading>Classifica del Mercante</Heading>
      <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {s.people.map((p, i) => (
          <li key={p.key} className="flex items-center gap-3 px-3 py-3">
            <span className="tabular w-5 shrink-0 text-center text-sm font-bold text-white/40">{i + 1}</span>
            {face(p)}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block text-xs text-white/45">
                {p.nights} {p.nights === 1 ? "serata" : "serate"}, {p.nightsUp} in attivo
              </span>
            </span>
            <span className={`tabular shrink-0 font-black ${tone(p.totalCents)}`}>{fmt(p.totalCents, true)}</span>
          </li>
        ))}
      </ol>

      <Heading>Record</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {s.records.map((r) => (
          <Record key={r.label} icon={r.icon} label={r.name ? `${r.label}: ${r.name}` : r.label} night={r} signed={r.signed} />
        ))}
      </ul>
    </>
  );
}
