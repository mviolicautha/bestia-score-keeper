/**
 * Bustine e album: i pezzi del personaggio si sbloccano aprendo bustine.
 *
 * I capelli (tutti i tagli e tutti i colori) sono liberi per tutti; ogni altro pezzo va trovato
 * in una bustina. Le bustine si aprono gratis (benvenuto, una al giorno) o si comprano con i
 * gettoni guadagnati giocando.
 *
 * Quello che esce lo decide il database (supabase/migrations/0009_bustine.sql), così nessuno
 * può scegliersi i pezzi: qui ci sono solo nomi, prezzi e colori da mostrare, che devono
 * restare allineati con quel file (packs.test.ts lo controlla). Se aggiungi un pezzo al catalogo,
 * dagli una rarità in rarity.json e inseriscilo anche nel database: `npm run avatar:sql` stampa
 * l'SQL da eseguire nel SQL Editor di Supabase.
 */
import { catalog, type CatalogItem, type Category } from "./catalog";
import rarityMap from "./rarity.json";

export type Rarity = "comune" | "rara" | "epica" | "leggendaria";
export const RARITIES: Rarity[] = ["comune", "rara", "epica", "leggendaria"];

export const RARITY_INFO: Record<Rarity, { label: string; color: string; glow: string; refund: number; weight: number }> = {
  // refund: gettoni di un doppione scartato (duplicate_value in 0015_doppioni.sql)
  comune: { label: "Comune", color: "#9fb0d4", glow: "rgba(159,176,212,0.55)", refund: 10, weight: 62 },
  rara: { label: "Rara", color: "#4fa8ff", glow: "rgba(79,168,255,0.7)", refund: 25, weight: 27 },
  epica: { label: "Epica", color: "#c06cff", glow: "rgba(192,108,255,0.8)", refund: 60, weight: 9 },
  leggendaria: { label: "Leggendaria", color: "#ffbf2e", glow: "rgba(255,191,46,0.9)", refund: 150, weight: 2 },
};

/** Categorie sempre libere: si sceglie subito il taglio di capelli, il resto si colleziona. */
export const FREE_CATEGORIES: Category[] = ["hair"];
export const isFree = (item: Pick<CatalogItem, "category"> | undefined) => !!item && FREE_CATEGORIES.includes(item.category);

/** Rarità di ogni pezzo da collezionare (stessa lista inserita nel database da 0009_bustine.sql). */
export const RARITY = rarityMap as Record<string, Rarity>;

export const rarityOf = (id: string): Rarity => RARITY[id] ?? "comune";

/** I pezzi da collezionare (tutti tranne quelli liberi), nell'ordine del catalogo. */
export const collectibles = catalog.items.filter((i) => !isFree(i));

export type PackKind = "benvenuto" | "giornaliera" | "classica" | "oro";

export interface PackInfo {
  kind: PackKind;
  name: string;
  /** Scritta sulla bustina. */
  short: string;
  tagline: string;
  /** Pezzi dentro la bustina. */
  size: number;
  /** Prezzo in gettoni (0 = gratis). */
  price: number;
  /** Rarità minima garantita nell'ultimo pezzo. */
  guaranteed?: Rarity;
  /** Colori della bustina: sfondo e bordo/scritte. */
  colors: { from: string; via: string; to: string; ink: string };
  /** Disegno della bustina (scontornato in public/bustine, vedi scripts/bustine-art.mjs): senza, è disegnata in CSS. */
  art?: string;
  /** Colore della scritta sul nastro del disegno, se diverso da `ink`. */
  artInk?: string;
}

/**
 * Disegni delle carte (in public/bustine, vedi scripts/bustine-art.mjs): il dorso, una cornice per
 * rarità e lo sfondo dell'apertura. Le cornici sono su una tela di 1024×1024 e hanno tutte la
 * finestra nello stesso punto: CARD_BOX dice dove sta la carta vera e propria nella tela.
 */
export const CARD_ART = {
  back: "/bustine/dorso.webp",
  background: "/bustine/sfondo.webp",
  frames: {
    comune: "/bustine/cornice-comune.webp",
    rara: "/bustine/cornice-rara.webp",
    epica: "/bustine/cornice-epica.webp",
    leggendaria: "/bustine/cornice-leggendaria.webp",
  } satisfies Record<Rarity, string>,
};

/** La carta nella tela delle cornici (pixel su 1024): fuori restano solo gli ornamenti. */
export const CARD_BOX = { x: 167, y: 40, w: 690, h: 943 };

