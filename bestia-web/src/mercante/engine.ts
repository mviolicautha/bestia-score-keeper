import { formatCents } from "@/engine/money";
import { simplifyDebts, type Transfer } from "@/engine/settle";
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { CARDS } from "./cards";

/**
 * Motore del Mercante in Fiera. Puro e separato da quello della Bestia (`src/engine`), da cui
 * prende solo "chi paga chi".
 *
 * La partita è la sequenza dei suoi eventi, che vedono tutti: chi conduce, la TV e i telefoni.
 * L'ordine dei mazzi e la grandezza dei lotti si decidono una volta sola all'inizio e stanno a
 * parte, in un segreto (`Secret`) che legge solo chi conduce: gli eventi dicono una carta solo
 * quando si scopre. Annullare una vendita rimette all'asta lo stesso lotto, non uno nuovo.
 */

export const DECK_SIZE = 40;
export const MAX_LOT = 3;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
/** I premi, dal primo in giù. */
/** Di quanto si rilancia con un tocco, se chi conduce non sceglie altro: 0,50 €, 1 € e 2 €. */
export const RAISES: readonly number[] = [50, 100, 200];
export const MAX_RAISES = 3;
export const isValidRaises = (r: unknown): r is number[] =>
  Array.isArray(r) && r.length >= 1 && r.length <= MAX_RAISES && r.every((c, i) => Number.isInteger(c) && c > (i ? r[i - 1] : 0) && c <= 100_00);

export const PRIZES = ["primo", "secondo", "terzo", "quarto", "tonto"] as const;
export type Prize = (typeof PRIZES)[number];
/** I premi di questa partita: quello del tonto c'è se l'ha voluto chi conduce. */
export const prizesOf = (s: Pick<MercanteState, "fool">): readonly Prize[] => (s.fool ? PRIZES : MONEY_PRIZES);
const MONEY_PRIZES = PRIZES.slice(0, 4);
/** Come si scoprono: le ultime due carte sempre insieme, perché scoperta una si saprebbe anche l'altra. */
const REVEALS: readonly (readonly Prize[])[] = [["quarto"], ["terzo"], ["secondo"], ["primo", "tonto"]];
const REVEALS_NO_FOOL: readonly (readonly Prize[])[] = [["quarto"], ["terzo"], ["primo", "secondo"]];

export const PRIZE_LABEL: Record<Prize, string> = {
  primo: "Primo premio",
  secondo: "Secondo premio",
  terzo: "Terzo premio",
  quarto: "Quarto premio",
  tonto: "Premio del tonto",
};

/** Percentuali di primo, secondo, terzo e quarto premio: la somma è sempre 100. */
export type Split = [number, number, number, number];

export const SPLITS = {
  equilibrato: { label: "Equilibrato", hint: "Il primo vince bene, ma contano tutti", split: [40, 30, 20, 10] },
  aggressivo: { label: "Aggressivo", hint: "Quasi tutto al primo", split: [60, 25, 10, 5] },
  conservativo: { label: "Conservativo", hint: "Premi vicini tra loro", split: [31, 26, 23, 20] },
} as const satisfies Record<string, { label: string; hint: string; split: Split }>;
export type SplitName = keyof typeof SPLITS;

export function splitNameOf(split: Split): SplitName | null {
  const names = Object.keys(SPLITS) as SplitName[];
  return names.find((n) => SPLITS[n].split.every((v, i) => v === split[i])) ?? null;
}

export const isValidSplit = (s: readonly number[]) =>
  s.length === 4 && s.every((v) => Number.isInteger(v) && v >= 0) && s.reduce((a, b) => a + b, 0) === 100;

export interface Player {
  id: string;
  name: string;
}

/** Quello che sa solo il dispositivo di chi conduce. */
export interface Secret {
  /** Primo mazzo, mescolato: prima le carte iniziali, poi quelle all'asta. */
  deck: number[];
  /** Quante carte ha ogni lotto (da 1 a 3): nessuno lo sa finché non è venduto. */
  lots: number[];
  /** Secondo mazzo, mescolato: le prime sono i premi (come in REVEALS), le altre si girano una a una. */
  draw: number[];
}

