/**
 * Le regole della palla 8. Come negli altri giochi dell'app una partita è la sequenza dei suoi eventi: lo stato si
 * ottiene rigiocandoli, e un evento fuori posto (arrivato tardi, o di chi non è di turno) si ignora.
 */
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { MAX_SPEED, MIN_SPEED, type Outcome, type Strike } from "./physics";
import { CUE_SPOT, FOOT, isFree, nearestFree, type Balls, type Point } from "./table";

export interface Player { id: string; name: string }
export type Side = 0 | 1;
export type Group = "piene" | "mezze";

export interface StartedEvent {
  type: "started";
  players: Player[];
  /** Le due squadre: uno o due giocatori ciascuna, nell'ordine in cui tirano. */
  teams: [string[], string[]];
  /** Partite da vincere. */
  target: number;
  /** La mira mostra la bilia che si colpisce (solo in 3D). */
  aid: boolean;
  rack: Balls;
  /** I personaggi creati sul dispositivo di chi ha preparato la partita. */
  characters?: Record<string, CharacterConfig>;
}
export interface ShotEvent extends Strike {
  type: "shot";
  playerId: string;
  /** Dove si è messa la bianca, con la bilia in mano. */
  place?: Point;
  result: Outcome;
}
export type BiliardoEvent =
  | StartedEvent
  | ShotEvent
  /** Il triangolo della partita dopo. */
  | { type: "racked"; playerId: string; rack: Balls }
  | { type: "resigned"; playerId: string };

export type Foul = "bianca" | "niente" | "sbagliata" | "sponda";
export const FOUL_TEXT: Record<Foul, string> = {
  bianca: "Bianca in buca",
  niente: "Non ha toccato niente",
  sbagliata: "Ha toccato prima la bilia sbagliata",
  sponda: "Nessuna sponda dopo il contatto",
};

/** Com'è andato l'ultimo tiro. */
export interface Report {
  playerId: string;
  side: Side;
  /** Bilie cadute, senza la bianca. */
  potted: number[];
  foul: Foul | null;
  /** Tira ancora lo stesso. */
  again: boolean;
  /** Con questo tiro le bilie si sono divise. */
  assigned: Group | null;
  breaking: boolean;
  /** La nera è caduta: partita finita. */
  black: "vinta" | "persa" | null;
}

export interface Tally {
  shots: number;
  potted: number;
  fouls: number;
  /** La serie più lunga di bilie in un turno solo. */
  best: number;
  /** Partite chiuse con la nera, e buttate con la nera. */
  blacksWon: number;
  blacksLost: number;
}

export interface BiliardoState {
  players: Player[];
  teams: [string[], string[]];
  target: number;
  aid: boolean;
  /** "triangolo": una partita è finita e si aspetta la prossima. */
  phase: "gioco" | "triangolo" | "fine";
  balls: Balls;
  /** Di chi sono piene e mezze; null finché le bilie non sono divise. */
  groups: [Group, Group] | null;
  turn: { side: Side; playerId: string };
  /** Chi tira al prossimo turno di ogni squadra. */
  next: [number, number];
  /** Bilia in mano: ovunque, o dietro la linea di testa. */
  hand: "ovunque" | "testa" | null;
  breaking: boolean;
  /** Quale partita si gioca, da 1. */
  frame: number;
  score: [number, number];
  winner: Side | null;
  resigned: string | null;
  last: Report | null;
  /** Bilie di fila nel turno in corso. */
  run: number;
  tally: Record<string, Tally>;
}

export class BiliardoError extends Error {}

