/**
 * La piazza: Piazza della Repubblica a Cortona, con le misure vere. La pianta degli edifici viene dai dati aperti di
 * OpenStreetMap (© OpenStreetMap contributors, ODbL) passati da Overture Maps. Qui ci sono muri e ripari, chi ci sbatte
 * contro, cosa ferma un colpo e che strada si fa per arrivarci. Metri: x verso est, z verso sud, y in alto.
 * Niente disegno qui: la scena legge le stesse misure.
 */

import { HEIGHTS, REACH, STEP } from "./quote";

export type Vec = readonly [number, number, number];
export type What = "spalletta" | "banco" | "tenda" | "cassa" | "botte" | "carro" | "fieno" | "tavolino" | "fioriera" | "ape";
/** Un ingombro: scatola (`hx`, `hz` mezze misure, girata di `turn` attorno a y) o cilindro (`r`), da `y0` a `y1` sopra dove poggia (`base`). */
export type Solid = { what: What; x: number; z: number; base: number; y0: number; y1: number } & ({ shape: "box"; hx: number; hz: number; turn: number } | { shape: "round"; r: number });

type Flat = readonly [number, number];
/**
 * Il giro della piazza, spigolo per spigolo. `h`: quanto è alta la facciata che parte da lì; 0 è una strada chiusa dalle
 * transenne, che ferma le persone ma non i colpi.
 */
export const RING: readonly { at: Flat; h: number; name?: string }[] = [
  { at: [-17.1, -8.3], h: 17.5, name: "Palazzo Comunale" }, { at: [-11.7, -18.1], h: 17.5 }, { at: [-15.4, -20.4], h: 15.3 },
  { at: [-17.2, -21.4], h: 0, name: "verso piazza Signorelli" }, { at: [-14.2, -24.9], h: 15.1 }, { at: [-7.3, -21.2], h: 9.7 }, { at: [0.5, -17.4], h: 12.1 }, { at: [5.6, -14.2], h: 12.1 }, { at: [11.2, -23.1], h: 13.3 },
  { at: [12.5, -28], h: 0, name: "via Benedetti" }, { at: [17.6, -28], h: 7.5 }, { at: [17, -22.9], h: 7.5 },
  { at: [24.6, -23.7], h: 0, name: "via Santucci" }, { at: [25, -19.1], h: 27 }, { at: [25.4, -15.5], h: 0, name: "piazza della Pescheria" },
  { at: [20.1, -13.8], h: 8.6, name: "Loggetta" }, { at: [19.4, -14.7], h: 8.6 }, { at: [17.7, -15.4], h: 8.6 }, { at: [15.5, -15.3], h: 8.6 }, { at: [12.1, -14.2], h: 8.6 }, { at: [13.4, -10], h: 8.6 }, { at: [15.9, -10.5], h: 8.6 }, { at: [18.2, -1.4], h: 8.6 },
  { at: [20, 5.4], h: 13.1 }, { at: [13.7, 9.9], h: 13.1 }, { at: [15.8, 13.4], h: 13.1 }, { at: [22.7, 20.8], h: 14.7 },
  { at: [25, 22.3], h: 0, name: "via Nazionale" }, { at: [22.1, 26.9], h: 17 }, { at: [14.8, 22.2], h: 17 },
  { at: [13.9, 24.2], h: 0 }, { at: [10.8, 23.9], h: 10.5 }, { at: [11.7, 21.5], h: 10.5 }, { at: [-1.1, 16.5], h: 10.5 }, { at: [-2.1, 19.1], h: 15.1 },
  { at: [-3.1, 22], h: 0, name: "piazza Baldelli" }, { at: [-5.7, 21.7], h: 10.8 }, { at: [-3.3, 15.3], h: 10.8 }, { at: [-18.2, 10.4], h: 10.8 },
  { at: [-20.2, 14.7], h: 0, name: "via Guelfa" }, { at: [-24.7, 13.6], h: 12.5 }, { at: [-22.5, 8.5], h: 12.5 },
  { at: [-27.2, 7], h: 0, name: "via Ghibellina" }, { at: [-26.2, 2.6], h: 21.3 }, { at: [-22.9, 3.7], h: 21.3 }, { at: [-20.1, -2.6], h: 31 },
  { at: [-19.7, -3.3], h: 31, name: "torre" }, { at: [-22.5, -4.8], h: 0, name: "via Roma" }, { at: [-20.9, -8], h: 31 }, { at: [-18.1, -6.5], h: 31 },
];
/** La scalinata del Comune: in fondo, a metà, sta `x`, `z`; sale verso il portale. Mezza larghezza, lunghezza, sagrato, altezza. */
export const STAIR = { x: -4, z: -7.9, turn: 1.068, half: 5.25, run: 9.2, landing: 2.5, high: 4.2, steps: 24 } as const;

