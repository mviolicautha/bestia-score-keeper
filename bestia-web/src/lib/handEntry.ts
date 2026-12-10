import { handPayouts, previewEvent, type GameEvent, type GameState, type PlayerId, type WinnerGroup } from "@/engine";

/**
 * L'inserimento di una mano da parte del master: prima si toccano i vincitori, poi le bestie.
 * Funzioni pure: la pagina tiene lo stato e mostra quello che dice `view`.
 */
export type HandEntry =
  | { step: "idle" }
  | { step: "winners"; groups: PlayerId[][]; major: number | null; linking: boolean }
  | { step: "losers"; winners: WinnerGroup[]; groups: PlayerId[][]; linking: boolean };

export const IDLE: HandEntry = { step: "idle" };

/** Al massimo 3 vincitori (o società): una presa a testa. */
export const MAX_WINNER_GROUPS = 3;

export type TapResult =
  | { kind: "ok"; entry: HandEntry }
  /** Il giocatore ha vinto una parte del piatto: serve la conferma che è andato anche in bestia. */
  | { kind: "confirm" }
  | { kind: "rejected"; message: string };

/** Come si segna un posto: gruppo (per il colore), etichetta (1/3, 2/3, 3/3, B) e lato. */
export interface SeatMark {
  group: number;
  label: string;
  side: "win" | "loss";
}

export interface HandEntryView {
  /** Si sta inserendo una mano (i tocchi selezionano, non aprono la scheda del giocatore). */
  selecting: boolean;
  marks: Record<PlayerId, SeatMark>;
  /** Quanto vince/paga ciascuno con la selezione attuale. */
  preview: Record<PlayerId, number>;
  /** Il piatto che si forma dopo la mano (con il piatto diviso: quello per dopo). */
  nextPot: number | null;
  /** Con il piatto diviso che continua: quanto vale la prossima mano divisa, messa compresa. */
  nextSplitHandPot: number | null;
  /** Si può andare avanti (dai vincitori) o chiudere la mano (dalle bestie). */
  canNext: boolean;
  /** In modalità società: il gruppo a cui si unisce il prossimo tocco. */
  linkTarget: PlayerId[] | null;
  /** Nel passo delle bestie: l'evento da registrare. */
  event: Extract<GameEvent, { type: "hand_played" }> | null;
}

const SHARE_LABEL: Record<number, string> = { 1: "1/3", 2: "2/3", 3: "3/3" };

/** Aggiunge/toglie un giocatore dai gruppi. Con `linking` lo unisce all'ultimo gruppo (società). */
function toggleIn(groups: PlayerId[][], id: PlayerId, linking: boolean, maxGroups: number): PlayerId[][] | null {
  if (groups.some((g) => g.includes(id))) {
    return groups.map((g) => g.filter((x) => x !== id)).filter((g) => g.length > 0);
  }
  if (linking && groups.length > 0) return [...groups.slice(0, -1), [...groups[groups.length - 1], id]];
  if (groups.length >= maxGroups) return null;
  return [...groups, [id]];
}

/** Le prese dei vincitori: uno solo 3, tre gruppi 1 a testa, due gruppi 2+1 (serve sapere chi ne ha fatte 2). */
export function winnersFrom(groups: PlayerId[][], major: number | null): WinnerGroup[] | null {
  if (groups.length === 1) return [{ playerIds: groups[0], tricks: 3 }];
  if (groups.length === 3) return groups.map((g) => ({ playerIds: g, tricks: 1 }));
  if (groups.length === 2 && major !== null) {
    return groups.map((g, i) => ({ playerIds: g, tricks: i === major ? 2 : 1 }));
  }
  return null;
}

/** «Gioca mano»: si comincia dai vincitori. */
export const start = (): HandEntry => ({ step: "winners", groups: [], major: null, linking: false });

export function tap(entry: HandEntry, id: PlayerId, opts: { confirmed?: boolean } = {}): TapResult {
  if (entry.step === "idle") return { kind: "ok", entry };
  if (entry.step === "winners") {
    const groups = toggleIn(entry.groups, id, entry.linking, MAX_WINNER_GROUPS);
    if (!groups) return { kind: "rejected", message: "Al massimo 3 vincitori (o società): una presa a testa." };
    // cambiano i gruppi: chi ha fatto 2 prese va richiesto di nuovo
    return { kind: "ok", entry: { ...entry, groups, major: groups.length === entry.groups.length ? entry.major : null } };
  }
  const isWinner = entry.winners.some((g) => g.playerIds.includes(id));
  const alreadyLoser = entry.groups.some((g) => g.includes(id));
  if (isWinner && !alreadyLoser && !opts.confirmed) return { kind: "confirm" };
  return { kind: "ok", entry: { ...entry, groups: toggleIn(entry.groups, id, entry.linking, Infinity)! } };
}

export function toggleLink(entry: HandEntry): HandEntry {
  return entry.step === "idle" ? entry : { ...entry, linking: !entry.linking };
}

/** Con due vincitori: chi ha fatto 2 prese. */
export function pickMajor(entry: HandEntry, index: number): HandEntry {
  return entry.step === "winners" ? { ...entry, major: index } : entry;
}

/** Dai vincitori alle bestie (se le prese sono chiare). Il passo delle bestie si chiude registrando l'evento. */
export function next(entry: HandEntry): HandEntry {
  if (entry.step !== "winners") return entry;
  const winners = winnersFrom(entry.groups, entry.major);
  return winners ? { step: "losers", winners, groups: [], linking: false } : entry;
}

/** Indietro: dalle bestie ai vincitori (le bestie selezionate si perdono), dai vincitori si annulla la mano. */
export function back(entry: HandEntry): HandEntry {
  if (entry.step === "winners") return IDLE;
  if (entry.step === "losers") {
    const major = entry.winners.findIndex((w) => w.tricks === 2);
    return { step: "winners", groups: entry.winners.map((w) => w.playerIds), major: major >= 0 ? major : null, linking: false };
  }
  return entry;
}

export function view(entry: HandEntry, state: GameState): HandEntryView {
  const out: HandEntryView = {
    selecting: entry.step !== "idle",
    marks: {},
    preview: {},
    nextPot: null,
    nextSplitHandPot: null,
    canNext: false,
    linkTarget: null,
    event: null,
  };
  if (entry.step === "idle") return out;
  if (entry.linking && entry.groups.length > 0) out.linkTarget = entry.groups[entry.groups.length - 1];

  if (entry.step === "winners") {
    const winners = winnersFrom(entry.groups, entry.major);
    entry.groups.forEach((g, gi) => {
      const label = winners ? SHARE_LABEL[winners[gi].tricks] : String(gi + 1);
      for (const id of g) out.marks[id] = { group: gi, label, side: "win" };
    });
    if (winners) out.preview = handPayouts(state, winners, []).payouts;
    out.canNext = winners !== null;
    return out;
  }

  entry.groups.forEach((g, gi) => {
    for (const id of g) out.marks[id] = { group: gi, label: "B", side: "loss" };
  });
  out.preview = handPayouts(state, entry.winners, entry.groups).payouts;
  out.event = { type: "hand_played", winners: entry.winners, losers: entry.groups };
  out.canNext = true;
  // i piatti dopo la mano, calcolati dal motore: con il piatto diviso le bestie vanno nel piatto
  // che si sta formando e la messa sulla prossima mano divisa (o sul nuovo piatto se era l'ultima)
  const after = previewEvent(state, out.event)?.state;
  if (after) {
    out.nextPot = after.split ? after.split.nextPotCents : after.potCents;
    if (after.split) out.nextSplitHandPot = after.potCents;
  }
  return out;
}
