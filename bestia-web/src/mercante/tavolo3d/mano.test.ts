import { expect, it } from "vitest";
import { deal, replay, type MercanteEvent } from "../engine";
import { handIn, inHand, lastThing, MY_ANGLE, prizeThing, seatsFrom, thingAt } from "./mano";
import { placesOf } from "./posti";

const setup = (n: number, handSize: number) => deal({ players: Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: `G${i}` })), entryCents: 500, handSize, split: [40, 30, 20, 10], foolRefund: true });
const rooms = { down: 0.5, up: 0.5 };

it("ognuno ha sé stesso davanti al banco e gli altri nell'ordine del giro", () => {
  for (const n of [2, 3, 8, 10])
    for (let me = 0; me < n; me++) {
      const { angles } = seatsFrom(n, me);
      expect(angles).toHaveLength(n);
      expect(angles[me]).toBe(MY_ANGLE);
      const round = Array.from({ length: n - 1 }, (_, k) => angles[(me + 1 + k) % n]);
      // Da destra a sinistra, come sulla TV, e nessuno addosso a me.
      expect(round).toEqual([...round].sort((a, b) => b - a));
      expect(new Set(round).size).toBe(n - 1);
      expect(Math.max(...round.map(Math.abs))).toBeLessThan(MY_ANGLE - 0.8);
    }
});

it("le carte in mano stanno nel riquadro, quante che siano", () => {
  const box = { x: 0, y: -0.6, w: 0.88, h: 0.34 };
  for (let n = 1; n <= 35; n++) {
    const cards = handIn(box, n);
    expect(cards).toHaveLength(n);
    for (const c of cards) {
      expect(Math.abs(c.x) + c.h * 0.625).toBeLessThanOrEqual(box.w / 2 + 0.001);
      expect(Math.abs(c.y - box.y) + c.h).toBeLessThanOrEqual(box.h / 2 + 0.02);
    }
    // Di ognuna si vede abbastanza da poterla indicare.
    const row = cards.filter((c) => Math.abs(c.y - cards[0].y) < 0.03).map((c) => c.x);
    row.slice(1).forEach((x, i) => expect(x - row[i]).toBeGreaterThan(0.06));
  }
});

it("indicando una carta coperta degli altri si sa solo di chi è", () => {
  const { event } = setup(3, 5), [c, d] = event.hands.g1, mine = event.hands.g0[0];
  const s = replay([event, { type: "cards_shown", playerId: "g1", cards: [c], shown: true }]), places = placesOf(s, rooms);
  const at = (card: number) => thingAt(s, "g0", card, places.get(card)!);
  expect(at(d)).toEqual({ kind: "coperta", owner: "g1" });
  expect(at(c)).toEqual({ kind: "carta", card: c, owner: "g1", mine: false, out: false });
  expect(at(mine)).toMatchObject({ kind: "carta", card: mine, mine: true });
  // Del lotto e del mazzo non si dice quali carte sono, nemmeno per sbaglio.
  const kinds = [...places].filter(([, p]) => p.zone === "mazzo" || p.zone === "lotto").map(([card]) => at(card));
  expect(new Set(kinds.map((k) => JSON.stringify(k)))).toEqual(new Set(['{"kind":"mazzo"}', '{"kind":"lotto"}']));
});

it("in mano ci sono solo le mie ancora in gioco, e con i premi stanno con le altre", () => {
  const { event, secret } = setup(2, 20), events: MercanteEvent[] = [event, { type: "called", card: secret.draw[5] }];
  const s = replay(events), owner = s.hands.g0.includes(secret.draw[5]) ? "g0" : "g1";
  expect(inHand(s, owner)).toHaveLength(19);
  expect(inHand(s, owner)).not.toContain(secret.draw[5]);
  expect(inHand(s, null)).toEqual([]);
  const end = replay([event, { type: "calls_skipped", cards: secret.draw.slice(5) }]);
  expect(inHand(end, "g0")).toEqual([]);
  // Le ultime si vedono, ma di chi sono si sa solo delle proprie.
  for (const c of secret.draw.slice(0, 5)) {
    const mine = end.hands.g0.includes(c);
    expect(lastThing(end, "g0", c)).toMatchObject({ card: c, mine, owner: mine ? "g0" : null });
  }
  expect(prizeThing(end, 0).kind).toBe("premio");
});
