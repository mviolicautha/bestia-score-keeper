/**
 * Personaggi speciali: giocatori con una base tutta loro (la loro faccia) al posto di quella comune.
 *
 * Valgono per nome, come i personaggi salvati: chiunque al tavolo si chiami così ha quella faccia,
 * anche senza aver mai creato un personaggio. La faccia non si può coprire: i pezzi che stanno sulla
 * faccia (barba, occhiali, bocca, cappelli che la nascondono) non si possono mettere, e la faccia
 * si disegna sopra a tutto il resto.
 *
 * Le immagini si generano da avatar-pipeline/special con `npm run special`.
 */
import type { CatalogItem, Category, CharacterConfig } from "./catalog";

export interface SpecialCharacter {
  /** La base al posto di quella comune, con le sue sopracciglia (non prendono il colore dei capelli). */
  base: string;
  /** Solo la faccia, con il bordo sfumato: va sopra a tutti i pezzi. */
  face: string;
  /** Simbolo al posto della "D" quando fa il mazziere. */
  dealerBadge?: string;
}

/** Per nome del giocatore (minuscolo, senza spazi ai lati). */
export const SPECIAL_CHARACTERS: Record<string, SpecialCharacter> = {
  iaco: { base: "/speciali/iaco.webp", face: "/speciali/iaco_face.webp", dealerBadge: "♿️" },
};

const key = (name: string) => name.trim().toLocaleLowerCase("it");

export const specialById = (id: string | undefined): SpecialCharacter | undefined =>
  id && Object.prototype.hasOwnProperty.call(SPECIAL_CHARACTERS, id) ? SPECIAL_CHARACTERS[id] : undefined;

export const specialOf = (name: string | null | undefined): SpecialCharacter | undefined => (name ? specialById(key(name)) : undefined);

/** Il simbolo del mazziere per questo giocatore: la "D", o quello suo se ne ha uno. */
export const dealerBadgeOf = (name: string | null | undefined): string => specialOf(name)?.dealerBadge ?? "D";

/** Categorie che stanno sulla faccia. */
export const FACE_CATEGORIES: readonly Category[] = ["facial", "glasses", "mouth"];

/** Il pezzo coprirebbe la faccia: un personaggio speciale non può metterlo. */
export const coversFace = (item: Pick<CatalogItem, "category" | "hidesFace">) => FACE_CATEGORIES.includes(item.category) || !!item.hidesFace;

/**
 * Il personaggio da disegnare per questo nome: per un giocatore speciale aggiunge la sua faccia
 * (anche se non ha un personaggio salvato). Il segno non si salva: `normalize` lo toglie.
 */
export function withSpecial(name: string | null | undefined, config: CharacterConfig | null | undefined): CharacterConfig | null {
  const id = name ? key(name) : "";
  if (!specialById(id)) return config ?? null;
  return { ...(config ?? {}), special: id };
}
