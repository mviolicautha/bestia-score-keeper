import type { PackKind } from "./avatar/packs";
import { TRADE } from "./avatar/trades";

/**
 * I regali che il database (public.gifts, 0017_regalo_scambi.sql) manda a chi ne ha diritto:
 * qui c'è il testo del popup, legato allo stesso id. Un regalo che l'app non conosce non si mostra.
 */
export interface GiftInfo {
  id: string;
  pack: PackKind;
  /** Quante bustine (stesso valore di public.gifts.quantity, 0020_regalo_natale.sql). */
  quantity: number;
  /** Il disegno in cima al popup. */
  emoji: string;
  /** La scritta piccola sopra il titolo. */
  kicker: string;
  /** Gettoni regalati insieme alla bustina (stesso valore di public.gifts). */
  coins: number;
  /** Titolo del popup. */
  title: string;
  /** Paragrafi che spiegano la novità. */
  intro: string[];
  /** I passi della novità, in breve (nessuno se non c'è niente da spiegare). */
  steps: string[];
  /** Perché si regala la bustina (sopra il tasto). */
  reason: string;
  /** Dove portare chi vuole provare subito (senza, nel popup dopo il riscatto c'è solo «Aprila ora»). */
  link?: { href: string; label: string };
}

export const GIFTS: Record<string, GiftInfo> = {
  "scambi-2026-12": {
    id: "scambi-2026-12",
    pack: "oro",
    quantity: 1,
    emoji: "🔄",
    kicker: "Novità",
    coins: 60,
    title: "Arrivano gli scambi!",
    intro: ["Ora i doppioni non diventano più gettoni da soli: finiscono nell'armadietto e puoi scambiarli con la tua compagnia."],
    steps: [
      "Quando trovi un doppione scegli se tenerlo o scartarlo per i gettoni.",
      `Pubblica un annuncio (${TRADE.price} gettoni): dici il pezzo che cerchi e offri da 1 a 3 tuoi doppioni.`,
      "Chi ha il pezzo che cerchi come doppione sceglie cosa prendere e lo scambio è fatto subito.",
    ],
    reason:
      "Fino a oggi i tuoi doppioni sono stati scartati in automatico. Per farci perdonare, ecco in regalo una bustina d'oro e 60 gettoni per il tuo primo scambio.",
    link: { href: "/armadietto?tab=scambi", label: "Vai agli scambi" },
  },
  // chiuso finché il custode non lo sblocca durante il pranzo (0020_regalo_natale.sql)
  "natale-2026": {
    id: "natale-2026",
    pack: "oro",
    quantity: 10,
    emoji: "🎄",
    kicker: "Buon Natale!",
    coins: 0,
    title: "Un regalo sotto l'albero",
    intro: ["Grazie per tutte le serate di bestia di quest'anno. Per Natale ognuno di voi riceve un regalo speciale."],
    steps: [],
    reason: "10 bustine d'oro: 50 pezzi, almeno 10 epici o leggendari. Apritele tutti insieme a tavola!",
  },
};

/** Il primo regalo da mostrare tra quelli in attesa (solo quelli che l'app conosce). */
export function pendingGift(ids: readonly string[] | undefined): GiftInfo | null {
  for (const id of ids ?? []) if (GIFTS[id]) return GIFTS[id];
  return null;
}
