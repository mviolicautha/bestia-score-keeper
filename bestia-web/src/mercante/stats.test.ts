import { describe, expect, it } from "vitest";
import { SPLITS, balanceOf, callsAhead, deal, lotCards, nextPrizeCards, replay, type MercanteEvent } from "./engine";
import { mercanteCareerOf } from "./stats";
import type { FinishedGame } from "./store";

const people = ["Anna", "Bruno", "Carla"];

/** Una serata intera: ogni lotto va a chi tocca, per `price`; Anna e Bruno si scambiano la prima carta. */
function night(day: number, over: Partial<FinishedGame> & { price?: number; until?: "asta" } = {}): FinishedGame {
  const { event, secret } = deal({ players: people.map((name, i) => ({ id: `p${i}`, name })), entryCents: 500, handSize: 3, split: [...SPLITS.equilibrato.split], foolRefund: false });
  const events: MercanteEvent[] = [event];
  const now = () => replay(events);
  events.push({ type: "trade_offered", id: "t", playerId: "p0", to: "p1", give: [now().hands.p0[0]], take: [now().hands.p1[0]], cents: 0 }, { type: "trade_accepted", id: "t", playerId: "p1" });
  for (let i = 0; over.until !== "asta" && now().phase !== "fine"; i++) {
    const s = now();
    if (s.phase === "asta") events.push({ type: "sold", playerId: `p${i % 3}`, cents: over.price ?? 200, cards: lotCards(events, secret) });
    else if (s.phase === "conta") events.push({ type: "calls_skipped", cards: callsAhead(s, secret) });
    else events.push({ type: "prize_revealed", cards: nextPrizeCards(s, secret) });
  }
  const { price: _price, until: _until, ...rest } = over;
  void _price;
  void _until;
  return {
    game: { id: `g${day}`, code: "ABCDE", title: `Serata ${day}`, updatedAt: `2026-12-${String(day).padStart(2, "0")}T22:00:00Z`, ended: true, mine: false, groupId: null },
    events,
    profiles: { p0: "u-anna" },
    members: {},
    mySeat: "p0",
    ...rest,
  };
}

describe("statistiche del Mercante", () => {
  it("somma saldi, premi, aste e scambi delle mie partite", () => {
    const games = [night(1), night(2, { price: 350 }), night(3)];
    const c = mercanteCareerOf(games, null);
    const states = games.map((g) => replay(g.events));
    expect(c.games).toBe(3);
    expect(c.totalCents).toBe(states.reduce((t, s) => t + balanceOf(s, "p0"), 0));
    expect(Object.values(c.prizes).reduce((a, b) => a + b, 0)).toBe(states.flatMap((s) => s.prizes).filter((p) => p.playerId === "p0").length);
    expect(c.auctionCents).toBe(states.reduce((t, s) => t + s.spent.p0 - 500, 0));
    expect(c.priciestLot).toMatchObject({ cents: 350, title: "Serata 2" });
    expect(c.trades).toBe(3);
    expect(c.rivals.map((r) => [r.name, r.together])).toEqual(expect.arrayContaining([["Bruno", 3], ["Carla", 3]]));
    // quello che mi passano gli altri è tutto il mio saldo
    expect(Math.abs(c.rivals.reduce((t, r) => t + r.netCents, 0) - c.totalCents)).toBeLessThanOrEqual(2);
  });

  it("la carta fortunata è quella che ha reso di più, e il tonto non conta", () => {
    const g = night(1);
    const mine = replay(g.events).prizes.filter((p) => p.playerId === "p0" && p.prize !== "tonto");
    const c = mercanteCareerOf([g], null);
    expect(c.winningCards).toBe(mine.length);
    expect(c.luckyCard?.cents).toBe(mine.length ? Math.max(...mine.map((p) => p.cents)) : undefined);
  });

  it("senza posto preso conta il mio nome, ma non se lì c'era un altro", () => {
    const free = night(1, { mySeat: null, profiles: {} });
    const other = night(2, { mySeat: null, profiles: { p0: "un'altra Anna" } });
    expect(mercanteCareerOf([free, other], " anna ").games).toBe(1);
    expect(mercanteCareerOf([free, other], null).games).toBe(0);
  });

  it("salta le partite non finite o illeggibili", () => {
    const c = mercanteCareerOf([night(1, { until: "asta" }), { ...night(2), events: [{ type: "unsold" }] }], "Anna");
    expect(c.games).toBe(0);
    expect(c.luckyCard).toBeNull();
  });
});
