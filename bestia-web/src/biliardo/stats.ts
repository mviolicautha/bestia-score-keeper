import { other, replay, sideOf, type BiliardoState, type Tally } from "./engine";
import type { FinishedGame } from "./store";

/**
 * Le statistiche del biliardo, rigiocando le partite finite. Dati e calcoli sono solo suoi: quelle di Bestia e Mercante non
 * le leggono e non ne sono toccate. Non ci sono soldi: contano le vittorie.
 */
export interface Numbers extends Omit<Tally, "best"> {
  /** Incontri giocati e vinti, e singole partite vinte e perse. */
  matches: number;
  won: number;
  framesWon: number;
  framesLost: number;
  /** La serie più lunga di bilie. */
  best: number;
}
export interface Versus { key: string; name: string; won: number; lost: number }
export interface BiliardoCareer extends Numbers {
  /** Vittorie di fila in corso, o sconfitte se è negativo. */
  streak: number;
  longestStreak: number;
  rivals: Versus[];
  /** In quattro: con chi si è giocato in coppia. */
  mates: Versus[];
}
export interface GroupPerson extends Numbers {
  /** "m:<membro>", o "n:<nome>" per chi non è della compagnia. */
  key: string;
  name: string;
}
export interface GroupAward { id: "cecchino" | "serie" | "pasticcione" | "nera"; emoji: string; title: string; person: GroupPerson }
export interface BiliardoGroupStats {
  matches: number;
  frames: number;
  potted: number;
  /** Da chi vince di più. */
  people: GroupPerson[];
  awards: GroupAward[];
}

const zero = (): Numbers => ({ matches: 0, won: 0, framesWon: 0, framesLost: 0, shots: 0, potted: 0, fouls: 0, best: 0, blacksWon: 0, blacksLost: 0 });
const norm = (name: string) => name.trim().toLowerCase();

/** Le partite finite che si leggono, dalla più vecchia. */
function* finishedOf(games: FinishedGame[]): Generator<{ g: FinishedGame; s: BiliardoState }> {
  for (const g of [...games].sort((a, b) => Date.parse(a.game.updatedAt) - Date.parse(b.game.updatedAt))) {
    try {
      const s = replay(g.events);
      if (s.phase === "fine") yield { g, s };
    } catch {
      /* partita con eventi rovinati: la si salta */
    }
  }
}

/** Aggiunge a `n` com'è andata quella partita a un giocatore. */
function count(n: Numbers, s: BiliardoState, id: string) {
  const side = sideOf(s, id)!, t = s.tally[id];
  n.matches++;
  if (s.winner === side) n.won++;
  n.framesWon += s.score[side];
  n.framesLost += s.score[other(side)];
  n.best = Math.max(n.best, t.best);
  for (const k of ["shots", "potted", "fouls", "blacksWon", "blacksLost"] as const) n[k] += t[k];
}

/** `myName`: il mio nome al tavolo, per le partite in cui nessuno ha preso quel posto dal telefono. */
export function careerOf(games: FinishedGame[], myName: string | null): BiliardoCareer {
  const c: BiliardoCareer = { ...zero(), streak: 0, longestStreak: 0, rivals: [], mates: [] };
  const against = new Map<string, Versus>(), beside = new Map<string, Versus>();
  for (const { g, s } of finishedOf(games)) {
    const byName = myName ? s.players.find((p) => norm(p.name) === norm(myName) && !g.profiles[p.id] && !g.members[p.id])?.id : undefined;
    const me = g.mySeat ?? byName, side = me ? sideOf(s, me) : null;
    if (!me || side === null) continue;
    count(c, s, me);
    const won = s.winner === side;
    c.streak = won ? Math.max(0, c.streak) + 1 : Math.min(0, c.streak) - 1;
    c.longestStreak = Math.max(c.longestStreak, c.streak);
    for (const p of s.players) {
      if (p.id === me) continue;
      const list = s.teams[side].includes(p.id) ? beside : against;
      const key = g.profiles[p.id] ? `p:${g.profiles[p.id]}` : g.members[p.id] ? `m:${g.members[p.id]}` : `n:${norm(p.name)}`, v = list.get(key) ?? { key, name: p.name, won: 0, lost: 0 };
      v[won ? "won" : "lost"]++;
      v.name = p.name;
      list.set(key, v);
    }
  }
  const sorted = (m: Map<string, Versus>) => [...joined(m).values()].sort((a, b) => b.won + b.lost - a.won - a.lost || b.won - a.won || a.name.localeCompare(b.name, "it"));
  return { ...c, rivals: sorted(against), mates: sorted(beside) };
}

/** Chi in qualche partita era solo un nome si unisce alla persona con lo stesso nome, se è una sola. */
function joined(list: Map<string, Versus>) {
  for (const v of [...list.values()]) {
    if (!v.key.startsWith("n:")) continue;
    const same = [...list.values()].filter((o) => !o.key.startsWith("n:") && norm(o.name) === v.key.slice(2));
    if (same.length !== 1) continue;
    same[0].won += v.won;
    same[0].lost += v.lost;
    list.delete(v.key);
  }
  return list;
}

export function groupStatsOf(games: FinishedGame[], members: { id: string; name: string }[]): BiliardoGroupStats {
  const people = new Map<string, GroupPerson>(), out: BiliardoGroupStats = { matches: 0, frames: 0, potted: 0, people: [], awards: [] };
  for (const { g, s } of finishedOf(games)) {
    out.matches++;
    out.frames += s.score[0] + s.score[1];
    for (const p of s.players) {
      if (sideOf(s, p.id) === null) continue;
      const id = g.members[p.id] ?? members.find((m) => norm(m.name) === norm(p.name) && !Object.values(g.members).includes(m.id))?.id, member = members.find((m) => m.id === id);
      const key = member ? `m:${member.id}` : `n:${norm(p.name)}`, x = people.get(key) ?? { ...zero(), key, name: member?.name ?? p.name };
      people.set(key, x);
      count(x, s, p.id);
      out.potted += s.tally[p.id].potted;
    }
  }
  out.people = [...people.values()].sort((a, b) => b.won - a.won || a.matches - b.matches || b.framesWon - b.framesLost - (a.framesWon - a.framesLost) || a.name.localeCompare(b.name, "it"));
  // un premio va a uno solo: a pari merito non lo prende nessuno
  const award = (id: GroupAward["id"], emoji: string, title: string, value: (p: GroupPerson) => number) => {
    const [first, second] = [...out.people].sort((a, b) => value(b) - value(a));
    if (first && value(first) > 0 && (!second || value(second) < value(first))) out.awards.push({ id, emoji, title, person: first });
  };
  // Una partita sola non basta per una media.
  award("cecchino", "🎯", "Cecchino", (p) => (p.shots >= 20 ? p.potted / p.shots : 0));
  award("serie", "🔥", "Serie più lunga", (p) => (p.best > 1 ? p.best : 0));
  award("pasticcione", "🧽", "Pasticcione", (p) => (p.shots >= 20 ? p.fouls / p.matches : 0));
  award("nera", "🎱", "Nera maledetta", (p) => p.blacksLost);
  return out;
}
