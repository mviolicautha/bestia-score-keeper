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
import * as V from "./camucia-vero";

const { hypot, max, min, abs, floor } = Math;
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
export const ROADS: readonly Road[] = D.ROADS.split("\n").map((s) => { const [kind, w, name, l] = s.split("|"), real = kind === "living_street" && name === "Viale Regina Elena", at = real ? [[-924.7, 19.2] as const, ...V.AVENUE, [-583, -17] as const] : line(l); return { kind: kind as Way, wide: real ? 2 * V.HALF : Number(w), name, at, box: boxOf(at) }; });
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
export interface Home { kind: Kind; high: number; sides: string; at: readonly Flat[]; base: number; /** Con le botteghe: a che quota sta la soglia, e quanto è alto il piano terra. */ zero?: number; first?: number; x: number; z: number; r: number; /** Intonaco, infissi, balconi e tetto. */ look: V.Look; /** Si disegna a parte. */ own?: true }
/** La cabina elettrica di piazza Château-Chinon è già tra le cose di quella piazza. */
const DONE = (h: Home) => hypot(h.x + 3.7, h.z - 46.2) < 4;
/** Il colmo della chiesa e la cima del campanile, misurati sulle foto: su OpenStreetMap la chiesa è alta come una villetta. */
const TALL: Partial<Record<string, number>> = { c65: V.CHURCH.eave * 10, c228: V.TOWER.high * 10 };
const plans = D.HOUSES.split("\n").flatMap((s) => { const at = line(s.split("|")[2]), [x0, z0, x1, z1] = boxOf(at); return V.REDONE.find((q) => hypot(q.at[0] - (x0 + x1) / 2, q.at[1] - (z0 + z1) / 2) < 3)?.lines ?? [s]; });
export const HOMES: readonly Home[] = plans.map((s): Home => {
  const [k0, sides, l, roof] = s.split("|"), k = TALL[k0] ? `c${TALL[k0]}` : k0, at = line(l), [x0, z0, x1, z1] = boxOf(at), x = (x0 + x1) / 2, z = (z0 + z1) / 2, under = at.map((p) => ground(...p)), base = min(...under) - 0.1;
  // Su una strada in pendenza anche il garage più basso resta più alto di una persona.
  const doors = at.flatMap(([x, z], i) => { const [a, b] = at[(i + 1) % at.length]; return sides[i] === "b" && hypot(a - x, b - z) > 2 ? [ground((x + a) / 2, (z + b) / 2)] : []; }), tall = Number(k.slice(1)) / 10, more = { look: V.lookOf(KINDS[k[0]], tall, roof as V.Roof, x, z), ...(V.byHand(x, z) ? { own: true as const } : {}) };
  if (doors.length) { const zero = doors.reduce((n, v) => n + v, 0) / doors.length - 0.05, high = max(tall, zero + 3.6 - base); return { kind: KINDS[k[0]], high, sides, at, base, zero, first: base + high - zero > 5.6 ? 3.6 : base + high - zero, x, z, r: hypot(x1 - x0, z1 - z0) / 2, ...more }; }
  return { kind: KINDS[k[0]], high: max(Number(k.slice(1)) / 10, max(...under) - base + 2.2), sides, at, base, x, z, r: hypot(x1 - x0, z1 - z0) / 2, ...more };
}).filter((h) => !DONE(h));

