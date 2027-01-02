/**
 * Piazza Château-Chinon a Camucia, con le misure vere: il piazzale d'asfalto tra via La Pira, via Gandhi e via dei Mori,
 * i pini nell'angolo a ponente e le scuole a settentrione. Strade e case da OpenStreetMap (© OpenStreetMap contributors,
 * ODbL), passate da Overture Maps; alberi, aiuole, lampioni e macchine stanno dove li mostra la foto dall'alto.
 * Metri dal centro della piazza: x verso est, z verso sud, y in alto.
 */
import { builder, clamp, createArena, place, type Flat, type Plan, type Solid } from "../arena";
import { HEIGHTS, REACH, STEP } from "./chinon-quote";

const { max, min } = Math;

/** La facciata della scuola nuova, e con lei tutta la piazza, è girata così rispetto ai punti cardinali. */
export const TILT = -0.29;

/** Il giro del piazzale. Qui attorno non ci sono muri ma ringhiere basse e marciapiedi: fermano le persone, non i colpi. */
export const RING = [
  { at: [-62, -19], h: 0, name: "via La Pira" }, { at: [-54, -46], h: 0 },
  { at: [-50.5, -50.5], h: 0, name: "scuola media" }, { at: [-7, -40.5], h: 0 },
  { at: [4, -32.5], h: 0, name: "scuola nuova" }, { at: [38.6, -21.8], h: 0 },
  { at: [67.5, -13], h: 0, name: "via dei Mori" },
  { at: [60, 18], h: 0, name: "ingresso" }, { at: [57.5, 27.5], h: 0, name: "via dei Mori" }, { at: [55, 36], h: 0 }, { at: [51.5, 46], h: 0 }, { at: [47.5, 54], h: 0 }, { at: [41, 59.5], h: 0 },
  { at: [33, 61], h: 0, name: "via Gandhi" }, { at: [24, 59.3], h: 0 }, { at: [12, 55.5], h: 0 }, { at: [0, 50], h: 0 }, { at: [-10, 45], h: 0 }, { at: [-25, 37.5], h: 0 }, { at: [-40, 31], h: 0 }, { at: [-50, 26], h: 0 }, { at: [-59, 19.5], h: 0 }, { at: [-65, 11], h: 0 }, { at: [-67, 3], h: 0 },
  { at: [-66, -5], h: 0, name: "via La Pira" }, { at: [-64.5, -13], h: 0 },
] as const satisfies Plan["ring"];

/** La scuola nuova «Umberto Morra»: tre corpi uguali verso la piazza, ognuno un po' più avanti. Spigolo a sinistra della facciata, a terra. */
export const SCHOOL = { blocks: [[7.6, -49.2], [28.8, -43], [50, -36.8]] as readonly Flat[], wide: 17.6, deep: 17, high: 8.2, turn: TILT } as const;

/** La pendenza, dalle quote vere: dalle scuole a via Gandhi scende di un paio di metri. */
export function ground(x: number, z: number): number {
  const n = HEIGHTS.length - 1, u = clamp((x + REACH) / STEP, 0, n), v = clamp((z + REACH) / STEP, 0, n), i = min(n - 1, Math.floor(u)), j = min(n - 1, Math.floor(v)), a = u - i, b = v - j;
  return ((HEIGHTS[j][i] * (1 - a) + HEIGHTS[j][i + 1] * a) * (1 - b) + (HEIGHTS[j + 1][i] * (1 - a) + HEIGHTS[j + 1][i + 1] * a) * b) / 100;
}

