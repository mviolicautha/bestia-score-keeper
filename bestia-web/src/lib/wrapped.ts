import { hasLook, itemsOf, type CharacterConfig } from "./avatar/catalog";
import { specialOf } from "./avatar/special";
import { analyzeNight, pairFlow } from "./stats";
import { groupStatsOf, personKeys, type GroupNight, type GroupPerson, type RoastId } from "./groupStats";
import { inStuff } from "./tvFacts";

/**
 * "Natale in Bestia": il wrapped della stagione, raccontato come un cinepanettone.
 * Ogni compagnia ha il suo cast (protagonista, antagonista, finanziatore…), ricavato rigiocando
 * le serate terminate. Tutto puro, nessun dato in più nel database.
 */

type Fmt = (cents: number, signed?: boolean) => string;

// ---------------------------------------------------------------- quando

/** Esce il 26 dicembre 2026 alle 20:00 (ora italiana). */
export const WRAPPED_OPENS = Date.parse("2026-12-26T20:00:00+01:00");
/** Le serate che contano: dal primo novembre alla mattina del 27 (chi gioca il 26 sera ci rientra). */
export const SEASON_START = Date.parse("2026-11-01T00:00:00+01:00");
export const SEASON_END = Date.parse("2026-12-27T06:00:00+01:00");
/** Fino a quando resta in vista nella pagina iniziale. */
export const WRAPPED_HOME_UNTIL = Date.parse("2027-01-07T00:00:00+01:00");

/** Chi lo può vedere prima, per controllarlo: il custode dei regali. */
const PREVIEWERS = ["vio"];
export const canPreviewWrapped = (username: string | null | undefined) => !!username && PREVIEWERS.includes(username.trim().toLowerCase());

export const inWrappedSeason = (iso: string) => {
  const t = Date.parse(iso);
  return t >= SEASON_START && t < SEASON_END;
};

/**
 * Il personaggio da mostrare nel wrapped: quello salvato, con la faccia di tutti. Qui i giocatori
 * speciali (special.ts) non hanno la loro: chi non ha pezzi salvati prende un vestito qualunque.
 */
export function wrappedLook(name: string | undefined, config: CharacterConfig | null | undefined): CharacterConfig | null {
  const { special: _special, ...plain } = config ?? {};
  void _special;
  if (hasLook(plain)) return plain;
  return specialOf(name) ? { outfit: itemsOf("outfit")[0]?.id } : null;
}

// ---------------------------------------------------------------- tipi

export type CastId = "protagonista" | "finanziatore" | "bestia" | "antagonista" | "compagno" | "stuntman" | "comparsa";

export interface WrapRef {
  key: string;
  name: string;
}

export interface CastEntry extends WrapRef {
  id: CastId;
  emoji: string;
  title: string;
  /** La domanda che crea l'attesa prima di svelare chi è. */
  question: string;
  /** Il numero grande: centesimi, percentuale o un conteggio. */
  value: number;
  unit: "cents" | "percent" | "count";
  /** Cosa conta il numero ("mani vinte in società"). */
  label: string;
  line: string;
  /** Se qualcuno aveva un numero più alto ma ha già una parte, lo si dice. */
  note: string | null;
  /** Vittime, soci o beneficiari, dal più frequente. */
  others: (WrapRef & { value: number })[];
}

export interface Twist extends WrapRef {
  kind: "rimonta" | "crollo";
  night: string;
  endedAt: string;
  /** Il saldo dopo ogni evento della serata, partendo da 0. */
  points: number[];
  fromCents: number;
  toCents: number;
}

/** Quello che riguarda una persona sola: la schermata "La tua parte". */
export interface MyPart {
  person: GroupPerson;
  rank: number;
  role: string;
  /** Chi mi ha mandato in bestia più volte. */
  nemesis: (WrapRef & { value: number }) | null;
  /** Con chi ho vinto più mani in società. */
  partner: (WrapRef & { value: number }) | null;
  /** A chi ho dato più soldi, al netto. */
  payee: (WrapRef & { value: number }) | null;
}

export interface Wrapped {
  nights: number;
  hands: number;
  firstAt: string;
  lastAt: string;
  movedCents: number;
  /** Bestie di tutti insieme. */
  bestie: number;
  people: GroupPerson[];
  longest: { title: string; endedAt: string; hands: number } | null;
  jackpot: (WrapRef & { cents: number; night: string; endedAt: string }) | null;
  /** Nell'ordine in cui si svelano: il protagonista per ultimo. */
  cast: CastEntry[];
  twists: Twist[];
  /** Titoli di coda: tutti hanno una parte. */
  credits: (WrapRef & { role: string })[];
  parts: Record<string, MyPart>;
}

