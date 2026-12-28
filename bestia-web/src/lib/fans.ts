/**
 * Chi guarda la partita da fuori: non ha un posto al tavolo, sta in platea con il suo personaggio.
 *
 * Non si salva da nessuna parte: finché la pagina è aperta il telefono dice agli altri "ci sono"
 * (presenza sul canale delle reazioni, vedi useReactions.ts). Quello che arriva lo scrive chiunque
 * sia collegato, quindi si controlla tutto.
 */
import { normalize, type CharacterConfig } from "./avatar/catalog";

export interface Fan {
  /** Inizia sempre con "platea:", così non si confonde con l'id di un giocatore. */
  id: string;
  name: string;
  character: CharacterConfig | null;
  /** Quando si è seduto (millisecondi): chi arriva prima prende i posti davanti. */
  since: number;
}

const PREFIX = "platea:";
export const FAN_NAME_MAX = 20;
/** Oltre non se ne tengono: la platea è una sola, e nessuno può riempirla di nomi finti all'infinito. */
export const FANS_MAX = 40;

export const isFanId = (id: string) => id.startsWith(PREFIX);
export const newFanId = () => PREFIX + Math.random().toString(36).slice(2, 12);

/** Nome mostrato in platea: niente a capo o caratteri invisibili, spazi singoli, corto. */
export const cleanFanName = (name: string) =>
  [...name.replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, FAN_NAME_MAX).join("").trim();

function toFan(raw: unknown): Fan | null {
  const { id, name, character, since } = (raw ?? {}) as Record<string, unknown>;
  if (typeof id !== "string" || !isFanId(id) || id.length > 40 || typeof name !== "string") return null;
  const clean = cleanFanName(name);
  if (!clean) return null;
  const config = character && typeof character === "object" ? normalize(character as CharacterConfig) : null;
  return { id, name: clean, character: config, since: typeof since === "number" && Number.isFinite(since) ? since : 0 };
}

/** La platea da quello che è arrivato: ognuno una volta sola, in ordine di arrivo. */
export function parseFans(raw: readonly unknown[]): Fan[] {
  const byId = new Map<string, Fan>();
  for (const r of raw) {
    const fan = toFan(r);
    if (fan) byId.set(fan.id, fan);
  }
  return [...byId.values()].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id)).slice(0, FANS_MAX);
}