// --- Alberi, macchine e il resto ---
export type Leaf = "p" | "c" | "s" | "f";
const wild = ({ x, z }: { x: number; z: number }) => !V.handmade(x, z);
export const TREES: readonly { kind: Leaf; x: number; z: number; high: number }[] = [
  ...D.TREES.split(" ").map((s) => { const [x, z, h] = nums(s.slice(1)); return { kind: s[0] as Leaf, x: x / 10, z: z / 10, high: h / 10 }; }),
].filter(wild).concat(V.AVENUE_TREES.map(({ x, z, high }) => ({ kind: "f" as const, x, z, high })), V.SQUARE_TREES.map(([x, z, high]) => ({ kind: "f" as const, x, z, high })), V.CHURCH_TREES);
/** Le macchine in sosta; `look` da 100 in su sono furgoni. */
export const PARKED = list(D.CARS).map(([x, z, t, look]) => ({ x: x / 10, z: z / 10, turn: t / 100, look })).filter(wild).concat(V.AVENUE_CARS);
/** Siepi e muretti, a pezzi di quattro metri. */
export const HEDGES = list(D.HEDGES).map(([x, z, t, green]) => ({ x: x / 10, z: z / 10, turn: t / 100, green: !!green })).filter(wild).concat(V.AVENUE_HEDGE.map((h) => ({ ...h, green: true })));
export const LAMPS = list(D.LAMPS).map(([x, z, t]) => ({ x: x / 10, z: z / 10, turn: t / 100 })).filter(wild);
export type What = YardWhat | "muretto" | "lampione" | "ringhiera" | "arredo";
const { box, round } = builder(ground);
/** Le cose fatte a mano in camucia-vero.ts: qui solo quanto ingombrano, le disegna scena3d/camucia-vero.ts. */
const solid = (o: { x: number; z: number; turn: number }, w: number, d: number, h: number, y0 = 0) => box<What>("arredo", o.x, o.z, w, d, h, o.turn, y0), post = (x: number, z: number, r: number, h: number) => round<What>("arredo", x, z, r, h);
const ours: Solid<What>[] = [
  ...V.GLOBES.map(({ x, z }) => post(x, z, 0.1, 4)), ...V.SWANS.map(([x, z]) => post(x, z, 0.1, 6)),
  ...V.BENCHES.map((b) => box<What>("panchina", b.x, b.z, 1.8, 0.6, 0.85, b.turn)), ...V.POTS.map(([x, z]) => post(x, z, 0.72, 0.62)),
  post(V.ISLAND.x, V.ISLAND.z, V.ISLAND.r, 1.5), solid(V.WATER, V.WATER.wide, V.WATER.deep, 2.9), post(V.ROUND.x, V.ROUND.z, V.ROUND.r, 0.5),
  ...V.STONE_WALL.slice(1).map(([a, b], i) => { const s = V.onSide([...V.STONE_WALL[i], a, b]); return solid(s, s.long, 0.45, 1.5); }),
  ...V.BLOCKS.map(([x, z, turn]) => solid({ x, z, turn }, 2.5, 0.9, 0.48)), solid(V.BOOTH, 0.95, 0.95, 2.3),
  // L'aiuola si fa con due cilindri che si toccano.
  post(-574.6, 40.6, 1.9, 0.9), post(-571.2, 39, 2.1, 0.9),
  ...V.PERGOLAS.flatMap((p) => [-2.3, 2.3].flatMap((a) => [-1.1, 1.1].map((b) => post(...place(p, a, b), 0.16, 2.9)))),
  ...V.TABLES.map(([x, z]) => post(x, z, 0.42, 0.75)),
  solid(V.SHELTER, 3.6, 0.16, 2.4),
  // Alla stazione: il casotto e la fontanella sul prato, i pilastri della pensilina. Al Menchetti: i tavolini sotto alle tende.
  post(-960.3, 3.5, 1.33, 3), post(-965.5, 3.9, 0.2, 1.2), ...Array.from({ length: 10 }, (_, i) => { const t = V.onSide(V.STATION.track), [x, z] = place(t, (i / 9 - 0.5) * (t.long - 1), 3.7); return solid({ x, z, turn: t.turn }, 0.34, 0.7, 3.6); }),
  ...[0, 1, 2].map((i) => post(-783.4 + i * 3.4, 244.6 + i * 1.5, 0.45, 0.75)),
];
/** Quanto ingombra ogni macchina in sosta, nell'ordine di `PARKED`: chi la prende toglie di mezzo la sua. */
export const PARKED_SOLIDS: readonly (readonly Solid<What>[])[] = PARKED.map(({ x, z, turn, look }): Solid<What>[] => {
  if (look >= 100) return [box("furgone", x, z, 2.05, 5.4, 2.45, turn, 0, floor(x) & 1)];
  const m = CARS[look % CARS.length], [cx, cz] = place({ x, z, turn }, 0, (m.back + m.front) / 2);
  return [box("auto", x, z, m.wide, m.long, m.hood, turn, 0, look), box("cabina", cx, cz, m.wide - 0.3, m.front - m.back - 0.5, m.roof, turn)];
});
const inTown: Solid<What>[] = [
  ...TREES.map(({ kind, x, z, high }) => round<What>(kind === "p" ? "pino" : "albero", x, z, kind === "p" ? 0.32 : kind === "s" ? 0.2 : 0.14, high * 0.4)),
  ...LAMPS.map(({ x, z }) => round<What>("lampione", x, z, 0.1, 7)),
  ...PARKED_SOLIDS.flat(),
  ...HEDGES.map(({ x, z, turn, green }) => box<What>(green ? "siepe" : "muretto", x, z, 4.05, green ? 0.9 : 0.24, green ? 1.25 : 1, turn)),
  ...ours,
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
export const SHOPS = [...D.SHOPS.split("\n").filter((s) => !V.SHOPS_NOT.test(s)), ...V.SHOPS_ALSO].map((s) => { const [name, sells, n] = s.split("|"), [x, z, turn, w, h] = nums(n); return { name, sells, x: x / 10, z: z / 10, turn: turn / 100, wide: w / 10, high: h / 10 }; });
/** Chi cade su una cosa fatta a mano si sposta al posto libero più vicino. */
const bulk = [...ours, ...inTown.filter((s) => V.handmade(s.x, s.z))], taken = (x: number, z: number) => bulk.some((s) => { if (s.shape === "round") return hypot(s.x - x, s.z - z) < s.r + 0.6; const [a, b] = [(x - s.x) * Math.cos(s.turn) - (z - s.z) * Math.sin(s.turn), (x - s.x) * Math.sin(s.turn) + (z - s.z) * Math.cos(s.turn)]; return abs(a) < s.hx + 0.6 && abs(b) < s.hz + 0.6; });
const clear = (x: number, z: number): Flat => { for (let k = 0; k < 400; k++) { const r = 0.16 * k ** 0.75, a = x + Math.cos(k * 2.4) * r, b = z + Math.sin(k * 2.4) * r; if (!taken(a, b)) return [a, b]; } return [x, z]; };
const PADS = D.GOODS.split(" ").map((s) => { const [what, n] = s.split(":"), [x, z] = nums(n); return [what as Goods, ...clear(x / 10, z / 10)] as const; });
const SPAWNS = list(D.DOORS).map(([x, z]) => clear(x / 10, z / 10));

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
  { name: "Piazza Sergardi", x: V.SQUARE.x, z: V.SQUARE.z, r: 24, big: true }, { name: "Stazione", x: -948, z: 18, r: 34, big: true }, { name: "Piazza Château-Chinon", x: 0, z: 0, r: 68, big: true },
  { name: "Menchetti Point", x: -784, z: 238, r: 16, big: true }, { name: "Chiesa di Cristo Re", x: -504, z: -28, r: 24 }, { name: "Parco Togliatti", x: -470, z: -190, r: 45 }, { name: "Parco del Rondò", x: -625, z: 212, r: 26 },
  { name: "Pinetina", x: -550, z: 289, r: 26 }, { name: "Parco Emanuele Petri", x: -372, z: 260, r: 36 }, { name: "Casina dell'acqua", x: V.WATER.x, z: V.WATER.z, r: 12, big: true }, { name: "Sede di Cautha", x: -538, z: 31.4, r: 6 }, { name: "Conad", x: -145, z: 434, r: 40 },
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