// ---------------------------------------------------------------- calcolo

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const REVEAL_ORDER: CastId[] = ["comparsa", "stuntman", "compagno", "antagonista", "bestia", "finanziatore", "protagonista"];

/** Le parti minori per chi resta fuori dal cast principale: prima i "premi" della compagnia. */
const MINOR: Partial<Record<RoastId, string>> = {
  crollo: "Vittima del finale a sorpresa",
  serie_nera: "Protagonista del dramma",
  in_fiamme: "Effetti speciali",
  turista: "Quello che esce prima dei titoli",
  zoccolo: "Presenza fissa sul set",
  cecchino: "Il Cecchino",
  fantasma: "Il Fantasma",
  ragioniere: "Amministrazione e contabilità",
  desaparecido: "Apparizione straordinaria",
};
const CREW = ["Controfigura", "Addetto ai popcorn", "Fonico di presa diretta", "Direttore della fotografia", "Catering", "Consulente alle carte", "Trucco e parrucco", "Autista di produzione"];

/** Contatore a due livelli: chi → con chi → quanto. */
class Pairs {
  private map = new Map<string, Map<string, number>>();
  add(a: string, b: string, n: number) {
    const row = this.map.get(a) ?? new Map<string, number>();
    row.set(b, (row.get(b) ?? 0) + n);
    this.map.set(a, row);
  }
  get = (a: string, b: string) => this.map.get(a)?.get(b) ?? 0;
  /** Dal più alto; a pari merito in ordine di chiave, così il risultato è sempre lo stesso. */
  top = (a: string) => [...(this.map.get(a) ?? [])].filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
}

