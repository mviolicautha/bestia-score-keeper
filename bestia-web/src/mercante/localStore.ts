import { newId } from "@/lib/repository";
import type { MercanteEvent, PhoneEvent, Secret, StartedEvent } from "./engine";
import { ConflictError, SeatTakenError, type GameInfo, type FinishedGame, type MercanteStore, type Snapshot } from "./store";

const KEY = "mercante:games";
const TAB_KEY = "mercante:scheda";
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // come mercante_create: niente 0/O, 1/I

interface Saved {
  id: string;
  code: string;
  title: string;
  updatedAt: string;
  ended: boolean;
  events: MercanteEvent[];
  secret: Secret;
  /** giocatore → scheda del browser che ha preso il posto */
  seats: Record<string, string>;
}

/** Partite solo su questo dispositivo: la TV può essere un'altra scheda (o la stessa, in HDMI). */
export class LocalStore implements MercanteStore {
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

  private change(id: string, fn: (g: Saved) => Partial<Saved>) {
    const games = this.read();
    if (!games.some((g) => g.id === id)) throw new Error("Partita non trovata");
    this.write(games.map((g) => (g.id === id ? { ...g, ...fn(g) } : g)));
  }

  private tab(): string {
    let t = window.sessionStorage.getItem(TAB_KEY);
    if (!t) window.sessionStorage.setItem(TAB_KEY, (t = newId()));
    return t;
  }

  private info = (g: Saved): GameInfo => ({ id: g.id, code: g.code, title: g.title, updatedAt: g.updatedAt, ended: g.ended, mine: true, groupId: null });

  async list() {
    return this.read().map(this.info).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(title: string, event: StartedEvent, secret: Secret) {
    const games = this.read();
    let code: string;
    do code = Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
    while (games.some((g) => g.code === code));
    const g: Saved = { id: newId(), code, title, updatedAt: new Date().toISOString(), ended: false, events: [event], secret, seats: {} };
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
    if (!g) return null;
    const tab = this.tab();
    return {
      game: this.info(g),
      events: g.events,
      secret: g.secret,
      seats: Object.keys(g.seats),
      mySeat: Object.keys(g.seats).find((p) => g.seats[p] === tab) ?? null,
      faces: {}, // qui i personaggi sono già quelli salvati sul dispositivo
    };
  }

  async append(id: string, events: MercanteEvent[], expected: number, ended: boolean) {
    this.change(id, (g) => {
      if (g.events.length !== expected) throw new ConflictError();
      return { events: [...g.events, ...events], ended, updatedAt: new Date().toISOString() };
    });
  }

  async undo(id: string, keep: number, expected: number) {
    this.change(id, (g) => {
      if (g.events.length !== expected) throw new ConflictError();
      return { events: g.events.slice(0, Math.max(1, keep)), ended: false, updatedAt: new Date().toISOString() };
    });
  }

  async play(id: string, event: PhoneEvent) {
    const tab = this.tab();
    this.change(id, (g) => {
      const playerId = Object.keys(g.seats).find((p) => g.seats[p] === tab);
      if (!playerId) throw new Error("Prima scegli chi sei");
      return { events: [...g.events, { ...event, playerId }], updatedAt: new Date().toISOString() };
    });
  }

  async claim(id: string, playerId: string) {
    const tab = this.tab();
    this.change(id, (g) => {
      if (g.seats[playerId] && g.seats[playerId] !== tab) throw new SeatTakenError();
      const others = Object.entries(g.seats).filter(([, t]) => t !== tab);
      return { seats: { ...Object.fromEntries(others), [playerId]: tab } };
    });
  }

  async release(id: string, playerId: string) {
    this.change(id, (g) => ({ seats: Object.fromEntries(Object.entries(g.seats).filter(([p]) => p !== playerId)) }));
  }

  async saveCharacter() {
    /* l'editor l'ha già salvato su questo dispositivo */
  }

  async groupGames() {
    return []; // le compagnie esistono solo online
  }

  async finished(groupId?: string): Promise<FinishedGame[]> {
    if (groupId) return [];
    return this.read()
      .filter((g) => g.ended)
      .map((g) => ({ game: this.info(g), events: g.events, profiles: {}, members: {}, mySeat: null }));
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
