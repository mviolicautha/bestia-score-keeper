/** Cosa si è scelto per la partita, chi c'è in campo e com'è andata finora. Tutto su questo dispositivo. */
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { SKILLS, type Skill } from "./computer";
import { MAP_IDS, type MapId } from "./mappe";
import type { Mode, Setup, Team, World } from "./mondo";

export interface Person { name: string; /** Il personaggio del profilo, se si conosce. */ character?: CharacterConfig | null; team?: Team }
export interface Choice {
  /** In che piazza ci si sfida. */
  map: MapId;
  mode: Mode;
  /** Il primo sei tu. */
  people: Person[];
  /** In quanti si è, contando chi riempie i posti vuoti. */
  size: number;
  goal: number;
  minutes: number;
  skill: Skill;
}
export const SIZES = [2, 4, 6, 8] as const, MAX = 8, MINUTES = [3, 5, 10] as const;
export const GOALS: Record<Mode, readonly number[]> = { squadre: [15, 30, 50], tutti: [10, 15, 25] };
export const DEFAULT: Choice = { map: "repubblica", mode: "squadre", people: [], size: 6, goal: 30, minutes: 5, skill: "sveglio" };

/** I clienti del bar: riempiono i posti vuoti, ognuno con il suo vestito. */
export const REGULARS: readonly Person[] = [
  { name: "Gino", character: { outfit: "outfit_cameriere", hair: "hair_tirati_indietro", facial: "facial_pizzetto" } },
  { name: "Zia Pina", character: { costume: "costume_nun" } },
  { name: "Beppe", character: { costume: "costume_gnomo", hair: "hair_short", facial: "facial_beard_short" } },
  { name: "Il Professore", character: { outfit: "outfit_sindaco", hair: "hair_mossi", glasses: "glasses_tondi" } },
  { name: "Lucio", character: { costume: "costume_lupo_lucio" } },
  { name: "Rocco", character: { outfit: "outfit_boia", hat: "hat_cappuccio_boia" } },
  { name: "Dino", character: { costume: "costume_dinosauro" } },
  { name: "Teresa", character: { outfit: "outfit_67", hair: "hair_spettinati" } },
];

/** Nel giro libero per Camucia: quanta gente si incontra. */
export const CROWDS = { nessuno: { label: "Nessuno", about: "Sei da solo: si passeggia e si raccoglie", n: 0 }, qualcuno: { label: "Qualcuno", about: "Tre del bar che girano armati", n: 3 }, tanti: { label: "Tanti", about: "In sette, tutti contro tutti", n: 7 } } as const;
export type Crowd = keyof typeof CROWDS;
/** Chi scende in strada: il primo sei tu. */
export const walkers = (me: Person, crowd: Crowd): Person[] => [me, ...REGULARS.filter((r) => !sameName(r.name, me.name)).slice(0, CROWDS[crowd].n)];

export const sameName = (a: string, b: string | null | undefined) => a.trim().toLocaleLowerCase("it") === b?.trim().toLocaleLowerCase("it");

/** Chi scende in campo, con le squadre pari: chi non ne ha una va dove c'è posto, poi arrivano quelli del bar. */
export function lineup({ people, size, mode }: Pick<Choice, "people" | "size" | "mode">): { name: string; team: Team; filler: boolean; character: CharacterConfig | null }[] {
  const chosen = people.slice(0, MAX), half = size / 2, count = [0, 0];
  const out = chosen.map((p) => {
    const want: Team = p.team ?? (count[0] <= count[1] ? 0 : 1), team: Team = mode === "squadre" && count[want] >= Math.max(half, Math.ceil(chosen.length / 2)) ? (want === 0 ? 1 : 0) : want;
    count[team]++;
    return { name: p.name, team, filler: false, character: p.character ?? null };
  });
  const total = Math.max(size, mode === "squadre" ? Math.max(...count) * 2 : out.length, 2);
  for (const r of REGULARS) {
    if (out.length >= total) break;
    if (out.some((p) => sameName(p.name, r.name))) continue;
    const team: Team = count[0] <= count[1] ? 0 : 1;
    count[team]++;
    out.push({ name: r.name, team, filler: true, character: r.character ?? null });
  }
  return out;
}
export const setupOf = (c: Choice): Setup => ({ map: c.map, mode: c.mode, goal: c.goal, seconds: c.minutes * 60, skill: c.skill, fighters: lineup(c).map(({ name, team }) => ({ name, team })) });

const KEY = "sparatutto:partita", TALLY = "sparatutto:conti";
const read = (key: string): unknown => {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* spazio esaurito o storage bloccato: si gioca lo stesso */
  }
};
/** L'ultima partita scelta; quello che non torna si rimette com'era all'inizio. */
export function loadChoice(): Choice {
  const c = read(KEY) as Partial<Choice> | null;
  if (!c || typeof c !== "object") return DEFAULT;
  const mode: Mode = c.mode === "tutti" ? "tutti" : "squadre", one = <T,>(list: readonly T[], v: unknown, or: T) => (list.includes(v as T) ? (v as T) : or);
  const people = (Array.isArray(c.people) ? c.people : []).filter((p): p is Person => typeof p?.name === "string" && !!p.name.trim()).slice(0, MAX)
    .map(({ name, character, team }) => ({ name, character: isEmpty(normalize(character)) ? null : normalize(character), ...((team === 0 || team === 1) && { team }) }));
  return {
    map: one(MAP_IDS, c.map, DEFAULT.map), mode, people, size: one(SIZES, c.size, DEFAULT.size), goal: one(GOALS[mode], c.goal, GOALS[mode][1]), minutes: one(MINUTES, c.minutes, DEFAULT.minutes),
    skill: one(Object.keys(SKILLS) as Skill[], c.skill, DEFAULT.skill),
  };
}
export const saveChoice = (c: Choice) => write(KEY, c);

export interface Tally { matches: number; wins: number; kills: number; deaths: number; heads: number; /** Il massimo in una partita, e di fila. */ most: number; streak: number }
export const NOTHING: Tally = { matches: 0, wins: 0, kills: 0, deaths: 0, heads: 0, most: 0, streak: 0 };
export function loadTally(): Tally {
  const t = read(TALLY) as Partial<Tally> | null;
  return Object.fromEntries(Object.entries(NOTHING).map(([k, v]) => [k, Number.isFinite(t?.[k as keyof Tally]) ? t![k as keyof Tally] : v])) as unknown as Tally;
}
/** Com'è finita per chi gioca: pari vuol dire che in testa ci sono tutte e due le squadre, o più persone. */
export function resultOf(w: World): "vinta" | "persa" | "pari" {
  const top = w.leaders();
  if (!top.includes(w.me)) return "persa";
  return w.setup.mode === "squadre" ? (top.some((f) => f.team !== w.me.team) ? "pari" : "vinta") : top.length > 1 ? "pari" : "vinta";
}
/** Aggiunge una partita finita. */
export function saveResult(w: World) {
  const t = loadTally(), { kills, deaths, heads, best } = w.me;
  write(TALLY, {
    matches: t.matches + 1, wins: t.wins + (resultOf(w) === "vinta" ? 1 : 0), kills: t.kills + kills, deaths: t.deaths + deaths, heads: t.heads + heads,
    most: Math.max(t.most, kills), streak: Math.max(t.streak, best),
  } satisfies Tally);
}
