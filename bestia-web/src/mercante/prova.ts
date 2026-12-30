/**
 * La partita di prova: il banco e gli altri giocatori li fa il programma, chi prova fa solo sé stesso. Non tocca niente
 * di vero: le partite, gli account e le statistiche non ne sanno nulla.
 */
import {
  MercanteError, PRIZE_LABEL, aliveCards, callsAhead, canTrade, cryptoRandom, deal, lotCards, nextPrizeCards, nextPrizes, replay, tradeProblem,
  type MercanteEvent, type MercanteState, type Secret, type StartedEvent, type Trade,
} from "./engine";
import { nameIn } from "./parts";
import type { CharacterConfig } from "@/lib/avatar/catalog";

export const ME = "io";
const PEOPLE: [name: string, look: Record<string, string>][] = [
  ["Marco", { outfit: "outfit_67", hair: "hair_spettinati", hat: "hat_cerchietto_67" }],
  ["Giulia", { costume: "costume_nun" }],
  ["Tommaso", { outfit: "outfit_cameriere", hair: "hair_tirati_indietro", glasses: "glasses_tondi", facial: "facial_pizzetto" }],
  ["Francesca", { costume: "costume_dinosauro" }],
  ["Leo", { costume: "costume_lupo_lucio" }],
  ["Pietro", { costume: "costume_gnomo", hair: "hair_short", facial: "facial_beard_short" }],
  ["Ale", { outfit: "outfit_sindaco", hair: "hair_mossi", glasses: "glasses_sun_black", mouth: "mouth_sigaro" }],
  ["Nico", { outfit: "outfit_boia", hat: "hat_cappuccio_boia" }],
];
type Rng = (max: number) => number;

/** Chi prova e sette avversari, due carte a testa e 5 € di ingresso. */
export function startTrial(name: string, rng: Rng = cryptoRandom): { events: MercanteEvent[]; secret: Secret } {
  const others = PEOPLE.filter(([n]) => n.toLowerCase() !== name.trim().toLowerCase()).slice(0, 7);
  const players = [{ id: ME, name }, ...others.map(([n], i) => ({ id: `f${i}`, name: n }))];
  const { event, secret } = deal({ players, entryCents: 500, handSize: 2, split: [40, 30, 20, 10], foolRefund: true }, rng);
  const characters = Object.fromEntries(others.map(([, look], i) => [`f${i}`, look as unknown as CharacterConfig]));
  return { events: [{ ...event, characters } satisfies StartedEvent], secret };
}

/** Quello che i giocatori finti hanno in testa, e a che punto è il banco. */
export interface Mind {
  lot: number | null;
  /** Fin dove arriva ognuno per il lotto di adesso. */
  limits: Record<string, number>;
  /** "E uno, e due…" per l'offerta `on`. */
  count: number;
  on: string;
  offered: number;
}
export const newMind = (): Mind => ({ lot: null, limits: {}, count: 0, on: "", offered: 0 });

/** Tra `wait` millisecondi succedono `events`; `say` lo dice il banco subito. */
export interface Next { wait: number; events: MercanteEvent[]; say?: string }

/** Le carte che si girano una a una; le altre si saltano, se no non si finisce più. */
const ONE_BY_ONE = 10;

/** Cosa fanno adesso il banco e gli altri; null a partita finita. Cambia `mind`: se poi non succede, si butta. */
export function nextOf(events: MercanteEvent[], secret: Secret, mind: Mind, rng: Rng = cryptoRandom): Next | null {
  const s = replay(events), bots = s.players.filter((p) => p.id !== ME).map((p) => p.id);
  const asked = s.trades.find((t) => t.to !== ME);
  if (asked) return answer(s, asked, rng);
  if (s.phase === "asta") return auction(s, events, secret, mind, bots, rng);
  if (s.phase === "conta") {
    if (s.called.length === 0) return { wait: 7500, say: "Asta finita! Ora giro le carte: quelle che escono non vincono", events: [{ type: "called", card: callsAhead(s, secret)[0] }] };
    if (s.called.length < ONE_BY_ONE) return { wait: 4600, events: [{ type: "called", card: callsAhead(s, secret)[0] }] };
    return { wait: 5000, say: "Le altre le giro tutte insieme…", events: [{ type: "calls_skipped", cards: callsAhead(s, secret) }] };
  }
  if (s.phase === "premi")
    return { wait: s.prizes.length === 0 ? 7000 : 7500, say: `Adesso: ${nextPrizes(s).map((p) => PRIZE_LABEL[p].toLowerCase()).join(" e ")}`, events: [{ type: "prize_revealed", cards: nextPrizeCards(s, secret) }] };
  return null;
}