export type What = "auto" | "cabina" | "furgone" | "camion" | "cassone" | "pino" | "albero" | "palo" | "elettrica" | "quadro" | "cassonetto" | "panchina" | "siepe" | "banco" | "tenda" | "jersey";
const { box, round } = builder(ground);
/** I modelli: lunghezza, larghezza, altezza del cofano e del tetto, e da dove a dove va l'abitacolo (metri dal centro, il muso è verso +z). */
export const CARS = [
  { long: 3.65, wide: 1.64, hood: 0.98, roof: 1.55, back: -1.78, front: 0.75 }, // utilitaria
  { long: 4.1, wide: 1.75, hood: 0.94, roof: 1.47, back: -1.95, front: 0.85 }, // due volumi
  { long: 4.6, wide: 1.8, hood: 0.94, roof: 1.48, back: -2.15, front: 0.8 }, // familiare
  { long: 4.4, wide: 1.84, hood: 1.08, roof: 1.66, back: -2.05, front: 0.85 }, // alta
] as const;
/** Una macchina: sotto è larga quanto tutta, sopra solo l'abitacolo, così oltre il cofano si spara. Colore e modello da `look`. */
const car = (x: number, z: number, turn: number, look: number): Solid<What>[] => {
  const m = CARS[look % CARS.length], [cx, cz] = place({ x, z, turn }, 0, (m.back + m.front) / 2);
  return [box("auto", x, z, m.wide, m.long, m.hood, turn, 0, look), box("cabina", cx, cz, m.wide - 0.3, m.front - m.back - 0.5, m.roof, turn)];
};
const van = (x: number, z: number, turn: number, look = 0) => box("furgone", x, z, 2.05, 5.4, 2.45, turn, 0, look);
/** Un banco con la sua tenda, di quelli che arrivano per le feste. */
const stall = (x: number, z: number, turn: number, look: number): Solid<What>[] => [box("banco", x, z, 3.2, 1.2, 1, turn, 0, look), box("tenda", x, z, 3.6, 2.6, 2.75, turn, 2.35, look)];
/** Di muso verso la scuola, e di traverso. */
const UP = TILT + Math.PI, SIDE = TILT + Math.PI / 2;

export const PINES: readonly (readonly [number, number, number])[] = [[-61, -9, 11], [-55, -10.5, 12], [-48.5, -11, 11], [-61, 1.5, 12.5], [-56, 4.5, 11], [-38, -8, 10], [-38.5, 8, 11], [-41.5, 16, 8.5], [-33.5, 20.5, 10.5]];
/** Gli altri alberi dentro al giro: dove, quanto alti, e se restano verdi d'inverno. */
export const TREES: readonly (readonly [number, number, number, number])[] = [
  [-9.5, -27, 5, 0], [1, 41.5, 7, 1], [12, 45.5, 7.5, 1], [26, 49.5, 7.5, 1], [38.5, 53, 7, 1], [44.5, 39, 6.5, 1], [43.5, 47, 6, 1], [47, 31.5, 5, 0],
  [-46, 25, 5.5, 0], [-33, 30.5, 5.5, 0], [-25, 34, 5, 0], [-17, 37.8, 5.5, 0], [-8, 42.3, 5.5, 0], [6, 49, 5, 0], [18, 53.5, 5.5, 0], [30, 57.5, 5, 0],
];
/** Le torri faro: la foto ne mostra l'ombra lunga sull'asfalto. */
export const LAMPS: readonly Flat[] = [[0.3, 11.5], [43.4, 21.1], [-26, -14], [32, -14]];

