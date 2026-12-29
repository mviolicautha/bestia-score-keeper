import type { NightRef } from "@/lib/stats";
import { balanceOf, replay } from "./engine";
import type { FinishedGame } from "./store";

/** Le statistiche del Mercante in una compagnia. Quelle della Bestia sono in src/lib/groupStats.ts. */

export interface GroupPerson {
  /** "m:<membro>" o "n:<nome>" per chi non è della compagnia. */
  key: string;
  name: string;
  nights: number;
  nightsUp: number;
  totalCents: number;
  firstPrizes: number;
  fools: number;
  auctionCents: number;
}

export interface GroupAward {
  id: "acchiappa" | "tonto" | "manibucate";
  emoji: string;
  title: string;
  person: GroupPerson;
}

export interface GroupRecord extends NightRef {
  icon: string;
  label: string;
  name: string | null;
  signed: boolean;
}

export interface MercanteGroupStats {
  nights: number;
  /** Somma dei piatti. */
  potCents: number;
  lots: number;
  /** Dal saldo più alto al più basso. */
  people: GroupPerson[];
  awards: GroupAward[];
  records: GroupRecord[];
}

const norm = (name: string) => name.trim().toLowerCase();

export function mercanteGroupStatsOf(games: FinishedGame[], members: { id: string; name: string }[]): MercanteGroupStats {
  const people = new Map<string, GroupPerson>();
  const nameOf = new Map(members.map((m) => [m.id, m.name]));
  const records = new Map<string, GroupRecord>();
  /** Tiene il record più alto; a parità resta il primo stabilito. */
  const record = (label: string, icon: string, g: FinishedGame, cents: number, name: string | null, signed = false) => {
    const old = records.get(label);
    if (old && Math.abs(old.cents) >= Math.abs(cents)) return;
    records.set(label, { label, icon, name, signed, cents, gameId: g.game.id, title: g.game.title, endedAt: g.game.updatedAt });
  };
  const out: MercanteGroupStats = { nights: 0, potCents: 0, lots: 0, people: [], awards: [], records: [] };

  for (const g of [...games].sort((a, b) => Date.parse(a.game.updatedAt) - Date.parse(b.game.updatedAt))) {
    let s;
    try {
      s = replay(g.events);
    } catch {
      continue; // partita con eventi rovinati: la si salta
    }
    if (s.phase !== "fine") continue;
    out.nights++;
    out.potCents += s.potCents;
    out.lots += s.sales.length;
    record("Piatto più ricco", "💰", g, s.potCents, null);
    const personOf: Record<string, GroupPerson> = {};
    for (const p of s.players) {
      const member = g.members[p.id] ?? members.find((m) => norm(m.name) === norm(p.name) && !Object.values(g.members).includes(m.id))?.id;
      const key = member && nameOf.has(member) ? `m:${member}` : `n:${norm(p.name)}`;
      const x = people.get(key) ?? { key, name: (member && nameOf.get(member)) || p.name, nights: 0, nightsUp: 0, totalCents: 0, firstPrizes: 0, fools: 0, auctionCents: 0 };
      people.set(key, x);
      personOf[p.id] = x;
      const balance = balanceOf(s, p.id);
      x.nights++;
      x.totalCents += balance;
      if (balance > 0) {
        x.nightsUp++;
        record("Serata migliore", "🏆", g, balance, x.name, true);
      }
      if (balance < 0) record("Serata peggiore", "💸", g, balance, x.name, true);
    }
    for (const r of s.prizes) {
      if (!r.playerId) continue;
      if (r.prize === "primo") personOf[r.playerId].firstPrizes++;
      if (r.prize === "tonto") personOf[r.playerId].fools++;
    }
    for (const sale of s.sales) {
      personOf[sale.playerId].auctionCents += sale.cents;
      if (sale.cents > 0) record("Lotto più caro", "🔨", g, sale.cents, personOf[sale.playerId].name);
    }
  }

  out.people = [...people.values()].sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name, "it"));
  out.records = [...records.values()];
  // un premio va a uno solo: a pari merito non lo prende nessuno
  const award = (id: GroupAward["id"], emoji: string, title: string, value: (p: GroupPerson) => number) => {
    const [first, second] = [...out.people].sort((a, b) => value(b) - value(a));
    if (first && value(first) > 0 && (!second || value(second) < value(first))) out.awards.push({ id, emoji, title, person: first });
  };
  award("acchiappa", "🎯", "Acchiappaprimi", (p) => p.firstPrizes);
  award("tonto", "🤪", "Tonto della compagnia", (p) => p.fools);
  award("manibucate", "🛍️", "Mani bucate", (p) => p.auctionCents / p.nights);
  return out;
}

export interface OverallRow {
  key: string;
  name: string;
  /** null: a quel gioco non ha mai giocato. */
  bestiaCents: number | null;
  mercanteCents: number | null;
  totalCents: number;
}

type Total = { key: string; name: string; totalCents: number };

/** La classifica generale: i saldi dei due giochi, calcolati ognuno per conto suo, uno accanto all'altro e sommati. */
export function overallOf(bestia: Total[], mercante: Total[]): OverallRow[] {
  const rows = new Map<string, OverallRow>();
  const add = (list: Total[], field: "bestiaCents" | "mercanteCents") => {
    for (const p of list) {
      const row = rows.get(p.key) ?? { key: p.key, name: p.name, bestiaCents: null, mercanteCents: null, totalCents: 0 };
      rows.set(p.key, { ...row, [field]: p.totalCents, totalCents: row.totalCents + p.totalCents });
    }
  };
  add(bestia, "bestiaCents");
  add(mercante, "mercanteCents");
  return [...rows.values()].sort((a, b) => b.totalCents - a.totalCents || a.name.localeCompare(b.name, "it"));
}
