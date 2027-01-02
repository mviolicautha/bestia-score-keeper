"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { keep, recall } from "../kept";
import { ensureUser, getSupabase, isSupabaseConfigured } from "../supabase";
import type { Duplicate, PackCard, PackKind, Rarity } from "./packs";

/**
 * Album e gettoni dell'account, letti e scritti solo con le funzioni del database
 * (0009_bustine.sql): l'app chiede di aprire una bustina, il database decide cosa esce.
 */

export interface GameReward {
  gameId: string;
  title: string;
  coins: number;
}

export interface Collection {
  coins: number;
  /** Bustina di benvenuto ancora da aprire. */
  welcome: boolean;
  /** Bustina del giorno ancora da aprire. */
  daily: boolean;
  owned: ReadonlySet<string>;
  /** Gettoni guadagnati con le partite dall'ultima volta (da festeggiare una volta sola). */
  rewards: GameReward[];
  /** Bustine vinte con gli obiettivi, da aprire gratis (0010_obiettivi.sql). */
  packs?: BonusPacks;
  /** Premi degli obiettivi pronti da riscuotere. */
  goalsReady?: number;
  /** Doppioni nell'armadietto (0015_doppioni.sql; senza, i doppioni diventano subito gettoni). */
  duplicates?: Duplicate[];
  /** Scambi fatti sui miei annunci da vedere (0016_scambi.sql). */
  tradesNews?: number;
  /** Regali da riscattare (id, vedi src/lib/gifts.ts; 0017_regalo_scambi.sql). */
  gifts?: string[];
}

export interface BonusPacks {
  classica: number;
  oro: number;
}

export interface PackResult {
  cards: PackCard[];
  coins: number;
  packs?: BonusPacks;
}

export interface DiscardResult {
  /** Gettoni presi scartando. */
  gained: number;
  discarded: number;
  /** Nuovo saldo. */
  coins: number;
}

export class CollectionError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  account_required: "Per collezionare i pezzi serve un account.",
  not_enough_coins: "Non hai abbastanza gettoni.",
  daily_used: "La bustina di oggi l'hai già aperta: torna domani!",
  already_opened: "La bustina di benvenuto l'hai già aperta.",
  invalid_pack: "Bustina sconosciuta.",
  gift_claimed: "Questo regalo l'hai già riscattato.",
  no_gift: "Questo regalo non è per te.",
  not_keeper: "Questo regalo non tocca a te sbloccarlo (o è già sbloccato).",
};

/** Canale su cui il custode avvisa tutti i telefoni che un regalo è stato sbloccato (0020_regalo_natale.sql). */
const GIFT_CHANNEL = "regali";
const GIFT_EVENT = "sbloccato";

function friendly(error: { code?: string; message: string }): CollectionError {
  for (const [code, text] of Object.entries(MESSAGES)) if (error.message.includes(code)) return new CollectionError(text, code);
  if (error.code === "PGRST202" || error.code === "42P01" || error.code === "42883")
    return new CollectionError("Il database non è aggiornato per le bustine: va eseguito 0009_bustine.sql (vedi SUPABASE.md).", "migration_missing");
  if (/Failed to fetch|NetworkError/i.test(error.message)) return new CollectionError("Nessuna connessione.", "offline");
  return new CollectionError(error.message, error.code ?? "unknown");
}

interface RawCollection {
  coins: number;
  welcome: boolean;
  daily: boolean;
  items: string[];
  rewards: { game_id: string; title: string; coins: number }[];
  packs?: BonusPacks;
  goals_ready?: number;
  duplicates?: { id: number; item: string; offer?: number | null }[];
  trades_news?: number;
  gifts?: string[];
}

export class CollectionService {
  constructor(
    private readonly sb: SupabaseClient,
    private readonly user: () => Promise<string> = () => ensureUser(sb),
  ) {}

  async load(): Promise<Collection> {
    await this.user();
    // gli ospiti anonimi non hanno album: inutile chiederlo al database
    const { data: auth, error: unknown } = await this.sb.auth.getUser();
    if (isAuthRetryableFetchError(unknown)) throw new CollectionError("Nessuna connessione.", "offline");
    if (!auth.user || auth.user.is_anonymous || !auth.user.email) throw new CollectionError(MESSAGES.account_required, "account_required");
    const { data, error } = await this.sb.rpc("my_collection");
    if (error) throw friendly(error);
    const raw = data as RawCollection;
    return {
      coins: raw.coins,
      welcome: raw.welcome,
      daily: raw.daily,
      owned: new Set(raw.items ?? []),
      rewards: (raw.rewards ?? []).map((r) => ({ gameId: r.game_id, title: r.title, coins: r.coins })),
      packs: raw.packs,
      goalsReady: raw.goals_ready,
      duplicates: raw.duplicates?.map((d) => ({ id: Number(d.id), itemId: d.item, offerId: d.offer == null ? null : Number(d.offer) })),
      tradesNews: raw.trades_news,
      gifts: raw.gifts,
    };
  }

