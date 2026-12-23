/**
 * Pezzi modellati in Blender (`avatar-pipeline/3d/blender`), con lo stesso id del catalogo 2D. I file si scaricano
 * solo quando qualcuno li indossa: `/prova3d/<id>.glb`, per i vestiti `/prova3d/body_<id>.glb`.
 */
import { catalog } from "@/lib/avatar/catalog";

export interface Modelled {
  /** Cappelli e costumi: sopra questa altezza (unità della testa) capelli e cranio non si disegnano; "all" = niente capelli, Infinity = nessun taglio.
   *  In ogni caso (tranne "all") i capelli che uscirebbero dal cappello si schiacciano dentro. */
  covers?: number | "all";
  /** Bordo sotto cui i capelli cadono liberi, se non è `covers` (cappelli aperti sotto ma senza taglio). */
  rim?: number;
  /** Il taglio sale verso il davanti (cappelli portati alti sulla fronte): altezza in più per unità di profondità. */
  slope?: number;
  /** Costume con i suoi occhiali: quelli scelti non si mettono. */
  glasses?: true;
}

export const MODELLED = {
  outfit_67: {},
  outfit_albero_natale: {},
  outfit_apron_abs: {},
  outfit_arcobaleno: {},
  outfit_bancomat: {},
  outfit_bandit: {},
  outfit_bellagianda: {},
  outfit_boia: {},
  outfit_bomber: {},
  outfit_bretelle: {},
  outfit_cameriere: {},
  outfit_camice: {},
  outfit_camicia_paisley: {},
  outfit_ce: {},
  outfit_cortona_camucia: {},
  outfit_divisa: {},
  outfit_esqueleto: {},
  outfit_faccia: {},
  outfit_felpa_porcobrado: {},
  outfit_fiacopo_potter: {},
  outfit_giudice: {},
  outfit_gob: {},
  outfit_grandma: {},
  outfit_grembiule_kpmg: {},
  outfit_guardie: {},
  outfit_homeless: {},
  outfit_lingua_di_dio: {},
  outfit_maglia_facce: {},
  outfit_maglione_elfo: {},
  outfit_maglione_rosso: {},
  outfit_merendopoli: {},
  outfit_milo: {},
  outfit_misericordia: {},
  outfit_muscles: {},
  outfit_nostalgia: {},
  outfit_palermo: {},
  outfit_pippo_sowlo: {},
  outfit_polo_white: {},
  outfit_posse: {},
  outfit_psichedelica: {},
  outfit_random: {},
  outfit_salopette: {},
  outfit_sindaco: {},
  outfit_sperm_donor: {},
  outfit_suit: {},
  outfit_tecno_camicia: {},
  outfit_tecno_outfit: {},
  outfit_trap_jihad: {},
  outfit_trony: {},
  outfit_tshirt: {},
  outfit_tshirt_iqos: {},
  outfit_tunica: {},
  outfit_tuta_napoli: {},
  outfit_vest: {},
  outfit_voglioso: {},
  outfit_zanzara: {},
  outfit_zanzara_caterino: {},
  // Costumi interi: il copricapo è già dentro, quindi niente cappello sopra.
  costume_book_of_ra: { covers: 0.21 },
  costume_dinosauro: { covers: "all" },
  costume_gnomo: { covers: 0.24 },
  costume_hoodie: { covers: "all" },
  costume_lupo_lucio: { covers: "all" },
  costume_nun: { covers: "all" },
  costume_olianti: { covers: 0.45, glasses: true },
  hat_bandana_green: { covers: 0.25 },
  hat_bauli: { covers: 0.1 },
  hat_berretto_porcobrado: { covers: 0.2 },
  hat_cap_camo: { covers: 0.32 },
  hat_cappello_gnomo: { covers: 0.25 },
  hat_cappello_logoro: { covers: 0.2 },
  hat_cappello_magico: { covers: 0.22 },
  hat_cappuccio_boia: { covers: "all" },
  hat_carbon_helmet: { covers: "all" },
  hat_casco_birra: { covers: 0.2 },
  hat_casco_sci: { covers: "all" },
  hat_cerchietto_67: { covers: Infinity },
  hat_chicken: { covers: 0.25 },
  hat_clam_closed: { covers: "all" },
  hat_clam_open: { covers: Infinity },
  hat_cowboy: { covers: 0.25 },
  hat_crazy: { covers: 0.2 },
  hat_d: { covers: 0.32 },
  hat_elmo_cell: { covers: "all" },
  hat_elmo_freezer: { covers: "all" },
  hat_finanziere: { covers: 0.26 },
  hat_flat_cap: { covers: 0.27 },
  hat_funny: { covers: 0.27 },
  hat_helmet_bike: { covers: 0.25 },
  hat_helmet_moto: { covers: "all" },
  hat_jellyfish: { covers: Infinity, rim: 0.3 },
  hat_jiad: { covers: "all" },
  hat_military_helmet: { covers: 0.25 },
  hat_minatore_bitcoin: { covers: 0.21 },
  hat_muratozoo: { covers: "all" },
  hat_nido: { covers: 0.36 },
  hat_pumpkin: { covers: Infinity },
  hat_santa: { covers: 0.33 },
  hat_shark: { covers: Infinity },
  hat_sombrero: { covers: 0.23 },
  hat_strange: { covers: 0.26 },
  hat_straw_hat: { covers: 0.25 },
  hair_long: {},
  hair_mossi: {},
  hair_ricci: {},
  hair_short: {},
  hair_spettinati: {},
  hair_super_saiyan: {},
  hair_tirati_indietro: {},
  hair_very_short: {},
  glasses_arcobaleno: {},
  glasses_aviator_orange: {},
  glasses_aviatore_scuri: {},
  glasses_benda_pirata: {},
  glasses_caramelle: {},
  glasses_futuristici: {},
  glasses_maschera_sci: {},
  glasses_maschera_v: {},
  glasses_occhiali_sci: {},
  glasses_orange: {},
  glasses_rotti: {},
  glasses_sun_black: {},
  glasses_tondi: {},
  glasses_veloci: {},
  facial_beard_short: {},
  facial_mascella_cyborg: {},
  facial_mustache_big: {},
  facial_pizzetto: {},
  facial_trucco_67: {},
  facial_trucco_dvce: {},
  mouth_albania: {},
  mouth_broncio: {},
  mouth_cigarette: {},
  mouth_moneta: {},
  mouth_panna: {},
  mouth_pipa: {},
  mouth_sdentato: {},
  mouth_sigaro: {},
  mouth_sorrisone: {},
  mouth_svapo: {},
  mouth_vampiro: {},
} as const satisfies Record<string, Modelled>;

export type ModelId = keyof typeof MODELLED;
type Slot<P extends string> = Extract<ModelId, `${P}_${string}`>;
export type ModelBody = `body_${Slot<"outfit" | "costume">}`;
export type ModelCostume = `body_${Slot<"costume">}`;
export type ModelHat = Slot<"hat">;
export type ModelHair = Slot<"hair">;
export type ModelGlasses = Slot<"glasses">;
export type ModelFace = Slot<"facial" | "mouth">;

const ids = Object.keys(MODELLED) as ModelId[];
const labels = new Map(catalog.items.map((i) => [i.id, i.label]));
export const labelOf = (id: string) => labels.get(id) ?? id;
/** Gli id di una o più categorie, con l'etichetta del catalogo. */
export const modelsIn = <T extends ModelId>(...slots: string[]) =>
  Object.fromEntries(ids.filter((id) => slots.includes(id.split("_")[0])).map((id) => [id, { label: labelOf(id) }])) as unknown as Record<T, { label: string }>;
export const isModel = (id: string): id is ModelId => id in MODELLED;
export const modelled = (id: ModelId): Modelled => MODELLED[id];
