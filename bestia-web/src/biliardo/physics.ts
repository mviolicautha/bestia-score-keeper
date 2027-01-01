/**
 * La fisica delle bilie: strisciano, rotolano, girano su sé stesse, si urtano e rimbalzano sulle sponde.
 *
 * Lo stesso tiro deve dare lo stesso risultato su ogni telefono: si usano solo + − × ÷ e la radice quadrata, che lo standard
 * vuole identiche ovunque (seni, coseni e potenze no). Il risultato viaggia comunque con il tiro: se un giorno questi
 * numeri cambiano, le partite già giocate restano com'erano.
 */
import { CUSHIONS, HALF_L, HALF_W, POCKETS, R, round, type Balls, type Point } from "./table";

export interface Strike {
  /** Verso del tiro (lunghezza 1) e velocità della bianca, in metri al secondo. */
  dir: Point;
  speed: number;
  /** Dove si colpisce la bianca, da -1 a 1: a destra (+) e in alto (+). */
  spin: Point;
}

/** Quello che conta per le regole. */
export interface Outcome {
  /** Le bilie rimaste sul panno, e dove. */
  balls: Balls;
  /** Quelle cadute, in ordine: [bilia, buca]. */
  potted: readonly (readonly [number, number])[];
  /** La prima toccata dalla bianca. */
  first: number | null;
  /** Dopo quel contatto una bilia ha toccato una sponda. */
  rail: boolean;
}

export interface Knock {
  t: number;
  kind: "bilia" | "sponda" | "buca";
  /** Quanto forte, in metri al secondo. */
  force: number;
  ball: number;
  at: Point;
}

/** Il tiro fotogramma per fotogramma. */
export interface Shot {
  outcome: Outcome;
  numbers: readonly number[];
  /** Per ogni fotogramma e ogni bilia: x, y, e la rotazione (wx, wy, wz). */
  frames: Float32Array;
  count: number;
  seconds: number;
  knocks: readonly Knock[];
  /** Quando cade ogni bilia, e dove. */
  drops: ReadonlyMap<number, { t: number; pocket: number }>;
}

export const MAX_SPEED = 8.2, MIN_SPEED = 0.25;
const DT = 1 / 1024, STEPS = 8;
export const FRAME = DT * STEPS, FIELDS = 5;
const LIMIT = 40;

const G = 9.81;
/** Attriti: strisciando, rotolando, girando sul posto (giri al secondo persi). */
const SLIDE = 0.2, ROLL = 0.0135, TWIST = 11;
/** Rimbalzi: tra bilie e sulle sponde, che ai colpi forti rendono meno. */
const BOUNCE = 0.95, CUSHION = 0.84, CUSHION_LOSS = 0.032, CUSHION_MIN = 0.58, CUSHION_GRIP = 0.16;
/** Dopo la sponda resta poco del rotolamento verso di lei: il bordo lo frena. */
const ROLL_BACK = -0.3;
const STILL = 0.006;
/** Il punto più lontano dal centro dove si può colpire, in raggi: oltre si "stecca". */
const EDGE = 0.5;

interface Body { n: number; x: number; y: number; vx: number; vy: number; wx: number; wy: number; wz: number; still: boolean; gone: boolean }

