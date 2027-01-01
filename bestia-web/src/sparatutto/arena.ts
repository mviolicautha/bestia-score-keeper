/**
 * La piazza: dove sono muri e ripari, chi ci sbatte contro, cosa ferma un colpo e che strada si fa per arrivarci.
 * Metri, y in alto; il centro è la fontana. Niente disegno qui: la scena legge le stesse misure.
 */

export type Vec = readonly [number, number, number];
export type What = "muro" | "fontana" | "colonna" | "banco" | "tenda" | "cassa" | "botte" | "pozzo" | "carro" | "aiuola" | "tronco" | "fieno";
/** Un ingombro: scatola (`hx`, `hz` mezze misure) o cilindro (`r`), da `y0` a `y1`. */
export type Solid = { what: What; x: number; z: number; y0: number; y1: number } & ({ shape: "box"; hx: number; hz: number } | { shape: "round"; r: number });

/** Metà lato della piazza, dove arrivano le persone. */
export const HALF = 20;
/** I quattro vicoli ciechi, uno per lato: larghezza a metà, e quanto sono lunghi. */
export const ALLEY = 2.2, ALLEY_LONG = 4;
export const WALL = 7.5;
/** Dove si entra in campo: in fondo ai vicoli e negli angoli. */
export const SPAWNS: readonly (readonly [number, number])[] = [
  [0, -21], [0, 21], [-21, 0], [21, 0], [-17.6, -17.6], [17.6, 17.6], [17.6, -17.6], [-17.6, 17.6],
];
/** A squadre, all'inizio: in fila davanti al proprio vicolo. */
export const BASES = [-1, 1].map((s) => [[-1.3, 18.3], [1.3, 18.3], [-3.9, 18.3], [3.9, 18.3]].map(([x, z]) => [x * -s, z * s] as const));

const box = (what: What, x: number, z: number, w: number, d: number, y1: number, y0 = 0): Solid => ({ what, shape: "box", x, z, hx: w / 2, hz: d / 2, y0, y1 });
const round = (what: What, x: number, z: number, r: number, y1: number, y0 = 0): Solid => ({ what, shape: "round", x, z, r, y0, y1 });
/** Un banco del mercato con la sua tenda. */
const stall = (x: number, z: number, w: number, d: number): Solid[] => [box("banco", x, z, w, d, 1), box("tenda", x, z, w + 0.5, d + 0.7, 2.65, 2.3)];

const side = (HALF - ALLEY) / 2 + ALLEY_LONG / 2, mid = ALLEY + side, deep = HALF + ALLEY_LONG / 2;
const walls: Solid[] = [-1, 1].flatMap((a) => [
  ...[-1, 1].flatMap((b) => [box("muro", a * mid, b * deep, side * 2, ALLEY_LONG, WALL), box("muro", b * deep, a * mid, ALLEY_LONG, side * 2, WALL)]),
  box("muro", 0, a * (HALF + ALLEY_LONG + 0.5), ALLEY * 2, 1, WALL), box("muro", a * (HALF + ALLEY_LONG + 0.5), 0, 1, ALLEY * 2, WALL),
]);

export const SOLIDS: readonly Solid[] = [
  ...walls,
  round("fontana", 0, 0, 2.5, 0.6), round("colonna", 0, 0, 0.5, 2.7),
  ...stall(-8.6, 6.2, 3, 1.3), ...stall(8.6, -6.2, 3, 1.3), ...stall(8.8, 7.2, 1.3, 3), ...stall(-8.8, -7.2, 1.3, 3),
  box("cassa", -3.6, -10.6, 1.2, 1.2, 1.2), box("cassa", -2.3, -10.9, 1, 1, 1), box("cassa", -3.5, -10.6, 0.9, 0.9, 2.1, 1.2),
  box("cassa", 3.8, 10.8, 1.2, 1.2, 1.2), box("cassa", 5.1, 11.1, 1, 1, 1),
  box("cassa", 14.2, 4.4, 1.2, 1.2, 1.2), box("cassa", 14.3, 4.3, 0.9, 0.9, 2.1, 1.2),
  round("botte", 13, 3.9, 0.42, 1.05), round("botte", -13.2, -3.6, 0.42, 1.05), round("botte", -12.3, -3.9, 0.42, 1.05), round("botte", 5.9, -14.4, 0.42, 1.05),
  box("carro", -14, 4.4, 1.6, 2.8, 1.15), box("fieno", -5, 13.6, 1.8, 1, 0.9), box("fieno", 13.2, -5.3, 1, 1.8, 0.9),
  round("pozzo", -5.6, -15.2, 1, 0.9),
  ...[[-14.6, -14], [14.6, 14], [-14.6, 14], [14.6, -14]].flatMap(([x, z]) => [round("aiuola", x, z, 1.15, 0.5), round("tronco", x, z, 0.28, 4)]),
];

