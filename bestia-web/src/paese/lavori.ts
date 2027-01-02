/** Quello che c'è da fare: le consegne per i negozi, e le quaranta carte della bestia nascoste in giro. Soldi e carte restano su questo dispositivo. */
import type { Flat } from "@/sparatutto/arena";
import { CAMUCIA, placeAt, SHOPS } from "@/sparatutto/mappe/camucia";
import { route } from "./strade";
import { CARDS } from "./carte";

const { hypot, round, floor, max, min, sin, cos } = Math;

/** Cosa danno da portare, per quel che si vende. `cold`: cosa si dice se non si arriva in tempo. */
const LOADS: Record<string, readonly { what: string; cold: string }[]> = {
  pizza: [{ what: "due margherite", cold: "Le pizze sono fredde" }, { what: "una capricciosa", cold: "La pizza è fredda" }], caffe: [{ what: "quattro caffè", cold: "I caffè sono freddi" }, { what: "cornetti e cappuccini", cold: "I cappuccini sono freddi" }],
  gelato: [{ what: "una vaschetta di gelato", cold: "Il gelato si è sciolto" }], panino: [{ what: "la spesa", cold: "Ha cenato dal vicino" }, { what: "una torta di compleanno", cold: "Hanno già spento le candeline" }],
  cura: [{ what: "le medicine", cold: "Nel frattempo è guarito" }], colpi: [{ what: "un pacco", cold: "Il pacco non lo vogliono più" }], cautha: [{ what: "un pacco di Cautha", cold: "Il pacco non lo vogliono più" }],
};
/** Dove si prende un lavoro: davanti alla porta, dalla parte libera. */
export interface Desk { shop: string; sells: string; x: number; z: number }
export const DESKS: readonly Desk[] = SHOPS.flatMap((s) => {
  if (!LOADS[s.sells]) return [];
  for (const far of [1.7, 2.3, 3, 3.8]) for (const side of [0, -1.6, 1.6, -3, 3]) {
    const x = s.x + sin(s.turn) * far + cos(s.turn) * side, z = s.z + cos(s.turn) * far - sin(s.turn) * side;
    if (!CAMUCIA.blocked(x, z, 0.5) && CAMUCIA.pads.every(([, a, b]) => hypot(a - x, b - z) > 1.9)) return [{ shop: s.name, sells: s.sells, x, z }];
  }
  return [];
});

export interface Job { desk: Desk; what: string; cold: string; to: Flat; /** La via dove si consegna. */ where: string; /** Secondi che restano, e quanti erano. */ left: number; time: number; pay: number; /** La strada consigliata. */ way: Flat[]; }
/** I conti di chi gioca. */
export interface Purse { money: number; /** Tutto quello che si è guadagnato: spendendo non cala, e dà il titolo. */ earned: number; cards: number[]; jobs: number; /** Consegne buone di fila. */ row: number; best: number }
export const EMPTY: Purse = { money: 0, earned: 0, cards: [], jobs: 0, row: 0, best: 0 };

const KEY = "camucia:conti";
export function loadPurse(): Purse {
  try {
    const p = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<Purse> | null, n = (v: unknown) => (Number.isFinite(v) ? max(0, round(v as number)) : 0);
    return { money: n(p?.money), earned: max(n(p?.earned), n(p?.money)), jobs: n(p?.jobs), row: 0, best: n(p?.best), cards: Array.isArray(p?.cards) ? [...new Set(p.cards.filter((c) => Number.isInteger(c) && c >= 0 && c < CARDS.length))] : [] };
  } catch { return { ...EMPTY, cards: [] }; }
}
export function savePurse(p: Purse) { try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage pieno o bloccato: si gioca lo stesso */ } }

/** Il titolo che ci si è guadagnati, e quanto manca al prossimo. */
export const RANKS = [[0, "Forestiero"], [100, "Garzone"], [300, "Fattorino"], [700, "Uno di casa"], [1500, "Pezzo grosso"], [3000, "Sindaco ombra"], [6000, "Padrone di Camucia"]] as const;
export const rankOf = (earned: number): string => RANKS.reduce((t, [n, s]) => (earned >= n ? s : t), RANKS[0][1] as string);

/** Un lavoro da quel banco: una porta né troppo vicina né dall'altra parte del mondo. */
export function offer(desk: Desk, random: () => number): Job {
  const doors = CAMUCIA.spawns.filter(([x, z]) => { const d = hypot(x - desk.x, z - desk.z); return d > 130 && d < 430; }), to = doors[floor(random() * doors.length)] ?? CAMUCIA.spawns[0];
  const load = LOADS[desk.sells][floor(random() * LOADS[desk.sells].length)], { at, long } = route([desk.x, desk.z], to), far = max(long, 120);
  // A piedi, correndo, ci si arriva giusti; con una macchina avanza tempo, e il tempo che avanza sono mance.
  const time = round(18 + far / 5.6);
  return { desk, ...load, to, where: placeAt(...to), left: time, time, pay: round((12 + far / 14) / 5) * 5, way: at };
}
/** Quanto si prende consegnando adesso: la paga, la mancia per la fretta e quella per le consegne di fila. */
export const tip = (j: Job, row: number) => j.pay + round(j.pay * 0.8 * (j.left / j.time)) + min(row, 5) * 5;
