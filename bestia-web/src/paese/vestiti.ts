/**
 * Come si vestono i paesani: l'omino di sempre (quello del tavolo, dello sparatutto e dei kart) con i vestiti normali che abbiamo già.
 * In strada ce ne sono una trentina, e interi peserebbero troppo: `scripts/paesani.mjs` li veste uno per uno e ne salva una copia
 * alleggerita in `public/camucia/paesani.glb`. Se si cambia qualcosa qui va rilanciato.
 */
import type { Look } from "@/components/tavolo3d/characters3d";
import type { Type } from "./gente";

export const FOLK_FILE = "/camucia/paesani.glb";
const HAIR = { nero: "#342e2e", scuro: "#523626", castano: "#784e30", biondo: "#cea668", rosso: "#ac4824", grigio: "#969498" } as const;
const look = (body: Look["body"], hair: Look["hair"], color: keyof typeof HAIR, o: Partial<Look> = {}): Look => ({ body, hair, hairHex: HAIR[color], hat: null, glasses: null, face: [], ...o });

/** Di ogni tipo di persona, i modi di vestirsi. */
export const WARDROBE: Record<Type, readonly Look[]> = {
  uomo: [
    look("body_outfit_polo_white", "hair_short", "scuro"),
    look("body_outfit_bomber", "hair_very_short", "nero"),
    look("body_outfit_suit", "hair_tirati_indietro", "nero", { glasses: "glasses_sun_black" }),
    look("body_outfit_tecno_camicia", "hair_short", "biondo", { glasses: "glasses_tondi" }),
    look("body_outfit_cortona_camucia", "hair_mossi", "castano"),
    look("body_outfit_random", "hair_short", "castano", { face: ["facial_beard_short"] }),
  ],
  donna: [
    look("body_outfit_random", "hair_long", "castano"),
    look("body_outfit_salopette", "hair_long", "biondo"),
    look("body_outfit_bomber", "hair_long", "rosso"),
    look("body_outfit_polo_white", "hair_long", "nero", { glasses: "glasses_sun_black" }),
  ],
  nonno: [
    look("body_outfit_nostalgia", "hair_short", "grigio", { hat: "hat_flat_cap" }),
    look("body_outfit_vest", "hair_very_short", "grigio", { glasses: "glasses_tondi" }),
    look("body_outfit_polo_white", "hair_short", "grigio", { hat: "hat_straw_hat" }),
  ],
  nonna: [look("body_outfit_grandma", "hair_mossi", "grigio", { glasses: "glasses_tondi" }), look("body_outfit_grandma", "hair_long", "grigio")],
  bimbo: [look("body_outfit_tshirt", "hair_spettinati", "biondo"), look("body_outfit_arcobaleno", "hair_short", "scuro"), look("body_outfit_salopette", "hair_short", "castano", { hat: "hat_d" })],
};
export const folkId = (type: Type, i: number) => `${type}_${i}`;