/** Dove si entra in campo: all'imbocco delle strade. */
export const SPAWNS: readonly Flat[] = [
  [20.6, 22.2], [-22.2, 11.6], [-24.6, 5], [-20.2, -5.2], [-14.6, -22.2], [14.6, -26.2], [22.4, -20.4], [-3.9, 19.6],
];
/** A squadre, all'inizio: le Spade arrivano da via Nazionale, le Coppe dal passaggio verso piazza Signorelli. */
export const BASES: readonly (readonly Flat[])[] = [[[12.6, 16.6], [10.6, 18.4], [15, 18.6], [13, 20]], [[-5.6, -18.2], [-3.4, -17.2], [-8.6, -19.4], [-10.6, -20.6]]];

const { abs, cos, hypot, max, min, sin, sqrt } = Math;
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Da dentro una cosa girata alla piazza: `a` lungo il suo lato, `b` in profondità. */
export const place = (o: { x: number; z: number; turn: number }, a: number, b: number): [number, number] => [o.x + a * cos(o.turn) + b * sin(o.turn), o.z - a * sin(o.turn) + b * cos(o.turn)];

/** La pendenza del selciato, dalle quote vere. */
export function ground(x: number, z: number): number {
  const n = HEIGHTS.length - 1, u = clamp((x + REACH) / STEP, 0, n), v = clamp((z + REACH) / STEP, 0, n), i = min(n - 1, Math.floor(u)), j = min(n - 1, Math.floor(v)), a = u - i, b = v - j;
  return ((HEIGHTS[j][i] * (1 - a) + HEIGHTS[j][i + 1] * a) * (1 - b) + (HEIGHTS[j + 1][i] * (1 - a) + HEIGHTS[j + 1][i + 1] * a) * b) / 100;
}
const SIN = sin(STAIR.turn), COS = cos(STAIR.turn);
/** Da che quota parte la scalinata: il punto più basso ai suoi piedi. Dove il selciato è più alto si mangia i primi gradini. */
export const FOOT = min(...Array.from({ length: 13 }, (_, i) => ground(...place(STAIR, (i / 6 - 1) * STAIR.half, 0))));
/** La loggetta: a che quota stanno le botteghe, la terrazza coperta e il colmo del suo tetto; da dietro si vede il fianco `side`. */
const SHOPS = ground(17, -6);
export const LOGGIA = { shops: SHOPS, deck: SHOPS + 4.9, ridge: SHOPS + 9, side: [[20.1, -13.8], [22.7, -2.7], [25.4, 4.1]] as readonly Flat[] } as const;
/**
 * Piazza della Pescheria, oltre le transenne: una salita lastricata, contro la pendenza della piazza, che costeggia la
 * loggetta e arriva in piano alla sua terrazza. `left` e `right` sono i muri tra cui passa, `run` quanto è lunga la salita.
 */