export const TARGETS = [1, 2, 3, 5] as const;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);
export const groupOf = (ball: number): Group | null => (ball === 0 || ball === 8 ? null : ball < 8 ? "piene" : "mezze");
export const sideOf = (s: Pick<BiliardoState, "teams">, id: string): Side | null => (s.teams[0].includes(id) ? 0 : s.teams[1].includes(id) ? 1 : null);
export const onTable = (balls: Balls) => Object.keys(balls).map(Number).filter((n) => n !== 0);
/** Le bilie che restano a una squadra, nera esclusa; null se non sono ancora divise. */
export const leftOf = (s: Pick<BiliardoState, "groups" | "balls">, side: Side): number[] | null => s.groups && onTable(s.balls).filter((n) => groupOf(n) === s.groups![side]);
/** Le bilie che chi è di turno può colpire per prime. */
export function targetsOf(s: Pick<BiliardoState, "groups" | "balls">, side: Side): number[] {
  const left = leftOf(s, side);
  if (!left) return onTable(s.balls).filter((n) => n !== 8);
  return left.length ? left : [8];
}
export const canPlace = (s: Pick<BiliardoState, "hand" | "balls">, p: Point) => !!s.hand && isFree(s.balls, p, { behind: s.hand === "testa", except: 0 });
export const teamName = (s: Pick<BiliardoState, "teams" | "players">, side: Side) => s.teams[side].map((id) => nameOf(s, id)).join(" e ");
export const nameOf = (s: Pick<BiliardoState, "players">, id: string) => s.players.find((p) => p.id === id)?.name ?? "";

const isPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "number" && Number.isFinite(x));
const isBalls = (b: unknown): b is Balls => !!b && typeof b === "object" && Object.entries(b).every(([n, p]) => /^(\d|1[0-5])$/.test(n) && isPoint(p));

function begin(e: BiliardoEvent | undefined): BiliardoState {
  if (e?.type !== "started") throw new BiliardoError("Partita senza inizio");
  const all = e.teams?.flat() ?? [];
  if (e.teams?.length !== 2 || e.teams.some((t) => t.length < 1 || t.length > 2) || new Set(all).size !== all.length || all.some((id) => !e.players.some((p) => p.id === id)))
    throw new BiliardoError("Servono due squadre da uno o due giocatori");
  if (!Number.isInteger(e.target) || e.target < 1 || e.target > 9) throw new BiliardoError("Numero di partite non valido");
  if (!isBalls(e.rack)) throw new BiliardoError("Triangolo non valido");
  return {
    players: e.players, teams: e.teams, target: e.target, aid: e.aid, phase: "gioco", balls: e.rack, groups: null,
    turn: { side: 0, playerId: e.teams[0][0] }, next: [1 % e.teams[0].length, 0], hand: "testa", breaking: true,
    frame: 1, score: [0, 0], winner: null, resigned: null, last: null, run: 0,
    tally: Object.fromEntries(all.map((id) => [id, { shots: 0, potted: 0, fouls: 0, best: 0, blacksWon: 0, blacksLost: 0 }])),
  };
}

/** Il turno passa a una squadra: tocca al suo prossimo giocatore. */
function give(s: BiliardoState, side: Side): BiliardoState {
  const next: [number, number] = [...s.next], playerId = s.teams[side][next[side]];
  next[side] = (next[side] + 1) % s.teams[side].length;
  return { ...s, turn: { side, playerId }, next, run: 0 };
}

function wins(s: BiliardoState, side: Side): BiliardoState {
  const score: [number, number] = [...s.score];
  score[side]++;
  const over = score[side] >= s.target;
  return { ...s, score, hand: null, phase: over ? "fine" : "triangolo", winner: over ? side : null };
}

/** Perché un tiro non si può fare; null se va bene. */
export function shotProblem(s: BiliardoState, e: ShotEvent): string | null {
  if (s.phase !== "gioco") return "La partita non è in corso";
  if (e.playerId !== s.turn.playerId) return "Non tocca a te";
  if (!isPoint(e.dir) || Math.abs(e.dir[0] ** 2 + e.dir[1] ** 2 - 1) > 0.01 || !isPoint(e.spin)) return "Tiro non valido";
  if (!(e.speed >= MIN_SPEED * 0.9 && e.speed <= MAX_SPEED * 1.01)) return "Forza non valida";
  if (e.place && !(isPoint(e.place) && canPlace(s, e.place))) return "La bianca lì non ci sta";
  const r = e.result;
  if (!r || !isBalls(r.balls) || !Array.isArray(r.potted)) return "Tiro non valido";
  // Ogni bilia che c'era è rimasta sul panno o è caduta, una volta sola.
  const before = Object.keys(s.balls).map(Number), after = [...Object.keys(r.balls).map(Number), ...r.potted.map(([n]) => n)];
  if (after.length !== before.length || new Set(after).size !== after.length || after.some((n) => !before.includes(n))) return "Tiro non valido";
  return null;
}

