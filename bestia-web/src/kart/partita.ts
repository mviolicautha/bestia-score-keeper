/** Cosa si è scelto per la gara, chi corre e com'è andata finora. Tutto su questo dispositivo. */
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { REGULARS, sameName, type Person } from "@/sparatutto/partita";
import { SKILLS, type Skill } from "./computer";
import { TRACK_IDS, TRACKS, type TrackId } from "./piste";
import { ENGINES, World, type Engine, type Saved, type Setup } from "./mondo";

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

const KEY = "kart:partita", TALLY = "kart:conti", RACE = "kart:in-corso";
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
  const track = one(TRACK_IDS, c.track, DEFAULT.track), { laps } = TRACKS[track];
  return { track, people, size: one(SIZES, c.size, DEFAULT.size), laps: one(laps, c.laps, laps[1]), engine: one(Object.keys(ENGINES) as Engine[], c.engine, DEFAULT.engine), skill: one(Object.keys(SKILLS) as Skill[], c.skill, DEFAULT.skill) };
}
export const saveChoice = (c: Choice) => write(KEY, c);

/** Per quanto si può riprendere una gara interrotta (millisecondi). */
const FRESH = 30 * 60_000;
/** Mette via la gara in corso: se il telefono chiude la pagina si riparte da qui. */
export const saveRace = (w: World) => { if (w.phase === "gara") write(RACE, { at: Date.now(), lap: w.track.LAP, race: w.save() }); };
export const dropRace = () => { try { window.localStorage.removeItem(RACE); } catch { /* storage bloccato: non c'era niente */ } };
/** La gara interrotta, se è di poco fa e di quello che si è scelto. Una salvata da un'altra versione del gioco non vale. */
export function loadRace(choice: Choice): World | null {
  const s = read(RACE) as { at: number; lap: number; race: Saved } | null, setup = setupOf(choice), age = Date.now() - (s?.at ?? 0);
  try {
    if (!s || age < 0 || age > FRESH || JSON.stringify(s.race.setup) !== JSON.stringify(setup)) return null;
    const now = new World(setup), shape = (v: Saved) => JSON.stringify([Object.keys(v), v.karts.map((k) => Object.keys(k)), v.brains.map((b) => Object.keys(b)), v.crates.length]);
    return s.race.phase === "gara" && s.lap === now.track.LAP && shape(s.race) === shape(now.save()) ? World.from(s.race) : null;
  } catch {
    return null;
  }
}

export interface Tally { races: number; wins: number; podiums: number; /** Il giro più veloce di ogni pista e cilindrata, e la gara più veloce anche per numero di giri: vedi `lapKey`. */ laps: Record<string, number>; total: Record<string, number> }
export const NOTHING: Tally = { races: 0, wins: 0, podiums: 0, laps: {}, total: {} };
export function loadTally(): Tally {
  const t = read(TALLY) as Partial<Tally> | null, n = (v: unknown) => (Number.isFinite(v) ? (v as number) : 0), times = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([, v]) => Number.isFinite(v))) as Record<string, number>;
  return { races: n(t?.races), wins: n(t?.wins), podiums: n(t?.podiums), laps: times(t?.laps), total: times(t?.total) };
}
/** Sotto che nome sta un record. Quelli di Camucia non dicono la pista: c'erano già quando era la sola. */
export const lapKey = (track: TrackId, engine: Engine) => (track === "camucia" ? engine : `${track}-${engine}`);
/** Aggiunge una gara finita, e dice quali tempi sono da record. Da soli non si vince: contano solo i tempi. */
export function saveResult(w: World): { lap: boolean; total: boolean } {
  const t = loadTally(), { me, setup } = w, alone = w.karts.length < 2, best = Math.min(...me.laps), one = lapKey(setup.track, setup.engine), key = `${one}-${setup.laps}`, done = me.done!;
  const lap = !(t.laps[one] <= best), total = !(t.total[key] <= done);
  write(TALLY, {
    races: t.races + (alone ? 0 : 1), wins: t.wins + (!alone && me.place === 1 ? 1 : 0), podiums: t.podiums + (!alone && me.place <= 3 ? 1 : 0),
    laps: lap ? { ...t.laps, [one]: best } : t.laps, total: total ? { ...t.total, [key]: done } : t.total,
  } satisfies Tally);
  return { lap, total };
}
