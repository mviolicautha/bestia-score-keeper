/**
 * La pista: dove passa, quanto è larga, quanto sale e cosa c'è sopra (turbo, rampe, casse, rotatorie). Ogni punto si dice
 * anche con `s`, i metri fatti dal traguardo, e `d`, quanto si sta a destra della mezzeria. Metri: x verso est, z verso sud,
 * y in alto; l'angolo 0 guarda a +z, e girando a destra scende. Niente disegno qui: la scena legge le stesse misure.
 */
import { GROUND, ISLANDS, LINE, STREETS } from "./camucia/pista";

const { abs, atan2, ceil, cos, floor, hypot, max, min, sin, sqrt } = Math;
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Angolo tra -π e π. */
export const turnOf = (a: number) => atan2(sin(a), cos(a));

const N = LINE.length, at = (i: number) => LINE[((i % N) + N) % N];
/** I tratti tra un punto e l'altro, con la direzione di marcia. */
const LEGS = LINE.map(([x, z], i) => { const [a, b] = at(i + 1), long = hypot(a - x, b - z); return { x, z, tx: (a - x) / long, tz: (b - z) / long, long, s: 0 }; });
LEGS.forEach((l, i) => { l.s = i ? LEGS[i - 1].s + LEGS[i - 1].long : 0; });
/** Quanto è lungo un giro. */
export const LAP = LEGS[N - 1].s + LEGS[N - 1].long;
export const wrap = (s: number) => ((s % LAP) + LAP) % LAP;
/** Da `a` a `b` per la strada più corta: negativo se è dietro. */
export const gap = (a: number, b: number) => { const d = wrap(b - a); return d > LAP / 2 ? d - LAP : d; };

export interface Spot { /** Tratto. */ i: number; s: number; d: number; /** Direzione di marcia. */ tx: number; tz: number; /** Fin dove si può andare a sinistra e a destra. */ left: number; right: number }
/** Dov'è un punto lungo la pista. Con `near` (il tratto di prima) si cerca solo lì attorno: due strade vicine non si confondono. */
export function locate(x: number, z: number, near?: number): Spot {
  let best = Infinity, leg = 0, along = 0;
  const from = near === undefined ? 0 : near - 10, to = near === undefined ? N : near + 11;
  for (let k = from; k < to; k++) {
    const i = ((k % N) + N) % N, l = LEGS[i], u = clamp((x - l.x) * l.tx + (z - l.z) * l.tz, 0, l.long), d = hypot(x - l.x - l.tx * u, z - l.z - l.tz * u);
    if (d < best - 1e-9) { best = d; leg = i; along = u; }
  }
  const l = LEGS[leg], k = along / l.long, n = LEGS[(leg + 1) % N], p = LEGS[(leg - 1 + N) % N];
  // La direzione cambia piano piano, non a ogni spigolo.
  const a = k < 0.5 ? 0.5 - k : k - 0.5, o = k < 0.5 ? p : n, tx = l.tx * (1 - a) + o.tx * a, tz = l.tz * (1 - a) + o.tz * a, t = hypot(tx, tz);
  const q = at(leg), r = at(leg + 1);
  return { i: leg, s: l.s + along, d: -(x - l.x) * l.tz + (z - l.z) * l.tx, tx: tx / t, tz: tz / t, left: q[2] + (r[2] - q[2]) * k, right: q[3] + (r[3] - q[3]) * k };
}
/** Il punto a `s` metri dal traguardo, `d` a destra della mezzeria. */
export function spotAt(s: number, d = 0): { x: number; z: number; tx: number; tz: number; yaw: number; left: number; right: number; /** A destra senza contare le rotatorie. */ road: number } {
  const w = wrap(s);
  let i = min(N - 1, floor((w / LAP) * N));
  while (i < N - 1 && LEGS[i + 1].s <= w) i++;
  while (i > 0 && LEGS[i].s > w) i--;
  const l = LEGS[i], k = (w - l.s) / l.long, a = LEGS[(i - 1 + N) % N], b = LEGS[(i + 1) % N];
  const j = k < 0.5 ? 0.5 - k : k - 0.5, o = k < 0.5 ? a : b, x = l.tx * (1 - j) + o.tx * j, z = l.tz * (1 - j) + o.tz * j, t = hypot(x, z), tx = x / t, tz = z / t, p = at(i), q = at(i + 1);
  return { x: l.x + l.tx * l.long * k - tz * d, z: l.z + l.tz * l.long * k + tx * d, tx, tz, yaw: atan2(tx, tz), left: p[2] + (q[2] - p[2]) * k, right: p[3] + (q[3] - p[3]) * k, road: p[4] + (q[4] - p[4]) * k };
}

/** La pendenza vera di Camucia, in metri sopra il traguardo: una curva liscia che passa vicino alle quote. */
export function ground(x: number, z: number): number {
  const { rows, step } = GROUND, u = clamp((x - GROUND.x) / step, 1, rows[0].length - 2.001), v = clamp((z - GROUND.z) / step, 1, rows.length - 2.001), i = floor(u), j = floor(v);
  const w = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(u - i), b = w(v - j);
  let y = 0;
  for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) y += rows[j - 1 + n][i - 1 + m] * a[m] * b[n];
  return y / 100;
}

