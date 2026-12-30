/**
 * La regia della fiera in 3D: dagli eventi della partita a quello che si fa vedere, una cosa alla volta e nell'ordine in
 * cui è successa. Mostra solo quello che sanno tutti: quante carte erano in un lotto si scopre a lotto venduto, e una
 * carta coperta resta tale.
 */
import { sameEvent } from "@/components/tavolo3d/coda";
import { canTrade, replay, type MercanteEvent, type MercanteState, type PrizeResult, type Sale, type Trade } from "../engine";

export type Moment =
  | { kind: "offerta"; playerId: string; cents: number }
  | { kind: "vendita"; sale: Sale }
  | { kind: "invenduto" }
  | { kind: "mostrate"; playerId: string; cards: number[] }
  | { kind: "scambio"; trade: Trade }
  | { kind: "uscita"; card: number; playerId: string }
  | { kind: "salto"; cards: number[] }
  | { kind: "premio"; results: PrizeResult[] }
  /** Cambia qualcosa senza una scena sua (premi ridivisi, carte ricoperte, il conto prima di aggiudicare). */
  | { kind: "altro" };

export interface Step { moment: Moment; /** La partita subito dopo. */ state: MercanteState }

/** Oltre, sono arretrati (rete tornata, scheda riaperta): si salta a com'è la partita adesso. */
const MAX_WAITING = 6;

/** Cosa è successo davvero passando da `a` a `b`; null se niente (un'offerta troppo bassa, uno scambio non più possibile). */
export function momentOf(e: MercanteEvent, a: MercanteState, b: MercanteState): Moment | null {
  switch (e.type) {
    case "sold": return { kind: "vendita", sale: b.sales.at(-1)! };
    case "unsold": return { kind: "invenduto" };
    case "called": return { kind: "uscita", card: e.card, playerId: ownerOfCard(b, e.card) };
    case "calls_skipped": return { kind: "salto", cards: e.cards };
    case "prize_revealed": return { kind: "premio", results: b.prizes.slice(a.prizes.length) };
    case "split_changed":
    case "counted": return { kind: "altro" };
    case "bid": return b.bids.length > a.bids.length ? { kind: "offerta", ...b.bids[0] } : null;
    case "trade_accepted": {
      const trade = a.trades.find((t) => t.id === e.id && t.to === e.playerId);
      return trade ? { kind: "scambio", trade } : null;
    }
    case "cards_shown": {
      const cards = b.shown.filter((c) => !a.shown.includes(c) && !b.called.includes(c));
      // Con i premi in vista le ultime carte sono già davanti a tutti.
      if (cards.length && canTrade(b)) return { kind: "mostrate", playerId: e.playerId, cards };
      return a.shown.length === b.shown.length ? null : { kind: "altro" };
    }
    default: return null;
  }
}
const ownerOfCard = (s: MercanteState, card: number) => s.players.find((p) => s.hands[p.id].includes(card))!.id;

export class Regia {
  private readonly steps: Step[] = [];

  /** Quello che è già successo non si rivede: si parte da com'è il tavolo. */
  constructor(private seen: MercanteEvent[]) {}

  get length() {
    return this.steps.length;
  }

  /** Dati nuovi. Restituisce false se la partita non continua quella di prima (annulla, partita rifatta). */
  sync(events: MercanteEvent[]): boolean {
    const old = this.seen;
    if (old === events) return true;
    this.seen = events;
    if (events.length < old.length || old.some((e, i) => !sameEvent(e, events[i]))) {
      this.steps.length = 0;
      return false;
    }
    if (events.length === old.length) return true;
    let before: MercanteState | null = null;
    replay(events, (s, i) => {
      // `s` è sempre lo stesso oggetto, che poi cambia: servono delle fotografie.
      if (i < old.length - 1) return;
      const state = structuredClone(s), moment = before && momentOf(events[i], before, state);
      before = state;
      if (moment) this.push({ moment, state });
    });
    return true;
  }

  /** Quello che si può dire in una volta sola si unisce: offerte che si rincorrono, carte mostrate una dopo l'altra. */
  private push(step: Step) {
    const last = this.steps.at(-1), a = last?.moment, b = step.moment;
    if (last && a?.kind === "offerta" && b.kind === "offerta") this.steps.pop();
    if (last && a?.kind === "mostrate" && b.kind === "mostrate" && a.playerId === b.playerId) {
      this.steps.pop();
      step = { ...step, moment: { ...b, cards: [...a.cards.filter((c) => step.state.shown.includes(c)), ...b.cards] } };
    }
    this.steps.push(step);
  }

  /** La prossima cosa da mostrare, null se non c'è, "salta" se sono troppe. */
  next(): Step | "salta" | null {
    if (this.steps.length <= MAX_WAITING) return this.steps.shift() ?? null;
    this.steps.length = 0;
    return "salta";
  }
}
