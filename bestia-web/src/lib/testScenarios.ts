import { replay, type GameEvent, type GameState, type HistoryEntry } from "@/engine";

/**
 * Serate finte per la pagina /testadmin: ogni situazione è una sequenza di eventi veri, passata
 * dal motore, così il momento sulla TV (e la presa in giro) è esattamente quello di una partita.
 * Il protagonista è sempre `p3`, col nome scelto nella pagina.
 */

export const HERO = "p3";
const OTHERS = ["Anna", "Bruno", "Carla", "", "Elena"];

const win = (id: string): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [id], tricks: 3 }], losers: [] });
const bestia = (winner: string, ...losers: string[]): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [winner], tricks: 3 }], losers: losers.map((l) => [l]) });
const v = HERO;

export interface Scenario {
  id: string;
  label: string;
  /** Gli eventi dopo l'inizio della partita; l'ultimo è la mano da mostrare. */
  events: GameEvent[];
}

export const SCENARIOS: Scenario[] = [
  { id: "prima", label: "Prima mano della serata", events: [bestia("p0", v)] },
  { id: "generica", label: "Niente di speciale", events: [win("p0"), win("p1"), bestia("p0", v)] },
  { id: "seconda", label: "Seconda bestia della serata", events: [win("p0"), bestia("p0", v), win("p1"), win("p2"), bestia("p1", v)] },
  { id: "due-di-fila", label: "Due bestie di fila", events: [win("p0"), bestia("p0", v), bestia("p1", v)] },
  { id: "tre-di-fila", label: "Tre bestie di fila", events: [win("p0"), bestia("p0", v), bestia("p1", v), bestia("p2", v)] },
  { id: "terza", label: "Terza bestia della serata", events: [win("p0"), bestia("p0", v), win("p2"), bestia("p2", v), win("p4"), bestia("p4", v)] },
  { id: "vinto-prima", label: "Aveva vinto la mano prima", events: [win("p0"), win(v), bestia("p1", v)] },
  { id: "piatto-pesante", label: "Piatto pesante pagato", events: [win("p0"), bestia("p0", "p1", "p2", "p4"), bestia("p1", "p0", "p2", "p4"), bestia("p1", v)] },
  { id: "crollo", label: "Era in attivo, ora è in rosso", events: [win("p0"), bestia(v, "p1"), bestia(v, "p2"), bestia(v, "p4"), bestia("p0", "p1", "p2"), bestia("p2", v)] },
  { id: "carte-male", label: "Carte date male", events: [win("p0"), win("p2"), { type: "misdeal" }] },
  { id: "doppia", label: "Doppia bestia", events: [win("p0"), win("p2"), bestia("p0", v, "p1")] },
  { id: "gruppo", label: "Bestia di gruppo (3)", events: [win("p0"), win("p2"), bestia("p0", v, "p1", "p4")] },
  { id: "traguardo", label: "10ª bestia del tavolo", events: [win("p0"), bestia("p0", "p1", "p2", "p4"), win("p1"), bestia("p1", "p0", "p2", "p4"), win("p2"), bestia("p2", "p0", "p1", "p4"), win("p4"), bestia("p4", v)] },
  { id: "vittoria", label: "Vittoria", events: [win("p0"), win(v)] },
  { id: "piatto-oro", label: "Piatto d'oro", events: [win("p0"), bestia("p0", "p1", "p2", "p4"), bestia("p1", "p0", "p2", "p4"), win(v)] },
  { id: "passata", label: "Mano passata", events: [win("p0"), { type: "hand_passed" }] },
  { id: "diviso", label: "Piatto diviso", events: [win("p0"), bestia("p0", "p1", "p2", "p4"), { type: "pot_split", hands: 3 }] },
];

/**
 * La serata della situazione `id`, col protagonista chiamato `name`. `variant` aggiunge mani
 * passate all'inizio: la mano cambia posizione e quindi la frase cambia variante.
 */
export function buildScenario(id: string, name: string, variant = 0): { state: GameState; history: HistoryEntry[] } {
  const scenario = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
  const players = OTHERS.map((n, i) => (i === 3 ? name.trim() || "Dario" : n));
  const events: GameEvent[] = [
    { type: "game_started", baseBetCents: 30 },
    ...players.map((n, i) => ({ type: "player_added" as const, playerId: `p${i}`, name: n })),
    ...Array.from({ length: variant }, () => ({ type: "hand_passed" as const })),
    ...scenario.events,
  ];
  return replay(events);
}