/** Stessi valori di open_pack in 0009_bustine.sql. */
export const PACKS: Record<PackKind, PackInfo> = {
  benvenuto: {
    kind: "benvenuto",
    name: "Bustina di benvenuto",
    short: "Benvenuto",
    tagline: "Un regalo per iniziare: almeno un pezzo raro",
    size: 4,
    price: 0,
    guaranteed: "rara",
    colors: { from: "#7a1022", via: "#c3203a", to: "#5a0a18", ink: "#ffe08a" },
    art: "/bustine/bustina-benvenuto.webp",
  },
  giornaliera: {
    kind: "giornaliera",
    name: "Bustina del giorno",
    short: "Del giorno",
    tagline: "Gratis, una al giorno",
    size: 2,
    price: 0,
    colors: { from: "#14462b", via: "#2e7d32", to: "#0f3320", ink: "#d8ffe0" },
    art: "/bustine/bustina-giornaliera.webp",
  },
  classica: {
    kind: "classica",
    name: "Bustina classica",
    short: "Classica",
    tagline: "3 pezzi a sorpresa",
    size: 3,
    price: 120,
    colors: { from: "#1a2a55", via: "#3352a8", to: "#121c3c", ink: "#ffd54a" },
    art: "/bustine/bustina-classica.webp",
  },
  oro: {
    kind: "oro",
    name: "Bustina d'oro",
    short: "D'oro",
    tagline: "5 pezzi, almeno uno epico",
    size: 5,
    price: 350,
    guaranteed: "epica",
    colors: { from: "#8a5a00", via: "#ffcf40", to: "#6b4300", ink: "#2a1a00" },
    art: "/bustine/bustina-oro.webp",
    artInk: "#ffe9a8",
  },
};

/** Gettoni a fine partita (stessi valori di 0009_bustine.sql). */
export const REWARDS = {
  /** Per ogni partita terminata a cui hai giocato o che hai condotto. */
  perGame: 50,
  /** In più se chiudi in attivo: un gettone ogni 10 centesimi vinti, fino a questo tetto. */
  maxWinBonus: 50,
  /** Partite premiate al giorno, al massimo. */
  gamesPerDay: 6,
};

/** Un pezzo uscito da una bustina. */
export interface PackCard {
  id: string;
  rarity: Rarity;
  /** false se lo avevi già. */
  isNew: boolean;
  /** Gettoni dati subito (i doppioni prima di 0015_doppioni.sql). */
  coins: number;
  /** Il doppione finito nell'armadietto (da 0015_doppioni.sql): si può tenere o scartare. */
  dupId?: number;
  /** Gettoni che vale scartarlo. */
  value?: number;
}

/** Un doppione nell'armadietto (una copia). */
export interface Duplicate {
  id: number;
  itemId: string;
  /** L'annuncio di scambio in cui è bloccato (0016_scambi.sql). */
  offerId?: number | null;
}

/**
 * I doppioni raggruppati per pezzo, dal più raro; dentro ogni gruppo le copie dalla più vecchia.
 * `free` sono le copie non bloccate in un annuncio di scambio (le sole che si scartano o si offrono).
 */
export function groupDuplicates(dups: readonly Duplicate[]): { itemId: string; rarity: Rarity; ids: number[]; free: number[] }[] {
  const byItem = new Map<string, Duplicate[]>();
  for (const d of dups) byItem.set(d.itemId, [...(byItem.get(d.itemId) ?? []), d]);
  const order = new Map(collectibles.map((c, i) => [c.id, i]));
  return [...byItem]
    .map(([itemId, list]) => ({ itemId, rarity: rarityOf(itemId), ids: list.map((d) => d.id), free: list.filter((d) => d.offerId == null).map((d) => d.id) }))
    .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || (order.get(a.itemId) ?? 1e9) - (order.get(b.itemId) ?? 1e9));
}

/** Gettoni che valgono questi doppioni scartati. */
export const discardValue = (itemIds: readonly string[]) => itemIds.reduce((sum, id) => sum + RARITY_INFO[rarityOf(id)].refund, 0);

/** La rarità migliore tra i pezzi (per il colore della luce quando si strappa la bustina). */
export function bestRarity(cards: Pick<PackCard, "rarity">[]): Rarity {
  return cards.reduce<Rarity>((best, c) => (RARITIES.indexOf(c.rarity) > RARITIES.indexOf(best) ? c.rarity : best), "comune");
}

/** Millisecondi alla prossima mezzanotte italiana, quando torna la bustina del giorno. */
export function msToNextDaily(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const elapsed = ((get("hour") * 60 + get("minute")) * 60 + get("second")) * 1000 + now.getMilliseconds();
  return Math.max(0, 86_400_000 - elapsed);
}

/** "5 h 12 min", "12 min", "meno di un minuto". */
export function formatWait(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "meno di un minuto";
  const h = Math.floor(min / 60);
  return h > 0 ? `${h} h ${min % 60} min` : `${min} min`;
}

/** Pezzi posseduti per categoria, per i contatori dell'album. */
export function progressOf(owned: ReadonlySet<string>, category?: Category) {
  const list = category ? collectibles.filter((i) => i.category === category) : collectibles;
  return { owned: list.filter((i) => owned.has(i.id)).length, total: list.length };
}
