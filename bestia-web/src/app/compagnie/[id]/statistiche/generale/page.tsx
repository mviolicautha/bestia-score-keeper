"use client";

import { getGroups, type GroupDetail } from "@/lib/groups";
import { groupStatsOf } from "@/lib/groupStats";
import { getStats } from "@/lib/statsData";
import { MemberFace } from "@/components/groupUi";
import { fmt, tone } from "@/components/statsUi";
import { GroupStatsShell } from "@/mercante/GroupStatsShell";
import { mercanteGroupStatsOf, overallOf } from "@/mercante/groupStats";
import { getStore } from "@/mercante/store";

/** I saldi dei due giochi, presi ognuno dalle sue statistiche: qui si mettono accanto e si sommano, nient'altro. */
async function load(group: GroupDetail) {
  const bestia = async () => {
    const games = (await getGroups()!.listGames(group.id)).filter((g) => g.status === "ended");
    return groupStatsOf(await getStats()!.groupNights(games), group.members, fmt).people;
  };
  const mercante = async () => mercanteGroupStatsOf(await (await getStore()).finished(group.id), group.members).people;
  return overallOf(...(await Promise.all([bestia(), mercante()])));
}

export default function OverallPage() {
  return (
    <GroupStatsShell current="generale" load={load}>
      {(rows, group) =>
        rows.length === 0 ? (
          <p className="mt-10 text-center text-white/45">Ancora nessuna serata terminata.</p>
        ) : (
          <>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">Classifica generale</h2>
            <ol className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
              {rows.map((r, i) => (
                <li key={r.key} className="flex items-center gap-3 px-3 py-3">
                  <span className="tabular w-5 shrink-0 text-center text-sm font-bold text-white/40">{i + 1}</span>
                  <MemberFace name={r.name} character={group.members.find((m) => `m:${m.id}` === r.key)?.character ?? null} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.name}</span>
                    <span className="tabular block text-xs text-white/50">
                      Bestia <Part cents={r.bestiaCents} />
                    </span>
                    <span className="tabular block text-xs text-white/50">
                      Mercante <Part cents={r.mercanteCents} />
                    </span>
                  </span>
                  <span className={`tabular shrink-0 text-lg font-black ${tone(r.totalCents)}`}>{fmt(r.totalCents, true)}</span>
                </li>
              ))}
            </ol>
            <p className="mt-2 text-xs text-white/40">Il totale è la somma dei saldi dei due giochi. Le statistiche di Bestia e Mercante restano separate.</p>
          </>
        )
      }
    </GroupStatsShell>
  );
}

function Part({ cents }: { cents: number | null }) {
  return cents === null ? <span>mai giocato</span> : <b className={tone(cents)}>{fmt(cents, true)}</b>;
}
