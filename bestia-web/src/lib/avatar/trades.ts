"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureUser, getSupabase, isSupabaseConfigured } from "../supabase";
import type { CharacterConfig } from "./catalog";
import { collectibles, type Duplicate } from "./packs";

/**
 * Scambi di doppioni dentro la compagnia (supabase/migrations/0016_scambi.sql).
 *
 * Chi crea un annuncio dice quale pezzo cerca e mette da 1 a 3 suoi doppioni tra cui scegliere;
 * chi ha il pezzo cercato come doppione ne sceglie uno e lo scambio avviene subito. Tutti i
 * controlli li fa il database: qui ci sono solo le chiamate e i conti per mostrare la bacheca.
 */

/** Stessi valori di 0016_scambi.sql (il prezzo di 0017_regalo_scambi.sql; trades.test.ts lo controlla). */
export const TRADE = {
  /** Gettoni per pubblicare un annuncio (non tornano indietro). */
  price: 60,
  /** Annunci aperti per persona, in tutto. */
  maxOffers: 3,
  /** Doppioni offerti in un annuncio. */
  maxOptions: 3,
};

export interface TradePerson {
  name: string;
  character: CharacterConfig | null;
}

export interface TradeOffer {
  id: number;
  groupId: string;
  groupName: string;
  mine: boolean;
  author: TradePerson;
  /** Il pezzo cercato. */
  wanted: string;
  /** I pezzi offerti (doppioni bloccati nell'annuncio), finché è aperto. */
  options: string[];
  status: "open" | "done" | "cancelled";
  /** A scambio fatto: chi l'ha preso e quale pezzo ha scelto. */
  taker: TradePerson | null;
  given: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface TradeBoard {
  groups: { id: string; name: string }[];
  /** Annunci aperti delle mie compagnie (più i miei ovunque), dal più recente. */
  open: TradeOffer[];
  /** Scambi fatti negli ultimi 14 giorni nelle mie compagnie. */
  recent: TradeOffer[];
  /** Scambi fatti sui miei annunci che non ho ancora visto. */
  news: TradeOffer[];
}

export class TradeError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  account_required: "Per scambiare serve un account.",
  not_member: "Non fai parte di questa compagnia.",
  invalid_item: "Pezzo sconosciuto.",
  already_owned: "Questo pezzo ce l'hai già.",
  bad_options: "Scegli da 1 a 3 doppioni liberi, di pezzi diversi.",
  too_many_offers: `Hai già ${TRADE.maxOffers} annunci aperti: annullane uno per crearne un altro.`,
  not_enough_coins: "Non hai abbastanza gettoni.",
  offer_not_found: "Annuncio non trovato.",
  offer_closed: "Troppo tardi: questo annuncio non c'è più.",
  own_offer: "È un tuo annuncio.",
  bad_option: "Questo pezzo non è nell'annuncio.",
  no_duplicate: "Non hai un doppione libero del pezzo cercato.",
};

function friendly(error: { code?: string; message: string }): TradeError {
  for (const [code, text] of Object.entries(MESSAGES)) if (error.message.includes(code)) return new TradeError(text, code);
  if (error.code === "PGRST202" || error.code === "42P01" || error.code === "42883")
    return new TradeError("Il database non è aggiornato per gli scambi: va eseguito 0016_scambi.sql (vedi SUPABASE.md).", "migration_missing");
  if (/Failed to fetch|NetworkError/i.test(error.message)) return new TradeError("Nessuna connessione.", "offline");
  return new TradeError(error.message, error.code ?? "unknown");
}

interface RawOffer {
  id: number;
  group_id: string;
  group_name: string;
  mine: boolean;
  author: TradePerson;
  wanted: string;
  options: string[];
  status: TradeOffer["status"];
  taker: TradePerson | null;
  given: string | null;
  created_at: string;
  closed_at: string | null;
}

