import { expect, it } from "vitest";
import { aliveCards, balanceOf, replay, type MercanteEvent } from "./engine";
import { ME, newMind, nextOf, playTrial, startTrial } from "./prova";

/** Gioca fino in fondo; `act` è quello che fa chi prova dopo ogni passo. */
function whole(act: (events: MercanteEvent[]) => MercanteEvent | null = () => null) {
  const first = startTrial("Teo"), mind = newMind();
  let { events } = first, time = 0, steps = 0;
  for (let next = nextOf(events, first.secret, mind); next; next = nextOf(events, first.secret, mind)) {
    if (++steps > 2000) throw new Error("non finisce mai");
    time += next.wait;
    events = [...events, ...next.events];
    const mine = act(events), after = mine && playTrial(events, mine);
    if (Array.isArray(after)) events = after;
  }
  return { events, minutes: time / 60_000, s: replay(events) };
}

it("una partita di prova finisce da sola, in un tempo ragionevole, con i conti in pari", () => {
  for (let i = 0; i < 25; i++) {
    const { s, minutes } = whole();
    expect(s.phase).toBe("fine");
    expect(s.players.reduce((a, p) => a + balanceOf(s, p.id), 0)).toBe(0);
    expect(minutes).toBeGreaterThan(2);
    expect(minutes).toBeLessThan(9);
  }
});

it("chi prova può comprare, mostrare e scambiare", () => {
  let traded = 0, bought = 0;
  for (let i = 0; i < 10; i++) {
    const { s, events } = whole((ev) => {
      const now = replay(ev), offer = now.trades.find((t) => t.to === ME), hand = aliveCards(now, ME);
      if (offer) return { type: "trade_accepted", id: offer.id, playerId: ME };
      if (now.phase === "asta" && now.bids[0] && now.bids[0].playerId !== ME && now.bids[0].cents < 300) return { type: "bid", playerId: ME, lot: now.lot!, cents: now.bids[0].cents + 50 };
      if (now.phase === "asta" && hand.length && !now.shown.includes(hand[0])) return { type: "cards_shown", playerId: ME, cards: [hand[0]], shown: true };
      return null;
    });
    expect(s.phase).toBe("fine");
    traded += events.filter((e) => e.type === "trade_accepted").length;
    bought += s.sales.filter((x) => x.playerId === ME).length;
  }
  expect(traded).toBeGreaterThan(0);
  expect(bought).toBeGreaterThan(0);
});

it("gli avversari rispondono alle proposte: un regalo sì, un furto no", () => {
  const { events, secret } = startTrial("Teo"), s = replay(events), [a, b] = [s.hands[ME][0], s.hands.f0[0]];
  const ask = (give: number[], take: number[], cents: number) => {
    const after = playTrial(events, { type: "trade_offered", id: "x", playerId: ME, to: "f0", give, take, cents });
    return Array.isArray(after) ? nextOf(after, secret, newMind())?.events[0].type : after;
  };
  expect(ask([a], [], 0)).toBe("trade_accepted");
  expect(ask([], [b], 0)).toBe("trade_closed");
});

it("dice perché un'offerta non vale, e non fa sedere due persone con lo stesso nome", () => {
  const { events } = startTrial("marco"), s = replay(events);
  expect(s.players.filter((p) => p.name.toLowerCase() === "marco")).toHaveLength(1);
  expect(s.players).toHaveLength(8);
  const up: MercanteEvent[] = [...events, { type: "bid", playerId: "f1", lot: 1, cents: 200 }];
  expect(playTrial(up, { type: "bid", playerId: ME, lot: 1, cents: 200 })).toMatch(/di più/);
  expect(playTrial(up, { type: "bid", playerId: ME, lot: 2, cents: 900 })).toMatch(/già andato/);
  expect(playTrial(up, { type: "bid", playerId: ME, lot: 1, cents: 250 })).toHaveLength(3);
});

it("il conto si azzera se qualcuno rilancia, e non passa al lotto dopo", () => {
  const { events } = startTrial("Teo"), count = (n: 1 | 2, lot = 1): MercanteEvent => ({ type: "counted", lot, n });
  const bid: MercanteEvent = { type: "bid", playerId: "f1", lot: 1, cents: 200 };
  expect(replay([...events, bid, count(1), count(2)]).count).toBe(2);
  expect(replay([...events, count(1), bid]).count).toBe(0);
  expect(replay([...events, count(2), { type: "unsold" }]).count).toBe(0);
  expect(replay([...events, { type: "unsold" }, count(1)]).count).toBe(0);
});

it("i rilanci sono quelli scelti da chi conduce, altrimenti 0,50 1 e 2", () => {
  const first = startTrial("Teo").events[0] as Extract<MercanteEvent, { type: "started" }>;
  expect(replay([first]).raises).toEqual([50, 100, 200]);
  expect(replay([{ ...first, raises: [100, 500] }]).raises).toEqual([100, 500]);
  expect(replay([{ ...first, raises: [100, 0] }]).raises).toEqual([50, 100, 200]);
});
