import type { GameState, HistoryEntry, PlayerId } from "@/engine";
import { analyzeNight, nicknamesOf, pairFlow, type NicknameId, type NightRef } from "./stats";
import { inStuff } from "./tvFacts";

/**
 * Statistiche di una compagnia: classifica di sempre, record, chi mantiene chi e i "premi"
 * per prendere in giro i membri. Tutto puro: si rigiocano le serate terminate della compagnia.
 */

type Fmt = (cents: number, signed?: boolean) => string;

/** Una serata terminata della compagnia, rigiocata. */
export interface GroupNight {
  gameId: string;
  title: string;
  endedAt: string;
  state: GameState;
  history: HistoryEntry[];
  /** player_id → member_id, per i giocatori legati a un membro. */
  memberOf: Record<PlayerId, string>;
}

export interface GroupPerson {
  /** `m:<member>` per i membri, `n:<nome>` per chi era solo un nome al tavolo. */
  key: string;
  memberId: string | null;
  name: string;
  nights: number;
  nightsUp: number;
  nightsDown: number;
  totalCents: number;
  handsPresent: number;
  /** Mani in cui è entrato in gioco (le altre, fino a `handsPresent`, le ha lasciate). */
  handsPlayed: number;
  handsWon: number;
  bestie: number;
  /** Serate lasciate prima della fine. */
  leftEarly: number;
  best: NightRef | null;
  worst: NightRef | null;
  richestPot: NightRef | null;
  /** Il crollo più grande in una serata: dal saldo più alto a quello finale. */
  crash: (NightRef & { fromCents: number; betCents: number }) | null;
  /** Serate di fila in attivo (positivo) o in passivo (negativo), dalla più recente. */
  streak: number;
  longestWinStreak: number;
  /** Soprannomi presi nelle serate, il più frequente prima. */
  nicknames: { id: NicknameId; count: number }[];
}

export type RoastId =
  | "bancomat"
  | "padrone"
  | "bestia"
  | "fantasma"
  | "cecchino"
  | "crollo"
  | "turista"
  | "serie_nera"
  | "in_fiamme"
  | "zoccolo"
  | "desaparecido"
  | "ragioniere";

/** Un "premio" della compagnia, con la frase per prendere in giro chi lo vince. */
export interface Roast {
  id: RoastId;
  emoji: string;
  title: string;
  key: string;
  name: string;
  line: string;
}

export interface GroupRecord {
  id: string;
  emoji: string;
  label: string;
  name: string;
  value: string;
  tone: "gain" | "loss" | "gold" | "plain";
  night?: { title: string; endedAt: string };
}

/** Soldi passati da una persona all'altra, al netto, in tutte le serate insieme. */
export interface Sponsor {
  fromKey: string;
  fromName: string;
  toKey: string;
  toName: string;
  cents: number;
  together: number;
}