export const SOLIDS: readonly Solid<What>[] = [
  ...PINES.map(([x, z, h], i) => round("pino", x, z, 0.34, h * 0.55, 0, i)), ...TREES.map(([x, z, h, green], i) => round("albero", x, z, green ? 0.2 : 0.13, h * 0.4, 0, i)),
  ...LAMPS.map(([x, z]) => round("palo", x, z, 0.16, 9)),
  // Il parcheggio a ponente e quello sotto la scuola media, come nella foto.
  ...car(-43.3, -45.5, SIDE, 1), ...car(-45.6, -41.3, SIDE, 6), ...car(-49.5, -34.9, SIDE, 11), ...car(-37.8, -32, -SIDE, 4), ...car(-38.6, -29.2, -SIDE, 9), ...car(-40.2, -26, SIDE, 2), ...car(-41.8, -21, -SIDE, 7),
  ...car(-29, -41.3, UP, 0), ...car(-26.3, -40.5, TILT, 5), ...car(-23.5, -39.7, UP, 3), ...car(-18.2, -38, UP, 8),
  // Il camion col pianale e il pick-up dietro.
  box("camion", 4.5, -14.4, 2.4, 2.3, 2.7, TILT + Math.PI / 2 - 0.1), box("cassone", 11.3, -11.9, 2.5, 10.6, 1.25, TILT + Math.PI / 2 - 0.1), ...car(21, -14, SIDE, 12),
  // A levante, verso l'ingresso da via dei Mori.
  ...car(39, 8.5, TILT, 10), ...car(42.2, 9.5, UP, 1), ...car(43.6, 25.5, SIDE, 4), ...car(42.4, 28.8, SIDE, 15), ...car(38.4, 41.5, -SIDE, 0), van(54.5, 3, UP), ...car(51.4, 1.6, UP, 13), ...car(57.6, 4.2, TILT, 6),
  // In mezzo: due file corte, un furgone e i banchi.
  ...car(-13, 14.5, TILT, 3), ...car(-10.2, 15.3, UP, 14), ...car(-4.6, 17, TILT, 9), van(-16.5, 12, TILT, 1),
  ...car(17, 24, SIDE, 5), ...car(16, 27.2, -SIDE, 2), van(22.5, 30, SIDE, 2), ...car(24, 4.5, UP, 7), ...car(26.8, 5.4, TILT, 0), ...car(-15, -9, SIDE, 10), ...car(-15.9, -5.9, -SIDE, 1),
  ...stall(8.5, 9, TILT, 0), ...stall(-24.5, 24, TILT, 1), ...stall(31.5, 17, SIDE, 2), ...stall(-4, -20, TILT, 3),
  box("jersey", -2.2, 1.6, 4, 0.6, 0.95, TILT), box("jersey", 2, 2.9, 4, 0.6, 0.95, TILT), box("jersey", 35.5, -4, 0.6, 4, 0.95, TILT), box("jersey", -28.5, 4, 0.6, 4, 0.95, TILT), box("jersey", 8, 34.5, 4, 0.6, 0.95, TILT),
  // Il giardino dei pini: i tabelloni delle elezioni e le panchine.
  box("quadro", -49.3, 19.6, 7.2, 0.14, 2.35, -0.62, 0.35), box("panchina", -52.5, 11.5, 1.8, 0.6, 0.85, 0.5), box("panchina", -50, -3, 1.8, 0.6, 0.85, TILT), box("panchina", -44.5, 7, 0.6, 1.8, 0.85, TILT),
  // Aiuola di mezzogiorno: siepi tra un albero e l'altro, la cabina elettrica, i cassonetti all'ingresso.
  box("siepe", 6.2, 42.6, 6.5, 1.1, 1.05, -0.4), box("siepe", 19.2, 46.8, 7, 1.1, 1.05, -0.3), box("siepe", 32, 50.6, 6, 1.1, 1.05, -0.3), box("siepe", 42.5, 34, 1.1, 5, 1.05, TILT), box("siepe", -14, 36.2, 5, 1.1, 1.05, -0.46),
  box("elettrica", -3.7, 46.2, 3.3, 3.2, 2.85, -0.43),
  ...[0, 1, 2].map((i) => box("cassonetto", ...place({ x: 52.5, z: 31, turn: TILT }, 0, (i - 1) * 1.55), 1.1, 1.4, 1.45, TILT, 0, i)),
];

/** Dove si entra in campo: dalle strade e dagli angoli. */
export const SPAWNS: readonly Flat[] = [[-55, -38], [-12, -36], [30, -19], [62, -9], [57, 21.5], [46, 51.5], [14, 51.5], [-20, 33.5], [-55, 15.5], [-62, -5], [-30, -25], [34, 38]];
/** A squadre: le Spade partono dal parcheggio a ponente, le Coppe dall'ingresso di via dei Mori. */
export const BASES: readonly (readonly Flat[])[] = [[[-31, -20], [-32.5, -15], [-30, -28], [-34.5, -10.5]], [[35, 24], [36.5, 30], [33, 35], [37.5, 19]]];

const PADS: Plan["pads"] = [
  ["mitra", -20, 2], ["mitra", 21, 15], ["mitra", 0, -27], ["mitra", 48, 14],
  ["doppietta", -46, 1], ["doppietta", 14.5, -4.5], ["doppietta", 4, 25], ["doppietta", 47, 43],
  // Sotto la torre faro, in mezzo al piazzale: non c'è dove nascondersi.
  ["bombarda", 3.4, 14.5],
  ["panino", -44.5, -30], ["panino", -58, 8.5], ["panino", -7, 31], ["panino", 30, 44], ["panino", 47, -11], ["panino", 13, -22],
];

const front = (i: number): readonly [number, number, number, number, number] => { const [x, z] = SCHOOL.blocks[i]; return [x, z, ...place({ x, z, turn: SCHOOL.turn }, SCHOOL.wide, 0), SCHOOL.high]; };
export const CHINON = createArena({
  ring: RING, solids: SOLIDS, spawns: SPAWNS, bases: BASES, pads: PADS, ground, edge: 69, peak: max(...HEIGHTS.flat()) / 100,
  behind: [front(0), front(1), front(2), [-33.6, -59.4, -17, -54.7, 6.8]],
});
