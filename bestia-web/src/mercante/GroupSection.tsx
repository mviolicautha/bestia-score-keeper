"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ChevronRight } from "lucide-react";
import { useKept } from "@/lib/kept";
import { getStore, type GameInfo } from "./store";

const NONE: GameInfo[] = [];

/** Le partite di Mercante nella pagina di una compagnia. Se non ce ne sono (o non si leggono) non mostra niente. */
export function MercanteGroupSection({ groupId }: { groupId: string }) {
  const [games, setGames] = useKept<GameInfo[]>(`compagnia:${groupId}:mercante`, NONE);
  useEffect(() => {
    let alive = true;
    getStore()
      .then((s) => s.groupGames(groupId))
      .then(
        (list) => alive && setGames(list),
        () => {
          /* senza rete il resto della compagnia si vede lo stesso */
        },
      );
    return () => {
      alive = false;
    };
  }, [groupId, setGames]);
  if (games.length === 0) return null;
  return (
    <section aria-label="Mercante in Fiera" className="mt-7">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">Mercante in Fiera</h2>
      <ul className="space-y-2">
        {games.map((g) => (
          <li key={g.id}>
            <Link href={g.mine ? `/mercante/${g.id}` : `/mercante/g/${g.code}`} className="flex items-center gap-3 rounded-2xl bg-night-800 p-3 pl-4 ring-1 ring-white/5 hover:bg-night-700">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{g.title}</span>
                <span className="block text-xs text-white/45">
                  {g.ended ? "Terminata" : "In corso"}
                  {" · "}
                  {new Date(g.updatedAt).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                  {g.mine && " · la conduci tu"}
                </span>
              </span>
              {!g.ended && <span className="size-2 shrink-0 rounded-full bg-gain" aria-label="in corso" />}
              <ChevronRight size={18} className="shrink-0 text-white/30" />
            </Link>
          </li>
        ))}
      </ul>
      {games.some((g) => g.ended) && (
        <Link href={`/compagnie/${groupId}/statistiche/mercante`} className="mt-2 flex items-center justify-between rounded-2xl bg-night-800 px-4 py-3 text-sm font-semibold ring-1 ring-white/5 hover:bg-night-700">
          <span>📊 Statistiche del Mercante</span>
          <ChevronRight size={18} className="text-white/30" />
        </Link>
      )}
    </section>
  );
}