  async open(kind: PackKind): Promise<PackResult> {
    await this.user();
    const { data, error } = await this.sb.rpc("open_pack", { p_kind: kind });
    if (error) throw friendly(error);
    const raw = data as {
      coins: number;
      packs?: BonusPacks;
      cards: { id: string; rarity: Rarity; new: boolean; coins: number; dup?: number | null; value?: number }[];
    };
    return {
      coins: raw.coins,
      packs: raw.packs,
      cards: raw.cards.map((c) => ({
        id: c.id,
        rarity: c.rarity,
        isNew: c.new,
        coins: c.coins,
        ...(c.dup != null ? { dupId: Number(c.dup), value: c.value ?? 0 } : {}),
      })),
    };
  }

  /** Riscatta un regalo: la bustina va tra quelle vinte. */
  async claimGift(id: string): Promise<{ coins: number; packs: BonusPacks }> {
    await this.user();
    const { data, error } = await this.sb.rpc("claim_gift", { p_gift: id });
    if (error) throw friendly(error);
    return data as { coins: number; packs: BonusPacks };
  }

  /** I regali chiusi che tocca a me sbloccare (vuoto per tutti tranne il custode, o senza 0020). */
  async giftKeys(): Promise<string[]> {
    await this.user();
    const { data, error } = await this.sb.rpc("my_gift_keys");
    if (error) {
      const e = friendly(error);
      if (e.code === "migration_missing") return [];
      throw e;
    }
    return (data as string[] | null) ?? [];
  }

  /** Il custode sblocca un regalo: da ora arriva a tutti, e i telefoni aperti lo vedono subito. */
  async unlockGift(id: string): Promise<void> {
    await this.user();
    const { error } = await this.sb.rpc("unlock_gift", { p_gift: id });
    if (error) throw friendly(error);
    // l'avviso è solo una spinta a ricaricare: chi lo perde vede il regalo al prossimo caricamento.
    // channel() restituisce quello di watchGifts se c'è già: si manda senza toccarlo (via HTTP).
    await this.sb
      .channel(GIFT_CHANNEL)
      .httpSend(GIFT_EVENT, { id }, { timeout: 5000 })
      .catch(() => undefined);
  }

  /** Avvisa quando il custode sblocca un regalo (per far comparire il popup senza ricaricare). */
  watchGifts(onUnlock: () => void): () => void {
    const channel = this.sb.channel(GIFT_CHANNEL).on("broadcast", { event: GIFT_EVENT }, onUnlock).subscribe();
    return () => void this.sb.removeChannel(channel);
  }

  /** Scarta dei doppioni dell'armadietto in cambio di gettoni. */
  async discard(ids: number[]): Promise<DiscardResult> {
    await this.user();
    const { data, error } = await this.sb.rpc("discard_duplicates", { p_ids: ids });
    if (error) throw friendly(error);
    return data as DiscardResult;
  }
}

let service: CollectionService | null = null;
export function getCollections(): CollectionService | null {
  if (!isSupabaseConfigured) return null;
  if (!service) service = new CollectionService(getSupabase());
  return service;
}

// ---------------------------------------------------------------- stato condiviso

/**
 * - "off": niente bustine (app solo locale, o database senza 0009): tutti i pezzi restano liberi
 *   come prima;
 * - "guest": ospite senza account: solo i pezzi liberi;
 * - "ready": album dell'account.
 */
export type CollectionState =
  | { status: "loading" }
  | { status: "off" }
  | { status: "guest" }
  | { status: "error"; message: string }
  | { status: "ready"; collection: Collection };

/** Come l'album resta sul telefono: si vede subito riaprendo l'app. Premi da festeggiare e regali no: quelli li dice solo il database. */
type KeptAlbum = { status: "guest" } | { status: "ready"; collection: Omit<Collection, "owned" | "rewards" | "gifts"> & { owned: string[] } };

function restore(): CollectionState {
  if (!isSupabaseConfigured) return { status: "off" };
  const kept = recall<KeptAlbum>("album");
  if (!kept) return { status: "loading" };
  return kept.status === "ready" ? { status: "ready", collection: { ...kept.collection, owned: new Set(kept.collection.owned), rewards: [] } } : kept;
}

let state: CollectionState = restore();
let inflight: Promise<void> | null = null;
let loadedOnce = false;
const listeners = new Set<() => void>();

function set(next: CollectionState) {
  state = next;
  if (next.status === "guest") keep<KeptAlbum>("album", next);
  else if (next.status === "ready") {
    const { owned, rewards: _rewards, gifts: _gifts, ...rest } = next.collection;
    void [_rewards, _gifts];
    keep<KeptAlbum>("album", { status: "ready", collection: { ...rest, owned: [...owned] } });
  }
  listeners.forEach((fn) => fn());
}