/** Una rampa di legno: comincia a `s`, è lunga `long`, larga `half` per parte e finisce alta `high`. */
export interface Ramp { s: number; d: number; half: number; long: number; high: number }
export const RAMPS: readonly Ramp[] = [
  { s: 232, d: 0, half: 2.3, long: 5.5, high: 1.05 }, { s: 648, d: 0.4, half: 2.6, long: 6, high: 1.35 }, { s: 884, d: -1, half: 2, long: 5, high: 0.95 }, { s: 1062, d: 0.6, half: 2.3, long: 5.5, high: 1.1 },
];
/** Strisce che danno il turbo. */
export const PADS: readonly { s: number; d: number }[] = [{ s: 52, d: 2.6 }, { s: 122, d: 31 }, { s: 196, d: -2.4 }, { s: 318, d: 1.6 }, { s: 476, d: -2.6 }, { s: 612, d: 2.4 }, { s: 742, d: -2 }, { s: 842, d: 2 }, { s: 1018, d: -2.6 }];
export const PAD = { long: 4.2, half: 1.25 } as const;
/** Le casse con dentro un oggetto, a file. */
export const CRATES: readonly { s: number; d: number }[] = [
  ...[[158, [-3.6, -1.2, 1.2, 3.6]], [352, [-2.6, 0, 2.6]], [522, [-3.4, -1.1, 1.1, 3.4]], [706, [-2.8, 0, 2.8]], [926, [-3, -1, 1, 3]], [1112, [-3, 0, 3]]].flatMap(([s, ds]) => (ds as number[]).map((d) => ({ s: s as number, d }))),
  { s: 116, d: 28.2 }, { s: 116, d: 31.6 },
];
/** In che via si è, a tanti metri dal traguardo. */
export const streetAt = (s: number) => { const k = ((s % LAP) + LAP) % LAP; return STREETS.findLast(([from]) => from <= k)?.[1] ?? STREETS[0][1]; };
/** Le isole delle rotatorie: ci si gira attorno da una parte o dall'altra. */
export const ROUNDS = ISLANDS.map(([x, z, r, out]) => ({ x, z, r, out }));

/** Quanto alza la rampa in quel punto. */
function ramp(s: number, d: number): number {
  for (const r of RAMPS) {
    const u = gap(r.s, s);
    if (u >= 0 && u <= r.long && abs(d - r.d) <= r.half) return (u / r.long) ** 1.25 * r.high;
  }
  return 0;
}
/** Quanto è alta la pista, rampe comprese. */
export const surface = (x: number, z: number, p: Pick<Spot, "s" | "d">) => ground(x, z) + ramp(p.s, p.d);

/** La linea migliore: quanto stare a destra della mezzeria, punto per punto. Si tira come un elastico dentro alla strada. */
const RACE = (() => {
  const d = new Float64Array(N), pos = (i: number): [number, number] => { const k = ((i % N) + N) % N, l = LEGS[k], p = LEGS[(k - 1 + N) % N], tx = (l.tx + p.tx) / 2, tz = (l.tz + p.tz) / 2, t = hypot(tx, tz); return [l.x - (tz / t) * d[k], l.z + (tx / t) * d[k]]; };
  for (let turn = 0; turn < 900; turn++)
    for (let i = 0; i < N; i++) {
      const [ax, az] = pos(i - 4), [bx, bz] = pos(i + 4), [x, z] = pos(i), l = LEGS[i], want = d[i] + (-((ax + bx) / 2 - x) * l.tz + ((az + bz) / 2 - z) * l.tx) * 0.5;
      d[i] = clamp(want, -(at(i)[2] - 1.5), at(i)[4] - 1.5);
    }
  return d;
})();
export function raceLine(s: number): number {
  const u = (wrap(s) / LAP) * N, i = floor(u) % N, k = u - floor(u);
  return RACE[i] * (1 - k) + RACE[(i + 1) % N] * k;
}
/** Di quanto gira la strada tra `s` e `s + reach`: positivo a destra. */
export const bend = (s: number, reach: number) => -turnOf(spotAt(s + reach).yaw - spotAt(s).yaw);

/** I posti in griglia, dal primo all'ultimo. */
export const gridAt = (i: number) => spotAt(-5 - i * 3.6, i % 2 ? 2 : -2);
/** I punti della pista, per la piantina. */
export const OUTLINE: readonly (readonly [number, number])[] = Array.from({ length: ceil(LAP / 8) }, (_, i) => { const p = spotAt((i * LAP) / ceil(LAP / 8)); return [p.x, p.z]; });

/** Porta dentro alla pista un tondo di raggio `r`. Dice contro cosa ha sbattuto: la direzione che va verso il muro. */
export function fence(p: { x: number; z: number }, r: number, near?: number): { spot: Spot; nx: number; nz: number } | null {
  let spot = locate(p.x, p.z, near), nx = 0, nz = 0;
  const over = spot.d - (spot.right - r), under = -spot.d - (spot.left - r);
  if (over > 0 || under > 0) {
    const k = over > 0 ? 1 : -1, by = max(over, under);
    nx = -spot.tz * k; nz = spot.tx * k;
    p.x -= nx * by; p.z -= nz * by;
  }
  for (const o of ROUNDS) {
    const dx = p.x - o.x, dz = p.z - o.z, q = dx * dx + dz * dz, want = o.r + r;
    if (q >= want * want) continue;
    const d = sqrt(q) || 1e-6;
    nx = -dx / d; nz = -dz / d;
    p.x = o.x - nx * want; p.z = o.z - nz * want;
  }
  if (!nx && !nz) return null;
  spot = locate(p.x, p.z, spot.i);
  return { spot, nx, nz };
}
