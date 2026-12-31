import type { GameState, HistoryEntry, PlayerId } from "@/engine";
import { tauntAt } from "@/lib/taunts";

/**
 * I "momenti" da festeggiare sulla TV quando arriva una nuova mano: chi va in bestia,
 * chi vince (con il piatto d'oro per i piatti grossi), la mano passata.
 */
export type Moment =
  | { kind: "bestia"; key: number; losers: Share[]; winners: Share[]; potCents: number; taunt: string | null }
  | { kind: "win"; key: number; winners: Share[]; potCents: number; big: boolean }
  | { kind: "pass"; key: number; dealer: string | null; /** Hanno passato tutti, un giro intero. */ round?: true }
  | { kind: "split"; key: number; hands: number[] };

/** Quanto ha vinto (positivo) o pagato (negativo) un giocatore nella mano. */
export interface Share {
  id: PlayerId;
  name: string;
  cents: number;
}

/** Un piatto è "d'oro" se vale almeno tante messe, o se è il più ricco della serata finora. */
export const BIG_POT_BETS = 10;

/** Il momento dell'evento `index` della cronologia (null se non è una mano). */
export function momentAt(history: HistoryEntry[], index: number, state: GameState): Moment | null {
  const entry = history[index];
  if (!entry) return null;
  const name = (id: PlayerId) => state.players.find((p) => p.id === id)?.name ?? "?";
  const e = entry.event;
  if (e.type === "hand_passed") {
    return { kind: "pass", key: index, dealer: entry.outcome.dealerAfter ? name(entry.outcome.dealerAfter) : null };
  }
  if (e.type === "round_passed") {
    return { kind: "pass", key: index, dealer: entry.outcome.dealerAfter ? name(entry.outcome.dealerAfter) : null, round: true };
  }
  if (e.type === "pot_split") {
    return { kind: "split", key: index, hands: entry.outcome.splitAfter?.hands ?? [] };
  }
  if (e.type === "misdeal") {
    // il mazziere ha sbagliato a dare le carte: va in bestia da solo
    const dealer = entry.outcome.dealerBefore;
    if (!dealer) return null;
    const losers = [{ id: dealer, name: name(dealer), cents: entry.outcome.net[dealer] ?? 0 }];
    return { kind: "bestia", key: index, losers, winners: [], potCents: entry.outcome.potBefore, taunt: tauntAt(history, index, state) };
  }
  if (e.type !== "hand_played") return null;

  // il netto è senza la messa del nuovo mazziere: quanto ha vinto o pagato nella mano
  const bet = entry.outcome.betCents;
  let bestBefore = 0;
  for (let i = 0; i < index; i++) {
    if (history[i].event.type === "hand_played") bestBefore = Math.max(bestBefore, history[i].outcome.potBefore);
  }
  const net = (id: PlayerId) => entry.outcome.net[id] ?? 0;
  const pot = entry.outcome.potBefore;

  const winners = e.winners.flatMap((g) => g.playerIds).map((id) => ({ id, name: name(id), cents: net(id) }));
  const losers = e.losers.flat();
  if (losers.length > 0) {
    return { kind: "bestia", key: index, losers: losers.map((id) => ({ id, name: name(id), cents: net(id) })), winners, potCents: pot, taunt: tauntAt(history, index, state) };
  }
  const big = (bet > 0 && pot >= BIG_POT_BETS * bet) || (bestBefore > 0 && pot > bestBefore);
  return { kind: "win", key: index, winners, potCents: pot, big };
}
