/** Le mani segnate mentre il tavolo è acceso: quali mostrare, quando, e quando invece rimettersi in pari e basta. */
import { replay, type GameEvent, type GameState, type HistoryEntry } from "@/engine";
import { isHand } from "./scena";

export interface Step { entry: HistoryEntry; /** La partita subito dopo questo evento. */ state: GameState; at: number }

/** Appena arrivata una mano la TV può coprire il tavolo con una scenetta: si aspetta un attimo per saperlo (ms). */
const WAIT = 220;
/** Oltre, sono arretrati (rete tornata, scheda riaperta): si salta a com'è il tavolo adesso. */
const MAX_HANDS = 2;

/** Stesso evento, anche se il database ha cambiato l'ordine delle chiavi. */
export function sameEvent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>, keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => sameEvent(x[k], y[k]));
}

export class Queue {
  private readonly steps: Step[] = [];

  /** Quello che è già in cronologia non si anima: si parte da com'è il tavolo. */
  constructor(private seen: HistoryEntry[]) {}

  get length() {
    return this.steps.length;
  }

  /** Dati nuovi dall'app. Restituisce false se la cronologia non continua quella di prima (annulla, correzione). */
  sync(history: HistoryEntry[], state: GameState, now: number): boolean {
    const old = this.seen;
    this.seen = history;
    if (old === history) return true;
    if (history.length < old.length || old.some((h, i) => !sameEvent(h.event, history[i].event))) {
      this.steps.length = 0;
      return false;
    }
    for (let i = old.length; i < history.length; i++) {
      const last = i === history.length - 1;
      this.steps.push({ entry: history[i], state: last ? state : replay(history.slice(0, i + 1).map((h): GameEvent => h.event)).state, at: now });
    }
    return true;
  }

  /** Il prossimo evento da mostrare, null se non è il momento, "salta" se sono troppi. */
  next(now: number, paused: boolean): Step | "salta" | null {
    if (!this.steps.length || paused || now - this.steps.at(-1)!.at < WAIT) return null;
    if (this.steps.filter((s) => isHand(s.entry)).length > MAX_HANDS) {
      this.steps.length = 0;
      return "salta";
    }
    return this.steps.shift()!;
  }
}