export const RAMP = { left: [...LOGGIA.side, [32, 11.5]] as readonly Flat[], right: [[25.4, -15.5], [26.1, -8.8], [26.4, -6.9], [29.6, 4.3], [34, 9.13]] as readonly Flat[], run: 15.5, top: LOGGIA.deck + 0.1 } as const;
const [RX, RZ] = RAMP.left[0], RL = hypot(RAMP.right[0][0] - RX, RAMP.right[0][1] - RZ), UX = (RZ - RAMP.right[0][1]) / RL, UZ = (RAMP.right[0][0] - RX) / RL;
/** Quanti metri si sono fatti sulla salita, dalle transenne in su. */
export const climbed = (x: number, z: number) => (x - RX) * UX + (z - RZ) * UZ;
/** La quota della salita in quel punto, che ci sia o no. */
export const slope = (x: number, z: number) => { const g = ground(x, z); return max(g, g + (RAMP.top - g) * clamp(climbed(x, z) / RAMP.run, 0, 1)); };
const LANE = [...RAMP.left, ...[...RAMP.right].reverse()];
function onRamp(x: number, z: number): boolean {
  if (x < 20 || x > 34 || z < -15.5 || z > 11.5) return false;
  let odd = false;
  LANE.forEach(([ax, az], i) => { const [bx, bz] = LANE[(i + 1) % LANE.length]; if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd; });
  return odd;
}
/** Quanto è alto il suolo, scalinata, sagrato e salita della Pescheria compresi. */
export function floor(x: number, z: number): number {
  if (onRamp(x, z)) return slope(x, z);
  const g = ground(x, z), dx = x - STAIR.x, dz = z - STAIR.z, up = -(dx * SIN + dz * COS);
  return up <= 0 || up > STAIR.run + STAIR.landing + 0.5 || abs(dx * COS - dz * SIN) > STAIR.half + 0.1 ? g : max(g, FOOT + min(STAIR.high, (up / STAIR.run) * STAIR.high));
}

const box = (what: What, x: number, z: number, w: number, d: number, y1: number, turn = 0, y0 = 0): Solid => {
  const s = { what, shape: "box" as const, x, z, hx: w / 2, hz: d / 2, turn, y0, y1 };
  return { ...s, base: min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => ground(...place(s, (a * w) / 2, (b * d) / 2))))) };
};
const round = (what: What, x: number, z: number, r: number, y1: number, y0 = 0): Solid => ({ what, shape: "round", x, z, r, y0, y1, base: ground(x, z) - 0.02 });
/** Un banco del mercato con la sua tenda. */
const stall = (x: number, z: number, w: number, d: number, turn = 0): Solid[] => [box("banco", x, z, w, d, 1, turn), box("tenda", x, z, w + 0.5, d + 0.7, 2.65, turn, 2.3)];
/** I muretti ai lati della scalinata salgono a pezzi: a sinistra è largo, come quello vero. */
const RAILS = 6, railed = (STAIR.run + STAIR.landing) / RAILS;
const rails = [[-STAIR.half - 0.7, 1.4], [STAIR.half + 0.2, 0.4]].flatMap(([a, wide]) => Array.from({ length: RAILS }, (_, i) => {
  const [x, z] = place(STAIR, a, -railed * (i + 0.5));
  return { ...box("spalletta", x, z, wide, railed, min(STAIR.high, (STAIR.high * railed * (i + 1)) / STAIR.run) + 0.75, STAIR.turn), base: FOOT };
}));

/** Le facciate a sud sono girate così, e i banchi con loro. */
const SOUTH = -0.33;
export const SOLIDS: readonly Solid[] = [
  ...rails,
  ...stall(-10.5, 2.2, 3, 1.3, SOUTH), ...stall(7, 4.6, 3, 1.3, SOUTH), ...stall(9.8, -5.8, 1.3, 3, 0.25),
  box("ape", -0.6, 1, 1.4, 3, 1.55, 0.8),
  box("cassa", 6.6, -11.2, 1.2, 1.2, 1.2, 0.3), box("cassa", 7.9, -11.6, 1, 1, 1, 0.1), box("cassa", 6.6, -11.2, 0.9, 0.9, 2.1, 0.5, 1.2),
  box("cassa", 8.6, 15, 1.2, 1.2, 1.2, SOUTH), box("cassa", 7.3, 14.7, 1, 1, 1, 0.1),
  box("cassa", -17, 5.6, 1.2, 1.2, 1.2, 0.2), box("cassa", -17, 5.6, 0.9, 0.9, 2.1, 0.6, 1.2),
  round("botte", -18.1, 4.9, 0.42, 1.05), round("botte", 15.2, 7, 0.42, 1.05), round("botte", 14.5, 7.9, 0.42, 1.05), round("botte", 19.3, -17.2, 0.42, 1.05),
  box("carro", 18.6, 19.4, 1.6, 2.8, 1.15, 0.95), box("fieno", 2.6, -5, 1.8, 1, 0.9, 1), box("fieno", 2.2, 9.6, 1.8, 1, 0.9, SOUTH), box("fieno", 11.6, -19.2, 1, 1.8, 0.9, 0.3),
  box("fioriera", -6.9, -0.9, 1.7, 0.6, 0.95, 0.5), box("fioriera", 0.9, -14.9, 1.7, 0.6, 0.95, 0.5), box("fioriera", 14.6, -3.2, 0.6, 1.7, 0.95, 0.25),
  ...[[-13.6, 7.4], [-10, 8.6], [-6.4, 9.8], [14.3, -7.4], [16.6, 2.4]].map(([x, z]) => round("tavolino", x, z, 0.5, 0.76)),
];