const offerOf = (r: RawOffer): TradeOffer => ({
  id: Number(r.id),
  groupId: r.group_id,
  groupName: r.group_name,
  mine: r.mine,
  author: r.author,
  wanted: r.wanted,
  options: r.options ?? [],
  status: r.status,
  taker: r.taker,
  given: r.given,
  createdAt: r.created_at,
  closedAt: r.closed_at,
});

export class TradeService {
  constructor(
    private readonly sb: SupabaseClient,
    private readonly user: () => Promise<string> = () => ensureUser(sb),
  ) {}

  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    await this.user();
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw friendly(error);
    return data as T;
  }

  async load(): Promise<TradeBoard> {
    const raw = await this.rpc<{ groups: TradeBoard["groups"]; open: RawOffer[]; recent: RawOffer[]; news: RawOffer[] }>("my_trades");
    return { groups: raw.groups ?? [], open: (raw.open ?? []).map(offerOf), recent: (raw.recent ?? []).map(offerOf), news: (raw.news ?? []).map(offerOf) };
  }

  /** Pubblica un annuncio: restituisce il nuovo saldo. */
  async create(groupId: string, wanted: string, dupIds: number[]): Promise<{ id: number; coins: number }> {
    return this.rpc("create_trade_offer", { p_group: groupId, p_wanted: wanted, p_dups: dupIds });
  }

  async cancel(offerId: number): Promise<void> {
    await this.rpc("cancel_trade_offer", { p_offer: offerId });
  }

  /** Accetta un annuncio scegliendo uno dei pezzi offerti. */
  async accept(offerId: number, item: string): Promise<{ received: string; gave: string }> {
    return this.rpc("accept_trade_offer", { p_offer: offerId, p_item: item });
  }

  async markSeen(): Promise<void> {
    await this.rpc("mark_trades_seen");
  }
}

let service: TradeService | null = null;
export function getTrades(): TradeService | null {
  if (service) return service;
  if (!isSupabaseConfigured) return null;
  service = new TradeService(getSupabase());
  return service;
}

/** Solo per i test. */
export function setTradesForTests(s: TradeService | null) {
  service = s;
}

// ---------------------------------------------------------------- conti per la bacheca

/** I doppioni non bloccati in un annuncio. */
export const freeDuplicates = (dups: readonly Duplicate[]) => dups.filter((d) => d.offerId == null);

/** Cosa posso fare con un annuncio di un altro: se ho il pezzo cercato e quali offerti mi mancano. */
export function acceptability(offer: Pick<TradeOffer, "wanted" | "options">, owned: ReadonlySet<string>, dups: readonly Duplicate[]) {
  const hasWanted = freeDuplicates(dups).some((d) => d.itemId === offer.wanted);
  const options = offer.options.map((item) => ({ item, owned: owned.has(item) }));
  return { hasWanted, options, canAccept: hasWanted && options.some((o) => !o.owned) };
}

/** I pezzi che si possono cercare: quelli da collezionare che non ho. */
export const wantable = (owned: ReadonlySet<string>) => collectibles.filter((i) => !owned.has(i.id));

/** Un doppione per pezzo, tra quelli liberi: i pezzi che posso offrire. */
export function offerable(dups: readonly Duplicate[]): Duplicate[] {
  const seen = new Set<string>();
  return freeDuplicates(dups).filter((d) => (seen.has(d.itemId) ? false : (seen.add(d.itemId), true)));
}

/** Annunci aperti di una compagnia: prima quelli che posso accettare, poi gli altri, poi i miei. */
export function sortOffers(offers: readonly TradeOffer[], owned: ReadonlySet<string>, dups: readonly Duplicate[]): TradeOffer[] {
  const rank = (o: TradeOffer) => (o.mine ? 2 : acceptability(o, owned, dups).canAccept ? 0 : 1);
  return [...offers].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}

/** "oggi", "ieri", "3 giorni fa" (giorni italiani). */
export function ago(iso: string, now: Date = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(d);
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(new Date(iso)))) / 86_400_000);
  if (days <= 0) return "oggi";
  if (days === 1) return "ieri";
  return `${days} giorni fa`;
}
