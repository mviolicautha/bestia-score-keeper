/** Dal personaggio 2D del giocatore a come si veste il suo omino 3D. */
import { catalog, isEmpty, normalize, withoutFaceCover, type CharacterConfig } from "@/lib/avatar/catalog";
import type { Look } from "./characters3d";
import { isModel, type ModelBody, type ModelFace, type ModelGlasses, type ModelHair, type ModelHat, type ModelId } from "./modelled";

const CLOTHES = ["body_outfit_tshirt", "body_outfit_polo_white", "body_outfit_bretelle", "body_outfit_suit", "body_outfit_bomber"] as const satisfies readonly ModelBody[];
const HAIR = ["hair_short", "hair_mossi", "hair_very_short", "hair_tirati_indietro"] as const satisfies readonly ModelHair[];
const COLORS = ["castano-scuro", "biondo", "nero"];
const hexOf = (id: string | undefined) => catalog.hairColors.find((c) => c.id === id)?.hex ?? null;

/** Chi non ha un personaggio: vestiti normali e capelli, sempre gli stessi per tutta la serata (`joinOrder`). */
export const plainLook = (joinOrder: number): Look => ({
  body: CLOTHES[joinOrder % CLOTHES.length], hair: HAIR[joinOrder % HAIR.length], hairHex: hexOf(COLORS[joinOrder % COLORS.length]), hat: null, glasses: null, face: [],
});

/** Il pezzo, se ha un modello 3D. */
const model = <T extends ModelId>(id: string | undefined) => (id && isModel(id) ? (id as T) : null);

/** Sfondi ed extra al tavolo non si portano; i pezzi senza modello si saltano. */
export function lookOf(config: CharacterConfig | null, joinOrder: number): Look {
  const plain = plainLook(joinOrder);
  if (isEmpty(config)) return plain;
  const clean = normalize(config), c = config!.special ? withoutFaceCover(clean) : clean;
  const body = model(c.costume ?? c.outfit);
  return {
    body: body ? (`body_${body}` as ModelBody) : plain.body,
    hair: model<ModelHair>(c.hair), hairHex: hexOf(c.hairColor),
    hat: model<ModelHat>(c.hat), glasses: model<ModelGlasses>(c.glasses),
    face: [model<ModelFace>(c.facial), model<ModelFace>(c.mouth)].filter((id) => id !== null),
  };
}
