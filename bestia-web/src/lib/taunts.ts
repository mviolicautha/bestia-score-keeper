import type { GameState, HistoryEntry, PlayerId } from "@/engine";
import { money } from "@/lib/report";
import { inStuff } from "@/lib/tvFacts";

/**
 * La frase per prendere in giro chi è appena andato in bestia, da mostrare sulla TV sotto la
 * scenetta. Si sceglie il fatto più notevole della serata (bestie di fila, quante stasera, quanto
 * ha pagato, se era in attivo e ora è in rosso, le carte date male…); se non c'è niente di
 * speciale, una frase generica. Pura e deterministica: la stessa mano dà sempre la stessa frase.
 */

/** Un piatto pagato vale "tanto" da questa quantità di messe in su. */
export const BIG_PAY_BETS = 10;
/** Il crollo conta se prima della mano era in attivo di almeno tante messe. */
const FALL_FROM_BETS = 5;

const ORDINALS = ["", "prima", "seconda", "terza", "quarta", "quinta", "sesta", "settima", "ottava", "nona", "decima"];
const ordinal = (n: number) => ORDINALS[n] ?? `${n}ª`;
/** Bestie della serata (di tutto il tavolo) da festeggiare. */
const MILESTONES = new Set([10, 20, 25, 30, 40, 50, 75, 100]);

