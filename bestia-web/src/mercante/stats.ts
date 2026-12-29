import { nameKey, rivalsOf, streaksOf, type NightRef, type Rival, type RivalNight } from "@/lib/stats";
import { PRIZES, balanceOf, replay, type Prize } from "./engine";
import type { FinishedGame } from "./store";

/**
 * Le statistiche del Mercante in Fiera, separate da quelle della Bestia. Si calcolano rigiocando
 * le partite finite: nel database non c'è niente in più.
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
    const byName = myName ? s.players.find((p) => nameKey(p.name) === nameKey(myName) && !g.profiles[p.id])?.id : undefined;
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
      keyOf: Object.fromEntries(Object.entries(g.profiles).map(([p, profile]) => [p, `p:${profile}`])),
    });
  }
  c.luckyCard = [...lucky.values()].sort((a, b) => b.cents - a.cents || b.times - a.times || a.card - b.card)[0] ?? null;
  c.rivals = rivalsOf(nights);
  return { ...c, ...streaksOf(balances) };
}
