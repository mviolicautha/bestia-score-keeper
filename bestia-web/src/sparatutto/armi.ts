/** Le armi: numeri e basta. Come si vedono sta in scena3d/armi3d.ts. */
export type WeaponId = "pistola" | "doppietta" | "mitra" | "bombarda";
export interface Weapon {
  label: string;
  /** Danno di un colpo (per la doppietta, di un pallino; per la bombarda, al centro dello scoppio). */
  damage: number;
  /** Secondi tra un colpo e l'altro. */
  every: number;
  clip: number;
  reload: number;
  /** Quanto si sparpagliano i colpi (radianti). */
  spread: number;
  pellets: number;
  reach: number;
  /** Quanto alza la mira. */
  kick: number;
  /** Colpi di riserva quando la si raccoglie, e al massimo; Infinity: non finiscono. */
  start: number;
  most: number;
  /** Raggio dello scoppio, per chi lancia granate. */
  blast?: number;
}

export const WEAPONS: Record<WeaponId, Weapon> = {
  pistola: { label: "Pistola", damage: 24, every: 0.2, clip: 12, reload: 1.05, spread: 0.006, pellets: 1, reach: 60, kick: 0.012, start: Infinity, most: Infinity },
  doppietta: { label: "Doppietta", damage: 11, every: 0.38, clip: 2, reload: 1.25, spread: 0.055, pellets: 9, reach: 24, kick: 0.045, start: 10, most: 20 },
  mitra: { label: "Mitra", damage: 11, every: 0.085, clip: 32, reload: 1.6, spread: 0.02, pellets: 1, reach: 50, kick: 0.007, start: 64, most: 128 },
  bombarda: { label: "Bombarda", damage: 115, every: 0.7, clip: 1, reload: 1.2, spread: 0.004, pellets: 1, reach: 60, kick: 0.06, start: 3, most: 6, blast: 3.8 },
};
export const ARSENAL = Object.keys(WEAPONS) as WeaponId[];
/** In testa fa più male. */
export const HEADSHOT = 1.8;
/** La bombarda lancia: velocità e caduta della granata. */
export const LOB = { speed: 21, gravity: 11 } as const;