/** Sceglie una variante in modo stabile, a seconda della mano e del giocatore. */
function pick(lines: string[], seed: number): string {
  return lines[Math.abs(seed) % lines.length];
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Chi è andato in bestia in questa voce della cronologia (vuoto se non è una mano con bestie). */
function losersOf(entry: HistoryEntry): PlayerId[] {
  const e = entry.event;
  if (e.type === "hand_played") return e.losers.flat();
  if (e.type === "misdeal") return entry.outcome.dealerBefore ? [entry.outcome.dealerBefore] : [];
  return [];
}

function winnersOf(entry: HistoryEntry): PlayerId[] {
  const e = entry.event;
  return e.type === "hand_played" ? e.winners.flatMap((g) => g.playerIds) : [];
}

const isHand = (entry: HistoryEntry) => entry.event.type === "hand_played" || entry.event.type === "misdeal";

interface Candidate {
  /** Più alto = più notevole. */
  score: number;
  line: string;
}

/**
 * La frase per la bestia della voce `index` (null se lì nessuno va in bestia).
 * Con più perdenti vince il fatto più notevole tra tutti.
 */
export function tauntAt(history: HistoryEntry[], index: number, state: GameState): string | null {
  const entry = history[index];
  if (!entry) return null;
  const losers = losersOf(entry);
  if (losers.length === 0) return null;

  const name = (id: PlayerId) => state.players.find((p) => p.id === id)?.name ?? "?";
  const misdeal = entry.event.type === "misdeal";
  const before = index > 0 ? history[index - 1].balances : {};
  const after = entry.balances;

  // la messa in vigore e le mani giocate prima di questa
  let bet = 0;
  const hands: HistoryEntry[] = [];
  for (let i = 0; i < index; i++) {
    const ev = history[i].event;
    if (ev.type === "game_started" || ev.type === "bet_changed") bet = ev.baseBetCents;
    if (isHand(history[i])) hands.push(history[i]);
  }
  const tableBestie = hands.reduce((n, h) => n + losersOf(h).length, 0) + losers.length;
  const prevHand = hands.at(-1);

  const candidates: Candidate[] = [];
  const add = (score: number, line: string) => candidates.push({ score, line });

  for (const id of losers) {
    const who = name(id);
    const seed = index * 7 + hash(who);
    // bestie di fila: si contano all'indietro le mani in cui è andato in bestia
    let row = 1;
    for (let i = hands.length - 1; i >= 0 && losersOf(hands[i]).includes(id); i--) row++;
    const tonight = hands.filter((h) => losersOf(h).includes(id)).length + 1;
    // come sulla TV: la messa del nuovo mazziere non fa parte di quanto ha pagato
    const messa = id === entry.outcome.dealerAfter && !misdeal ? bet : 0;
    const paid = Math.max(0, -((entry.outcome.deltas[id] ?? 0) + messa));
    const was = before[id] ?? 0;
    const now = after[id] ?? 0;

    if (misdeal) {
      add(100, pick([
        `${who} non ha nemmeno dato le carte e ha già perso. Talento.`,
        `Contare fino a tre: questo sconosciuto. Vero, ${who}?`,
        `${who}, le carte si danno una alla volta. Si impara da piccoli.`,
      ], seed));
    }
    if (row >= 3) {
      add(90 + row, pick([
        `${row} bestie di fila per ${who}. Qualcuno chiami un medico.`,
        `${who} è a ${row} bestie di fila: ormai ha l'abbonamento.`,
      ], seed));
    } else if (row === 2) {
      add(80, pick([
        `Due di fila per ${who}! Una non bastava.`,
        `${who} fa il bis. Nessuno l'aveva chiesto.`,
      ], seed));
    }
    if (bet > 0 && paid >= BIG_PAY_BETS * bet) {
      add(75 + paid / bet / 10, pick([
        `${who} ha appena pagato ${money(paid)}. Al bar fanno ${inStuff(paid)}: offre la casa.`,
        `${money(paid)} in un colpo solo. ${who}, con quei soldi ci uscivi a cena.`,
      ], seed));
    }
    if (bet > 0 && was >= FALL_FROM_BETS * bet && now < 0) {
      add(70, pick([
        `${who} era a ${money(was, true)}, adesso è a ${money(now, true)}. Bastava andare a dormire.`,
        `Da ${money(was, true)} a ${money(now, true)}: ${who} ha fatto tutto da solo.`,
      ], seed));
    }
    if (tonight >= 3) {
      add(60 + tonight, pick([
        `${capitalize(ordinal(tonight))} bestia della serata per ${who}. Ormai è uno stile di vita.`,
        `${who} è alla ${ordinal(tonight)} bestia stasera. Qualcuno tenga il conto al posto suo.`,
        `${capitalize(ordinal(tonight))} bestia per ${who}: la costanza va premiata.`,
      ], seed));
    }
    if (prevHand && winnersOf(prevHand).includes(id)) {
      add(50, pick([
        `${who} aveva vinto la mano prima. La gioia è durata poco.`,
        `Mano prima in festa, adesso in bestia: ${who} non si annoia mai.`,
      ], seed));
    }
    if (!prevHand) {
      add(45, pick([
        `Prima mano e ${who} è già in bestia. Partenza col botto.`,
        `${who} rompe il ghiaccio. Con la faccia.`,
      ], seed));
    }
    if (tonight === 2) {
      add(20, pick([`Seconda bestia stasera per ${who}. Siamo solo all'inizio.`, `${who} ci ha preso gusto: seconda bestia.`], seed));
    }
    add(0, pick([
      `${who}, il mazzo non ti vuole bene.`,
      `Coraggio ${who}, il prossimo giro va meglio. Forse.`,
      `${who} gioca per beneficenza, ed è giusto riconoscerlo.`,
      `Applausi per ${who}, che tiene in vita il piatto.`,
      `${who}: tanta volontà, poche prese.`,
      `${who} ha confuso la bestia con l'obiettivo della serata.`,
    ], seed));
  }

  if (losers.length >= 3) add(65, `Bestia di gruppo: ${losers.length} in un colpo solo. Il piatto ringrazia.`);
  else if (losers.length === 2) add(30, pick([`Doppia bestia: almeno si fanno compagnia.`, `In due in bestia. Mal comune, mezzo gaudio.`], index));
  if (MILESTONES.has(tableBestie)) add(40, `${capitalize(ordinal(tableBestie))} bestia della serata. Il tavolo è in gran forma.`);

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].line;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
