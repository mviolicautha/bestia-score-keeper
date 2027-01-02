/** I paesi da mettere attorno alle piste: ognuno si scarica solo quando ci si corre. */
import type { TrackId } from "../piste";
import type { Place } from "./citta";

export const PLACES: Record<TrackId, () => Promise<Place>> = {
  camucia: () => import("./camucia").then((m) => m.CAMUCIA),
  cortona: () => import("./cortona").then((m) => m.CORTONA),
  parterre: () => import("./parterre").then((m) => m.PARTERRE),
};