const { abs, hypot, max, min, sqrt } = Math;
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Angolo tra -π e π. */
export const turnOf = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Distanza a cui il raggio entra in un ingombro; Infinity se non lo tocca. Chi parte da dentro non lo vede. */
function enter(s: Solid, [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
  let near = -Infinity, far = Infinity;
  const slab = (o: number, d: number, a: number, b: number) => {
    if (abs(d) < 1e-9) return o >= a && o <= b;
    const t0 = (a - o) / d, t1 = (b - o) / d;
    near = max(near, min(t0, t1));
    far = min(far, max(t0, t1));
    return true;
  };
  if (!slab(oy, dy, s.y0, s.y1)) return Infinity;
  if (s.shape === "box") {
    if (!slab(ox, dx, s.x - s.hx, s.x + s.hx) || !slab(oz, dz, s.z - s.hz, s.z + s.hz)) return Infinity;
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

/** Quanta strada fa un raggio (direzione di lunghezza 1) prima di un ingombro o del suolo. */
export function cast(from: Vec, dir: Vec, reach: number): number {
  let best = dir[1] < 0 ? min(reach, from[1] / -dir[1]) : reach;
  for (const s of SOLIDS) best = min(best, enter(s, from, dir));
  return max(0, best);
}
/** Da un punto all'altro non c'è niente in mezzo. */
export function clear(a: Vec, b: Vec): boolean {
  const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = hypot(...d);
  if (long < 1e-6) return true;
  const dir: Vec = [d[0] / long, d[1] / long, d[2] / long];
  return SOLIDS.every((s) => enter(s, a, dir) >= long);
}

interface Spot { x: number; z: number }
/** Porta fuori dagli ingombri un tondo di raggio `r` alto quanto una persona, con i piedi a `feet`. Dice se ha sbattuto. */
export function push(p: Spot, r: number, feet = 0): boolean {
  let hit = false;
  for (let again = 0; again < 2; again++)
    for (const s of SOLIDS) {
      if (s.y0 > feet + 1.7 || s.y1 <= feet + 0.1) continue;
      if (s.shape === "round") {
        const dx = p.x - s.x, dz = p.z - s.z, d = hypot(dx, dz), want = s.r + r;
        if (d >= want) continue;
        hit = true;
        p.x = s.x + (d > 1e-6 ? dx / d : 1) * want;
        p.z = s.z + (d > 1e-6 ? dz / d : 0) * want;
        continue;
      }
      const dx = p.x - s.x, dz = p.z - s.z, cx = clamp(dx, -s.hx, s.hx), cz = clamp(dz, -s.hz, s.hz), ex = dx - cx, ez = dz - cz, d = hypot(ex, ez);
      if (d >= r) continue;
      hit = true;
      if (d > 1e-6) {
        p.x = s.x + cx + (ex / d) * r;
        p.z = s.z + cz + (ez / d) * r;
      } else if (s.hx - abs(dx) < s.hz - abs(dz)) p.x = s.x + (dx < 0 ? -1 : 1) * (s.hx + r);
      else p.z = s.z + (dz < 0 ? -1 : 1) * (s.hz + r);
    }
  return hit;
}
/** Un tondo di raggio `r` messo lì tocca qualcosa? */
export function blocked(x: number, z: number, r: number): boolean {
  const p = { x, z };
  return push(p, r) && hypot(p.x - x, p.z - z) > 1e-6;
}

/* La strada verso un punto, su una griglia: ogni casella sa quanto è lontana. */
const CELL = 0.5, EDGE = HALF + ALLEY_LONG, N = Math.round((EDGE * 2) / CELL);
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
  const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 1, sx = (-dz / d) * r, sz = (dx / d) * r, y = 0.35;
  return clear([a.x + sx, y, a.z + sz], [b.x + sx, y, b.z + sz]) && clear([a.x - sx, y, a.z - sz], [b.x - sx, y, b.z - sz]);
}