export interface TradeTerms {
  /** Chi propone. */
  playerId: string;
  to: string;
  /** Carte che chi propone dà, e che riceve. */
  give: number[];
  take: number[];
  /** Soldi che chi propone dà all'altro; negativi se li chiede. Non passano dal piatto. */
  cents: number;
}

/** Azioni di chi conduce: se una non è valida la partita non si legge. */
export type MasterEvent =
  | {
      type: "started";
      players: Player[];
      /** Quanto paga ognuno per entrare, carte iniziali comprese. */
      entryCents: number;
      /** Carte date a testa all'inizio. */
      handSize: number;
      split: Split;
      /** C'è il premio del tonto? Vale 0 €. Senza, sì: le partite di prima l'avevano sempre. */
      fool?: boolean;
      /** Solo nelle partite di prima: il tonto si riprendeva l'ingresso dal piatto. */
      foolRefund: boolean;
      /** I rilanci pronti sui pulsanti, dal più piccolo; senza, quelli di RAISES. */
      raises?: number[];
      hands: Record<string, number[]>;
      /** Personaggi salvati sul dispositivo di chi conduce, per giocatore: valgono finché non arriva il suo profilo. */
      characters?: Record<string, CharacterConfig>;
    }
  | { type: "sold"; playerId: string; cents: number; cards: number[] }
  /** Nessuno ha offerto: le carte tornano in fondo al mazzo. */
  | { type: "unsold" }
  /** "E uno…", "e due…" prima di aggiudicare: lo vedono tutti, e un'offerta nuova lo azzera. */
  | { type: "counted"; lot: number; n: 1 | 2 }
  | { type: "split_changed"; split: Split; foolRefund: boolean }
  /** Si gira dal secondo mazzo una carta che non ha vinto. */
  | { type: "called"; card: number }
  /** Si saltano le carte non vincenti rimaste. */
  | { type: "calls_skipped"; cards: number[] }
  /** Si scopre il prossimo premio, o gli ultimi due insieme (vedi REVEALS). */
  | { type: "prize_revealed"; cards: number[] };

/**
 * Azioni che arrivano dai telefoni. Possono incrociarsi (due offerte insieme, uno scambio su una
 * carta appena uscita): quelle non più possibili si ignorano, senza errori.
 */
export type PhoneEvent =
  | { type: "bid"; playerId: string; lot: number; cents: number }
  | ({ type: "trade_offered"; id: string } & TradeTerms)
  | { type: "trade_accepted"; id: string; playerId: string }
  | { type: "trade_closed"; id: string; playerId: string }
  /** Un giocatore scopre alcune sue carte davanti a tutti, o le ricopre. */
  | { type: "cards_shown"; playerId: string; cards: number[]; shown: boolean };

export type MercanteEvent = MasterEvent | PhoneEvent;
export type StartedEvent = Extract<MercanteEvent, { type: "started" }>;

export interface Bid {
  playerId: string;
  cents: number;
}

export interface Trade extends TradeTerms {
  id: string;
}

export interface Sale {
  /** Numero del lotto, da 1 (contano anche quelli andati a vuoto). */
  lot: number;
  playerId: string;
  cents: number;
  cards: number[];
}

export interface PrizeResult {
  prize: Prize;
  card: number;
  cents: number;
  playerId: string;
}

/** asta → conta (si girano le carte che non vincono) → premi → fine */
export type Phase = "asta" | "conta" | "premi" | "fine";