/** Angolo tra -π e π. */
export const turnOf = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distanza a cui il raggio entra in un ingombro; Infinity se non lo tocca. Chi parte da dentro non lo vede. */
function enter(s: Solid, [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
  // Visto dall'alto passa lontano: inutile fare i conti per bene.
  const wx = s.x - ox, wz = s.z - oz, wide = s.shape === "box" ? s.hx + s.hz : s.r, side = wx * dz - wz * dx;
  if (side * side > wide * wide * (dx * dx + dz * dz) + 1e-9 || (wx * dx + wz * dz < 0 && wx * wx + wz * wz > wide * wide)) return Infinity;
  let near = -Infinity, far = Infinity;
  const slab = (o: number, d: number, a: number, b: number) => {
    if (abs(d) < 1e-9) return o >= a && o <= b;
    const t0 = (a - o) / d, t1 = (b - o) / d;
    near = max(near, min(t0, t1));
    far = min(far, max(t0, t1));
    return true;
  };
  if (!slab(oy - s.base, dy, s.y0 || -2, s.y1)) return Infinity;
  if (s.shape === "box") {
    const c = cos(s.turn), n = sin(s.turn), x = ox - s.x, z = oz - s.z;
    if (!slab(x * c - z * n, dx * c - dz * n, -s.hx, s.hx) || !slab(x * n + z * c, dx * n + dz * c, -s.hz, s.hz)) return Infinity;
  } else {
    const x = ox - s.x, z = oz - s.z, a = dx * dx + dz * dz, b = x * dx + z * dz, c = x * x + z * z - s.r * s.r;
    if (a < 1e-9) {
      if (c > 0) return Infinity;
    } else {
      const k = b * b - a * c;
      if (k < 0) return Infinity;
      near = max(near, (-b - sqrt(k)) / a);
      far = min(far, (-b + sqrt(k)) / a);
    }
  }
  return near <= far && near >= 0 ? near : Infinity;
}

/** Dove il raggio trova la facciata tra due spigoli. */
const between = ([x, z]: Flat, [a, b]: Flat, h: number) => ({ x, z, h: h && h + ground((x + a) / 2, (z + b) / 2), ex: a - x, ez: b - z, long: hypot(a - x, b - z) });
const WALLS = RING.map(({ at, h }, i) => between(at, RING[(i + 1) % RING.length].at, h));
/** I muri oltre le transenne della Pescheria: lì non ci va nessuno, ma i colpi e la camera sì. */
const BEYOND = [LOGGIA.side, RAMP.right].flatMap((line, k) => line.slice(1).map((q, i) => between(line[i], q, k ? 15 : 7.5)));
function wall(w: (typeof WALLS)[number], [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
  const k = dx * w.ez - dz * w.ex;
  if (!w.h || abs(k) < 1e-9) return Infinity;
  const x = w.x - ox, z = w.z - oz, t = (x * w.ez - z * w.ex) / k, u = (x * dz - z * dx) / k;
  return t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && oy + dy * t <= w.h ? t : Infinity;
}
const PEAK = max(FOOT + STAIR.high, ...HEIGHTS.flat().map((h) => h / 100));
/** Dove il raggio trova il suolo, gradini compresi, se ci arriva prima di `reach`. */
function earth([ox, oy, oz]: Vec, [dx, dy, dz]: Vec, reach: number): number {
  const over = (t: number) => oy + dy * t - floor(ox + dx * t, oz + dz * t);
  let t = oy > PEAK ? (dy < 0 ? (oy - PEAK) / -dy : Infinity) : 0;
  if (t < reach && over(t) < 0) return t;
  while (t < reach) {
    const to = min(reach, t + 0.6);
    if (over(to) < 0) {
      let a = t, b = to;
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; }
      return a;
    }
    if (dy >= 0 && oy + dy * to > PEAK) return reach;
    t = to;
  }
  return reach;
}
const solid = (from: Vec, dir: Vec, reach: number) => {
  let best = reach;
  for (const s of SOLIDS) best = min(best, enter(s, from, dir));
  for (const w of WALLS) best = min(best, wall(w, from, dir));
  for (const w of BEYOND) best = min(best, wall(w, from, dir));
  return best;
};
/** Quanta strada fa un raggio (direzione di lunghezza 1) prima di un ingombro o del suolo. */
export const cast = (from: Vec, dir: Vec, reach: number): number => earth(from, dir, solid(from, dir, reach));
/** Da un punto all'altro non c'è niente in mezzo. */
export function clear(a: Vec, b: Vec): boolean {
  const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = hypot(...d);
  return long < 1e-6 || cast(a, [d[0] / long, d[1] / long, d[2] / long], long + 0.01) >= long - 1e-3;
}

interface Spot { x: number; z: number }
/** Sta nella piazza, e non dentro a una casa o oltre le transenne? */
export function inside(x: number, z: number): boolean {
  let odd = false;
  for (const w of WALLS) if (w.z > z !== w.z + w.ez > z && x < w.x + ((z - w.z) / w.ez) * w.ex) odd = !odd;
  return odd;
}
/** Porta fuori dagli ingombri un tondo di raggio `r` alto quanto una persona, con i piedi a `feet`. Dice se ha sbattuto. */
export function push(p: Spot, r: number, feet = floor(p.x, p.z)): boolean {
  let hit = false;
  const fence = () => {
    const home = inside(p.x, p.z);
    for (const w of WALLS) {
      const k = clamp(((p.x - w.x) * w.ex + (p.z - w.z) * w.ez) / (w.long * w.long), 0, 1), dx = p.x - w.x - w.ex * k, dz = p.z - w.z - w.ez * k, d = hypot(dx, dz);
      if (d >= r || (!home && d > 1)) continue;
      const to = home ? r : -r;
      hit = true;
      p.x = w.x + w.ex * k + (d > 1e-6 ? dx / d : w.ez / w.long) * to;
      p.z = w.z + w.ez * k + (d > 1e-6 ? dz / d : -w.ex / w.long) * to;
      if (!home) return;
    }
  };
  for (let again = 0; again < 2; again++) {
    fence();
    for (const s of SOLIDS) {
      if (s.base + s.y0 > feet + 1.7 || s.base + s.y1 <= feet + 0.1) continue;
      if (s.shape === "round") {
        const dx = p.x - s.x, dz = p.z - s.z, d = hypot(dx, dz), want = s.r + r;
        if (d >= want) continue;
        hit = true;
        p.x = s.x + (d > 1e-6 ? dx / d : 1) * want;
        p.z = s.z + (d > 1e-6 ? dz / d : 0) * want;
        continue;
      }
      const c = cos(s.turn), n = sin(s.turn), dx = (p.x - s.x) * c - (p.z - s.z) * n, dz = (p.x - s.x) * n + (p.z - s.z) * c;
      const cx = clamp(dx, -s.hx, s.hx), cz = clamp(dz, -s.hz, s.hz), ex = dx - cx, ez = dz - cz, d = hypot(ex, ez);
      if (d >= r) continue;
      hit = true;
      if (d > 1e-6) [p.x, p.z] = place(s, cx + (ex / d) * r, cz + (ez / d) * r);
      else if (s.hx - abs(dx) < s.hz - abs(dz)) [p.x, p.z] = place(s, (dx < 0 ? -1 : 1) * (s.hx + r), dz);
      else [p.x, p.z] = place(s, dx, (dz < 0 ? -1 : 1) * (s.hz + r));
    }
  }
  return hit;
}
/** Un tondo di raggio `r` messo lì tocca qualcosa? */
export function blocked(x: number, z: number, r: number): boolean {
  const p = { x, z };
  return !inside(x, z) || (push(p, r) && hypot(p.x - x, p.z - z) > 1e-6);
}

/* La strada verso un punto, su una griglia: ogni casella sa quanto è lontana. */
const CELL = 0.5, EDGE = 30, N = Math.round((EDGE * 2) / CELL);
const cell = (v: number) => clamp(Math.floor((v + EDGE) / CELL), 0, N - 1);
const centre = (i: number) => -EDGE + (i + 0.5) * CELL;
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Spazio che serve attorno a chi cammina. */
const ROOM = 0.42;
let walled: Uint8Array | undefined;
const walls2d = () => (walled ??= Uint8Array.from({ length: N * N }, (_, k) => (blocked(centre(k % N), centre(Math.floor(k / N)), ROOM) ? 1 : 0)));
const queue = new Int32Array(N * N);

export class Paths {
  private readonly wall = walls2d();
  private readonly far = new Float32Array(N * N).fill(Infinity);
  /** Rifà i conti verso questi punti. */
  aim(to: readonly Spot[]) {
    const { far, wall } = this;
    far.fill(Infinity);
    let head = 0, tail = 0;
    for (const p of to) {
      const k = cell(p.z) * N + cell(p.x);
      if (far[k] === 0) continue;
      far[k] = 0;
      queue[tail++] = k;
    }
    while (head < tail) {
      const k = queue[head++], i = k % N, j = (k - i) / N;
      for (let n = 0; n < 4; n++) {
        const x = i + NEAR[n][0], y = j + NEAR[n][1], to = y * N + x;
        if (x < 0 || y < 0 || x >= N || y >= N || wall[to] || far[to] !== Infinity) continue;
        far[to] = far[k] + 1;
        queue[tail++] = to;
      }
    }
  }
  /** Da che parte andare da qui; null se non c'è strada. */
  next(p: Spot): [number, number] | null {
    const i = cell(p.x), j = cell(p.z), at = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? Infinity : this.far[y * N + x]);
    let best = at(i, j), go: readonly [number, number] | null = null;
    for (const [a, b] of NEAR) {
      // Di traverso solo se non si taglia uno spigolo.
      if (a && b && (at(i + a, j) === Infinity || at(i, j + b) === Infinity)) continue;
      const d = at(i + a, j + b) + (a && b ? 0.4 : 0);
      if (d < best) { best = d; go = [a, b]; }
    }
    if (!go) return null;
    const dx = centre(i + go[0]) - p.x, dz = centre(j + go[1]) - p.z, d = hypot(dx, dz) || 1;
    return [dx / d, dz / d];
  }
  /** Passi fino al punto più vicino. */
  steps(p: Spot) {
    return this.far[cell(p.z) * N + cell(p.x)];
  }
}
/** A che distanza il raggio entra in una sfera; 0 se ci parte dentro, Infinity se la manca. */
export function touch([ox, oy, oz]: Vec, [dx, dy, dz]: Vec, [cx, cy, cz]: Vec, r: number): number {
  const x = ox - cx, y = oy - cy, z = oz - cz, b = x * dx + y * dy + z * dz, k = b * b - (x * x + y * y + z * z - r * r);
  if (k < 0) return Infinity;
  const t = -b - sqrt(k);
  return t >= 0 ? t : -b + sqrt(k) > 0 ? 0 : Infinity;
}
/** In linea d'aria ci passa un tondo di raggio `r`? */
export function walkable(a: Spot, b: Spot, r: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 1, sx = (-dz / d) * r, sz = (dx / d) * r;
  const dir: Vec = [dx / d, 0, dz / d];
  // Conta solo la pianta: le tende stanno sopra la testa, tutto il resto sbarra.
  return [1, -1].every((k) => { const x = a.x + sx * k, z = a.z + sz * k; return SOLIDS.every((s) => s.y0 > 1.7 || enter(s, [x, s.base + (s.y0 + s.y1) / 2, z], dir) >= d) && WALLS.every((w) => wall({ ...w, h: 99 }, [x, 0, z], dir) >= d); });
}
