import { describe, expect, it } from "vitest";
import { SPLITS, balanceOf, callsAhead, deal, lotCards, nextPrizeCards, replay, type MercanteEvent } from "./engine";
import { mercanteGroupStatsOf, overallOf } from "./groupStats";
import { mercanteCareerOf } from "./stats";
import type { FinishedGame } from "./store";

const membri = [{ id: "m0", name: "Anna" }, { id: "m1", name: "Bruno" }];

function night(day: number, names: string[], members: Record<string, string>, over: Partial<FinishedGame> = {}): FinishedGame {
  const { event, secret } = deal({ players: names.map((name, i) => ({ id: `p${i}`, name })), entryCents: 500, handSize: 3, split: [...SPLITS.equilibrato.split], foolRefund: false });
  const events: MercanteEvent[] = [event];
  for (let i = 0; replay(events).phase !== "fine"; i++) {
    const s = replay(events);
    if (s.phase === "asta") events.push({ type: "sold", playerId: "p0", cents: 100 * day, cards: lotCards(events, secret) });
    else if (s.phase === "conta") events.push({ type: "calls_skipped", cards: callsAhead(s, secret) });
    else events.push({ type: "prize_revealed", cards: nextPrizeCards(s, secret) });
  }
  return {
    game: { id: `g${day}`, code: "ABCDE", title: `Serata ${day}`, updatedAt: `2026-12-0${day}T22:00:00Z`, ended: true, mine: false, groupId: "c" },
    events, profiles: {}, members, mySeat: null, ...over,
  };
}

describe("il Mercante nella compagnia", () => {
  it("somma per membro, anche se al tavolo aveva un altro nome; chi non è membro resta un nome", () => {
    const games = [night(1, ["Anna", "Bruno", "Zio"], { p0: "m0", p1: "m1" }), night(2, ["Annina", "Bruno"], { p0: "m0" })];
    const s = mercanteGroupStatsOf(games, membri);
    const states = games.map((g) => replay(g.events));
    const anna = s.people.find((p) => p.key === "m:m0")!;
    expect(anna).toMatchObject({ name: "Anna", nights: 2, totalCents: states.reduce((t, x) => t + balanceOf(x, "p0"), 0) });
    expect(s.people.find((p) => p.key === "m:m1")).toMatchObject({ nights: 2 });
    expect(s.people.find((p) => p.key === "n:zio")).toMatchObject({ name: "Zio", nights: 1 });
    expect(s.people.reduce((t, p) => t + p.totalCents, 0)).toBe(0);
    expect(s.potCents).toBe(states.reduce((t, x) => t + x.potCents, 0));
    expect(s.records.find((r) => r.label === "Lotto più caro")).toMatchObject({ cents: 200, name: "Anna", title: "Serata 2" });
    expect(s.awards.find((a) => a.id === "manibucate")?.person.name).toBe("Anna");
  });

  it("la generale somma i due saldi e li lascia distinti", () => {
    const rows = overallOf(
      [{ key: "m:m0", name: "Anna", totalCents: -60 }, { key: "m:m1", name: "Bruno", totalCents: 60 }],
      [{ key: "m:m0", name: "Anna", totalCents: 400 }, { key: "n:zio", name: "Zio", totalCents: -400 }],
    );
    expect(rows).toEqual([
      { key: "m:m0", name: "Anna", bestiaCents: -60, mercanteCents: 400, totalCents: 340 },
      { key: "m:m1", name: "Bruno", bestiaCents: 60, mercanteCents: null, totalCents: 60 },
      { key: "n:zio", name: "Zio", bestiaCents: null, mercanteCents: -400, totalCents: -400 },
    ]);
  });

  it("un omonimo ospite della compagnia non finisce nelle mie statistiche", () => {
    expect(mercanteCareerOf([night(1, ["Anna", "Bruno"], { p0: "m0" })], "Anna").games).toBe(0);
    expect(mercanteCareerOf([night(1, ["Anna", "Bruno"], { p0: "m0" }, { profiles: { p0: "io" }, mySeat: "p0" })], "Anna").games).toBe(1);
  });
});
