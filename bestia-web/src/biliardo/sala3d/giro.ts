/** Attorno al tavolo: dove ci si mette per tirare, dove si aspetta, e la strada per andarci senza passare dal panno. */
import { HALF_L, HALF_W, type Point } from "../table";
import { OUT_X, OUT_Z } from "./misure";

/** Gli angoli del giro: archi larghi uguali per tutti, qualunque sia la distanza dal tavolo. */
const ARC = 0.7;
const SIDES = [2 * OUT_X, ARC, 2 * OUT_Z, ARC, 2 * OUT_X, ARC, 2 * OUT_Z, ARC];
export const LOOP = SIDES.reduce((a, b) => a + b, 0);

/** Un posto fuori dal tavolo: quanto si è girato attorno, e quanto si è lontani dal bordo. */
export interface Spot { u: number; off: number }

/** Lo spot nelle coordinate del tavolo (x per il lungo, y per il largo). In senso antiorario, dall'angolo in basso a sinistra. */
export function pointOf({ u, off }: Spot): Point {
  let t = ((u % LOOP) + LOOP) % LOOP, i = 0;
  while (t > SIDES[i]) t -= SIDES[i++];
  const [x, y] = [OUT_X, OUT_Z];
  if (i === 0) return [-x + t, -y - off];
  if (i === 2) return [x + off, -y + t];
  if (i === 4) return [x - t, y + off];
  if (i === 6) return [-x - off, y - t];
  const corner = ([[x, -y], [x, y], [-x, y], [-x, -y]] as const)[(i - 1) / 2], a = -Math.PI / 2 + ((i - 1) / 2) * (Math.PI / 2) + (t / ARC) * (Math.PI / 2);
  return [corner[0] + Math.cos(a) * off, corner[1] + Math.sin(a) * off];
}

/** Il contrario: il punto deve stare fuori dal tavolo. */
export function spotOf([px, py]: Point): Spot {
  const [x, y] = [OUT_X, OUT_Z], start = (i: number) => SIDES.slice(0, i).reduce((a, b) => a + b, 0);
  const arc = (i: number, cx: number, cy: number) => {
    const a = Math.atan2(py - cy, px - cx) + Math.PI / 2 - ((i - 1) / 2) * (Math.PI / 2), turn = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return { u: start(i) + (Math.min(turn, Math.PI / 2) / (Math.PI / 2)) * ARC, off: Math.hypot(px - cx, py - cy) };
  };
  if (px > x && py < -y) return arc(1, x, -y);
  if (px > x && py > y) return arc(3, x, y);
  if (px < -x && py > y) return arc(5, -x, y);
  if (px < -x && py < -y) return arc(7, -x, -y);
  const sides = [{ u: px + x, off: -y - py, i: 0 }, { u: py + y, off: px - x, i: 2 }, { u: x - px, off: py - y, i: 4 }, { u: y - py, off: -x - px, i: 6 }];
  const best = sides.sort((a, b) => b.off - a.off)[0];
  return { u: start(best.i) + best.u, off: best.off };
}

/** Quanta strada da uno spot all'altro, dalla parte più corta (+ antiorario). */
export const wayTo = (from: number, to: number) => ((((to - from) % LOOP) + LOOP * 1.5) % LOOP) - LOOP / 2;

/** Quanto è lontano il bordo del piano di gioco da `p`, andando verso `dir`. */
export const edgeFrom = ([x, y]: Point, [dx, dy]: Point) => Math.min(dx > 0 ? (HALF_L - x) / dx : dx < 0 ? (-HALF_L - x) / dx : Infinity, dy > 0 ? (HALF_W - y) / dy : dy < 0 ? (-HALF_W - y) / dy : Infinity);

/** Dal bordo del tavolo al bacino di chi si china. */
const CLOSE = 0.13;
/** Fin dove arrivano, dal bacino, la mano del ponte e quella che impugna. */
const BRIDGE = 0.68, GRIP = 0.5;
/** Dal ponte all'altra mano. */
export const SPREAD = 0.5;
const over = (x: number) => Math.max(0, x);

/** Quanto è scomodo tirare da `p` con il ponte a `back` metri dalla bianca. */
function strain(p: Point, cue: Point, dir: Point, back: number): number {
  const far = (t: number) => Math.hypot(cue[0] - dir[0] * t - p[0], cue[1] - dir[1] * t - p[1]);
  return over(far(back) - BRIDGE) * 7 + over(0.3 - far(back)) * 3 + over(far(back + SPREAD) - GRIP) * 6 + (back - 0.22) * 1.3;
}
/** Dove appoggiare il ponte: vicino alla bianca, se ci si arriva. */
export function bridgeFrom(p: Point, cue: Point, dir: Point): number {
  let best = 0.22, cost = Infinity;
  for (let t = 0.22; t < 1.3; t += 0.02) {
    const c = strain(p, cue, dir, t);
    if (c < cost) [cost, best] = [c, t];
  }
  return best;
}

/** Dove ci si mette per tirare: dietro la bianca, o di fianco al tavolo dove le mani arrivano alla stecca. */
export function shootingSpot(cue: Point, dir: Point): Spot {
  const left: Point = [-dir[1], dir[0]];
  let best: Spot = { u: 0, off: CLOSE }, cost = Infinity;
  for (let i = 0; i < 160; i++) {
    const s = { u: (i / 160) * LOOP, off: CLOSE }, p = pointOf(s), behind = (cue[0] - p[0]) * dir[0] + (cue[1] - p[1]) * dir[1], side = (p[0] - cue[0]) * left[0] + (p[1] - cue[1]) * left[1];
    // La stecca passa alla destra del corpo; e davanti alla bianca non ci si mette mai.
    const c = strain(p, cue, dir, bridgeFrom(p, cue, dir)) + Math.abs(side - 0.14) * (side < 0.05 ? 1.1 : 0.6) + over(0.25 - behind) * 5;
    if (c < cost) [cost, best] = [c, s];
  }
  return best;
}

/** Posti d'attesa: uno per ogni omino che non tira, lontano da chi tira e da `avoid` (la camera). */
export function waitingSpots(count: number, shooter: number, avoid: number | null): Spot[] {
  const out: Spot[] = [], far = (a: number, b: number) => Math.abs(wayTo(a, b));
  const seats = Array.from({ length: 16 }, (_, i) => ({ u: ((i + 0.5) / 16) * LOOP, off: 0.62 }));
  for (let k = 0; k < count; k++) {
    const worth = (s: Spot) => Math.min(far(s.u, shooter), 2.6) + (avoid === null ? 0 : Math.min(far(s.u, avoid), 1.9) * 1.3) + Math.min(...out.map((o) => far(o.u, s.u)), 1.1) * 2;
    out.push([...seats].sort((a, b) => worth(b) - worth(a))[0]);
  }
  return out;
}