export interface GroupStats {
  nights: number;
  hands: number;
  /** Soldi passati di mano in tutto (la somma delle vincite). */
  movedCents: number;
  /** Dal saldo più alto al più basso. */
  people: GroupPerson[];
  roasts: Roast[];
  /** Una frase per chi non ha vinto nessun premio. */
  pagella: Record<string, string>;
  records: GroupRecord[];
  sponsors: Sponsor[];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const norm = (name: string) => name.trim().toLowerCase();

/** Chi è un giocatore in una serata: il membro legato, o il membro con lo stesso nome (se uno solo), o il nome. */
export function personKeys(members: { id: string; name: string }[]): (n: GroupNight, id: PlayerId, name: string) => string {
  const byName = new Map<string, string[]>();
  for (const m of members) byName.set(norm(m.name), [...(byName.get(norm(m.name)) ?? []), m.id]);
  return (n, id, name) => {
    const member = n.memberOf[id] ?? (byName.get(norm(name))?.length === 1 ? byName.get(norm(name))![0] : undefined);
    return member ? `m:${member}` : `n:${norm(name)}`;
  };
}

export function groupStatsOf(nights: GroupNight[], members: { id: string; name: string }[], fmt: Fmt): GroupStats {
  // dalla più vecchia alla più recente
  const sorted = [...nights].sort((a, b) => Date.parse(a.endedAt) - Date.parse(b.endedAt));
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const keyOf = personKeys(members);

  const people = new Map<string, GroupPerson>();
  const runs = new Map<string, number>();
  const nickCounts = new Map<string, Map<NicknameId, number>>();
  const flows = new Map<string, { cents: number; together: number }>();
  const records = {
    bestNight: null as null | { key: string; cents: number; night: GroupNight },
    worstNight: null as null | { key: string; cents: number; night: GroupNight },
    pot: null as null | { key: string; cents: number; night: GroupNight },
    bestie: null as null | { key: string; count: number; night: GroupNight },
    comeback: null as null | { key: string; from: number; to: number; night: GroupNight },
    longest: null as null | { hands: number; night: GroupNight },
  };
  let hands = 0;
  let moved = 0;

  for (const n of sorted) {
    const a = analyzeNight(n.state, n.history);
    const nightHands = n.history.filter((h) => h.event.type === "hand_played").length;
    hands += nightHands;
    if (!records.longest || nightHands > records.longest.hands) records.longest = { hands: nightHands, night: n };
    moved += a.players.reduce((s, p) => s + Math.max(0, p.balanceCents), 0);
    const ref = (cents: number): NightRef => ({ gameId: n.gameId, title: n.title, endedAt: n.endedAt, cents });
    const nicks = nicknamesOf(a, fmt);
    const keys: Record<PlayerId, string> = {};

    for (const p of a.players) {
      const key = keyOf(n, p.id, p.name);
      keys[p.id] = key;
      const memberId = key.startsWith("m:") ? key.slice(2) : null;
      const s: GroupPerson = people.get(key) ?? {
        key,
        memberId,
        name: (memberId && memberName.get(memberId)) || p.name,
        nights: 0,
        nightsUp: 0,
        nightsDown: 0,
        totalCents: 0,
        handsPresent: 0,
        handsPlayed: 0,
        handsWon: 0,
        bestie: 0,
        leftEarly: 0,
        best: null,
        worst: null,
        richestPot: null,
        crash: null,
        streak: 0,
        longestWinStreak: 0,
        nicknames: [],
      };
      people.set(key, s);
      s.nights++;
      s.totalCents += p.balanceCents;
      if (p.balanceCents > 0) s.nightsUp++;
      if (p.balanceCents < 0) s.nightsDown++;
      s.handsPresent += p.handsPresent;
      s.handsPlayed += p.handsPlayed;
      s.handsWon += p.handsWon;
      s.bestie += p.bestie;
      if (!p.stayed) s.leftEarly++;
      if (!s.best || p.balanceCents > s.best.cents) s.best = ref(p.balanceCents);
      if (!s.worst || p.balanceCents < s.worst.cents) s.worst = ref(p.balanceCents);
      if (p.soloPotCents > 0 && (!s.richestPot || p.soloPotCents > s.richestPot.cents)) s.richestPot = ref(p.soloPotCents);
      const drop = p.maxCents - p.balanceCents;
      if (drop > 0 && (!s.crash || drop > s.crash.fromCents - s.crash.cents))
        s.crash = { ...ref(p.balanceCents), fromCents: p.maxCents, betCents: a.betCents };

      // strisce: la serata in pari interrompe tutto
      const sign = Math.sign(p.balanceCents);
      s.streak = sign === 0 ? 0 : Math.sign(s.streak) === sign ? s.streak + sign : sign;
      const run = p.balanceCents > 0 ? (runs.get(key) ?? 0) + 1 : 0;
      runs.set(key, run);
      s.longestWinStreak = Math.max(s.longestWinStreak, run);

      const nick = nicks[p.id];
      if (nick) {
        const c = nickCounts.get(key) ?? new Map<NicknameId, number>();
        c.set(nick.id, (c.get(nick.id) ?? 0) + 1);
        nickCounts.set(key, c);
      }

      if (!records.bestNight || p.balanceCents > records.bestNight.cents) records.bestNight = { key, cents: p.balanceCents, night: n };
      if (!records.worstNight || p.balanceCents < records.worstNight.cents) records.worstNight = { key, cents: p.balanceCents, night: n };
      if (p.soloPotCents > 0 && (!records.pot || p.soloPotCents > records.pot.cents)) records.pot = { key, cents: p.soloPotCents, night: n };
      if (p.bestie > 0 && (!records.bestie || p.bestie > records.bestie.count)) records.bestie = { key, count: p.bestie, night: n };
      if (p.minCents < 0 && p.balanceCents >= 0 && (!records.comeback || p.balanceCents - p.minCents > records.comeback.to - records.comeback.from))
        records.comeback = { key, from: p.minCents, to: p.balanceCents, night: n };
    }

    // chi ha pagato chi: in ogni serata chi perde paga chi vince, in proporzione
    const balances = Object.fromEntries(a.players.map((p) => [p.id, p.balanceCents]));
    for (const from of a.players)
      for (const to of a.players) {
        if (from.id === to.id || keys[from.id] === keys[to.id]) continue;
        const k = `${keys[from.id]}|${keys[to.id]}`;
        const f = flows.get(k) ?? { cents: 0, together: 0 };
        f.cents += pairFlow(balances, from.id, to.id);
        f.together++;
        flows.set(k, f);
      }
  }

  for (const [key, c] of nickCounts) {
    const s = people.get(key);
    if (s) s.nicknames = [...c.entries()].map(([id, count]) => ({ id, count })).sort((x, y) => y.count - x.count);
  }

  const list = [...people.values()].sort((a, b) => b.totalCents - a.totalCents || b.nights - a.nights || a.name.localeCompare(b.name));
  const nameOf = (key: string) => people.get(key)?.name ?? "?";

  // ---------------------------------------------------------------- premi
  const roasts: Roast[] = [];
  const taken = new Set<string>();
  /** Il premio va al migliore secondo `score` tra chi non ne ha già uno; a pari merito a nessuno. */
  const award = (id: RoastId, emoji: string, title: string, eligible: (p: GroupPerson) => boolean, score: (p: GroupPerson) => number, line: (p: GroupPerson) => string) => {
    const candidates = list.filter((p) => !taken.has(p.key) && eligible(p));
    if (candidates.length === 0) return;
    const best = Math.max(...candidates.map(score));
    const top = candidates.filter((p) => score(p) === best);
    if (top.length !== 1) return;
    const p = top[0];
    taken.add(p.key);
    roasts.push({ id, emoji, title, key: p.key, name: p.name, line: line(p) });
  };
  const rate = (p: GroupPerson) => (p.handsPresent ? p.handsWon / p.handsPresent : 0);
  const total = sorted.length;
  // media della compagnia: fantasma e cecchino devono staccarsi davvero dagli altri
  const sum = (f: (p: GroupPerson) => number) => list.reduce((acc, p) => acc + f(p), 0);
  const avgRate = sum((p) => p.handsWon) / Math.max(1, sum((p) => p.handsPresent));
  const avgBestie = sum((p) => p.bestie) / Math.max(1, sum((p) => p.handsPresent));

  award("bancomat", "🏧", "Il Bancomat", (p) => p.totalCents < 0, (p) => -p.totalCents, (p) =>
    `Ha lasciato sul tavolo ${fmt(-p.totalCents)}: sono ${inStuff(-p.totalCents)} offerti alla compagnia. Grazie di cuore.`,
  );
  award("padrone", "👑", "Il Padrone del tavolo", (p) => p.totalCents > 0, (p) => p.totalCents, (p) =>
    `Si è messo in tasca ${fmt(p.totalCents)}. Alla prossima pizza sappiamo tutti chi paga.`,
  );
  award("bestia", "🐗", "Bestia di professione", (p) => p.bestie >= 3 && p.bestie / Math.max(1, p.handsPresent) > avgBestie, (p) => p.bestie / Math.max(1, p.handsPresent), (p) =>
    `${plural(p.bestie, "bestia", "bestie")} in ${p.handsPresent} mani: una ogni ${Math.round(p.handsPresent / p.bestie)}. Ormai è uno stile di vita.`,
  );
  award("serie_nera", "🥶", "Serie nera", (p) => p.streak <= -3, (p) => -p.streak, (p) =>
    `${-p.streak} serate di fila in rosso. Serve un abbraccio. O un corso.`,
  );
  award("in_fiamme", "🔥", "In fiamme", (p) => p.streak >= 3, (p) => p.streak, (p) =>
    `${p.streak} serate di fila in attivo. Qualcuno controlli le maniche.`,
  );
  award("crollo", "📉", "Il Crollo", (p) => !!p.crash && p.crash.fromCents - p.crash.cents >= 8 * Math.max(1, p.crash.betCents), (p) => (p.crash ? p.crash.fromCents - p.crash.cents : 0), (p) =>
    `Era a ${fmt(p.crash!.fromCents, true)} e ha chiuso a ${fmt(p.crash!.cents, true)}. Bastava andare a dormire prima.`,
  );
  award("fantasma", "👻", "Il Fantasma", (p) => p.handsPresent >= 20 && rate(p) <= avgRate * 0.75, (p) => -rate(p), (p) =>
    p.handsWon === 0
      ? `Zero mani vinte su ${p.handsPresent}. Viene per la compagnia, chiaramente.`
      : `Vince una mano ogni ${Math.round(p.handsPresent / p.handsWon)}: più che giocare, fa presenza.`,
  );
  award("cecchino", "🎯", "Il Cecchino", (p) => p.handsPresent >= 20 && rate(p) >= avgRate * 1.25, rate, (p) =>
    `Vince il ${Math.round(rate(p) * 100)}% delle mani. O è bravo, o qualcuno distribuisce male.`,
  );
  award("turista", "🧳", "Il Turista", (p) => p.leftEarly >= 2, (p) => p.leftEarly, (p) =>
    `Se n'è andato prima della fine ${p.leftEarly} volte. Il divano chiama, e risponde sempre.`,
  );
  award("zoccolo", "🪑", "Lo Zoccolo duro", (p) => total >= 4 && p.nights >= 3, (p) => p.nights, (p) =>
    p.nights === total ? `Presente a tutte le ${total} serate. Ma una vita fuori dal tavolo?` : `Presente a ${p.nights} serate su ${total}. Ma una vita fuori dal tavolo?`,
  );
  award("desaparecido", "🕵️", "Il Desaparecido", (p) => total >= 4 && p.nights <= total / 4, (p) => -p.nights, (p) =>
    `Visto ${plural(p.nights, "volta", "volte")} su ${total} serate. Chi l'ha visto?`,
  );
  award("ragioniere", "🧮", "Il Ragioniere", (p) => p.nights >= 3 && p.totalCents !== 0 && Math.abs(p.totalCents) <= 300, (p) => -Math.abs(p.totalCents), (p) =>
    `Dopo ${p.nights} serate è a ${fmt(p.totalCents, true)}. Tanto valeva restare a casa.`,
  );

  const pagella: Record<string, string> = {};
  for (const p of list) {
    if (taken.has(p.key)) continue;
    pagella[p.key] =
      p.nights === 1
        ? "Una serata sola: ancora in prova."
        : p.totalCents > 0
          ? `In attivo di ${fmt(p.totalCents)}: per ora la fortuna copre tutto.`
          : p.totalCents < 0
            ? `In rosso di ${fmt(-p.totalCents)}: ${inStuff(-p.totalCents)} regalati agli amici.`
            : `Dopo ${p.nights} serate perfettamente in pari. Che brivido.`;
  }

  // ---------------------------------------------------------------- record
  const out: GroupRecord[] = [];
  const night = (n: GroupNight) => ({ title: n.title, endedAt: n.endedAt });
  const r = records;
  if (r.bestNight && r.bestNight.cents > 0)
    out.push({ id: "best", emoji: "🏆", label: "Serata migliore", name: nameOf(r.bestNight.key), value: fmt(r.bestNight.cents, true), tone: "gain", night: night(r.bestNight.night) });
  if (r.worstNight && r.worstNight.cents < 0)
    out.push({ id: "worst", emoji: "💸", label: "Serata peggiore", name: nameOf(r.worstNight.key), value: fmt(r.worstNight.cents, true), tone: "loss", night: night(r.worstNight.night) });
  if (r.pot) out.push({ id: "pot", emoji: "💰", label: "Piatto più ricco vinto da solo", name: nameOf(r.pot.key), value: fmt(r.pot.cents), tone: "gold", night: night(r.pot.night) });
  if (r.comeback && r.comeback.to - r.comeback.from > 0)
    out.push({
      id: "comeback",
      emoji: "🚀",
      label: "Rimonta più grande",
      name: nameOf(r.comeback.key),
      value: `${fmt(r.comeback.from, true)} → ${fmt(r.comeback.to, true)}`,
      tone: "gain",
      night: night(r.comeback.night),
    });
  if (r.bestie && r.bestie.count >= 2)
    out.push({ id: "bestie", emoji: "🐗", label: "Più bestie in una serata", name: nameOf(r.bestie.key), value: String(r.bestie.count), tone: "loss", night: night(r.bestie.night) });
  const streaker = [...list].sort((a, b) => b.longestWinStreak - a.longestWinStreak)[0];
  if (streaker && streaker.longestWinStreak >= 2)
    out.push({ id: "streak", emoji: "📈", label: "Serate in attivo di fila", name: streaker.name, value: String(streaker.longestWinStreak), tone: "gold" });
  if (r.longest && r.longest.hands > 0)
    out.push({ id: "longest", emoji: "🕰️", label: "Serata più lunga", name: r.longest.night.title, value: plural(r.longest.hands, "mano", "mani"), tone: "plain", night: night(r.longest.night) });

  // ---------------------------------------------------------------- chi mantiene chi
  const sponsors: Sponsor[] = [];
  for (const [k, f] of flows) {
    const [fromKey, toKey] = k.split("|");
    const back = flows.get(`${toKey}|${fromKey}`)?.cents ?? 0;
    const net = Math.round(f.cents - back);
    if (net > 0) sponsors.push({ fromKey, fromName: nameOf(fromKey), toKey, toName: nameOf(toKey), cents: net, together: f.together });
  }
  sponsors.sort((a, b) => b.cents - a.cents || a.fromName.localeCompare(b.fromName));

  return { nights: total, hands, movedCents: moved, people: list, roasts, pagella, records: out, sponsors: sponsors.slice(0, 5) };
}
