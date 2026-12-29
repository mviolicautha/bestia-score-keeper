import type { CharacterConfig } from "@/lib/avatar/catalog";
import { ensureUser, getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { MercanteEvent, PhoneEvent, Secret, StartedEvent } from "./engine";
import { LocalStore } from "./localStore";
import { OnlineStore, isMissingTable } from "./onlineStore";

/** Dove stanno le partite di Mercante in Fiera. Niente in comune con quelle di Bestia. */

export interface GameInfo {
  id: string;
  /** Da scrivere sulla TV e sui telefoni. */
  code: string;
  title: string;
  updatedAt: string;
  ended: boolean;
  /** Conduco io da questo dispositivo (o da un altro con il mio account). */
  mine: boolean;
}

export interface Snapshot {
  game: GameInfo;
  events: MercanteEvent[];
  /** Solo per chi conduce. */
  secret: Secret | null;
  /** Giocatori collegati da un telefono. */
  seats: string[];
  mySeat: string | null;
  /** Il personaggio nel profilo di chi è collegato, per giocatore. Lo stesso della Bestia. */
  faces: Record<string, CharacterConfig>;
}

/** Una partita finita, per le statistiche. */
export interface FinishedGame {
  game: GameInfo;
  events: MercanteEvent[];
  /** giocatore → profilo di chi giocava da quel posto. */
  profiles: Record<string, string>;
  /** Il mio giocatore, se ho preso posto. */
  mySeat: string | null;
}

/** La partita è andata avanti mentre si salvava: si rilegge e si riprova. */
export class ConflictError extends Error {}
/** Quel giocatore è già collegato a un altro telefono. */
export class SeatTakenError extends Error {}

export interface MercanteStore {
  /** false: solo questo dispositivo, senza telefoni né TV su altri schermi. */
  readonly online: boolean;
  list(): Promise<GameInfo[]>;
  create(title: string, event: StartedEvent, secret: Secret): Promise<GameInfo>;
  remove(id: string): Promise<void>;
  /** Apre una partita dal codice; null se non esiste. */
  open(code: string): Promise<string | null>;
  /** `known`: quello che si ha già, per non riscaricare gli eventi se non è cambiato niente. */
  load(id: string, known?: Snapshot | null): Promise<Snapshot | null>;
  /** Azioni di chi conduce. `expected`: quanti eventi c'erano; se ne sono arrivati altri, ConflictError. */
  append(id: string, events: MercanteEvent[], expected: number, ended: boolean): Promise<void>;
  undo(id: string, keep: number, expected: number): Promise<void>;
  /** Offerte e scambi dal telefono: il giocatore è sempre quello del posto preso. */
  play(id: string, event: PhoneEvent): Promise<void>;
  /** `character`: quello già creato su questo telefono, per chi non ne ha ancora uno nel profilo. */
  claim(id: string, playerId: string, character?: CharacterConfig | null): Promise<void>;
  release(id: string, playerId: string): Promise<void>;
  /** Salva il mio personaggio nel profilo: vale anche nella Bestia. */
  saveCharacter(character: CharacterConfig | null): Promise<void>;
  /** Tutte le partite finite che vedo. */
  finished(): Promise<FinishedGame[]>;
  subscribe(id: string | null, onChange: () => void): () => void;
}

let store: Promise<MercanteStore> | null = null;

/**
 * Online se Supabase c'è e ha le tabelle del Mercante (0022_mercante.sql); altrimenti su questo
 * dispositivo. Se è solo la rete a mancare si resta online: l'errore si vede e si riprova.
 */
export function getStore(): Promise<MercanteStore> {
  store ??= (async () => {
    if (!isSupabaseConfigured) return new LocalStore();
    // prima l'accesso come ospite: senza, il database rifiuta la domanda
    await ensureUser().catch(() => null);
    const { error } = await getSupabase().from("mercante_games").select("id").limit(1);
    return error && isMissingTable(error) ? new LocalStore() : new OnlineStore(getSupabase());
  })();
  return store;
}

/** Solo per i test. */
export function setStoreForTests(s: MercanteStore | null) {
  store = s ? Promise.resolve(s) : null;
}
