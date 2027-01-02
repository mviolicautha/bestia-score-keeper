"use client";

import { useEffect, useMemo, useState } from "react";
import { formatCents } from "@/engine/money";
import { loadMine, loadPlaying } from "@/lib/bestiaGames";
import { getHistory } from "@/lib/history";
import { getOnline } from "@/lib/online";
import { getRepository } from "@/lib/repository";
import { onWake } from "@/lib/resilience";
import { inWrappedSeason } from "@/lib/wrapped";
import type { GameId } from "./giochi";

/** Una partita nella home, di qualunque gioco. */
export interface Row {
  key: string;
  game: GameId;
  title: string;
  href: string;
  date: string;
  /** Il nome della compagnia, o l'id se il gioco dice solo quello. */
  group?: string | null;
  groupId?: string | null;
  note?: string;
}
export interface LiveRow extends Row { action: "Riprendi" | "Rientra" | "Guarda" }
export interface DoneRow extends Row { /** Il mio saldo, se ho giocato. */ cents?: number | null }
export interface HomeGames {
  live: LiveRow[];
  done: DoneRow[];
  /** Le compagnie con cui ho giocato nella stagione del film di Natale. */
  seasonGroups: string[];
}

const RANK = { Riprendi: 0, Rientra: 0, Guarda: 1 };
const newest = (a: Row, b: Row) => b.date.localeCompare(a.date);

type Part = Partial<HomeGames>;
/** Ogni gioco per conto suo: se uno non risponde, gli altri si vedono lo stesso. */
const PARTS: ((registered: boolean) => Promise<Part>)[] = [
  async () => ({
    live: (await loadMine((g) => g.status !== "ended")).map((g) => ({
      key: g.id, game: "bestia", title: g.title, href: `/partita/${g.id}`, date: g.updatedAt, groupId: g.groupId, action: "Riprendi",
      note: g.state ? `piatto ${formatCents(g.state.potCents)}` : undefined,
    })),
  }),
  async () => ({
    live: (await loadPlaying()).map((g) => {
      const me = g.state?.players.find((p) => p.id === g.playerId);
      return { key: g.id, game: "bestia", title: g.title, href: `/gioca/${g.id}`, date: g.updatedAt, group: g.groupName, action: "Rientra", note: me && `tu ${formatCents(me.balanceCents, { signed: true })}` };
    }),
  }),
  async (registered) => ({
    live: ((registered && (await getOnline()?.gamesToWatch())) || []).map((g) => ({ key: g.id, game: "bestia", title: g.title, href: `/guarda/${g.code}`, date: "", group: g.groupName, action: "Guarda" })),
  }),
  async (registered) => {
    const history = registered ? await getHistory()?.myHistory() : null;
    if (history)
      return {
        done: history.map((h) => ({ key: h.gameId, game: "bestia", title: h.title, href: h.isMaster ? `/partita/${h.gameId}` : `/gioca/${h.gameId}`, date: h.endedAt, group: h.groupName, cents: h.myBalanceCents })),
        seasonGroups: history.flatMap((h) => (h.groupId && inWrappedSeason(h.endedAt) ? [h.groupId] : [])),
      };
    const mine = await getRepository().listGames();
    return { done: mine.filter((g) => g.status === "ended").map((g) => ({ key: g.id, game: "bestia", title: g.title, href: `/partita/${g.id}`, date: g.updatedAt })) };
  },
  async () => {
    const list = await (await (await import("@/mercante/store")).getStore()).list();
    return split(list.map((g) => ({ key: g.id, game: "mercante", title: g.title, href: g.mine ? `/mercante/${g.id}` : `/mercante/g/${g.code}`, date: g.updatedAt, groupId: g.groupId, ended: g.ended, action: g.mine ? "Riprendi" : g.playing === false ? "Guarda" : "Rientra" })));
  },
  async () => {
    const list = await (await (await import("@/biliardo/store")).getStore()).list();
    return split(list.map((g) => ({ key: g.id, game: "biliardo", title: g.title, href: `/biliardo/g/${g.code}`, date: g.updatedAt, groupId: g.groupId, ended: g.ended, action: g.playing === false && !g.mine ? "Guarda" : "Rientra" })));
  },
  async () => {
    const room = (await import("@/sparatutto/rete/useStanza")).lastRoom();
    return { live: room ? [{ key: room.code, game: "sparatutto", title: "Sfida in piazza", href: `/sparatutto/s/${room.code}`, date: new Date(room.at).toISOString(), action: "Rientra", note: `stanza ${room.code}` }] : [] };
  },
];

function split(rows: (LiveRow & { ended: boolean })[]): Part {
  return { live: rows.filter((r) => !r.ended), done: rows.filter((r) => r.ended) };
}

const merge = (parts: Parts): HomeGames => {
  const all = parts.flatMap((p) => p ?? []);
  return {
    live: all.flatMap((p) => p.live ?? []).sort((a, b) => RANK[a.action] - RANK[b.action] || newest(a, b)),
    done: all.flatMap((p) => p.done ?? []).sort(newest),
    seasonGroups: [...new Set(all.flatMap((p) => p.seasonGroups ?? []))],
  };
};

/** Una risposta per ogni voce di PARTS; undefined: non ancora arrivata. */
type Parts = readonly (Part | undefined)[];
/** Quelle dell'ultima volta: tornando sulla home la pagina non salta mentre si rileggono. */
let last: Parts = [];
/** Solo per i test. */
export const forgetHome = () => void (last = []);

/**
 * Le partite di tutti i giochi, in corso e finite. Arrivano man mano che i giochi rispondono: uno lento non fa aspettare
 * gli altri, e di uno che non risponde restano quelle di prima. `registered` undefined: non si sa ancora.
 */
export function useHomeGames(registered: boolean | undefined): HomeGames {
  const [parts, setParts] = useState(last);
  useEffect(() => {
    if (registered === undefined) return;
    let alive = true;
    const read = () =>
      PARTS.forEach((part, i) =>
        part(registered).then(
          (found) => {
            if (!alive) return;
            last = PARTS.map((_, k) => (k === i ? found : last[k]));
            setParts(last);
          },
          () => {
            /* senza rete restano quelle di prima */
          },
        ),
      );
    read();
    const stop = onWake(read);
    return () => {
      alive = false;
      stop();
    };
  }, [registered]);
  return useMemo(() => merge(parts), [parts]);
}