export interface MercanteState {
  phase: Phase;
  players: Player[];
  entryCents: number;
  handSize: number;
  split: Split;
  foolRefund: boolean;
  fool: boolean;
  /** Carte di ogni giocatore, nell'ordine in cui le ha avute. */
  hands: Record<string, number[]>;
  /** Carte che chi le ha ha scelto di mostrare a tutti: all'inizio nessuna. */
  shown: number[];
  /** Quante carte restano da vendere. */
  toSell: number;
  /** Numero del lotto all'asta adesso; null fuori dall'asta. */
  lot: number | null;
  /** Offerte dai telefoni per questo lotto, dalla più alta. */
  bids: Bid[];
  /** A che punto è il conto di chi conduce: 0 non ha cominciato, 1 "e uno", 2 "e due". */
  count: 0 | 1 | 2;
  raises: readonly number[];
  /** Scambi proposti e ancora possibili. */
  trades: Trade[];
  sales: Sale[];
  potCents: number;
  /** Carte girate dal secondo mazzo che non hanno vinto. */
  called: number[];
  /** Quante ne restano da girare prima dei premi. */
  callsLeft: number;
  prizes: PrizeResult[];
  /** Quanto vale ogni premio con la divisione in vigore. */
  amounts: Record<Prize, number>;
  /** Speso (ingresso e aste) e vinto da ognuno. */
  spent: Record<string, number>;
  won: Record<string, number>;
  /** Soldi presi (o dati, se negativi) negli scambi tra giocatori. */
  tradeNet: Record<string, number>;
  /** Scambi conclusi da ognuno. */
  tradeCount: Record<string, number>;
}

export class MercanteError extends Error {}

type Rng = (max: number) => number;

/** Intero casuale in [0, max) senza preferenze (i valori oltre l'ultimo multiplo si scartano). */
export const cryptoRandom: Rng = (max) => {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
};

