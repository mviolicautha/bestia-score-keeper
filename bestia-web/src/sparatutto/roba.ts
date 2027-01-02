/** Quello che si raccoglie per strada: armi, da mangiare e il resto. Come si vede sta in scena3d/armi3d.ts. */
import { WEAPONS, type WeaponId } from "./armi";

export type Gun = Exclude<WeaponId, "pistola">;
export type Food = "panino" | "pizza" | "gelato" | "caffe";
export type Goods = Gun | Food | "colpi" | "giubbotto";
/** Secondi che dura un caffè. */
export const COFFEE = 25;

/** `back`: dopo quanti secondi torna; `heal`: quanta vita ridà; `says`: cosa si legge quando lo si prende; `color`: il cerchio per terra. */
export const STUFF: Record<Goods, { back: number; heal?: number; says: string; color: string }> = {
  mitra: { back: 14, says: WEAPONS.mitra.label, color: "#ffd76a" },
  doppietta: { back: 14, says: WEAPONS.doppietta.label, color: "#ffd76a" },
  bombarda: { back: 24, says: WEAPONS.bombarda.label, color: "#ff8d5c" },
  panino: { back: 16, heal: 50, says: "Panino: +50 vita", color: "#8dffb5" },
  pizza: { back: 30, heal: 100, says: "Pizza: vita piena", color: "#8dffb5" },
  gelato: { back: 16, heal: 25, says: "Gelato: +25 vita", color: "#8dffb5" },
  caffe: { back: 30, heal: 10, says: "Caffè: per un po' vai più forte", color: "#8dffb5" },
  colpi: { back: 20, says: "Colpi per tutte le armi", color: "#9fd0ff" },
  giubbotto: { back: 45, says: "Giubbotto: para più di metà dei colpi", color: "#9fd0ff" },
};
export const healOf = (what: Goods) => STUFF[what].heal ?? 0;
export const isGun = (what: Goods): what is Gun => what in WEAPONS;
