import { expect, it } from "vitest";
import { deal, replay, type MercanteEvent } from "../engine";
import { cellsOf } from "./tabellone";

const players = ["a", "b"].map((id) => ({ id, name: id.toUpperCase() }));
const { event, secret } = deal({ players, entryCents: 500, handSize: 20, split: [40, 30, 20, 10], foolRefund: true });
const { event: half } = deal({ players, entryCents: 500, handSize: 5, split: [40, 30, 20, 10], foolRefund: true });
const at = (events: MercanteEvent[], card: number) => cellsOf(replay(events))[card - 1];

it("durante l'asta scopre solo le carte mostrate, con il nome", () => {
  const [x, y] = half.hands.a, events: MercanteEvent[] = [half, { type: "cards_shown", playerId: "a", cards: [x], shown: true }];
  expect(cellsOf(replay(events)).filter((c) => c.up)).toEqual([{ card: x, up: true, owner: "A", mark: null }]);
  // Una carta in mano non si distingue da una ancora nel mazzo.
  expect(at(events, y)).toEqual({ card: y, up: false, owner: null, mark: null });
});

it("finita l'asta si vedono tutte, ma non di chi sono; quelle uscite si spengono", () => {
  const [p, q] = secret.draw.slice(5), events: MercanteEvent[] = [event, { type: "called", card: p }, { type: "called", card: q }];
  const cells = cellsOf(replay(events));
  expect(cells.every((c) => c.up && c.owner === null)).toBe(true);
  expect([cells[p - 1].mark, cells[q - 1].mark]).toEqual(["uscita", "ultima"]);
  expect(cells.filter((c) => c.mark)).toHaveLength(2);
});

it("segna quelle che hanno vinto un premio", () => {
  const events: MercanteEvent[] = [event, { type: "calls_skipped", cards: secret.draw.slice(5) }, { type: "prize_revealed", cards: [secret.draw[0]] }];
  expect(at(events, secret.draw[0]).mark).toBe("premio");
  expect(cellsOf(replay(events)).filter((c) => c.mark === "uscita")).toHaveLength(35);
});
