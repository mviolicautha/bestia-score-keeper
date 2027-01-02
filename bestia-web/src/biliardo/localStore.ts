import { newId } from "@/lib/repository";
import type { BiliardoEvent, StartedEvent } from "./engine";
import { matchOf } from "./incontro";
import { ConflictError, type BiliardoStore, type FinishedGame, type GameInfo, type Snapshot } from "./store";

const KEY = "biliardo:games";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // come biliardo_create: niente 0/O, 1/I

interface Saved {
  id: string;
  code: string;
  title: string;
  updatedAt: string;
  ended: boolean;
  events: BiliardoEvent[];
}

/** Partite solo su questo dispositivo: si gioca passandosi il telefono, e la TV può essere un'altra scheda. */
export class LocalStore implements BiliardoStore {
  readonly online = false;
  private listeners = new Set<() => void>();

  private read(): Saved[] {
    try {
      const list = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  private write(games: Saved[]) {
    window.localStorage.setItem(KEY, JSON.stringify(games));
    this.listeners.forEach((l) => l());
  }

  private info = (g: Saved): GameInfo => ({ id: g.id, code: g.code, title: g.title, updatedAt: g.updatedAt, ended: g.ended, mine: true, groupId: null });

  async list() {
    return this.read().map((g) => ({ ...this.info(g), match: matchOf(g.events) })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(title: string, event: StartedEvent) {
    const games = this.read();
    let code: string;
    do code = Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
    while (games.some((g) => g.code === code));
    const g: Saved = { id: newId(), code, title, updatedAt: new Date().toISOString(), ended: false, events: [event] };
    this.write([...games, g]);
    return this.info(g);
  }

  async remove(id: string) {
    this.write(this.read().filter((g) => g.id !== id));
  }

  async open(code: string) {
    return this.read().find((g) => g.code === code.trim().toUpperCase())?.id ?? null;
  }

  async load(id: string): Promise<Snapshot | null> {
    const g = this.read().find((x) => x.id === id);
    // qui i personaggi sono già quelli salvati sul dispositivo
    return g ? { game: this.info(g), events: g.events, seats: [], mySeat: null, faces: {} } : null;
  }

  async play(id: string, event: BiliardoEvent, expected: number, ended: boolean) {
    const games = this.read(), game = games.find((g) => g.id === id);
    if (!game) throw new Error("Partita non trovata");
    if (game.events.length !== expected) throw new ConflictError();
    this.write(games.map((g) => (g === game ? { ...g, events: [...g.events, event], ended, updatedAt: new Date().toISOString() } : g)));
  }

  async claim() {
    /* un dispositivo solo: nessun posto da prendere */
  }

  async release() {
    /* come sopra */
  }

  async saveCharacter() {
    /* il personaggio è già sul dispositivo */
  }

  async groupGames() {
    return []; // le compagnie esistono solo online
  }

  async finished(groupId?: string): Promise<FinishedGame[]> {
    if (groupId) return [];
    return this.read().filter((g) => g.ended).map((g) => ({ game: this.info(g), events: g.events, profiles: {}, members: {}, mySeat: null }));
  }

  async chat() {
    return null; // un dispositivo solo: si è già tutti lì
  }

  async say() {
    /* come sopra */
  }

  subscribeChat() {
    return () => {};
  }

  subscribe(_id: string | null, onChange: () => void) {
    this.listeners.add(onChange);
    const onStorage = (e: StorageEvent) => (e.key === KEY || e.key === null) && onChange();
    window.addEventListener("storage", onStorage);
    return () => {
      this.listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  }
}
