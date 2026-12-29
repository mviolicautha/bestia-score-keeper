import { pairFlow, type NightRef, type Rival } from "@/lib/stats";
import { PRIZES, balanceOf, replay, type Prize } from "./engine";
import type { FinishedGame } from "./store";

/**
 * Le statistiche del Mercante in Fiera. Dati e calcoli sono solo suoi: quelle della Bestia
 * (src/lib/stats.ts) non le leggono e non ne sono toccate. Si ricavano rigiocando le partite finite.
 */
export interface MercanteCareer {
  games: number;
  gamesWon: number;
  totalCents: number;
  best: NightRef | null;
  worst: NightRef | null;
  streak: number;
  longestWinStreak: number;
  /** Quante volte ho preso ogni premio, tonto compreso. */
  prizes: Record<Prize, number>;
  /** Carte avute in mano alla fine, e quante hanno preso un premio in denaro. */
  cards: number;
  winningCards: number;
  /** Alle aste. */
  lotsBought: number;
  cardsBought: number;
  auctionCents: number;
  priciestLot: (NightRef & { cards: number }) | null;
  trades: number;
  /** La carta che mi ha fatto vincere di più, sommando tutte le serate. */
  luckyCard: { card: number; cents: number; times: number } | null;
  rivals: Rival[];
}

/** Una serata ridotta a chi c'era e com'è finita: basta per le rivalità. */
interface RivalNight {
  me: string;
  players: { id: string; name: string; balanceCents: number }[];
  /** Chi è ogni giocatore fuori da questa partita; chi manca vale per il suo nome. */
  keyOf: Record<string, string>;
}

const nameKey = (name: string) => `n:${name.trim().toLowerCase()}`;

/** Testa a testa con ogni persona incontrata, da chi ho visto più spesso. */
function rivalsOf(nights: RivalNight[]): Rival[] {
  const rivals = new Map<string, Rival>();
  for (const { me, players, keyOf } of nights) {
    const balances = Object.fromEntries(players.map((p) => [p.id, p.balanceCents]));
    if (balances[me] === undefined) continue;
    for (const other of players) {
      if (other.id === me) continue;
      const key = keyOf[other.id] ?? nameKey(other.name);
      const r = rivals.get(key) ?? { key, name: other.name, together: 0, ahead: 0, behind: 0, netCents: 0 };
      r.together++;
      if (balances[me] > other.balanceCents) r.ahead++;
      if (balances[me] < other.balanceCents) r.behind++;
      r.netCents += pairFlow(balances, other.id, me) - pairFlow(balances, me, other.id);
      rivals.set(key, r);
    }
  }

  // chi in qualche partita era solo un nome si unisce alla persona con lo stesso nome, se è una sola
  const byName = (name: string) => [...rivals.values()].filter((r) => !r.key.startsWith("n:") && r.name.trim().toLowerCase() === name);
  for (const r of [...rivals.values()]) {
    if (!r.key.startsWith("n:")) continue;
    const same = byName(r.key.slice(2));
    if (same.length !== 1) continue;
    const t = same[0];
    t.together += r.together;
    t.ahead += r.ahead;
    t.behind += r.behind;
    t.netCents += r.netCents;
    rivals.delete(r.key);
  }
  return [...rivals.values()]
    .map((r) => ({ ...r, netCents: Math.round(r.netCents) }))
    .sort((a, b) => b.together - a.together || Math.abs(b.netCents) - Math.abs(a.netCents) || a.name.localeCompare(b.name));
}

/**
 * Serate di fila, dai saldi della più recente alla più vecchia. `streak`: quelle in corso, in
 * attivo (positivo) o in passivo (negativo); `longestWinStreak`: il record in attivo.
 */
function streaksOf(balances: number[]): { streak: number; longestWinStreak: number } {
  let longestWinStreak = 0;
  let run = 0;
  for (const b of balances) {
    run = b > 0 ? run + 1 : 0;
    longestWinStreak = Math.max(longestWinStreak, run);
  }
  let streak = 0;
  for (const b of balances) {
    const sign = Math.sign(b);
    if (sign === 0 || (streak !== 0 && sign !== Math.sign(streak))) break;
    streak += sign;
  }
  return { streak, longestWinStreak };
}

/** `myName`: il mio nome al tavolo, per le partite in cui nessuno ha preso quel posto dal telefono. */
export function mercanteCareerOf(games: FinishedGame[], myName: string | null): MercanteCareer {
  const c: MercanteCareer = {
    games: 0, gamesWon: 0, totalCents: 0, best: null, worst: null, streak: 0, longestWinStreak: 0,
    prizes: Object.fromEntries(PRIZES.map((p) => [p, 0])) as Record<Prize, number>,
    cards: 0, winningCards: 0, lotsBought: 0, cardsBought: 0, auctionCents: 0, priciestLot: null, trades: 0, luckyCard: null, rivals: [],
  };
  const nights: RivalNight[] = [];
  const balances: number[] = [];
  const lucky = new Map<number, { card: number; cents: number; times: number }>();

  for (const g of [...games].sort((a, b) => Date.parse(b.game.updatedAt) - Date.parse(a.game.updatedAt))) {
    let s;
    try {
      s = replay(g.events);
    } catch {
      continue; // partita con eventi rovinati: la si salta
    }
    const byName = myName ? s.players.find((p) => nameKey(p.name) === nameKey(myName) && !g.profiles[p.id] && !g.members[p.id])?.id : undefined;
    const me = g.mySeat ?? byName;
    if (s.phase !== "fine" || !me || !s.hands[me]) continue;
    const ref = (cents: number): NightRef => ({ gameId: g.game.id, title: g.game.title, endedAt: g.game.updatedAt, cents });

    const balance = balanceOf(s, me);
    c.games++;
    c.totalCents += balance;
    if (balance > 0) c.gamesWon++;
    if (!c.best || balance > c.best.cents) c.best = ref(balance);
    if (!c.worst || balance < c.worst.cents) c.worst = ref(balance);
    c.cards += s.hands[me].length;
    c.trades += s.tradeCount[me];
    for (const r of s.prizes.filter((x) => x.playerId === me)) {
      c.prizes[r.prize]++;
      if (r.prize === "tonto") continue;
      c.winningCards++;
      const l = lucky.get(r.card) ?? { card: r.card, cents: 0, times: 0 };
      lucky.set(r.card, { card: r.card, cents: l.cents + r.cents, times: l.times + 1 });
    }
    for (const sale of s.sales.filter((x) => x.playerId === me)) {
      c.lotsBought++;
      c.cardsBought += sale.cards.length;
      c.auctionCents += sale.cents;
      if (sale.cents > (c.priciestLot?.cents ?? 0)) c.priciestLot = { ...ref(sale.cents), cards: sale.cards.length };
    }
    balances.push(balance);
    nights.push({
      me,
      players: s.players.map((p) => ({ ...p, balanceCents: balanceOf(s, p.id) })),
      keyOf: {
        ...Object.fromEntries(Object.entries(g.members).map(([p, member]) => [p, `m:${member}`])),
        ...Object.fromEntries(Object.entries(g.profiles).map(([p, profile]) => [p, `p:${profile}`])),
      },
    });
  }
  c.luckyCard = [...lucky.values()].sort((a, b) => b.cents - a.cents || b.times - a.times || a.card - b.card)[0] ?? null;
  c.rivals = rivalsOf(nights);
  return { ...c, ...streaksOf(balances) };
}