export function wrappedOf(allNights: GroupNight[], members: { id: string; name: string }[], fmt: Fmt): Wrapped | null {
  const nights = allNights
    .filter((n) => inWrappedSeason(n.endedAt) && n.history.some((h) => h.event.type === "hand_played"))
    .sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt));
  if (nights.length === 0) return null;

  const stats = groupStatsOf(nights, members, fmt);
  const keyOf = personKeys(members);
  const byKey = new Map(stats.people.map((p) => [p.key, p]));
  const ref = (key: string): WrapRef => ({ key, name: byKey.get(key)?.name ?? "?" });

  const victims = new Pairs(); // chi vinceva → chi è andato in bestia
  const hunters = new Pairs(); // chi è andato in bestia → chi vinceva
  const partners = new Pairs(); // soci nelle mani vinte
  const paid = new Pairs(); // soldi da chi a chi
  const sent = new Map<string, number>();
  const teamWins = new Map<string, number>();
  const inc = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

  let longest: Wrapped["longest"] = null;
  let jackpot: Wrapped["jackpot"] = null;
  let up: (Twist & { size: number }) | null = null;
  let down: (Twist & { size: number }) | null = null;

  for (const n of nights) {
    const a = analyzeNight(n.state, n.history);
    const keys = Object.fromEntries(n.state.players.map((p) => [p.id, keyOf(n, p.id, p.name)]));
    let hands = 0;
    for (const { event: e } of n.history) {
      if (e.type !== "hand_played") continue;
      hands++;
      const winners = [...new Set(e.winners.flatMap((g) => g.playerIds.map((id) => keys[id])))];
      const losers = [...new Set(e.losers.flat().map((id) => keys[id]))];
      for (const w of winners)
        for (const l of losers) {
          if (w === l) continue;
          victims.add(w, l, 1);
          hunters.add(l, w, 1);
          inc(sent, w);
        }
      for (const g of e.winners) {
        const team = [...new Set(g.playerIds.map((id) => keys[id]))];
        if (team.length < 2) continue;
        for (const x of team) {
          inc(teamWins, x);
          for (const y of team) if (x !== y) partners.add(x, y, 1);
        }
      }
    }
    if (!longest || hands > longest.hands) longest = { title: n.title, endedAt: n.endedAt, hands };

    const balances = Object.fromEntries(a.players.map((p) => [p.id, p.balanceCents]));
    for (const x of a.players)
      for (const y of a.players) {
        const cents = pairFlow(balances, x.id, y.id);
        if (keys[x.id] === keys[y.id] || cents === 0) continue;
        paid.add(keys[x.id], keys[y.id], cents);
        paid.add(keys[y.id], keys[x.id], -cents);
      }

    const least = 3 * Math.max(1, a.betCents);
    for (const p of a.players) {
      const who = ref(keys[p.id]);
      if (p.soloPotCents > (jackpot?.cents ?? 0)) jackpot = { ...who, cents: p.soloPotCents, night: n.title, endedAt: n.endedAt };
      const twist = (kind: Twist["kind"], fromCents: number): Twist & { size: number } => ({
        ...who,
        kind,
        night: n.title,
        endedAt: n.endedAt,
        points: [0, ...n.history.map((h) => h.balances[p.id]).filter((b) => b !== undefined)],
        fromCents,
        toCents: p.balanceCents,
        size: Math.abs(p.balanceCents - fromCents),
      });
      const rise = p.balanceCents - p.minCents;
      const drop = p.maxCents - p.balanceCents;
      if (p.minCents < 0 && p.balanceCents >= 0 && rise >= least && rise > (up?.size ?? 0)) up = twist("rimonta", p.minCents);
      if (p.maxCents > 0 && p.balanceCents < 0 && drop >= least && drop > (down?.size ?? 0)) down = twist("crollo", p.maxCents);
    }
  }

  // ---------------------------------------------------------------- il cast
  const chosen = new Map<CastId, CastEntry>();
  const busy = new Set<string>();
  /**
   * La parte va a chi ha il punteggio più alto. Se ha già una parte passa al primo libero, purché
   * abbia almeno metà di quel punteggio e non più di due davanti, e la schermata dice chi erano.
   * Altrimenti chi è primo si prende una seconda parte: meglio un doppio ruolo di un premio falso.
   */
  const give = (
    id: CastId,
    emoji: string,
    title: string,
    question: string,
    eligible: (p: GroupPerson) => boolean,
    score: (p: GroupPerson) => number,
    describe: (p: GroupPerson) => Pick<CastEntry, "value" | "unit" | "label" | "line"> & { others?: CastEntry["others"] },
  ) => {
    // l'ordinamento è stabile: a pari punteggio resta davanti chi è più su in classifica
    const list = stats.people.filter(eligible).sort((a, b) => score(b) - score(a));
    const top = list[0];
    if (!top) return;
    const p = list.slice(0, 3).find((x) => !busy.has(x.key) && score(x) >= score(top) / 2) ?? top;
    const names = (l: GroupPerson[]) => l.map((x) => x.name).join(", ").replace(/, ([^,]*)$/, " e $1");
    const ahead = list.filter((x) => score(x) > score(p));
    const level = list.filter((x) => x !== p && score(x) === score(p) && (p === top || !busy.has(x.key)));
    const note = busy.has(p.key)
      ? `Sì, sempre ${p.name}: doppio ruolo nello stesso film.`
      : ahead.length
      ? `Davanti ${ahead.length === 1 ? "c'era" : "c'erano"} ${names(ahead)}, con una parte già assegnata.`
      : level.length
        ? `A pari merito con ${names(level)}: ha deciso la giuria.`
        : null;
    busy.add(p.key);
    chosen.set(id, { id, emoji, title, question, ...ref(p.key), note, others: [], ...describe(p) });
  };
  const others = (pairs: Pairs, key: string) => pairs.top(key).slice(0, 3).map(([k, value]) => ({ ...ref(k), value: Math.round(value) }));
  // le percentuali valgono solo per chi ha visto abbastanza mani
  const enough = Math.max(8, Math.max(...stats.people.map((p) => p.handsPresent)) / 4);
  const playRate = (p: GroupPerson) => p.handsPlayed / Math.max(1, p.handsPresent);
  const pct = (x: number) => Math.round(x * 100);

  give("protagonista", "🌟", "Il Protagonista", "Chi si è preso la scena, e i soldi?", (p) => p.totalCents > 0, (p) => p.totalCents, (p) => ({
    value: p.totalCents,
    unit: "cents",
    label: "il cachet della stagione",
    line: `In attivo in ${plural(p.nightsUp, "serata", "serate")} su ${p.nights}. La prossima pizza la offre chi sappiamo.`,
  }));
  give("finanziatore", "💸", "Il Finanziatore", "Chi ha pagato tutto questo?", (p) => p.totalCents < 0, (p) => -p.totalCents, (p) => ({
    value: -p.totalCents,
    unit: "cents",
    label: "versati alla produzione",
    line: `Sono ${inStuff(-p.totalCents)}. Senza tanta generosità, questo film non si faceva.`,
    others: others(paid, p.key),
  }));
  give("bestia", "🐗", "La Bestia", "Chi ci è cascato più di tutti?", (p) => p.bestie >= 2, (p) => p.bestie, (p) => ({
    value: p.bestie,
    unit: "count",
    label: "volte in bestia",
    line: `Una ogni ${Math.max(1, Math.round(p.handsPresent / p.bestie))} mani. Le scene pericolose le ha girate senza controfigura.`,
  }));
  give("antagonista", "😈", "L'Antagonista", "Chi ha rovinato la festa agli altri?", (p) => (sent.get(p.key) ?? 0) >= 3, (p) => sent.get(p.key) ?? 0, (p) => {
    const hit = others(victims, p.key);
    return {
      value: sent.get(p.key)!,
      unit: "count",
      label: "bestie fatte prendere agli altri",
      line: `La vittima preferita è ${hit[0].name}: ${plural(hit[0].value, "volta", "volte")}. Niente di personale. Forse.`,
      others: hit,
    };
  });
  give("compagno", "🤝", "Il Miglior Compagno", "Con chi conviene fare società?", (p) => (teamWins.get(p.key) ?? 0) >= 2, (p) => teamWins.get(p.key) ?? 0, (p) => {
    const mates = others(partners, p.key);
    return {
      value: teamWins.get(p.key)!,
      unit: "count",
      label: "mani vinte in società",
      line: `${plural(mates[0].value, "volta", "volte")} insieme a ${mates[0].name}: la coppia più bella del cinema italiano.`,
      others: mates,
    };
  });
  give("stuntman", "🤸", "Lo Stuntman", "Chi si butta sempre, con qualsiasi carta?", (p) => p.handsPresent >= enough && p.handsPlayed > 0, playRate, (p) => ({
    value: pct(playRate(p)),
    unit: "percent",
    label: "di mani giocate",
    line: `È entrato in gioco ${p.handsPlayed} volte su ${p.handsPresent}. Guardare le carte prima? Mai sentito.`,
  }));
  give("comparsa", "🫥", "La Comparsa", "Chi era al tavolo, ma quasi non si vedeva?", (p) => p.handsPresent >= enough && p.handsPlayed < p.handsPresent, (p) => 1 - playRate(p), (p) => ({
    value: pct(1 - playRate(p)),
    unit: "percent",
    label: "di mani lasciate",
    line: `Ha lasciato le carte ${p.handsPresent - p.handsPlayed} volte su ${p.handsPresent}. La chiama strategia.`,
  }));
  const cast = REVEAL_ORDER.flatMap((id) => chosen.get(id) ?? []);

  // ---------------------------------------------------------------- titoli di coda
  const roleOf = new Map<string, string>();
  for (const c of [...cast].reverse()) if (!roleOf.has(c.key)) roleOf.set(c.key, c.title);
  for (const r of stats.roasts) if (!roleOf.has(r.key) && MINOR[r.id]) roleOf.set(r.key, MINOR[r.id]!);
  let crew = 0;
  for (const p of stats.people)
    if (!roleOf.has(p.key)) roleOf.set(p.key, p.nights === 1 && nights.length > 2 ? "Con la partecipazione straordinaria" : CREW[crew++ % CREW.length]);
  const inCast = new Map([...cast].reverse().map((c, i) => [c.key, i]));
  const credits = [...stats.people]
    .sort((a, b) => (inCast.get(a.key) ?? 99) - (inCast.get(b.key) ?? 99))
    .map((p) => ({ key: p.key, name: p.name, role: roleOf.get(p.key)! }));

  const best = (pairs: Pairs, key: string) => others(pairs, key)[0] ?? null;
  const parts = Object.fromEntries(
    stats.people.map((p, i): [string, MyPart] => {
      const payee = best(paid, p.key);
      return [
        p.key,
        {
          person: p,
          rank: i + 1,
          role: roleOf.get(p.key)!,
          nemesis: best(hunters, p.key),
          partner: best(partners, p.key),
          payee: payee && payee.value > 0 ? payee : null,
        },
      ];
    }),
  );

  const strip = (t: (Twist & { size: number }) | null): Twist[] => {
    if (!t) return [];
    const { size: _size, ...rest } = t;
    void _size;
    return [rest];
  };
  return {
    nights: stats.nights,
    hands: stats.hands,
    firstAt: nights[0].endedAt,
    lastAt: nights.at(-1)!.endedAt,
    movedCents: stats.movedCents,
    bestie: stats.people.reduce((s, p) => s + p.bestie, 0),
    people: stats.people,
    longest,
    jackpot,
    cast,
    twists: [...strip(up), ...strip(down)],
    credits,
    parts,
  };
}
