/** Le piazze dove si gioca. Ognuna è quella vera, con la sua pianta; come si vede sta in scena3d/. */
import type { Arena } from "../arena";
import { CHINON } from "./chinon";
import { REPUBBLICA } from "./repubblica";

export const MAPS = {
  repubblica: { name: "Piazza della Repubblica", town: "Cortona", about: "Stretta e piena di angoli, con la scalinata del Comune", arena: REPUBBLICA },
  chinon: { name: "Piazza Château-Chinon", town: "Camucia", about: "Grande e aperta, tra macchine, pini e la scuola nuova", arena: CHINON },
} satisfies Record<string, { name: string; town: string; about: string; arena: Arena }>;
export type MapId = keyof typeof MAPS;
export const MAP_IDS = Object.keys(MAPS) as MapId[];