export function strike(balls: Balls, { dir, speed, spin }: Strike): Shot {
  const numbers = Object.keys(balls).map(Number).sort((a, b) => a - b);
  const list = numbers.map((n): Body => ({ n, x: balls[n][0], y: balls[n][1], vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, still: true, gone: false }));
  const cue = list[0];
  const k = (2.5 * EDGE * speed) / R;
  Object.assign(cue, { vx: dir[0] * speed, vy: dir[1] * speed, wx: -dir[1] * k * spin[1], wy: dir[0] * k * spin[1], wz: k * spin[0], still: false });

  const frames: number[] = [], knocks: Knock[] = [], drops = new Map<number, { t: number; pocket: number }>();
  const potted: [number, number][] = [];
  let first: number | null = null, rail = false, t = 0;
  const record = () => { for (const b of list) frames.push(b.x, b.y, b.wx, b.wy, b.wz); };
  const hitRail = (b: Body, force: number) => {
    if (first !== null) rail = true;
    if (force > 0.05) knocks.push({ t, kind: "sponda", force, ball: b.n, at: [b.x, b.y] });
  };

  record();
  for (let step = 1; step * DT < LIMIT; step++) {
    t = step * DT;
    let moving = false;
    for (const b of list) {
      if (b.still) continue;
      roll(b);
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      moving = true;
    }
    if (!moving) break;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.gone) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.gone || (a.still && b.still)) continue;
        const force = collide(a, b);
        if (force < 0) continue;
        if (a === cue && first === null) first = b.n;
        if (force > 0.03) knocks.push({ t, kind: "bilia", force, ball: b.n, at: [(a.x + b.x) / 2, (a.y + b.y) / 2] });
      }
    }
    for (const b of list) {
      if (b.still || (Math.abs(b.x) < HALF_L - R && Math.abs(b.y) < HALF_W - R)) continue;
      const hole = POCKETS.findIndex((p) => (p.at[0] - b.x) ** 2 + (p.at[1] - b.y) ** 2 < p.drop * p.drop);
      // Una bilia finita oltre le sponde è caduta nella buca più vicina.
      const out = hole < 0 && (Math.abs(b.x) > HALF_L + 0.06 || Math.abs(b.y) > HALF_W + 0.09);
      if (hole >= 0 || out) {
        const pocket = hole >= 0 ? hole : nearestPocket(b);
        knocks.push({ t, kind: "buca", force: Math.sqrt(b.vx * b.vx + b.vy * b.vy), ball: b.n, at: POCKETS[pocket].at });
        drops.set(b.n, { t, pocket });
        potted.push([b.n, pocket]);
        Object.assign(b, { gone: true, still: true, vx: 0, vy: 0 });
        continue;
      }
      for (const [p, q] of CUSHIONS) {
        const force = bounce(b, p, q);
        if (force >= 0) hitRail(b, force);
      }
    }
    if (step % STEPS === 0) record();
  }
  record();
  const count = frames.length / (numbers.length * FIELDS);
  return {
    outcome: { balls: Object.fromEntries(list.filter((b) => !b.gone).map((b) => [b.n, round([b.x, b.y])])), potted, first, rail },
    numbers, frames: new Float32Array(frames), count, seconds: (count - 1) * FRAME, knocks, drops,
  };
}

/** Un passo sul panno: prima striscia, poi rotola finché si ferma. */
function roll(b: Body) {
  // Velocità del punto che tocca il panno: zero quando rotola.
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.sqrt(ux * ux + uy * uy);
  const grip = SLIDE * G * DT;
  if (u > 3.5 * grip) {
    const ax = (-ux / u) * grip, ay = (-uy / u) * grip;
    b.vx += ax;
    b.vy += ay;
    b.wx += (2.5 * ay) / R;
    b.wy -= (2.5 * ax) / R;
  } else {
    b.vx -= (ux * 2) / 7;
    b.vy -= (uy * 2) / 7;
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy), slow = ROLL * G * DT;
    const left = v > slow ? 1 - slow / v : 0;
    b.vx *= left;
    b.vy *= left;
    b.wx = -b.vy / R;
    b.wy = b.vx / R;
    if (v < STILL && Math.abs(b.wz) < 1) Object.assign(b, { vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, still: true });
  }
  const lost = TWIST * DT;
  b.wz = b.wz > lost ? b.wz - lost : b.wz < -lost ? b.wz + lost : 0;
}

/** Urto tra due bilie; dà la forza, o -1 se non si toccano. */
function collide(a: Body, b: Body): number {
  let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
  if (d2 >= 4 * R * R) return -1;
  const rx = b.vx - a.vx, ry = b.vy - a.vy, closing = rx * dx + ry * dy;
  if (closing >= 0) {
    // Si allontanano già: se erano una dentro l'altra si scostano appena.
    return -1;
  }
  // Si torna all'istante esatto del contatto: l'angolo dell'urto decide tutto.
  const vv = rx * rx + ry * ry, disc = closing * closing - vv * (d2 - 4 * R * R);
  const back = Math.min(DT, (closing + Math.sqrt(Math.max(0, disc))) / vv);
  a.x -= a.vx * back; a.y -= a.vy * back;
  b.x -= b.vx * back; b.y -= b.vy * back;
  dx = b.x - a.x; dy = b.y - a.y; d2 = dx * dx + dy * dy;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  const speed = -(rx * nx + ry * ny);
  if (speed > 0) {
    // Niente attrito tra le bilie: la mira che si vede è quella vera. L'effetto resta nella bianca e lavora dopo.
    const push = ((1 + BOUNCE) / 2) * speed;
    a.vx -= push * nx; a.vy -= push * ny;
    b.vx += push * nx; b.vy += push * ny;
    a.still = b.still = false;
  }
  a.x += a.vx * back; a.y += a.vy * back;
  b.x += b.vx * back; b.y += b.vy * back;
  return Math.max(0, speed);
}

