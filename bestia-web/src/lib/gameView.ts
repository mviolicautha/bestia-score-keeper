import { formatCents, simplifyDebts, type GameState, type HistoryEntry, type PlayerId, type PlayerState, type Transfer } from "@/engine";
import { analyzeNight, nicknamesOf, type Nickname } from "./stats";

/**
 * Quello che le schermate di una partita (master, TV, telefono, risultati) mostrano tutte allo stesso modo:
 * classifica, nomi, chi paga chi e soprannomi della serata.
 */

/** Classifica per saldo, dal più alto. A parità resta l'ordine dei posti. */
export function rankingOf(state: GameState): PlayerState[] {
  return [...state.players].sort((a, b) => b.balanceCents - a.balanceCents);
}

/** Chi è in testa (undefined se non c'è nessuno al tavolo). */
export const leaderOf = (state: GameState | null): PlayerState | undefined => (state ? rankingOf(state)[0] : undefined);

/** Il nome di un giocatore della partita ("?" se non c'è). */
export function nameOf(state: GameState): (id: PlayerId) => string {
  return (id) => state.players.find((p) => p.id === id)?.name ?? "?";
}

/** Chi paga chi per chiudere i conti, con il minimo di passaggi. */
export function debtsOf(state: GameState): Transfer<PlayerId>[] {
  return simplifyDebts(Object.fromEntries(state.players.map((p) => [p.id, p.balanceCents])));
}

const plainMoney = (cents: number, signed?: boolean) => formatCents(cents, { signed });

/** I soprannomi della serata per giocatore. `fmt` scrive gli importi nelle motivazioni. */
export function nicknamesFor(
  state: GameState,
  history: HistoryEntry[],
  fmt: (cents: number, signed?: boolean) => string = plainMoney,
): Record<PlayerId, Nickname> {
  return nicknamesOf(analyzeNight(state, history), fmt);
}
