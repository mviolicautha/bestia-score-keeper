/** I dati di quello che si vede attorno a ogni pista: pesano, e si scaricano solo quelli di dove si corre. */
import type { TrackId } from "../pista";

const PLACES = {
  camucia: () => Promise.all([import("../camucia/paese"), import("../camucia/dintorni")]),
  parterre: () => Promise.all([import("../parterre/paese"), import("../parterre/dintorni")]),
} satisfies Record<TrackId, () => Promise<unknown>>;
type Camucia = Awaited<ReturnType<(typeof PLACES)["camucia"]>>;
export type Town = Omit<Camucia[0], "ROOFS"> & { readonly ROOFS: string; /** Le chiome sul viale: solo al Parterre. */ readonly CROWNS?: readonly (readonly number[])[] };
export type Outskirts = Camucia[1];
export interface Place { town: Town; outskirts: Outskirts }
export const loadPlace = async (id: TrackId): Promise<Place> => { const [town, outskirts] = await PLACES[id](); return { town, outskirts }; };
