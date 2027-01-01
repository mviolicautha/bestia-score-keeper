import { formatCents, type GameState, type HistoryEntry, type PlayerId } from "@/engine";

export type EventKind = "gain" | "loss" | "pass" | "info";

export interface EventDescription {
  kind: EventKind;
  title: string;
  detail?: string;
}

const SHARE: Record<number, string> = { 1: "1/3", 2: "2/3", 3: "tutto" };

/** Chi ha dato le carte nella mano di questa voce; null se la voce non è una mano. */
export function dealerOf({ event, outcome }: HistoryEntry, state: GameState): string | null {
  if (event.type !== "hand_played" && event.type !== "hand_passed" && event.type !== "misdeal") return null;
  return state.players.find((p) => p.id === outcome.dealerBefore)?.name ?? null;
}

/** Testo leggibile per una voce della cronologia. */
export function describeEntry(entry: HistoryEntry, state: GameState): EventDescription {
  const name = (id: PlayerId | null) => (id ? (state.players.find((p) => p.id === id)?.name ?? "?") : "—");
  const names = (ids: PlayerId[]) => ids.map(name).join(" & ");
  const { event, outcome } = entry;
  // con il piatto diviso: quale mano si giocava e quanto c'è per il piatto successivo
  const sp = outcome.splitBefore;
  const handOf = sp ? `Mano ${sp.current + 1} di ${sp.hands.length}` : null;
  const nextPot = outcome.splitAfter ? `prossimo piatto ${formatCents(outcome.splitAfter.nextPotCents)}` : null;

  switch (event.type) {
    case "game_started":
      return { kind: "info", title: "Partita creata", detail: `Messa ${formatCents(event.baseBetCents)}` };
    case "player_added":
      return {
        kind: "info",
        title: `${event.name} si siede al tavolo`,
        detail:
          outcome.dealerAfter === event.playerId && outcome.dealerBefore === null
            ? "Primo mazziere"
            : event.seatAfter
              ? `Si siede dopo ${name(event.seatAfter)}`
              : undefined,
      };
    case "player_left":
      return {
        kind: "info",
        title: `${name(event.playerId)} lascia il tavolo`,
        detail: outcome.dealerBefore !== outcome.dealerAfter ? `Nuovo mazziere: ${name(outcome.dealerAfter)}` : undefined,
      };
    case "player_removed":
      return {
        kind: "info",
        title: "Tolto dal tavolo un giocatore seduto per sbaglio",
        detail: outcome.dealerBefore !== outcome.dealerAfter ? `Nuovo mazziere: ${name(outcome.dealerAfter)}` : undefined,
      };
    case "player_moved":
      return { kind: "info", title: `${name(event.playerId)} cambia posto`, detail: `Ora siede dopo ${name(event.seatAfter)}` };
    case "misdeal":
      return {
        kind: "loss",
        title: `${name(outcome.dealerBefore)} sbaglia a dare le carte: va in bestia`,
        detail: nextPot
          ? `Paga ${formatCents(outcome.potBefore)}, va nel ${nextPot} · poi fa le carte ${name(outcome.dealerAfter)}, mano da ${formatCents(outcome.potAfter)}`
          : `Paga ${formatCents(outcome.potBefore)} · poi fa le carte ${name(outcome.dealerAfter)} · piatto ${formatCents(outcome.potAfter)}`,
      };
    case "bet_changed":
      return { kind: "info", title: `Messa a ${formatCents(event.baseBetCents)}` };
    case "hand_passed":
      return {
        kind: "pass",
        title: "Mano passata",
        detail: nextPot
          ? `Poi fa le carte ${name(outcome.dealerAfter)} · si rigioca la ${handOf!.toLowerCase()}, ora da ${formatCents(outcome.potAfter)}`
          : `Poi fa le carte ${name(outcome.dealerAfter)} · piatto ${formatCents(outcome.potAfter)}`,
      };
    case "round_passed":
      return {
        kind: "pass",
        title: "Giro passato",
        detail: nextPot
          ? `Tutti versano la messa · fa ancora le carte ${name(outcome.dealerAfter)} · si rigioca la ${handOf!.toLowerCase()}, ora da ${formatCents(outcome.potAfter)}`
          : `Tutti versano la messa · fa ancora le carte ${name(outcome.dealerAfter)} · piatto ${formatCents(outcome.potAfter)}`,
      };
    case "pot_split": {
      const hands = outcome.splitAfter?.hands ?? [];
      const equal = hands.every((h) => h === hands[0]);
      return {
        kind: "info",
        title: `Piatto da ${formatCents(outcome.potBefore)} diviso in ${event.hands} mani`,
        detail: equal ? `${event.hands} mani da ${formatCents(hands[0] ?? 0)}` : hands.map((h) => formatCents(h)).join(" + "),
      };
    }
    case "hand_played": {
      const winners = event.winners
        .map((g) => `${names(g.playerIds)} (${SHARE[g.tricks]})`)
        .join(", ");
      const losers = event.losers.map(names).join(", ");
      const after = nextPot ?? `nuovo piatto ${formatCents(outcome.potAfter)}`;
      return {
        kind: event.losers.length > 0 ? "loss" : "gain",
        title: `${handOf ? `${handOf} da` : "Piatto da"} ${formatCents(outcome.potBefore)}: vince ${winners}`,
        detail: losers ? `In bestia: ${losers} · ${after}` : nextPot ? `Nessuna bestia · ${nextPot}` : "Nessuna bestia",
      };
    }
    case "game_ended":
      return { kind: "info", title: "Partita terminata" };
  }
}
