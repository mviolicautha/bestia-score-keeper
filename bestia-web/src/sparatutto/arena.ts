/**
 * Il campo: muri e ripari, chi ci sbatte contro, cosa ferma un colpo e che strada si fa per arrivarci. Com'è fatta ogni
 * piazza sta in mappe/; qui la sua pianta diventa qualcosa su cui si cammina e si spara. Metri: x verso est, z verso sud,
 * y in alto. Niente disegno qui: la scena legge le stesse misure.
 */
import type { Goods } from "./roba";

export type Vec = readonly [number, number, number];
export type Flat = readonly [number, number];
/** Un ingombro: scatola (`hx`, `hz` mezze misure, girata di `turn` attorno a y) o cilindro (`r`), da `y0` a `y1` sopra dove poggia (`base`). `what` dice alla scena cosa disegnare, `look` quale tra quelli uguali. */
export type Solid<W extends string = string> = { what: W; look?: number; x: number; z: number; base: number; y0: number; y1: number } & ({ shape: "box"; hx: number; hz: number; turn: number } | { shape: "round"; r: number });
/** Una casa a pianta libera, che non si attraversa: gli spigoli in giro (area negativa, con z verso il basso della pagina) e fin dove arriva. */
export interface House { at: readonly Flat[]; top: number }
/** La pianta di una piazza. */
export interface Plan {
  /** Il giro, spigolo per spigolo. `h`: quanto è alta la facciata che parte da lì; 0 ferma le persone ma non i colpi. */
  ring: readonly { at: Flat; h: number; name?: string }[];
  /** Facciate oltre il giro, dove si fermano i colpi: da un punto a un altro, e quanto sono alte. */
  behind?: readonly (readonly [number, number, number, number, number])[];
  solids: readonly Solid[];
  houses?: readonly House[];
  /** Il campo è un paese: chi cerca la strada guarda solo attorno a sé. */
  wide?: boolean;
  /** Dove si entra in campo, e dove partono le due squadre. */
  spawns: readonly Flat[];
  bases: readonly (readonly Flat[])[];
  pads: readonly (readonly [Goods, number, number])[];
  /** Quanto è alto il suolo; `floor` conta anche le scale. `peak`: il punto più alto dove si cammina. */
  ground: (x: number, z: number) => number;
  floor?: (x: number, z: number) => number;
  peak: number;
  /** Il campo sta tutto tra -edge e edge. */
  edge: number;
}

const { abs, cos, hypot, max, min, sin, sqrt } = Math;
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Da dentro una cosa girata alla piazza: `a` lungo il suo lato, `b` in profondità. */
export const place = (o: { x: number; z: number; turn: number }, a: number, b: number): [number, number] => [o.x + a * cos(o.turn) + b * sin(o.turn), o.z - a * sin(o.turn) + b * cos(o.turn)];

/** Per mettere le cose sul suolo di una piazza. */
export const builder = (ground: Plan["ground"]) => ({
  box<W extends string>(what: W, x: number, z: number, w: number, d: number, y1: number, turn = 0, y0 = 0, look = 0): Solid<W> {
    const s = { what, look, shape: "box" as const, x, z, hx: w / 2, hz: d / 2, turn, y0, y1 };
    return { ...s, base: min(...[-1, 1].flatMap((a) => [-1, 1].map((b) => ground(...place(s, (a * w) / 2, (b * d) / 2))))) };
  },
  round: <W extends string>(what: W, x: number, z: number, r: number, y1: number, y0 = 0, look = 0): Solid<W> => ({ what, look, shape: "round", x, z, r, y0, y1, base: ground(x, z) - 0.02 }),
});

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

/** A che distanza il raggio entra in una sfera; 0 se ci parte dentro, Infinity se la manca. */
export function touch([ox, oy, oz]: Vec, [dx, dy, dz]: Vec, [cx, cy, cz]: Vec, r: number): number {
  const x = ox - cx, y = oy - cy, z = oz - cz, b = x * dx + y * dy + z * dz, k = b * b - (x * x + y * y + z * z - r * r);
  if (k < 0) return Infinity;
  const t = -b - sqrt(k);
  return t >= 0 ? t : -b + sqrt(k) > 0 ? 0 : Infinity;
}
interface Spot { x: number; z: number }