/** Ricarica l'album (dopo una partita, un acquisto, il login...). */
export function refreshCollection(): Promise<void> {
  const svc = getCollections();
  if (!svc) return Promise.resolve();
  if (inflight) return inflight;
  inflight = svc
    .load()
    .then(
      (collection) => {
        // i premi appena arrivati si sommano a quelli non ancora festeggiati
        const pending = state.status === "ready" ? state.collection.rewards : [];
        set({ status: "ready", collection: { ...collection, rewards: [...pending, ...collection.rewards] } });
      },
      (e: unknown) => {
        const err = e instanceof CollectionError ? e : friendly({ message: String(e) });
        if (err.code === "account_required") set({ status: "guest" });
        else if (err.code === "migration_missing") set({ status: "off" });
        else if (state.status !== "ready") set({ status: "error", message: err.message });
      },
    )
    .finally(() => {
      inflight = null;
      loadedOnce = true;
    });
  return inflight;
}

/** Dopo aver aperto una bustina: aggiorna gettoni e album senza ricaricare. */
export function applyPackResult(kind: PackKind, result: PackResult) {
  if (state.status !== "ready") return;
  const c = state.collection;
  const owned = new Set(c.owned);
  for (const card of result.cards) owned.add(card.id);
  const fresh = result.cards.filter((card) => card.dupId !== undefined).map((card) => ({ id: card.dupId!, itemId: card.id }));
  set({
    status: "ready",
    collection: {
      ...c,
      coins: result.coins,
      packs: result.packs ?? c.packs,
      owned,
      duplicates: c.duplicates || fresh.length ? [...(c.duplicates ?? []), ...fresh] : undefined,
      welcome: kind === "benvenuto" ? false : c.welcome,
      daily: kind === "giornaliera" ? false : c.daily,
    },
  });
}

/** Dopo aver scartato dei doppioni: spariscono dall'armadietto, arrivano i gettoni. */
export function applyDiscard(ids: readonly number[], result: DiscardResult) {
  if (state.status !== "ready") return;
  const c = state.collection;
  const gone = new Set(ids);
  set({ status: "ready", collection: { ...c, coins: result.coins, duplicates: c.duplicates?.filter((d) => !gone.has(d.id)) } });
}

/** Dopo aver riscosso premi degli obiettivi: nuovi gettoni, bustine vinte e premi rimasti. */
export function applyGoalsClaim(coins: number, packs: BonusPacks, goalsReady: number) {
  if (state.status !== "ready") return;
  set({ status: "ready", collection: { ...state.collection, coins, packs, goalsReady } });
}

/** Dopo aver riscattato un regalo: la bustina in più e il regalo che sparisce. */
export function applyGiftClaim(id: string, result: { coins: number; packs: BonusPacks }) {
  if (state.status !== "ready") return;
  const c = state.collection;
  set({ status: "ready", collection: { ...c, coins: result.coins, packs: result.packs, gifts: c.gifts?.filter((g) => g !== id) } });
}

/** I premi delle partite sono stati festeggiati: non mostrarli di nuovo. */
export function clearRewards() {
  if (state.status !== "ready" || state.collection.rewards.length === 0) return;
  set({ status: "ready", collection: { ...state.collection, rewards: [] } });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const SERVER: CollectionState = { status: "loading" };

/** L'album dell'account di questo telefono; si carica da solo la prima volta. */
export function useCollection(): CollectionState {
  const current = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER,
  );
  useEffect(() => {
    if (!loadedOnce) void refreshCollection();
  }, []);
  return current;
}

/**
 * Quali pezzi si possono indossare: "all" quando le bustine non ci sono (tutto libero),
 * altrimenti l'insieme dei pezzi posseduti (i capelli sono sempre liberi, vedi packs.ts).
 */
export type Unlocked = "all" | ReadonlySet<string>;

const NONE: ReadonlySet<string> = new Set();

export function unlockedOf(s: CollectionState): Unlocked {
  if (s.status === "off") return "all";
  if (s.status === "ready") return s.collection.owned;
  return NONE;
}

/**
 * Cosa può indossare un personaggio nell'editor. Il proprio usa il proprio album; quello di un
 * altro (il master che veste un ospite) solo i pezzi liberi: i pezzi si sbloccano con l'account
 * di chi li indossa.
 */
export function editorAccess(s: CollectionState, mine: boolean): { unlocked: Unlocked; collect: "packs" | "account" | "none" } {
  if (s.status === "off") return { unlocked: "all", collect: "none" };
  if (!mine) return { unlocked: NONE, collect: "none" };
  if (s.status === "guest") return { unlocked: NONE, collect: "account" };
  return { unlocked: unlockedOf(s), collect: "packs" };
}

/** Solo per i test. */
export function resetCollectionState(next: CollectionState = isSupabaseConfigured ? { status: "loading" } : { status: "off" }) {
  state = next;
  inflight = null;
  loadedOnce = next.status !== "loading";
  listeners.forEach((fn) => fn());
}
