"use client";

import { groupStatsOf, type BiliardoGroupStats, type GroupAward } from "@/biliardo/stats";
import { getStore } from "@/biliardo/store";
import { MemberFace } from "@/components/groupUi";
import { Heading, Stat, pct } from "@/components/statsUi";
import type { GroupDetail } from "@/lib/groups";
import { GroupStatsShell } from "@/mercante/GroupStatsShell";

const load = async (group: GroupDetail) => groupStatsOf(await (await getStore()).finished(group.id), group.members);

const AWARD_NOTE: { [K in GroupAward["id"]]: (a: GroupAward) => string } = {
  cecchino: ({ person: p }) => `in buca ${pct(p.potted, p.shots)} dei tiri`,
  serie: ({ person: p }) => `${p.best} bilie in un turno`,
  pasticcione: ({ person: p }) => `${(p.fouls / p.matches).toLocaleString("it-IT", { maximumFractionDigits: 1 })} falli a incontro`,
  nera: ({ person: p }) => `l'ha buttata ${p.blacksLost} ${p.blacksLost === 1 ? "volta" : "volte"}`,
};

/** Statistiche del biliardo della compagnia: solo vittorie, niente a che vedere con i conti degli altri giochi. */
export default function BiliardoGroupStatsPage() {
  return (
    <GroupStatsShell current="biliardo" load={load}>
      {(stats, group) => (stats.matches === 0 ? <p className="mt-10 text-center text-white/45">Ancora nessuna partita di biliardo terminata.</p> : <Board stats={stats} group={group} />)}
    </GroupStatsShell>
  );
}

function Board({ stats: s, group }: { stats: BiliardoGroupStats; group: GroupDetail }) {
  const face = (p: { key: string; name: string }) => <MemberFace name={p.name} character={group.members.find((m) => `m:${m.id}` === p.key)?.character ?? null} />;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Incontri" value={String(s.matches)} />
        <Stat label="Partite" value={String(s.frames)} />
        <Stat label="In buca" value={String(s.potted)} className="text-gold-400" />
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

      <Heading>Classifica del biliardo</Heading>
      <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {s.people.map((p, i) => (
          <li key={p.key} className="flex items-center gap-3 px-3 py-3">
            <span className="tabular w-5 shrink-0 text-center text-sm font-bold text-white/40">{i + 1}</span>
            {face(p)}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{p.name}</span>
              <span className="block text-xs text-white/45">
                {p.matches} {p.matches === 1 ? "incontro" : "incontri"} · {p.potted} in buca
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className="tabular block font-black text-gold-400">{p.won}</span>
              <span className="block text-[11px] text-white/45">{p.won === 1 ? "vinto" : "vinti"}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}