function shuffled(rng: Rng): number[] {
  const a = Array.from({ length: DECK_SIZE }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Le carte iniziali più alte possibili con questi giocatori. */
export const maxHandSize = (players: number) => Math.floor(DECK_SIZE / Math.max(1, players));

/** Mescola i due mazzi, prepara i lotti e dà le carte iniziali, una alla volta a giro. */
export function deal(
  o: Pick<StartedEvent, "players" | "entryCents" | "handSize" | "split" | "foolRefund" | "fool" | "raises">,
  rng: Rng = cryptoRandom,
): { event: StartedEvent; secret: Secret } {
  const n = o.players.length;
  const secret: Secret = {
    deck: shuffled(rng),
    // più che sufficienti anche se ogni lotto avesse una carta; dopo troppi invenduti si riparte da capo
    lots: Array.from({ length: DECK_SIZE }, () => 1 + rng(MAX_LOT)),
    draw: shuffled(rng),
  };
  const hands = Object.fromEntries(
    o.players.map((p, i) => [p.id, Array.from({ length: o.handSize }, (_, k) => secret.deck[k * n + i]).filter((c) => c !== undefined)]),
  );
  return { event: { type: "started", ...o, hands }, secret };
}

/** Le carte del lotto all'asta adesso. Solo per chi conduce, e da non mostrare prima della vendita. */
export function lotCards(events: MercanteEvent[], secret: Secret): number[] {
  const first = events[0] as StartedEvent;
  let rest = secret.deck.slice(first.players.length * first.handSize);
  let seen = 0;
  const size = () => secret.lots[seen % secret.lots.length];
  for (const e of events) {
    if (e.type === "sold") rest = rest.slice(e.cards.length);
    else if (e.type === "unsold") rest = [...rest.slice(size()), ...rest.slice(0, size())];
    else continue;
    seen++;
  }
  return rest.slice(0, size());
}

/** Le carte non vincenti ancora da girare, in ordine. */
export const callsAhead = (s: MercanteState, secret: Secret) => secret.draw.slice(prizesOf(s).length + s.called.length);
/** I premi che si scoprono adesso; nessuno fuori dalla fase dei premi. */
export const nextPrizes = (s: MercanteState): readonly Prize[] => {
  if (s.phase !== "premi") return [];
  return (s.fool ? REVEALS : REVEALS_NO_FOOL).find((r) => !s.prizes.some((p) => r.includes(p.prize))) ?? [];
};
export const nextPrizeCards = (s: MercanteState, secret: Secret) => secret.draw.slice(s.prizes.length, s.prizes.length + nextPrizes(s).length);
/** Le carte ancora in ballo: né uscite né già premiate. */
export const cardsLeft = (s: MercanteState) =>
  Object.values(s.hands)
    .flat()
    .filter((c) => !s.called.includes(c) && !s.prizes.some((p) => p.card === c))
    .sort((a, b) => a - b);

const ROUND = 50;

/**
 * Divide il piatto. Dal secondo premio in giù si arrotonda ai 50 centesimi più bassi, così si
 * paga in monete; quello che avanza va al primo. La somma è sempre esattamente il piatto.
 */
export function prizeAmounts(potCents: number, split: Split, foolRefund: boolean, entryCents: number): Record<Prize, number> {
  const tonto = foolRefund ? Math.min(entryCents, potCents) : 0;
  const pot = potCents - tonto;
  const part = (pct: number) => Math.floor((pot * pct) / 100 / ROUND) * ROUND;
  const [secondo, terzo, quarto] = [part(split[1]), part(split[2]), part(split[3])];
  return { primo: pot - secondo - terzo - quarto, secondo, terzo, quarto, tonto };
}

const isCard = (c: unknown): c is number => Number.isInteger(c) && (c as number) >= 1 && (c as number) <= DECK_SIZE;
const distinctCards = (cards: unknown): cards is number[] => Array.isArray(cards) && cards.every(isCard) && new Set(cards).size === cards.length;

function start(e: StartedEvent): MercanteState {
  const n = e.players.length;
  if (n < MIN_PLAYERS) throw new MercanteError(`Servono almeno ${MIN_PLAYERS} giocatori`);
  if (n > MAX_PLAYERS) throw new MercanteError(`Al massimo ${MAX_PLAYERS} giocatori`);
  if (e.players.some((p) => !p.name.trim())) throw new MercanteError("Manca il nome di un giocatore");
  if (new Set(e.players.map((p) => p.name.trim().toLowerCase())).size !== n) throw new MercanteError("Due giocatori hanno lo stesso nome");
  if (!Number.isInteger(e.entryCents) || e.entryCents < 0) throw new MercanteError("Ingresso non valido");
  if (!Number.isInteger(e.handSize) || e.handSize < 0) throw new MercanteError("Numero di carte non valido");
  if (n * e.handSize > DECK_SIZE) throw new MercanteError(`Con ${n} giocatori si possono dare al massimo ${maxHandSize(n)} carte a testa`);
  if (!isValidSplit(e.split)) throw new MercanteError("Le percentuali dei premi devono fare 100");

  const hands = Object.fromEntries(e.players.map((p) => [p.id, [...(e.hands[p.id] ?? [])]]));
  const dealt = Object.values(hands).flat();
  if (dealt.length !== n * e.handSize || !distinctCards(dealt)) throw new MercanteError("Carte iniziali non valide");

  return {
    phase: "asta",
    players: e.players,
    entryCents: e.entryCents,
    handSize: e.handSize,
    split: e.split,
    foolRefund: e.foolRefund && e.fool !== false,
    fool: e.fool !== false,
    hands,
    shown: [],
    toSell: DECK_SIZE - dealt.length,
    lot: null,
    bids: [],
    count: 0,
    raises: isValidRaises(e.raises) ? e.raises : RAISES,
    trades: [],
    sales: [],
    potCents: n * e.entryCents,
    called: [],
    callsLeft: DECK_SIZE - prizesOf({ fool: e.fool !== false }).length,
    prizes: [],
    amounts: { primo: 0, secondo: 0, terzo: 0, quarto: 0, tonto: 0 },
    spent: Object.fromEntries(e.players.map((p) => [p.id, e.entryCents])),
    won: Object.fromEntries(e.players.map((p) => [p.id, 0])),
    tradeNet: Object.fromEntries(e.players.map((p) => [p.id, 0])),
    tradeCount: Object.fromEntries(e.players.map((p) => [p.id, 0])),
  };
}

/** Gli scambi si fanno finché non si passa ai premi. */
export const canTrade = (s: MercanteState) => s.phase === "asta" || s.phase === "conta";

/** Perché uno scambio non si può fare; null se si può. Regge anche dati storti: arrivano dai telefoni. */
export function tradeProblem(s: MercanteState, t: TradeTerms): string | null {
  if (!canTrade(s)) return "Gli scambi sono chiusi";
  if (!s.hands[t.playerId] || !s.hands[t.to] || t.playerId === t.to) return "Scegli con chi scambiare";
  if (!distinctCards(t.give) || !distinctCards(t.take) || t.give.length + t.take.length === 0) return "Scegli almeno una carta";
  if (!Number.isInteger(t.cents) || Math.abs(t.cents) > 100_000_00) return "Importo non valido";
  const has = (id: string, cards: number[]) => cards.every((c) => s.hands[id].includes(c) && !s.called.includes(c));
  if (!has(t.playerId, t.give) || !has(t.to, t.take)) return "Una delle carte non è più disponibile";
  return null;
}

/**
 * Rigioca gli eventi. Lancia MercanteError alla prima azione di chi conduce non valida. `onStep` vede
 * la partita dopo ogni evento (è sempre lo stesso oggetto, che poi cambia).
 */
export function replay(events: MercanteEvent[], onStep?: (s: MercanteState, index: number) => void): MercanteState {
  const first = events[0];
  if (first?.type !== "started") throw new MercanteError("Partita non iniziata");
  const s = start(first);
  let lotsSeen = 0;

  const refresh = () => {
    s.amounts = prizeAmounts(s.potCents, s.split, s.foolRefund, s.entryCents);
    if (s.phase === "asta" && s.toSell === 0) s.phase = "conta";
    if (s.phase === "conta" && s.callsLeft === 0) s.phase = "premi";
    if (s.phase === "premi" && s.prizes.length === prizesOf(s).length) s.phase = "fine";
    s.lot = s.phase === "asta" ? lotsSeen + 1 : null;
    s.trades = s.trades.filter((t) => tradeProblem(s, t) === null);
  };
  /** Una carta che esce dal secondo mazzo: dev'essere di qualcuno e non essere già uscita. */
  const draw = (card: number) => {
    if (!ownerOf(s, card) || s.called.includes(card) || s.prizes.some((p) => p.card === card)) throw new MercanteError("Questa carta è già uscita");
  };
  refresh();
  onStep?.(s, 0);

  for (const [i, e] of events.slice(1).entries()) {
    switch (e.type) {
      case "started":
        throw new MercanteError("Partita già iniziata");
      case "sold":
        if (s.lot === null) throw new MercanteError("L'asta è finita");
        if (!s.hands[e.playerId]) throw new MercanteError("Giocatore sconosciuto");
        if (!Number.isInteger(e.cents) || e.cents < 0) throw new MercanteError("Offerta non valida");
        if (!distinctCards(e.cards) || e.cards.length < 1 || e.cards.length > MAX_LOT || e.cards.some((c) => ownerOf(s, c))) throw new MercanteError("Lotto non valido");
        s.hands[e.playerId].push(...e.cards);
        s.toSell -= e.cards.length;
        s.sales.push({ lot: s.lot, playerId: e.playerId, cents: e.cents, cards: e.cards });
        s.potCents += e.cents;
        s.spent[e.playerId] += e.cents;
        s.bids = [];
        s.count = 0;
        lotsSeen++;
        break;
      case "unsold":
        if (s.lot === null) throw new MercanteError("L'asta è finita");
        s.bids = [];
        s.count = 0;
        lotsSeen++;
        break;
      case "counted":
        if (s.lot === e.lot && (e.n === 1 || e.n === 2)) s.count = e.n;
        break;
      case "split_changed":
        // una volta girata la prima carta non si cambiano più i premi
        if (s.phase === "fine" || s.phase === "premi" || s.called.length > 0) throw new MercanteError("I premi non si cambiano più: l'estrazione è iniziata");
        if (!isValidSplit(e.split)) throw new MercanteError("Le percentuali dei premi devono fare 100");
        s.split = e.split;
        s.foolRefund = e.foolRefund && s.fool;
        break;
      case "called":
      case "calls_skipped": {
        const cards = e.type === "called" ? [e.card] : e.cards;
        if (s.phase !== "conta" || cards.length > s.callsLeft || (e.type === "calls_skipped" && cards.length !== s.callsLeft)) throw new MercanteError("Non ci sono carte da girare");
        for (const c of cards) {
          draw(c);
          s.called.push(c);
          s.callsLeft--;
        }
        break;
      }
      case "prize_revealed": {
        if (s.phase !== "premi") throw new MercanteError("Non è il momento dei premi");
        const prizes = nextPrizes(s);
        if (!distinctCards(e.cards) || e.cards.length !== prizes.length) throw new MercanteError("Premio non valido");
        for (const [i, prize] of prizes.entries()) {
          const card = e.cards[i];
          draw(card);
          const playerId = ownerOf(s, card)!;
          s.prizes.push({ prize, card, cents: s.amounts[prize], playerId });
          s.won[playerId] += s.amounts[prize];
        }
        break;
      }
      case "bid":
        if (s.lot !== null && e.lot === s.lot && s.hands[e.playerId] && Number.isInteger(e.cents) && e.cents > (s.bids[0]?.cents ?? 0) && e.cents <= 100_000_00) {
          s.bids.unshift({ playerId: e.playerId, cents: e.cents });
          s.count = 0;
        }
        break;
      case "trade_offered": {
        const t: Trade = { id: e.id, playerId: e.playerId, to: e.to, give: e.give, take: e.take, cents: e.cents };
        if (typeof t.id === "string" && !s.trades.some((x) => x.id === t.id) && tradeProblem(s, t) === null) s.trades.push(t);
        break;
      }
      case "trade_accepted": {
        const t = s.trades.find((x) => x.id === e.id && x.to === e.playerId);
        if (!t) break;
        const move = (from: string, to: string, cards: number[]) => {
          s.hands[from] = s.hands[from].filter((c) => !cards.includes(c));
          s.hands[to].push(...cards);
          s.shown = s.shown.filter((c) => !cards.includes(c)); // decide il nuovo proprietario
        };
        move(t.playerId, t.to, t.give);
        move(t.to, t.playerId, t.take);
        s.tradeNet[t.playerId] -= t.cents;
        s.tradeNet[t.to] += t.cents;
        s.tradeCount[t.playerId]++;
        s.tradeCount[t.to]++;
        s.trades = s.trades.filter((x) => x !== t);
        break;
      }
      case "trade_closed":
        s.trades = s.trades.filter((t) => !(t.id === e.id && (t.playerId === e.playerId || t.to === e.playerId)));
        break;
      case "cards_shown": {
        if (!s.hands[e.playerId] || !distinctCards(e.cards)) break;
        const mine = e.cards.filter((c) => s.hands[e.playerId].includes(c));
        s.shown = s.shown.filter((c) => !mine.includes(c));
        if (e.shown === true) s.shown.push(...mine);
        break;
      }
    }
    refresh();
    onStep?.(s, i + 1);
  }
  return s;
}

const PHONE_TYPES = ["bid", "trade_offered", "trade_accepted", "trade_closed", "cards_shown"];
/** Quante azioni ha fatto chi conduce: se cambia, qualcun altro ha mandato avanti la partita. */
export const masterMoves = (events: MercanteEvent[]) => events.filter((e) => !PHONE_TYPES.includes(e.type)).length;

const UNDO_LABEL: Partial<Record<MercanteEvent["type"], string>> = {
  sold: "la vendita",
  unsold: "il lotto rimesso nel mazzo",
  split_changed: "il cambio dei premi",
  called: "la carta girata",
  calls_skipped: "il salto ai premi",
  prize_revealed: "il premio scoperto",
  trade_accepted: "lo scambio",
};

/** Una riga dello storico: cosa è successo e fin dove tenere gli eventi per tornare a prima. */
export interface HistoryEntry {
  keep: number;
  /** "Si annulla …" */
  label: string;
  text: string;
  detail: string;
}

/**
 * Tutto quello che ha cambiato la partita, dal primo fatto all'ultimo. Lo legge chi conduce, che
 * gioca: di vendite e scambi dice quante carte sono, non quali.
 */
export function historyOf(events: MercanteEvent[]): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  const count = (n: number) => (n === 1 ? "1 carta" : `${n} carte`);
  let lot: number | null = null;
  let open: Trade[] = [];
  let deals = 0;
  replay(events, (s, i) => {
    const e = events[i];
    const name = (id: string | null) => s.players.find((p) => p.id === id)?.name ?? "";
    const label = UNDO_LABEL[e.type];
    const add = (text: string, detail = "", keep = i) => out.push({ keep, label: label!, text, detail });
    const done = Object.values(s.tradeCount).reduce((a, b) => a + b, 0);
    if (e.type === "sold") add(`Lotto ${lot} a ${name(e.playerId)}`, `${count(e.cards.length)} per ${formatCents(e.cents)}`);
    else if (e.type === "unsold") add(`Lotto ${lot} rimesso nel mazzo`, "Nessuno ha offerto");
    else if (e.type === "split_changed") add("Premi cambiati", `${e.split.join(" · ")} %${e.foolRefund ? ", il tonto riprende l'ingresso" : ""}`);
    else if (e.type === "called") add(`Uscita: ${CARDS[e.card - 1].name}`, `Era di ${name(ownerOf(s, e.card))}`);
    else if (e.type === "calls_skipped") add("Saltati ai premi", `${count(e.cards.length)} girate insieme`);
    else if (e.type === "prize_revealed")
      add(
        s.prizes
          .slice(-e.cards.length)
          .map((r) => PRIZE_LABEL[r.prize])
          .join(" e "),
        s.prizes
          .slice(-e.cards.length)
          .map((r) => `${name(r.playerId)} con ${CARDS[r.card - 1].name}`)
          .join(", "),
      );
    else if (e.type === "trade_accepted" && done > deals) {
      // le accettazioni arrivate tardi non hanno cambiato niente: non sono nello storico
      const t = open.find((x) => x.id === e.id)!;
      const side = (cards: number[], cents: number) => [cards.length > 0 ? count(cards.length) : "", cents > 0 ? formatCents(cents) : ""].filter(Boolean).join(" e ") || "niente";
      const before = events[i - 1];
      // uno scambio registrato da chi conduce è proposta + accettazione: via tutte e due
      const pair = before.type === "trade_offered" && before.id === e.id;
      add(`Scambio tra ${name(t.playerId)} e ${name(t.to)}`, `${side(t.give, t.cents)} per ${side(t.take, -t.cents)}`, pair ? i - 1 : i);
    }
    lot = s.lot;
    open = [...s.trades];
    deals = done;
  });
  return out;
}

/** Cosa toglie "annulla": l'ultima cosa dello storico (le offerte arrivate dopo se ne vanno con lei). */
export function undoPoint(events: MercanteEvent[]): { keep: number; label: string } | null {
  const last = events.length > 0 ? historyOf(events).at(-1) : undefined;
  return last ? { keep: last.keep, label: last.label } : null;
}

/** Di chi è una carta; null se è ancora da vendere. */
export function ownerOf(s: MercanteState, card: number): string | null {
  return s.players.find((p) => s.hands[p.id].includes(card))?.id ?? null;
}

/**
 * Se tutti sanno di chi è questa carta: perché l'ha mostrata, perché è uscita o ha vinto, o perché la
 * partita è finita. Altrimenti la vede solo chi ce l'ha.
 */
export const isFaceUp = (s: MercanteState, card: number) => s.phase === "fine" || s.shown.includes(card) || s.called.includes(card) || s.prizes.some((p) => p.card === card);
export const canSee = (s: MercanteState, card: number, viewer: string | null) => isFaceUp(s, card) || (viewer !== null && ownerOf(s, card) === viewer);

/** Carte ancora in gioco di un giocatore: quelle non ancora uscite a vuoto. */
export const aliveCards = (s: MercanteState, playerId: string) => s.hands[playerId].filter((c) => !s.called.includes(c));

export const balanceOf = (s: MercanteState, playerId: string) => s.won[playerId] - s.spent[playerId] + s.tradeNet[playerId];

/** Chi paga chi, se nessuno ha messo i soldi sul tavolo durante la partita. Solo a partita finita. */
export function transfersOf(s: MercanteState): Transfer[] {
  return simplifyDebts(Object.fromEntries(s.players.map((p) => [p.id, balanceOf(s, p.id)])));
}