function shoot(s: BiliardoState, e: ShotEvent): BiliardoState {
  const { side, playerId } = s.turn, them = other(side), r = e.result;
  const potted = r.potted.map(([n]) => n).filter((n) => n !== 0), scratch = !(0 in r.balls);
  const allowed = targetsOf(s, side), clear = allowed[0] === 8;
  const foul: Foul | null = scratch ? "bianca"
    : r.first === null ? "niente"
    : !s.breaking && !allowed.includes(r.first) ? "sbagliata"
    : !r.rail && potted.length === 0 ? "sponda"
    : null;

  const balls: Record<number, Point> = { ...r.balls };
  const black = potted.includes(8);
  // Sulla spaccata la nera caduta torna sul suo punto.
  if (black && s.breaking) balls[8] = nearestFree(balls, FOOT);
  if (scratch) balls[0] = nearestFree(balls, CUE_SPOT);

  const counted = potted.filter((n) => n !== 8);
  // Le bilie si dividono con la prima imbucata buona, mai sulla spaccata.
  const assigned = !s.groups && !s.breaking && !foul && counted.length ? groupOf(counted[0]) : null;
  const mine = assigned ?? s.groups?.[side] ?? null;
  const groups: BiliardoState["groups"] = assigned ? (side === 0 ? [assigned, flip(assigned)] : [flip(assigned), assigned]) : s.groups;
  const good = foul ? 0 : counted.filter((n) => s.breaking || groupOf(n) === mine).length;
  const ended = black && !s.breaking ? (clear && !foul ? "vinta" : "persa") : null;
  const again = !ended && !foul && (good > 0 || (s.breaking && black));
  const run = s.run + good;

  const was = s.tally[playerId];
  const tally = { ...s.tally, [playerId]: {
    shots: was.shots + 1, potted: was.potted + good + (ended === "vinta" ? 1 : 0), fouls: was.fouls + (foul ? 1 : 0), best: Math.max(was.best, run + (ended === "vinta" ? 1 : 0)),
    blacksWon: was.blacksWon + (ended === "vinta" ? 1 : 0), blacksLost: was.blacksLost + (ended === "persa" ? 1 : 0),
  } };
  const after: BiliardoState = {
    ...s, balls, groups, tally, run, breaking: false,
    hand: foul ? (s.breaking ? "testa" : "ovunque") : null,
    last: { playerId, side, potted, foul, again, assigned, breaking: s.breaking, black: ended },
  };
  if (ended) return wins(after, ended === "vinta" ? side : them);
  return again ? after : give(after, them);
}
const flip = (g: Group): Group => (g === "piene" ? "mezze" : "piene");

export function apply(s: BiliardoState, e: BiliardoEvent): BiliardoState {
  switch (e.type) {
    case "shot":
      return shotProblem(s, e) ? s : shoot(s, e);
    case "racked": {
      if (s.phase !== "triangolo" || sideOf(s, e.playerId) === null || !isBalls(e.rack)) return s;
      // Spaccano una volta per uno.
      const fresh = give({ ...s, phase: "gioco", balls: e.rack, groups: null, hand: "testa", breaking: true, last: null, frame: s.frame + 1 }, (s.frame % 2) as Side);
      return fresh;
    }
    case "resigned": {
      const side = sideOf(s, e.playerId);
      if (s.phase === "fine" || side === null) return s;
      return { ...s, phase: "fine", winner: other(side), resigned: e.playerId, hand: null };
    }
    default:
      return s;
  }
}

export const replay = (events: readonly BiliardoEvent[]): BiliardoState => events.slice(1).reduce(apply, begin(events[0]));

/** Dove sta la bianca quando si tira: dove l'ha messa chi ha la bilia in mano. */
export const placed = (balls: Balls, place?: Point): Balls => (place ? { ...balls, 0: place } : balls);

/** Lo stesso evento, anche dopo essere passato dal database (che riordina i campi). */
export function sameEvent(a: BiliardoEvent, b: BiliardoEvent): boolean {
  if (a === b) return true;
  if (a.type === "started" || b.type === "started") return a.type === b.type;
  return a.type === b.type && a.playerId === b.playerId && (a.type !== "shot" || b.type !== "shot" || (a.speed === b.speed && a.dir[0] === b.dir[0] && a.dir[1] === b.dir[1]));
}
