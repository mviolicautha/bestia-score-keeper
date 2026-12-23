import { describe, expect, it } from "vitest";
import { formatCents, replay, type GameEvent } from "@/engine";
import { groupStatsOf, type GroupNight } from "./groupStats";

const fmt = (c: number, signed = false) => formatCents(c, { signed });
const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio"];
const members = NAMES.map((name, i) => ({ id: `m${i}`, name }));
const win = (id: string, losers: string[][] = []): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [id], tricks: 3 }], losers });

let n = 0;
/** Una serata con tutti i membri seduti (p0..p5 legati a m0..m5). */
function night(events: GameEvent[], opts: { names?: string[]; linked?: boolean } = {}): GroupNight {
  const names = opts.names ?? NAMES;
  const added: GameEvent[] = names.map((name, i) => ({ type: "player_added", playerId: `p${i}`, name }));
  const { state, history } = replay([{ type: "game_started", baseBetCents: 30 }, ...added, ...events]);
  n++;
  return {
    gameId: `g${n}`,
    title: `Serata ${n}`,
    endedAt: new Date(Date.UTC(2026, 10, n)).toISOString(),
    state,
    history,
    memberOf: opts.linked === false ? {} : Object.fromEntries(names.map((_, i) => [`p${i}`, `m${i}`])),
  };
}

// Con sei giocatori e messa 0,30: chi vince diventa mazziere e rimette la messa.
// win("p3", [["p0"]]) → Anna −0,60 (bestia), Bruno −0,30 (mazziere), Dario +0,30, gli altri 0.
// win("p0", [["p3"]]) → Bruno −0,30, Dario −0,30, gli altri 0.
const dario = () => night([win("p3", [["p0"]])]);
const annaBestia = () => night([win("p0", [["p3"]])]);

describe("statistiche della compagnia", () => {
  it("somma i saldi per membro e ordina la classifica", () => {
    const s = groupStatsOf([dario(), dario()], members, fmt);
    expect(s.nights).toBe(2);
    expect(s.people[0]).toMatchObject({ name: "Dario", totalCents: 60, nights: 2, nightsUp: 2 });
    expect(s.people.at(-1)).toMatchObject({ name: "Anna", totalCents: -120, nightsDown: 2 });
    expect(s.movedCents).toBe(60);
  });

  it("somma le mani giocate di tutte le serate", () => {
    const s = groupStatsOf([dario(), annaBestia(), night([win("p0")])], members, fmt);
    const by = (name: string) => s.people.find((p) => p.name === name);
    expect(by("Anna")).toMatchObject({ handsPresent: 3, handsPlayed: 3, handsWon: 2 });
    expect(by("Dario")).toMatchObject({ handsPresent: 3, handsPlayed: 2, handsWon: 1 });
    expect(by("Elena")).toMatchObject({ handsPresent: 3, handsPlayed: 0, handsWon: 0 });
  });

  it("chi non è legato a un membro si unisce al membro con lo stesso nome", () => {
    const s = groupStatsOf([dario(), night([win("p3", [["p0"]])], { names: ["anna ", ...NAMES.slice(1)], linked: false })], members, fmt);
    expect(s.people.find((p) => p.key === "m:m0")).toMatchObject({ nights: 2, totalCents: -120 });
    expect(s.people).toHaveLength(NAMES.length);
  });

  it("il bancomat e il padrone vanno a chi ha perso e vinto di più, e ognuno prende un premio solo", () => {
    const s = groupStatsOf([dario(), dario()], members, fmt);
    const by = (id: string) => s.roasts.find((r) => r.id === id);
    expect(by("bancomat")?.name).toBe("Anna");
    expect(by("bancomat")?.line).toMatch(/1,20\s€.*offerti alla compagnia/);
    expect(by("padrone")?.name).toBe("Dario");
    const keys = s.roasts.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    // chi non ha premi ha comunque la sua frase
    for (const p of s.people) expect(keys.includes(p.key) || !!s.pagella[p.key]).toBe(true);
  });

  it("a pari merito il premio non va a nessuno", () => {
    // Bruno e Dario chiudono entrambi a −0,60
    const s = groupStatsOf([annaBestia(), annaBestia()], members, fmt);
    expect(s.roasts.some((r) => r.id === "bancomat")).toBe(false);
  });

  it("la serie nera conta le serate in rosso di fila, dalla più recente", () => {
    const s = groupStatsOf([dario(), annaBestia(), annaBestia(), annaBestia()], members, fmt);
    expect(s.people.find((p) => p.name === "Dario")!.streak).toBe(-3);
    expect(s.people.find((p) => p.name === "Dario")!.longestWinStreak).toBe(1);
    expect(s.people.find((p) => p.name === "Bruno")!.streak).toBe(-4);
  });

  it("chi mantiene chi: soldi passati al netto, il più generoso prima", () => {
    const s = groupStatsOf([dario(), dario(), dario()], members, fmt);
    expect(s.sponsors[0]).toMatchObject({ fromName: "Anna", toName: "Dario", cents: 180, together: 3 });
    expect(s.sponsors[1]).toMatchObject({ fromName: "Bruno", toName: "Dario", cents: 90 });
    expect(s.sponsors.some((x) => x.fromName === "Dario")).toBe(false);
  });

  it("i record indicano serata e persona", () => {
    const s = groupStatsOf([annaBestia(), dario()], members, fmt);
    expect(s.records.find((r) => r.id === "best")).toMatchObject({ name: "Dario", value: fmt(30, true) });
    expect(s.records.find((r) => r.id === "worst")).toMatchObject({ name: "Anna", value: fmt(-60, true) });
    expect(s.records.find((r) => r.id === "longest")).toBeTruthy();
  });

  it("senza serate restituisce tutto vuoto", () => {
    const s = groupStatsOf([], members, fmt);
    expect(s).toMatchObject({ nights: 0, people: [], roasts: [], records: [], sponsors: [] });
  });
});
