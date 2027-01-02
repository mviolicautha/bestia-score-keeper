/** Dove vanno i soldi: ogni locale vende quello che vende davvero. Armi no: le botteghe hanno nomi veri, e quelle si trovano in giro. */
import type { Goods } from "@/sparatutto/roba";

/** `what`: cosa fa a chi lo prende; "gratta" è il gratta e vinci. `no`: cosa si dice se non serve. */
export interface Ware { name: string; price: number; what: Goods | "gratta"; says: string; no: string }

const FULL = "Non hai fame: stai già benissimo";
const COFFEE: Ware = { name: "un caffè", price: 2, what: "caffe", says: "Buono! Per un po' vai più forte", no: "Un altro? Hai appena preso il caffè" };
const ICE: Ware = { name: "un gelato", price: 4, what: "gelato", says: "Gelato: +25 vita", no: FULL };
const CAKE: Ware = { name: "una pasta alla crema", price: 4, what: "gelato", says: "Che bontà: +25 vita", no: FULL };
const BREAD: Ware = { name: "un panino", price: 6, what: "panino", says: "Panino: +50 vita", no: FULL };
const PIZZA: Ware = { name: "una pizza", price: 9, what: "pizza", says: "Pizza: vita piena", no: FULL };
const CURE: Ware = { name: "cerotti e sciroppo", price: 9, what: "pizza", says: "Come nuovo: vita piena", no: "Non hai niente: stai benissimo" };
const VEST: Ware = { name: "un giubbotto da lavoro", price: 25, what: "giubbotto", says: "Giubbotto: para più di metà dei colpi", no: "Il giubbotto ce l'hai già" };
const SCRATCH: Ware = { name: "un gratta e vinci", price: 5, what: "gratta", says: "", no: "" };

/** Cosa vende un locale, se vende qualcosa che serve. Il nome conta più del genere: una pasticceria non fa pizze. */
export function wareOf({ shop, sells }: { shop: string; sells: string }): Ware | null {
  if (/Bomboniere/.test(shop)) return null;
  if (/Pasticceria/.test(shop)) return CAKE;
  if (/Burgher/.test(shop)) return BREAD;
  if (/Ferramenta|Emporio/.test(shop)) return VEST;
  return { caffe: COFFEE, gelato: ICE, panino: BREAD, pizza: PIZZA, cura: CURE, colpi: SCRATCH }[sells] ?? null;
}

/** I premi del gratta e vinci, e quanti ne escono ogni mille. Alla lunga ci rimette chi gioca, come quello vero. */
export const PRIZES = [[200, 3], [50, 27], [10, 100], [5, 220]] as const;
export function scratch(random: () => number): number {
  let n = random() * 1000;
  for (const [prize, many] of PRIZES) if ((n -= many) < 0) return prize;
  return 0;
}
