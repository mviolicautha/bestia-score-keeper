/**
 * Tutta Camucia, in grandezza vera: dalla stazione a piazza Château-Chinon, da viale Matteotti alla rotonda del Conad. Si parte
 * da piazza Sergardi, che sta nel mezzo. Le misure sono in metri da piazza Château-Chinon, come in chinon.ts, perché quella
 * piazza è già fatta e qui c'è dentro com'è; tutto il resto viene da camucia-dati.ts.
 */
import { builder, clamp, createArena, place, type Flat, type House, type Solid } from "../arena";
import type { Goods } from "../roba";
import { CARS, ground as yard, RING as YARD, SCHOOL, SOLIDS as YARD_SOLIDS, type What as YardWhat } from "./chinon";
import { REACH } from "./chinon-quote";
import * as D from "./camucia-dati";

const { PI, hypot, max, min, abs, floor } = Math;
const nums = (s: string) => s.split(",").map(Number);
/** Una linea scritta a passi, in metri. */
const line = (s: string): Flat[] => { let x = 0, z = 0; return s.split(" ").map((p) => { const [a, b] = nums(p); x += a; z += b; return [x / 10, z / 10] as const; }); };
const list = (s: string) => s.split(" ").map(nums);

// --- Quote ---
const H = D.HEIGHTS, high = Math.floor(H.rows.split(" ").length / H.wide), HEIGHT = Float32Array.from(H.rows.split(" "), (v) => Number(v) / 10);
const wide = (x: number, z: number) => {
  const u = clamp((x - H.x) / H.step, 0, H.wide - 1.001), v = clamp((z - H.z) / H.step, 0, high - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * H.wide + i;
  return (HEIGHT[k] * (1 - a) + HEIGHT[k + 1] * a) * (1 - b) + (HEIGHT[k + H.wide] * (1 - a) + HEIGHT[k + H.wide + 1] * a) * b;
};
/** In piazza Château-Chinon valgono le sue quote, più fitte; al bordo le due si fondono. */
export function ground(x: number, z: number): number {
  const k = clamp((REACH - 8 - max(abs(x), abs(z))) / 24, 0, 1);
  return k <= 0 ? wide(x, z) : k >= 1 ? yard(x, z) : yard(x, z) * k + wide(x, z) * (1 - k);
}

// --- Strade ---
export type Way = "primary" | "secondary" | "tertiary" | "residential" | "unclassified" | "living_street" | "service" | "footway" | "path" | "track" | "pedestrian" | "steps" | "cycleway";
export interface Road { kind: Way; wide: number; name: string; at: readonly Flat[]; box: readonly [number, number, number, number] }
const boxOf = (at: readonly Flat[]): Road["box"] => { const xs = at.map((p) => p[0]), zs = at.map((p) => p[1]); return [min(...xs), min(...zs), max(...xs), max(...zs)]; };
export const ROADS: readonly Road[] = D.ROADS.split("\n").map((s) => { const [kind, w, name, l] = s.split("|"), at = line(l); return { kind: kind as Way, wide: Number(w), name, at, box: boxOf(at) }; });
export const RAILS = D.RAILS.split("\n").map(line);
/** Ci passano le macchine? */
export const driven = (r: Road) => !["footway", "path", "track", "pedestrian", "steps", "cycleway"].includes(r.kind);

// --- Cosa c'è per terra ---
/** Visto dall'alto, a caselle di due metri e mezzo: 0 asfalto e cortili, 1 erba, 2 erba sotto gli alberi, 3 terra. */
export const COVER = (() => {
  const { x, z, step, wide, high, rows } = D.COVER, at = new Uint8Array(wide * high), key = (i: number) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".indexOf(rows[i]);
  for (let i = 0, k = 0; i < rows.length; i++) { const v = key(i), n = v % 16 === 15 ? key(i + 1) * 64 + key(i + 2) : v % 16; if (v % 16 === 15) i += 2; at.fill(v >> 4, k, k + n); k += n; }
  return { x, z, step, wide, high, at };
})();

// --- Case ---
export type Kind = "palazzo" | "villa" | "garage" | "industria" | "scuola" | "chiesa" | "stazione" | "palestra" | "piscina";
const KINDS: Record<string, Kind> = { p: "palazzo", v: "villa", g: "garage", i: "industria", s: "scuola", c: "chiesa", t: "stazione", k: "palestra", w: "piscina" };
/** `sides`, una lettera per lato: x attaccato a un'altra casa, m cieco, n con le finestre, b con la bottega. */
export interface Home { kind: Kind; high: number; sides: string; at: readonly Flat[]; base: number; /** Con le botteghe: a che quota sta la soglia, e quanto è alto il piano terra. */ zero?: number; first?: number; x: number; z: number; r: number }
/** La cabina elettrica di piazza Château-Chinon è già tra le cose di quella piazza. */
const DONE = (h: Home) => hypot(h.x + 3.7, h.z - 46.2) < 4;
export const HOMES: readonly Home[] = D.HOUSES.split("\n").map((s): Home => {
  const [k, sides, l] = s.split("|"), at = line(l), [x0, z0, x1, z1] = boxOf(at), x = (x0 + x1) / 2, z = (z0 + z1) / 2, under = at.map((p) => ground(...p)), base = min(...under) - 0.1;
  // Su una strada in pendenza anche il garage più basso resta più alto di una persona.
  const doors = at.flatMap(([x, z], i) => { const [a, b] = at[(i + 1) % at.length]; return sides[i] === "b" && hypot(a - x, b - z) > 2 ? [ground((x + a) / 2, (z + b) / 2)] : []; }), tall = Number(k.slice(1)) / 10;
  if (doors.length) { const zero = doors.reduce((n, v) => n + v, 0) / doors.length - 0.05, high = max(tall, zero + 3.6 - base); return { kind: KINDS[k[0]], high, sides, at, base, zero, first: base + high - zero > 5.6 ? 3.6 : base + high - zero, x, z, r: hypot(x1 - x0, z1 - z0) / 2 }; }
  return { kind: KINDS[k[0]], high: max(Number(k.slice(1)) / 10, max(...under) - base + 2.2), sides, at, base, x, z, r: hypot(x1 - x0, z1 - z0) / 2 };
}).filter((h) => !DONE(h));

// --- Piazza Sergardi: la piazza nuova, pedonale ---
export const SQUARE = { x: -573.5, z: 42, turn: 0.661, wide: 52, deep: 45 } as const;
const inSquare = (a: number, b: number) => place(SQUARE, a, b);
/** Gli spigoli, per dipingerla. */
export const SQUARE_EDGE: readonly Flat[] = [[-612, 40], [-567, 5], [-535, 47], [-582, 77]];

// --- Alberi, macchine e il resto ---
export type Leaf = "p" | "c" | "s" | "f";
export const TREES: readonly { kind: Leaf; x: number; z: number; high: number }[] = [
  ...D.TREES.split(" ").map((s) => { const [x, z, h] = nums(s.slice(1)); return { kind: s[0] as Leaf, x: x / 10, z: z / 10, high: h / 10 }; }),
  ...[-20, -12, -4, 4, 12, 20].flatMap((a) => [-17.5, 17.5].map((b) => { const [x, z] = inSquare(a, b); return { kind: "f" as const, x, z, high: 5.6 + (abs(a * 7 + b) % 3) * 0.4 }; })),
];
/** Le macchine in sosta; `look` da 100 in su sono furgoni. */
export const PARKED = list(D.CARS).map(([x, z, t, look]) => ({ x: x / 10, z: z / 10, turn: t / 100, look }));
/** Siepi e muretti, a pezzi di quattro metri. */
export const HEDGES = list(D.HEDGES).map(([x, z, t, green]) => ({ x: x / 10, z: z / 10, turn: t / 100, green: !!green }));
export const LAMPS = list(D.LAMPS).map(([x, z, t]) => ({ x: x / 10, z: z / 10, turn: t / 100 }));
export type What = YardWhat | "muretto" | "lampione" | "fioriera" | "ringhiera";
const { box, round } = builder(ground);
const SIDE = SQUARE.turn;
const put = (a: number, b: number) => inSquare(a, b) as Flat;
const inTown: Solid<What>[] = [
  ...TREES.map(({ kind, x, z, high }) => round<What>(kind === "p" ? "pino" : "albero", x, z, kind === "p" ? 0.32 : kind === "s" ? 0.2 : 0.14, high * 0.4)),
  ...LAMPS.map(({ x, z }) => round<What>("lampione", x, z, 0.1, 7)),
  ...PARKED.flatMap(({ x, z, turn, look }): Solid<What>[] => {
    if (look >= 100) return [box("furgone", x, z, 2.05, 5.4, 2.45, turn, 0, floor(x) & 1)];
    const m = CARS[look % CARS.length], [cx, cz] = place({ x, z, turn }, 0, (m.back + m.front) / 2);
    return [box("auto", x, z, m.wide, m.long, m.hood, turn, 0, look), box("cabina", cx, cz, m.wide - 0.3, m.front - m.back - 0.5, m.roof, turn)];
  }),
  ...HEDGES.map(({ x, z, turn, green }) => box<What>(green ? "siepe" : "muretto", x, z, 4.05, green ? 0.9 : 0.24, green ? 1.25 : 1, turn)),
  // In piazza Sergardi: panchine tra un albero e l'altro, fioriere verso le strade, e il mercato.
  ...[-16, -8, 8, 16].flatMap((a) => [-17.5, 17.5].map((b) => box<What>("panchina", ...put(a, b), 1.8, 0.6, 0.85, b < 0 ? SIDE : SIDE + PI))),
  ...[-15, -5, 5, 15].map((b) => box<What>("fioriera", ...put(25.5, b), 1.5, 1.5, 0.75, SIDE, 0, 1)), ...[-12, 0, 12].map((b) => box<What>("fioriera", ...put(-25.5, b), 1.5, 1.5, 0.75, SIDE, 0, 2)),
  ...[[13, -8, 0], [13, 1, 1], [13, 10, 2], [-13, 7, 3], [-13, -6, 0]].flatMap(([a, b, look]) => [box<What>("banco", ...put(a, b), 3.2, 1.2, 1, SIDE + PI / 2, 0, look), box<What>("tenda", ...put(a, b), 3.6, 2.6, 2.75, SIDE + PI / 2, 2.35, look)]),
];
/** Per quali lati si entra in piazza Château-Chinon: da via dei Mori, da via La Pira e da via Gandhi; dagli altri c'è la ringhiera. */
const GATES = new Set(["ingresso"]), OPEN = [18, 23];
export const isGate = (i: number) => { const s = YARD[i]; return ("name" in s && GATES.has(s.name)) || OPEN.includes(i); };
const fence = YARD.flatMap(({ at: [x, z] }, i): Solid<What>[] => {
  if (isGate(i)) return [];
  const [a, b] = YARD[(i + 1) % YARD.length].at, long = hypot(a - x, b - z), n = Math.ceil(long / 9), turn = Math.atan2(-(b - z), a - x);
  return Array.from({ length: n }, (_, k) => box<What>("ringhiera", x + ((a - x) * (k + 0.5)) / n, z + ((b - z) * (k + 0.5)) / n, long / n + 0.05, 0.1, 1.12, turn));
});
export const SOLIDS: readonly Solid<What>[] = [...inTown, ...fence, ...YARD_SOLIDS];

// --- Quello che si raccoglie, e le botteghe ---
export const SHOPS = D.SHOPS.split("\n").map((s) => { const [name, sells, n] = s.split("|"), [x, z, turn, w, h] = nums(n); return { name, sells, x: x / 10, z: z / 10, turn: turn / 100, wide: w / 10, high: h / 10 }; });
const PADS = D.GOODS.split(" ").map((s) => { const [what, n] = s.split(":"), [x, z] = nums(n); return [what as Goods, x / 10, z / 10] as const; });
const SPAWNS = list(D.DOORS).map(([x, z]): Flat => [x / 10, z / 10]);

const school = SCHOOL.blocks.map(([x, z]): House => {
  const o = { x, z, turn: SCHOOL.turn }, { wide: w, deep } = SCHOOL;
  return { at: [place(o, 0, 0), place(o, 0, -deep), place(o, w, -deep), place(o, w, 0)].reverse(), top: ground(x, z) + SCHOOL.high };
});
export const CAMUCIA = createArena({
  ring: D.AROUND.map((at) => ({ at, h: 0 })), solids: SOLIDS, houses: [...HOMES.map(({ at, base, high: h }): House => ({ at, top: base + h })), ...school], wide: true,
  spawns: SPAWNS, bases: [SPAWNS.slice(0, 4), SPAWNS.slice(4, 8)], pads: PADS, ground, peak: max(...HEIGHT), edge: 1060,
});

// --- Dove si è ---
/** I posti che si riconoscono, per la mappa. */
export const PLACES: readonly { name: string; x: number; z: number; r: number; /** Anche sulla mappa piccola. */ big?: true }[] = [
  { name: "Piazza Sergardi", x: SQUARE.x, z: SQUARE.z, r: 30, big: true }, { name: "Stazione", x: -948, z: 18, r: 34, big: true }, { name: "Piazza Château-Chinon", x: 0, z: 0, r: 68, big: true },
  { name: "Menchetti Point", x: -784, z: 238, r: 16, big: true }, { name: "Chiesa di Cristo Re", x: -504, z: -28, r: 24 }, { name: "Parco Togliatti", x: -470, z: -190, r: 45 }, { name: "Parco del Rondò", x: -625, z: 212, r: 26 },
  { name: "Pinetina", x: -550, z: 289, r: 26 }, { name: "Parco Emanuele Petri", x: -372, z: 260, r: 36 }, { name: "Conad", x: -145, z: 434, r: 40 },
];
const named = ROADS.filter((r) => r.name);
/** Come si chiama il posto dove ci si trova: la piazza, o la via più vicina. */
export function placeAt(x: number, z: number): string {
  const here = PLACES.find((p) => hypot(p.x - x, p.z - z) < p.r);
  if (here) return here.name;
  let best = 45, name = "Camucia";
  for (const r of named) {
    const [x0, z0, x1, z1] = r.box;
    if (x < x0 - best || x > x1 + best || z < z0 - best || z > z1 + best) continue;
    for (let i = 1; i < r.at.length; i++) {
      const [ax, az] = r.at[i - 1], ex = r.at[i][0] - ax, ez = r.at[i][1] - az, k = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = hypot(x - ax - ex * k, z - az - ez * k);
      if (d < best) { best = d; name = r.name; }
    }
  }
  return name;
}