/** Le cose divise in caselle: così in un paese intero si guarda solo quello che sta vicino. */
class Shelves<T> {
  private readonly cells = new Map<number, { n: number; it: T }[]>();
  private readonly seen: Uint32Array;
  private turn = 0;
  private static readonly SIZE = 12;
  constructor(list: readonly T[], box: (it: T) => readonly [number, number, number, number]) {
    const { SIZE } = Shelves;
    this.seen = new Uint32Array(list.length);
    list.forEach((it, n) => {
      const [x0, z0, x1, z1] = box(it);
      for (let j = Math.floor(z0 / SIZE); j <= Math.floor(z1 / SIZE); j++) for (let i = Math.floor(x0 / SIZE); i <= Math.floor(x1 / SIZE); i++) {
        const k = Shelves.key(i, j), cell = this.cells.get(k);
        if (cell) cell.push({ n, it }); else this.cells.set(k, [{ n, it }]);
      }
    });
  }
  private static key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096; }
  at(x: number, z: number) { return this.cells.get(Shelves.key(Math.floor(x / Shelves.SIZE), Math.floor(z / Shelves.SIZE))) ?? []; }
  /** Il primo incontro lungo un raggio: `hit` dice a che distanza, Infinity se lo manca. */
  ray(x: number, z: number, dx: number, dz: number, reach: number, hit: (it: T) => number): number {
    const { SIZE } = Shelves, sx = dx < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1, ax = abs(dx) < 1e-9 ? Infinity : SIZE / abs(dx), az = abs(dz) < 1e-9 ? Infinity : SIZE / abs(dz);
    let i = Math.floor(x / SIZE), j = Math.floor(z / SIZE), tx = ax === Infinity ? Infinity : ((dx < 0 ? i : i + 1) * SIZE - x) / dx, tz = az === Infinity ? Infinity : ((dz < 0 ? j : j + 1) * SIZE - z) / dz, best = reach;
    const turn = ++this.turn;
    for (;;) {
      for (const { n, it } of this.cells.get(Shelves.key(i, j)) ?? []) { if (this.seen[n] === turn) continue; this.seen[n] = turn; best = min(best, hit(it)); }
      const t = min(tx, tz);
      if (t >= best) return best;
      if (tx < tz) { i += sx; tx += ax; } else { j += sz; tz += az; }
    }
  }
}
/** Di quanto si allarga ogni cosa nelle caselle: basta per chi ci sbatte contro. */
const MARGIN = 1;
/** Una casa si vede solo da fuori: dove il raggio entra da un lato, o dall'alto sul tetto. */
function house({ at, top }: House, [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
  let best = Infinity;
  for (let i = 0, n = at.length; i < n; i++) {
    const [ax, az] = at[i], [bx, bz] = at[(i + 1) % n], ex = bx - ax, ez = bz - az, k = dx * ez - dz * ex;
    // `k` dice da che parte si arriva: si entra solo andando verso dentro.
    if (k < 1e-9) continue;
    const x = ax - ox, z = az - oz, t = (x * ez - z * ex) / k, u = (x * dz - z * dx) / k;
    if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && oy + dy * t <= top) best = min(best, t);
  }
  if (dy < 0 && oy > top) { const t = (top - oy) / dy; if (t < best && within(at, ox + dx * t, oz + dz * t)) best = t; }
  return best;
}
function within(at: readonly Flat[], x: number, z: number): boolean {
  let odd = false;
  for (let i = 0, n = at.length; i < n; i++) { const [ax, az] = at[i], [bx, bz] = at[(i + 1) % n]; if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd; }
  return odd;
}

