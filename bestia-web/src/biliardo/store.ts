import type { CharacterConfig } from "@/lib/avatar/catalog";
import { ensureUser, getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { BiliardoEvent, StartedEvent } from "./engine";
import type { Match } from "./incontro";
import { LocalStore } from "./localStore";
import { OnlineStore, isMissingTable } from "./onlineStore";

/** Dove stanno le partite di biliardo. Niente in comune con quelle di Bestia e Mercante. */

export interface GameInfo {
  id: string;
  /** Da scrivere sulla TV e sui telefoni. */
  code: string;
  title: string;
  updatedAt: string;
  ended: boolean;
  /** L'ho creata io. */
  mine: boolean;
  /** Ho un posto al tavolo. Si sa solo nell'elenco delle partite. */
  playing?: boolean;
  /** La compagnia della partita: la stessa degli altri giochi. null: partita al volo. */
  groupId: string | null;
  /** Chi gioca e com'è andata. Si sa solo negli elenchi; manca se non si è riusciti a leggerlo. */
  match?: Match | null;
}

export interface Snapshot {
  game: GameInfo;
  events: BiliardoEvent[];
  /** Giocatori collegati da un telefono. */
  seats: string[];
  mySeat: string | null;
  /** Il personaggio nel profilo di chi è collegato, per giocatore: lo stesso degli altri giochi. */
  faces: Record<string, CharacterConfig>;
}

/** Una partita finita, per le statistiche. */
export interface FinishedGame {
  game: GameInfo;
  events: BiliardoEvent[];
  /** giocatore → profilo di chi giocava da quel posto, o del membro della compagnia. */
  profiles: Record<string, string>;
  /** giocatore → membro della compagnia. */
  members: Record<string, string>;
  mySeat: string | null;
}

/** La compagnia in cui creare la partita e chi è, tra i giocatori, ogni membro. */
export interface GroupTable {
  groupId: string;
  members: Record<string, string>;
}

/** Una riga della chat della partita. */
export interface ChatMessage {
  id: number;
  name: string;
  text: string;
  at: string;
  /** L'ho scritta io. */
  mine: boolean;
}
/** Quanto può essere lungo un messaggio (lo dice anche 0028_biliardo_chat.sql). */
export const CHAT_MAX = 200;

/** La partita è andata avanti mentre si salvava. */
export class ConflictError extends Error {}
/** Quel giocatore è già collegato a un altro telefono. */
export class SeatTakenError extends Error {}

export interface BiliardoStore {
  /** false: solo questo dispositivo, ci si passa il telefono. */
  readonly online: boolean;
  list(): Promise<GameInfo[]>;
  create(title: string, event: StartedEvent, group?: GroupTable | null): Promise<GameInfo>;
  remove(id: string): Promise<void>;
  /** Apre una partita dal codice; null se non esiste. */
  open(code: string): Promise<string | null>;
  /** `known`: quello che si ha già, per scaricare solo gli eventi nuovi. */
  load(id: string, known?: Snapshot | null): Promise<Snapshot | null>;
  /** `expected`: quanti eventi c'erano; se ne sono arrivati altri, ConflictError. */
  play(id: string, event: BiliardoEvent, expected: number, ended: boolean): Promise<void>;
  /** `character`: quello già creato su questo telefono, per chi non ne ha ancora uno nel profilo. */
  claim(id: string, playerId: string, character?: CharacterConfig | null): Promise<void>;
  release(id: string, playerId: string): Promise<void>;
  /** Il mio personaggio, nel profilo: lo stesso degli altri giochi. */
  saveCharacter(character: CharacterConfig | null): Promise<void>;
  /** Le partite di una compagnia, dalla più recente. */
  groupGames(groupId: string): Promise<GameInfo[]>;
  /** Tutte le partite finite che vedo, o solo quelle di una compagnia. */
  finished(groupId?: string): Promise<FinishedGame[]>;
  subscribe(id: string | null, onChange: () => void): () => void;
  /** Gli ultimi messaggi, dal più vecchio; null se qui la chat non c'è. */
  chat(id: string): Promise<ChatMessage[] | null>;
  say(id: string, text: string): Promise<void>;
  subscribeChat(id: string, onChange: () => void): () => void;
}

/** Oltre questo tempo (ms) una richiesta è persa. */
const ANSWER_MS = 7_000;
/**
 * Una risposta entro un tempo massimo. Quando il telefono cambia rete (dal Wi-Fi al 5G, in ascensore) una richiesta può non
 * tornare mai, nemmeno con un errore: senza un limite il gioco resterebbe fermo ad aspettarla.
 */
export function soon<T>(work: Promise<T>, ms = ANSWER_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Connessione non riuscita: riprova")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

let store: Promise<BiliardoStore> | null = null;

/**
 * Online se Supabase c'è e ha le tabelle del biliardo (0026_biliardo.sql); altrimenti su questo dispositivo. Se è solo la
 * rete a mancare si resta online: l'errore si vede e si riprova.
 */
export function getStore(): Promise<BiliardoStore> {
  store ??= (async () => {
    if (!isSupabaseConfigured) return new LocalStore();
    // prima l'accesso come ospite: senza, il database rifiuta la domanda
    await soon(ensureUser()).catch(() => null);
    const { error } = await soon(Promise.resolve(getSupabase().from("biliardo_games").select("id").limit(1))).catch(() => ({ error: null }));
    return error && isMissingTable(error) ? new LocalStore() : new OnlineStore(getSupabase());
  })();
  return store;
}

/** Solo per i test. */
export function setStoreForTests(s: BiliardoStore | null) {
  store = s ? Promise.resolve(s) : null;
}
