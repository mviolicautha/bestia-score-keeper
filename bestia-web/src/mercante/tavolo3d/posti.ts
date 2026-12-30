/** Dove sta ogni carta sul tavolo della fiera, a seconda di com'è la partita. Misure in metri, senza niente da disegnare. */
import { DECK_SIZE, ownerOf, type MercanteState } from "../engine";

export const CARD = { w: 0.13, h: 0.208 };
/** Le carte mostrate sono un po' più grandi: si devono riconoscere da lontano. */
export const SHOWN_SIZE = 1.6;

export type Place =
  /** Ancora da vendere: `i` dal fondo del mazzo. */
  | { zone: "mazzo"; i: number }
  /** Nel lotto all'asta, sempre tre finché ce ne sono tre: quante sono davvero non si deve capire. */
  | { zone: "lotto"; i: number; n: number }
  /** Davanti a un giocatore, coperta o mostrata; `x` lungo il bordo del tavolo, da sinistra per chi è seduto, `i` quante ne ha sotto. */
  | { zone: "mano"; seat: number; x: number; i: number; up: boolean }
  /** Già uscita, nel mucchio in mezzo. */
  | { zone: "scarti"; i: number };

/** Quanto spazio ha davanti ogni giocatore, con i posti a `gap` radianti l'uno dall'altro. */
export const roomFor = (gap: number, r: number) => Math.min(0.95, gap * r * 0.86);

/** `n` cose larghe `w` in fila al centro, distanti `step` o meno se non ci stanno. */
const inRow = (n: number, room: number, w: number, step: number) => {
  const d = n < 2 ? 0 : Math.min(step, (room - w) / (n - 1));
  return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * d);
};

/** `rooms`: spazio per le carte coperte e per quelle mostrate, che stanno più verso il centro. */
export function placesOf(s: MercanteState, rooms: { down: number; up: number }): Map<number, Place> {
  const out = new Map<number, Place>();
  const unsold = Array.from({ length: DECK_SIZE }, (_, i) => i + 1).filter((c) => ownerOf(s, c) === null);
  const lot = s.phase === "asta" ? Math.min(3, unsold.length) : 0;
  unsold.forEach((c, i) => {
    const k = i - (unsold.length - lot);
    out.set(c, k < 0 ? { zone: "mazzo", i } : { zone: "lotto", i: k, n: lot });
  });
  s.called.forEach((c, i) => out.set(c, { zone: "scarti", i }));
  s.players.forEach((p, seat) => {
    const alive = s.hands[p.id].filter((c) => !s.called.includes(c));
    const isUp = (c: number) => s.shown.includes(c) || s.prizes.some((r) => r.card === c);
    for (const up of [false, true]) {
      const cards = alive.filter((c) => isUp(c) === up), w = CARD.w * (up ? SHOWN_SIZE : 1);
      inRow(cards.length, up ? rooms.up : rooms.down, w, w * (up ? 1.04 : 0.5)).forEach((x, i) => out.set(cards[i], { zone: "mano", seat, x, i, up }));
    }
  });
  return out;
}
