/**
 * Quanto si vede della strada. In verticale e in orizzontale deve valere uguale: `AHEAD` metri davanti al kart, su ogni
 * schermo, si vedono gli stessi `WIDE` metri da un lato all'altro. In verticale lo schermo è stretto e tutto viene più
 * piccolo: la camera sta più in alto, così la strada davanti prende in altezza gli stessi punti che in orizzontale.
 */
const { atan, log, max, min, tan } = Math;
export const AHEAD = 16, WIDE = 31;
export interface Frame { /** Campo verticale, in gradi. */ fov: number; /** Quanto sta dietro e sopra al kart (metri). */ back: number; up: number; /** Dove guarda: quanto davanti al kart. */ aim: number }
/** `aspect` è larghezza diviso altezza. */
export function framing(aspect: number): Frame {
  const k = max(0, min(1, log(aspect / 0.5) / log(1.9 / 0.5))), back = 9.4 - 2.6 * k;
  return { fov: (atan(WIDE / 2 / (AHEAD + back) / aspect) * 360) / Math.PI, back, up: 5.5 - 3.05 * k, aim: 5.5 - 0.5 * k };
}
/** Sotto l'arco della partenza restano liberi questi metri: in verticale la camera ci passa sotto a ogni giro, e deve starci. */
export const GATE = 6.3;
/** Quanti metri si vedono da sinistra a destra, a `ahead` metri davanti al kart. */
export const seen = (aspect: number, ahead = AHEAD) => { const f = framing(aspect); return 2 * tan((f.fov * Math.PI) / 360) * aspect * (f.back + ahead); };
