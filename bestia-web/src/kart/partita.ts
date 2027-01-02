/** Cosa si è scelto per la gara, chi corre e com'è andata finora. Tutto su questo dispositivo. */
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { REGULARS, sameName, type Person } from "@/sparatutto/partita";
import { SKILLS, type Skill } from "./computer";
import { TRACKS, type TrackId } from "./pista";
import { ENGINES, type Engine, type Setup, type World } from "./mondo";

export { sameName, type Person };
export interface Choice { track: TrackId; /** Il primo sei tu. */ people: Person[]; /** Quanti kart; uno vuol dire a tempo. */ size: number; laps: number; engine: Engine; skill: Skill }
export const SIZES = [1, 4, 6, 8] as const, MAX = 8;
export const DEFAULT: Choice = { track: "camucia", people: [], size: 8, laps: 3, engine: "100", skill: "sveglio" };

/** Chi corre: gli scelti, poi quelli del bar fino a riempire la griglia. */
export function lineup({ people, size }: Pick<Choice, "people" | "size">): { name: string; filler: boolean; character: CharacterConfig | null }[] {
  const out = people.slice(0, size === 1 ? 1 : MAX).map((p) => ({ name: p.name, filler: false, character: p.character ?? null }));
  for (const r of REGULARS) if (out.length < size && !out.some((p) => sameName(p.name, r.name))) out.push({ name: r.name, filler: true, character: r.character ?? null });
  return out;
}
export const setupOf = (c: Choice): Setup => ({ track: c.track, racers: lineup(c).map(({ name }) => ({ name })), laps: c.laps, engine: c.engine, skill: c.skill });

const KEY = "kart:partita", TALLY = "kart:conti";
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
/** L'ultima gara scelta; quello che non torna si rimette com'era all'inizio. */
export function loadChoice(): Choice {
  const c = read(KEY) as Partial<Choice> | null;
  if (!c || typeof c !== "object") return DEFAULT;
  const one = <T,>(list: readonly T[], v: unknown, or: T) => (list.includes(v as T) ? (v as T) : or);
  const people = (Array.isArray(c.people) ? c.people : []).filter((p): p is Person => typeof p?.name === "string" && !!p.name.trim()).slice(0, MAX)
    .map(({ name, character }) => ({ name, character: isEmpty(normalize(character)) ? null : normalize(character) }));
  const track = one(Object.keys(TRACKS) as TrackId[], c.track, DEFAULT.track), { laps } = TRACKS[track];
  return { track, people, size: one(SIZES, c.size, DEFAULT.size), laps: one(laps, c.laps, laps[1]), engine: one(Object.keys(ENGINES) as Engine[], c.engine, DEFAULT.engine), skill: one(Object.keys(SKILLS) as Skill[], c.skill, DEFAULT.skill) };
}
export const saveChoice = (c: Choice) => write(KEY, c);

export interface Tally { races: number; wins: number; podiums: number; /** Il giro più veloce di ogni pista e cilindrata, e la gara più veloce anche per numero di giri (`100-3`, `parterre:100-2`). */ laps: Record<string, number>; total: Record<string, number> }
export const NOTHING: Tally = { races: 0, wins: 0, podiums: 0, laps: {}, total: {} };
export function loadTally(): Tally {
  const t = read(TALLY) as Partial<Tally> | null, n = (v: unknown) => (Number.isFinite(v) ? (v as number) : 0), times = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, v]) => Number.isFinite(v))) as Record<string, number>;
  return { races: n(t?.races), wins: n(t?.wins), podiums: n(t?.podiums), laps: times(t?.laps), total: times(t?.total) };
}
/** Con che nome si tengono i tempi di una pista: quelli di Camucia sono rimasti com'erano prima che ce ne fosse un'altra. */
export const recordOf = (track: TrackId, engine: Engine) => (track === "camucia" ? engine : `${track}:${engine}`);
/** Aggiunge una gara finita, e dice quali tempi sono da record. Da soli non si vince: contano solo i tempi. */
export function saveResult(w: World): { lap: boolean; total: boolean } {
  const t = loadTally(), { me, setup } = w, alone = w.karts.length < 2, best = Math.min(...me.laps), lapKey = recordOf(setup.track, setup.engine), key = `${lapKey}-${setup.laps}`, done = me.done!;
  const lap = !(t.laps[lapKey] <= best), total = !(t.total[key] <= done);
  write(TALLY, {
    races: t.races + (alone ? 0 : 1), wins: t.wins + (!alone && me.place === 1 ? 1 : 0), podiums: t.podiums + (!alone && me.place <= 3 ? 1 : 0),
    laps: lap ? { ...t.laps, [lapKey]: best } : t.laps, total: total ? { ...t.total, [key]: done } : t.total,
  } satisfies Tally);
  return { lap, total };
}