export type Arena = ReturnType<typeof createArena>;
export function createArena({ ring, behind = [], solids, houses = [], wide = false, spawns, bases, pads, ground, floor = ground, peak, edge }: Plan) {
  const things = new Shelves(solids, (s) => { const w = (s.shape === "box" ? hypot(s.hx, s.hz) : s.r) + MARGIN; return [s.x - w, s.z - w, s.x + w, s.z + w]; });
  const homes = new Shelves(houses, ({ at }) => { const xs = at.map((p) => p[0]), zs = at.map((p) => p[1]); return [min(...xs) - MARGIN, min(...zs) - MARGIN, max(...xs) + MARGIN, max(...zs) + MARGIN]; });
  /** Gli ingombri che adesso non ci sono: una macchina in sosta che qualcuno ha portato via. */
  const away = new Set<Solid>();
  /** Dove il raggio trova la facciata tra due spigoli. */
  const side = (x: number, z: number, a: number, b: number, h: number) => ({ x, z, h: h && h + ground((x + a) / 2, (z + b) / 2), ex: a - x, ez: b - z, long: hypot(a - x, b - z) });
  const WALLS = ring.map(({ at, h }, i) => side(...at, ...ring[(i + 1) % ring.length].at, h)), SHOT = [...WALLS, ...behind.map((w) => side(...w))];
  function wall(w: (typeof WALLS)[number], [ox, oy, oz]: Vec, [dx, dy, dz]: Vec): number {
    const k = dx * w.ez - dz * w.ex;
    if (!w.h || abs(k) < 1e-9) return Infinity;
    const x = w.x - ox, z = w.z - oz, t = (x * w.ez - z * w.ex) / k, u = (x * dz - z * dx) / k;
    return t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && oy + dy * t <= w.h ? t : Infinity;
  }
  /** Dove il raggio trova il suolo, gradini compresi, se ci arriva prima di `reach`. */
  function earth([ox, oy, oz]: Vec, [dx, dy, dz]: Vec, reach: number): number {
    const over = (t: number) => oy + dy * t - floor(ox + dx * t, oz + dz * t);
    let t = oy > peak ? (dy < 0 ? (oy - peak) / -dy : Infinity) : 0;
    if (t < reach && over(t) < 0) return t;
    while (t < reach) {
      const to = min(reach, t + 0.6);
      if (over(to) < 0) {
        let a = t, b = to;
        for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; }
        return a;
      }
      if (dy >= 0 && oy + dy * to > peak) return reach;
      t = to;
    }
    return reach;
  }
  const solid = (from: Vec, dir: Vec, reach: number) => {
    let best = things.ray(from[0], from[2], dir[0], dir[2], reach, (s) => (away.size && away.has(s) ? Infinity : enter(s, from, dir)));
    if (houses.length) best = homes.ray(from[0], from[2], dir[0], dir[2], best, (h) => house(h, from, dir));
    for (const w of SHOT) best = min(best, wall(w, from, dir));
    return best;
  };
  /** Quanta strada fa un raggio (direzione di lunghezza 1) prima di un ingombro o del suolo. */
  const cast = (from: Vec, dir: Vec, reach: number): number => earth(from, dir, solid(from, dir, reach));
  /** Da un punto all'altro non c'è niente in mezzo. */
  function clear(a: Vec, b: Vec): boolean {
    const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = hypot(...d);
    return long < 1e-6 || cast(a, [d[0] / long, d[1] / long, d[2] / long], long + 0.01) >= long - 1e-3;
  }

  /** Sta nella piazza, e non dentro a una casa o oltre le transenne? */
  function inside(x: number, z: number): boolean {
    let odd = false;
    for (const w of WALLS) if (w.z > z !== w.z + w.ez > z && x < w.x + ((z - w.z) / w.ez) * w.ex) odd = !odd;
    return odd;
  }
  /** Porta fuori dagli ingombri un tondo di raggio `r` alto quanto una persona, con i piedi a `feet`. Dice se ha sbattuto. */
  function push(p: Spot, r: number, feet = floor(p.x, p.z)): boolean {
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
      for (const { it: { at } } of homes.at(p.x, p.z)) {
        // Il lato più vicino: da dentro si esce da lì, da fuori ci si appoggia.
        let near = Infinity, nx = 0, nz = 0, ex = 0, ez = 0;
        for (let i = 0, n = at.length; i < n; i++) {
          const [ax, az] = at[i], [bx, bz] = at[(i + 1) % n], wx = bx - ax, wz = bz - az, k = clamp(((p.x - ax) * wx + (p.z - az) * wz) / (wx * wx + wz * wz), 0, 1), dx = p.x - ax - wx * k, dz = p.z - az - wz * k, d = dx * dx + dz * dz;
          if (d < near) { near = d; nx = dx; nz = dz; ex = wx; ez = wz; }
        }
        const d = sqrt(near), into = within(at, p.x, p.z);
        if (!into && d >= r) continue;
        hit = true;
        const long = hypot(ex, ez), [ux, uz] = d > 1e-6 ? [nx / d, nz / d] : [-ez / long, ex / long], go = into ? (d > 1e-6 ? -(d + r) : r) : r - d;
        p.x += ux * go;
        p.z += uz * go;
      }
      for (const { it: s } of things.at(p.x, p.z)) {
        if (away.size && away.has(s)) continue;
        // Prima i lontani, che sono quasi tutti: in una piazza grande i conti per bene si fanno solo per i vicini.
        const wide = (s.shape === "box" ? s.hx + s.hz : s.r) + r;
        if (abs(p.x - s.x) > wide || abs(p.z - s.z) > wide || s.base + s.y0 > feet + 1.7 || s.base + s.y1 <= feet + 0.1) continue;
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
  function blocked(x: number, z: number, r: number): boolean {
    const p = { x, z };
    return !inside(x, z) || (push(p, r) && hypot(p.x - x, p.z - z) > 1e-6);
  }
  /** In linea d'aria ci passa un tondo di raggio `r`? */
  function walkable(a: Spot, b: Spot, r: number): boolean {
    const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 1, sx = (-dz / d) * r, sz = (dx / d) * r;
    const dir: Vec = [dx / d, 0, dz / d];
    // Conta solo la pianta: le tende stanno sopra la testa, tutto il resto sbarra.
    return [1, -1].every((k) => { const x = a.x + sx * k, z = a.z + sz * k; return things.ray(x, z, dir[0], dir[2], d, (s) => (s.y0 > 1.7 ? Infinity : enter(s, [x, s.base + (s.y0 + s.y1) / 2, z], dir))) >= d && homes.ray(x, z, dir[0], dir[2], d, (h) => house({ at: h.at, top: Infinity }, [x, 0, z], dir)) >= d && WALLS.every((w) => wall({ ...w, h: 99 }, [x, 0, z], dir) >= d); });
  }
  let grid: Grid | undefined, square: Square | undefined;
  return {
    /** Toglie o rimette un ingombro. */
    lift(s: Solid, off: boolean) { if (off) away.add(s); else away.delete(s); },
    ring, solids, houses, spawns, bases, pads, ground, floor, cast, clear, inside, push, blocked, walkable,
    /** Per chi deve trovare la strada. */
    paths: (): Routes => (wide ? new Around((square ??= squareOf(edge, blocked))) : new Paths((grid ??= gridOf(edge, blocked)))),
  };
}

/** Chi sa la strada: verso dove si va (`from` è chi ci va), da che parte si comincia, e quanto manca. */
export interface Routes { aim: (to: readonly Spot[], from?: Spot) => void; next: (p: Spot) => [number, number] | null; steps: (p: Spot) => number }

/* La strada verso un punto, su una griglia: ogni casella sa quanto è lontana. */
const CELL = 0.5;
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Spazio che serve attorno a chi cammina. */
const ROOM = 0.42;
/** Le caselle di una mappa: dove c'è un muro non si passa. */
interface Grid { edge: number; n: number; wall: Uint8Array; /** Serve solo mentre si fanno i conti: una per tutti. */ queue: Int32Array }
function gridOf(edge: number, blocked: (x: number, z: number, r: number) => boolean): Grid {
  const n = Math.round((edge * 2) / CELL), centre = (i: number) => -edge + (i + 0.5) * CELL;
  return { edge, n, queue: new Int32Array(n * n), wall: Uint8Array.from({ length: n * n }, (_, k) => (blocked(centre(k % n), centre(Math.floor(k / n)), ROOM) ? 1 : 0)) };
}

export class Paths implements Routes {
  private readonly far: Float32Array;
  constructor(private readonly grid: Grid) { this.far = new Float32Array(grid.n * grid.n).fill(Infinity); }
  private cell(v: number) { return clamp(Math.floor((v + this.grid.edge) / CELL), 0, this.grid.n - 1); }
  private centre(i: number) { return -this.grid.edge + (i + 0.5) * CELL; }
  /** Rifà i conti verso questi punti. */
  aim(to: readonly Spot[]) {
    const { far } = this, { wall, queue, n: N } = this.grid;
    far.fill(Infinity);
    let head = 0, tail = 0;
    for (const p of to) {
      const k = this.cell(p.z) * N + this.cell(p.x);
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
    const N = this.grid.n, i = this.cell(p.x), j = this.cell(p.z), at = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? Infinity : this.far[y * N + x]);
    let best = at(i, j), go: readonly [number, number] | null = null;
    for (const [a, b] of NEAR) {
      // Di traverso solo se non si taglia uno spigolo.
      if (a && b && (at(i + a, j) === Infinity || at(i, j + b) === Infinity)) continue;
      const d = at(i + a, j + b) + (a && b ? 0.4 : 0);
      if (d < best) { best = d; go = [a, b]; }
    }
    if (!go) return null;
    const dx = this.centre(i + go[0]) - p.x, dz = this.centre(j + go[1]) - p.z, d = hypot(dx, dz) || 1;
    return [dx / d, dz / d];
  }
  /** Passi fino al punto più vicino. */
  steps(p: Spot) {
    return this.far[this.cell(p.z) * this.grid.n + this.cell(p.x)];
  }
}

/* In un paese la griglia intera sarebbe troppo grande: si guardano le caselle attorno a chi cammina, e se la meta è più in là si va verso il punto raggiungibile che le sta più vicino. */
const TILE = 0.75, WINDOW = 120;
/** Quello che si sa già di ogni casella: 0 mai guardata, 1 libera, 2 chiusa. */
interface Square { edge: number; n: number; known: Uint8Array; wall: (i: number, j: number) => boolean }
function squareOf(edge: number, blocked: (x: number, z: number, r: number) => boolean): Square {
  const n = Math.ceil((edge * 2) / TILE), known = new Uint8Array(n * n);
  return { edge, n, known, wall(i, j) { if (i < 0 || j < 0 || i >= n || j >= n) return true; const k = j * n + i; return (known[k] ||= blocked(-edge + (i + 0.5) * TILE, -edge + (j + 0.5) * TILE, ROOM) ? 2 : 1) === 2; } };
}
class Around implements Routes {
  private readonly far = new Uint16Array(WINDOW * WINDOW);
  private static readonly queue = new Int32Array(WINDOW * WINDOW);
  private i0 = 0;
  private j0 = 0;
  constructor(private readonly square: Square) {}
  private cell(v: number) { return Math.floor((v + this.square.edge) / TILE); }
  private centre(i: number) { return -this.square.edge + (i + 0.5) * TILE; }
  private index(x: number, z: number) { const i = this.cell(x) - this.i0, j = this.cell(z) - this.j0; return i < 0 || j < 0 || i >= WINDOW || j >= WINDOW ? -1 : j * WINDOW + i; }
  /** Da una casella a tutte le altre della finestra; `each` le vede una per una, dalla più vicina. */
  private flood(from: number, each?: (k: number) => void) {
    const { far, square } = this, { queue } = Around;
    far.fill(0);
    far[from] = 1;
    queue[0] = from;
    for (let head = 0, tail = 1; head < tail; head++) {
      const k = queue[head], i = k % WINDOW, j = (k - i) / WINDOW;
      each?.(k);
      for (let n = 0; n < 4; n++) {
        const x = i + NEAR[n][0], y = j + NEAR[n][1], to = y * WINDOW + x;
        if (x < 0 || y < 0 || x >= WINDOW || y >= WINDOW || far[to] || square.wall(x + this.i0, y + this.j0)) continue;
        far[to] = far[k] + 1;
        queue[tail++] = to;
      }
    }
  }
  aim(to: readonly Spot[], from: Spot = to[0]) {
    this.i0 = this.cell(from.x) - WINDOW / 2;
    this.j0 = this.cell(from.z) - WINDOW / 2;
    let goal = -1, best = Infinity;
    this.flood(this.index(from.x, from.z), (k) => {
      const i = k % WINDOW, x = this.centre(i + this.i0), z = this.centre((k - i) / WINDOW + this.j0);
      for (const p of to) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; goal = k; } }
    });
    if (goal >= 0) this.flood(goal);
  }
  next(p: Spot): [number, number] | null {
    const k = this.index(p.x, p.z);
    if (k < 0) return null;
    const i = k % WINDOW, j = (k - i) / WINDOW, at = (x: number, y: number) => (x < 0 || y < 0 || x >= WINDOW || y >= WINDOW ? Infinity : this.far[y * WINDOW + x] || Infinity);
    let best = at(i, j), go: readonly [number, number] | null = null;
    for (const [a, b] of NEAR) {
      if (a && b && (at(i + a, j) === Infinity || at(i, j + b) === Infinity)) continue;
      const d = at(i + a, j + b) + (a && b ? 0.4 : 0);
      if (d < best) { best = d; go = [a, b]; }
    }
    if (!go) return null;
    const dx = this.centre(i + this.i0 + go[0]) - p.x, dz = this.centre(j + this.j0 + go[1]) - p.z, d = hypot(dx, dz) || 1;
    return [dx / d, dz / d];
  }
  steps(p: Spot) { const k = this.index(p.x, p.z); return k < 0 ? Infinity : this.far[k] || Infinity; }
}
