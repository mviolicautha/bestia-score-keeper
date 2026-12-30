/** La fiera vista dal proprio posto: chi siede dove, le proprie carte in mano e cosa si sta indicando. Senza niente da disegnare. */
import { seating, type Seating } from "@/components/tavolo3d/scena";
import { PRIZES, aliveCards, isFaceUp, ownerOf, type MercanteState, type Prize } from "../engine";
import { CARD, type Place } from "./posti";

/** Il lato del tavolo verso chi guarda, quello che sulla TV resta libero. */
export const MY_ANGLE = Math.PI;

/** Io davanti al banco del mercante, gli altri attorno nell'ordine del giro. `angles` come i giocatori. */
export function seatsFrom(n: number, me: number): Seating {
  const { angles, radius, extra } = seating(Math.max(1, n - 1), false), round = [...angles].sort((a, b) => b - a);
  return { angles: Array.from({ length: n }, (_, i) => (i === me ? MY_ANGLE : round[(i - me - 1 + n) % n])), radius, extra };
}

/** Un riquadro dello schermo: centro, larghezza e altezza, dal centro dello schermo in mezze altezze. */
export interface Frame { x: number; y: number; w: number; h: number }
/** Una carta nel riquadro: centro, altezza (parte dello schermo) e quanto è girata, per il ventaglio. */
export interface Held { x: number; y: number; h: number; roll: number }

const PER_ROW = 9, SHIFT = 0.46;
/** `n` carte tenute in mano: in fila, a ventaglio, e su più file quando sono tante. */
export function handIn(box: Frame, n: number): Held[] {
  const rows = Math.max(1, Math.ceil(n / PER_ROW)), ratio = CARD.w / CARD.h;
  const h = Math.min(box.h / (1 + (rows - 1) * SHIFT), box.w / ratio / Math.min(n || 1, 2.2)), w = h * ratio;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor((i * rows) / n), first = Math.ceil((row * n) / rows), count = Math.ceil(((row + 1) * n) / rows) - first;
    const k = i - first - (count - 1) / 2, step = count < 2 ? 0 : Math.min(w * 1.05, (box.w - w) / (count - 1)), bend = count < 2 ? 0 : k / count;
    const top = box.y + (h * (rows - 1) * SHIFT) / 2;
    return { x: box.x + k * step, y: top - row * h * SHIFT - bend * bend * h * 0.16, h: h / 2, roll: -bend * 0.14 };
  });
}

/** Carte in primo piano: affiancate o a griglia, come vengono più grandi. */
export function gridIn(box: Frame, n: number): Held[] {
  const ratio = CARD.w / CARD.h, gap = 1.06;
  const best = Array.from({ length: n }, (_, k) => k + 1)
    .map((cols) => ({ cols, rows: Math.ceil(n / cols), h: Math.min(box.h / Math.ceil(n / cols), box.w / cols / ratio) / gap }))
    .reduce((a, b) => (b.h > a.h + 0.001 ? b : a));
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / best.cols), count = Math.min(best.cols, n - row * best.cols), step = best.h * gap;
    return { x: box.x + ((i % best.cols) - (count - 1) / 2) * step * ratio, y: box.y - (row - (best.rows - 1) / 2) * step, h: best.h / 2, roll: 0 };
  });
}

/** Quello che si indica con il dito. Di una carta coperta si sa solo di chi è: quale sia non esce mai da qui. */
export type Thing =
  | { kind: "carta"; card: number; owner: string | null; mine: boolean; out: boolean }
  | { kind: "coperta"; owner: string }
  | { kind: "lotto" }
  | { kind: "mazzo" }
  | { kind: "secondo mazzo" }
  | { kind: "premio"; prize: Prize; card: number | null };

export function thingAt(s: MercanteState, me: string, card: number, place: Place): Thing {
  if (place.zone === "mazzo" || place.zone === "lotto") return { kind: place.zone };
  const owner = ownerOf(s, card)!, mine = owner === me, up = isFaceUp(s, card);
  if (mine || up) return { kind: "carta", card, owner, mine, out: s.called.includes(card) };
  return { kind: "coperta", owner };
}
/** Una delle ultime in gioco: si vede, ma di chi è si sa solo se l'ha mostrata o è la propria. */
export const lastThing = (s: MercanteState, me: string, card: number): Thing => {
  const owner = ownerOf(s, card), known = owner === me || isFaceUp(s, card);
  return { kind: "carta", card, owner: known ? owner : null, mine: owner === me, out: false };
};
export const prizeThing = (s: MercanteState, i: number): Thing => ({ kind: "premio", prize: PRIZES[i], card: s.prizes.find((r) => r.prize === PRIZES[i])?.card ?? null });
export const sameThing = (a: Thing | null, b: Thing | null) => JSON.stringify(a) === JSON.stringify(b);

/** Le proprie carte da tenere in mano: finché si gioca; con i premi stanno in vista insieme alle altre. */
export const inHand = (s: MercanteState, me: string | null) =>
  me !== null && (s.phase === "asta" || s.phase === "conta") ? aliveCards(s, me) : [];