/** Rimbalzo su una sponda (o sul suo spigolo); dà la forza, o -1 se non la tocca. */
function bounce(b: Body, [px, py]: Point, [qx, qy]: Point): number {
  const ex = qx - px, ey = qy - py;
  const along = Math.min(1, Math.max(0, ((b.x - px) * ex + (b.y - py) * ey) / (ex * ex + ey * ey)));
  const dx = b.x - (px + ex * along), dy = b.y - (py + ey * along), d2 = dx * dx + dy * dy;
  if (d2 >= R * R || d2 === 0) return -1;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  b.x += nx * (R - d);
  b.y += ny * (R - d);
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return -1;
  const speed = -vn, back = Math.max(CUSHION_MIN, CUSHION - CUSHION_LOSS * speed);
  // Lungo la sponda: l'effetto laterale la spinge, lo striscio la frena.
  const tx = -ny, ty = nx, slip = b.vx * tx + b.vy * ty - R * b.wz;
  const most = CUSHION_GRIP * (1 + back) * speed, want = -slip / 3.5;
  const push = want > most ? most : want < -most ? -most : want;
  b.vx += nx * speed * (1 + back) + tx * push;
  b.vy += ny * speed * (1 + back) + ty * push;
  b.wz -= (2.5 * push) / R;
  // Il rotolamento verso la sponda gira attorno alla tangente.
  const spin = b.wx * tx + b.wy * ty;
  b.wx += tx * spin * (ROLL_BACK - 1);
  b.wy += ty * spin * (ROLL_BACK - 1);
  return speed;
}

const nearestPocket = (b: { x: number; y: number }) =>
  POCKETS.reduce((best, p, i) => ((p.at[0] - b.x) ** 2 + (p.at[1] - b.y) ** 2 < (POCKETS[best].at[0] - b.x) ** 2 + (POCKETS[best].at[1] - b.y) ** 2 ? i : best), 0);

/** Dove arriva la bianca tirata dritta: la prima bilia che tocca o la sponda. */
export interface Sight {
  /** Centro della bianca nel momento del contatto. */
  at: Point;
  ball: number | null;
  /** Verso in cui parte la bilia colpita. */
  out: Point | null;
}

export function sightOf(balls: Balls, dir: Point): Sight {
  const [x, y] = balls[0];
  let best = Infinity, ball: number | null = null;
  for (const [key, [bx, by]] of Object.entries(balls)) {
    const n = Number(key);
    if (n === 0) continue;
    const dx = bx - x, dy = by - y, along = dx * dir[0] + dy * dir[1];
    if (along <= 0) continue;
    const off = dx * dx + dy * dy - along * along, room = 4 * R * R - off;
    if (room <= 0) continue;
    const d = along - Math.sqrt(room);
    if (d < best) { best = Math.max(0, d); ball = n; }
  }
  const wall = (p: number, v: number, half: number) => (v > 0 ? (half - R - p) / v : v < 0 ? (-half + R - p) / v : Infinity);
  const edge = Math.max(0, Math.min(wall(x, dir[0], HALF_L), wall(y, dir[1], HALF_W)));
  if (edge < best) { best = edge; ball = null; }
  const at: Point = [x + dir[0] * best, y + dir[1] * best];
  if (ball === null) return { at, ball, out: null };
  const [bx, by] = balls[ball], d = Math.sqrt((bx - at[0]) ** 2 + (by - at[1]) ** 2);
  return { at, ball, out: [(bx - at[0]) / d, (by - at[1]) / d] };
}
