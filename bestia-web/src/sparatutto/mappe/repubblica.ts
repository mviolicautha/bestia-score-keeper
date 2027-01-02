/**
 * Piazza della Repubblica a Cortona, con le misure vere. La pianta degli edifici viene dai dati aperti di OpenStreetMap
 * (© OpenStreetMap contributors, ODbL) passati da Overture Maps. Metri: x verso est, z verso sud, y in alto.
 * Niente disegno qui: la scena legge le stesse misure.
 */
import { builder, clamp, createArena, place, type Flat, type Plan, type Solid } from "../arena";
import { HEIGHTS, REACH, STEP } from "./repubblica-quote";

const { abs, cos, hypot, max, min, sin } = Math;

/**
 * Il giro della piazza, spigolo per spigolo. `h`: quanto è alta la facciata che parte da lì; 0 è una strada chiusa dalle
 * transenne, che ferma le persone ma non i colpi.
 */
export const RING: Plan["ring"] = [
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

export type What = "spalletta" | "banco" | "tenda" | "cassa" | "botte" | "carro" | "fieno" | "tavolino" | "fioriera" | "ape";
const { box, round } = builder(ground);
/** Un banco del mercato con la sua tenda. */
const stall = (x: number, z: number, w: number, d: number, turn = 0): Solid<What>[] => [box("banco", x, z, w, d, 1, turn), box("tenda", x, z, w + 0.5, d + 0.7, 2.65, turn, 2.3)];
/** I muretti ai lati della scalinata salgono a pezzi: a sinistra è largo, come quello vero. */
const RAILS = 6, railed = (STAIR.run + STAIR.landing) / RAILS;
const rails = [[-STAIR.half - 0.7, 1.4], [STAIR.half + 0.2, 0.4]].flatMap(([a, wide]) => Array.from({ length: RAILS }, (_, i) => {
  const [x, z] = place(STAIR, a, -railed * (i + 0.5));
  return { ...box("spalletta", x, z, wide, railed, min(STAIR.high, (STAIR.high * railed * (i + 1)) / STAIR.run) + 0.75, STAIR.turn), base: FOOT };
}));

/** Le facciate a sud sono girate così, e i banchi con loro. */
const SOUTH = -0.33;
export const SOLIDS: readonly Solid<What>[] = [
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

const PADS: Plan["pads"] = [
  ["mitra", -13.6, 1.4], ["mitra", 12.4, -1.2], ["doppietta", 2.6, -11.6], ["doppietta", 4.4, 12.6],
  // In cima alla scalinata, davanti al portale: ci si arriva allo scoperto.
  ["bombarda", -13.4, -13],
  ["panino", -20.2, 7.6], ["panino", 17.6, 17], ["panino", 20.4, -18.6], ["panino", -9.4, -20.2],
];

export const REPUBBLICA = createArena({
  ring: RING, solids: SOLIDS, spawns: SPAWNS, bases: BASES, pads: PADS, ground, floor, edge: 30,
  // I muri oltre le transenne della Pescheria: lì non ci va nessuno, ma i colpi e la camera sì.
  behind: [LOGGIA.side, RAMP.right].flatMap((line, k) => line.slice(1).map((q, i) => [...line[i], ...q, k ? 15 : 7.5] as const)),
  peak: max(FOOT + STAIR.high, RAMP.top, ...HEIGHTS.flat().map((h) => h / 100)),
});