function auction(s: MercanteState, events: MercanteEvent[], secret: Secret, mind: Mind, bots: string[], rng: Rng): Next {
  const top = s.bids[0], base = top?.cents ?? 0, on = `${s.lot}:${base}`, fresh = mind.lot !== s.lot;
  if (fresh) {
    mind.lot = s.lot;
    // Quasi tutti si fermano presto; uno ci tiene di più.
    mind.limits = Object.fromEntries(bots.map((id) => [id, 50 * rng(6)]));
    mind.limits[bots[rng(bots.length)]] = 50 * (3 + rng(8));
  }
  if (mind.on !== on) Object.assign(mind, { on, count: 0 });
  // Il tempo di vedere com'è andato il lotto prima.
  const pause = !fresh || top ? 0 : s.sales.length === 0 ? 4000 : s.sales.at(-1)!.playerId === ME ? 6500 : 4500;
  if (pause) {
    const extra = s.sales.length > 0 && chat(s, mind, bots, rng);
    return { wait: pause, events: extra ? [extra] : [] };
  }
  const keen = bots.filter((id) => id !== top?.playerId && mind.limits[id] >= base + 50);
  if (keen.length && mind.count === 0) {
    const id = keen[rng(keen.length)], cents = base + (mind.limits[id] >= base + 100 && rng(3) === 0 ? 100 : 50);
    return { wait: 1500 + rng(1800), events: [{ type: "bid", playerId: id, lot: s.lot!, cents }] };
  }
  // Nessuno rilancia: il banco conta, e chi prova può ancora infilarsi.
  const step = mind.count++;
  if (step < 2) return { wait: 2300, say: `${top ? `${nameIn(s, top.playerId)}, ` : ""}e ${["uno", "due"][step]}…`, events: [] };
  return { wait: 1500, say: "…e tre!", events: [top ? { type: "sold", playerId: top.playerId, cents: top.cents, cards: lotCards(events, secret) } : { type: "unsold" }] };
}

/** Tra un lotto e l'altro ogni tanto qualcuno mostra una carta, o propone uno scambio a chi prova. */
function chat(s: MercanteState, mind: Mind, bots: string[], rng: Rng): MercanteEvent | null {
  const id = bots[rng(bots.length)], hidden = aliveCards(s, id).filter((c) => !s.shown.includes(c));
  if (s.sales.length % 4 === 2 && !s.trades.length) {
    const wanted = aliveCards(s, ME).filter((c) => s.shown.includes(c)), mine = aliveCards(s, id);
    const terms = wanted.length ? { give: [], take: [wanted[rng(wanted.length)]], cents: 150 } : mine.length ? { give: [mine[rng(mine.length)]], take: [], cents: -100 } : null;
    if (terms) return { type: "trade_offered", id: `finto-${mind.offered++}`, playerId: id, to: ME, ...terms };
  }
  return hidden.length && rng(5) < 3 ? { type: "cards_shown", playerId: id, cards: [hidden[rng(hidden.length)]], shown: true } : null;
}

/** Una carta vale più o meno 1,50 €: se ci guadagna, o quasi, accetta. */
function answer(s: MercanteState, t: Trade, rng: Rng): Next {
  const gain = 150 * (t.give.length - t.take.length) + t.cents, yes = gain >= -rng(120), who = nameIn(s, t.to);
  return { wait: 2600, say: `${who} ci pensa…`, events: [{ type: yes ? "trade_accepted" : "trade_closed", id: t.id, playerId: t.to }] };
}

/** Aggiunge quello che fa chi prova; se non si può, dice perché. */
export function playTrial(events: MercanteEvent[], e: MercanteEvent): MercanteEvent[] | string {
  const s = replay(events);
  if (e.type === "bid" && (e.lot !== s.lot || e.cents <= (s.bids[0]?.cents ?? 0))) return e.lot !== s.lot ? "Questo lotto è già andato" : "Nel frattempo qualcuno ha offerto di più";
  if (e.type === "trade_offered") {
    const problem = tradeProblem(s, e);
    if (problem) return problem;
  }
  if (e.type === "trade_accepted" && !s.trades.some((t) => t.id === e.id)) return "Questo scambio non si può più fare";
  if (e.type === "cards_shown" && !canTrade(s)) return "Ormai le carte non si mostrano più";
  try {
    replay([...events, e]);
    return [...events, e];
  } catch (x) {
    if (x instanceof MercanteError) return x.message;
    throw x;
  }
}
