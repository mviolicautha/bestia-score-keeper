/** Quello che esce dalle casse. */
export type ItemId = "caffe" | "moka" | "olio" | "boccia" | "cinghiale" | "asso" | "autovelox";
export const ITEMS: Record<ItemId, { label: string; about: string; icon: string; /** Quante volte si usa. */ uses: number }> = {
  caffe: { label: "Caffè", about: "Uno scatto", icon: "☕", uses: 1 },
  moka: { label: "Moka da tre", about: "Tre scatti", icon: "🫖", uses: 3 },
  olio: { label: "Olio novo", about: "Una macchia per chi sta dietro", icon: "🫒", uses: 1 },
  boccia: { label: "Boccia", about: "Dritta davanti a te, e rimbalza", icon: "🎱", uses: 1 },
  cinghiale: { label: "Cinghiale", about: "Corre da solo addosso a chi ti sta davanti", icon: "🐗", uses: 1 },
  asso: { label: "Asso pigliatutto", about: "Non ti ferma nessuno", icon: "🃏", uses: 1 },
  autovelox: { label: "Autovelox", about: "Multa e freno per tutti quelli davanti", icon: "📸", uses: 1 },
};
export const ALL = Object.keys(ITEMS) as ItemId[];
/** Quanto è facile trovare ogni cosa da primo e da ultimo: in mezzo si va per gradi. */
const ODDS: Record<ItemId, readonly [number, number]> = { caffe: [3, 2], moka: [0, 4], olio: [5, 0], boccia: [3, 2], cinghiale: [0, 3.5], asso: [0, 3], autovelox: [0, 1.6] };
/** Cosa esce a chi è in quella posizione (0 il primo, 1 l'ultimo). */
export function draw(back: number, random: () => number, alone = false): ItemId {
  // A tempo non c'è nessuno da colpire.
  const list = alone ? (["caffe", "moka"] as const) : ALL, weight = (id: ItemId) => (alone ? 1 : ODDS[id][0] * (1 - back) + ODDS[id][1] * back);
  let roll = random() * list.reduce((n, id) => n + weight(id), 0);
  for (const id of list) if ((roll -= weight(id)) < 0) return id;
  return "caffe";
}
