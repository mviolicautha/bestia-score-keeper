import { describe, expect, it } from "vitest";
import { deal, replay, type MercanteEvent, type Secret } from "../engine";
import { placesOf } from "./posti";
import { Regia, type Moment } from "./regia";

const players = ["a", "b", "c"].map((id) => ({ id, name: id.toUpperCase() }));
const { event, secret } = deal({ players, entryCents: 500, handSize: 4, split: [40, 30, 20, 10], foolRefund: true }, (max) => max - 1) as { event: MercanteEvent & { type: "started" }; secret: Secret };
const stock = secret.deck.slice(12);
const sold = (playerId: string, from: number, n: number, cents = 100): MercanteEvent => ({ type: "sold", playerId, cents, cards: stock.slice(from, from + n) });
const all = (r: Regia) => {
  const out: Moment[] = [];
  for (let s = r.next(); s; s = r.next()) out.push(s === "salta" ? { kind: "altro" } : s.moment);
  return out;
};

describe("regia della fiera", () => {
  it("non fa rivedere quello che era già successo", () => {
    const r = new Regia([event, sold("a", 0, 2)]);
    expect(r.next()).toBeNull();
    expect(r.sync([event, sold("a", 0, 2)])).toBe(true);
    expect(r.next()).toBeNull();
  });

  it("mostra le cose nell'ordine in cui succedono, con la partita com'era subito dopo", () => {
    const r = new Regia([event]);
    r.sync([event, { type: "bid", playerId: "b", lot: 1, cents: 200 }, sold("b", 0, 3, 200), { type: "unsold" }]);
    const [bid, sale, unsold] = [r.next(), r.next(), r.next()].map((x) => (x === "salta" ? null : x));
    expect(bid!.moment).toEqual({ kind: "offerta", playerId: "b", cents: 200 });
    expect(bid!.state.toSell).toBe(28);
    expect(sale!.moment).toMatchObject({ kind: "vendita", sale: { playerId: "b", cards: stock.slice(0, 3) } });
    expect(sale!.state.toSell).toBe(25);
    expect(unsold!.moment.kind).toBe("invenduto");
  });

  it("unisce le offerte che si rincorrono e le carte mostrate una dopo l'altra", () => {
    const r = new Regia([event]);
    const [x, y] = event.hands.a;
    r.sync([
      event,
      ...[100, 200, 300].map((cents): MercanteEvent => ({ type: "bid", playerId: "c", lot: 1, cents })),
      { type: "cards_shown", playerId: "a", cards: [x], shown: true },
      { type: "cards_shown", playerId: "a", cards: [y], shown: true },
    ]);
    expect(all(r)).toEqual([{ kind: "offerta", playerId: "c", cents: 300 }, { kind: "mostrate", playerId: "a", cards: [x, y] }]);
  });

  it("ignora le azioni dai telefoni che non hanno cambiato niente", () => {
    const r = new Regia([event, { type: "bid", playerId: "c", lot: 1, cents: 300 }]);
    r.sync([
      event,
      { type: "bid", playerId: "c", lot: 1, cents: 300 },
      { type: "bid", playerId: "a", lot: 1, cents: 200 },
      { type: "trade_accepted", id: "boh", playerId: "a" },
      { type: "cards_shown", playerId: "a", cards: event.hands.b, shown: true },
    ]);
    expect(all(r)).toEqual([]);
  });

  it("racconta lo scambio con chi l'ha proposto", () => {
    const offer: MercanteEvent = { type: "trade_offered", id: "t", playerId: "a", to: "b", give: [event.hands.a[0]], take: [event.hands.b[0]], cents: 100 };
    const r = new Regia([event, offer]);
    r.sync([event, offer, { type: "trade_accepted", id: "t", playerId: "b" }]);
    expect(all(r)).toMatchObject([{ kind: "scambio", trade: { playerId: "a", to: "b", cents: 100 } }]);
  });

  it("dopo un annulla riparte da com'è la partita", () => {
    const r = new Regia([event, sold("a", 0, 2)]);
    r.sync([event, sold("a", 0, 2), sold("b", 2, 1)]);
    expect(r.sync([event])).toBe(false);
    expect(r.next()).toBeNull();
    // stesso numero di eventi, ma un altro finale
    r.sync([event, sold("a", 0, 2)]);
    expect(r.sync([event, sold("c", 0, 2)])).toBe(false);
  });

  it("con troppe cose arretrate salta a com'è adesso", () => {
    const r = new Regia([event]);
    r.sync([event, ...Array.from({ length: 9 }, (_, i) => sold("abc"[i % 3], i, 1))]);
    expect(r.next()).toBe("salta");
    expect(r.next()).toBeNull();
  });
});

describe("posti delle carte", () => {
  const rooms = { down: 0.8, up: 0.6 };
  it("il lotto all'asta ha sempre tre dorsi: quante carte sono non si capisce", () => {
    const zones = (events: MercanteEvent[]) => [...placesOf(replay(events), rooms).values()].filter((p) => p.zone === "lotto").length;
    expect(zones([event])).toBe(3);
    expect(zones([event, sold("a", 0, 1)])).toBe(3);
    // Solo alla fine, quando è chiaro a tutti quante ne restano.
    expect(zones([event, ...Array.from({ length: 13 }, (_, i) => sold("a", i * 2, 2))])).toBe(2);
  });

  it("ogni carta ha un posto solo, e scoperte ci sono solo quelle mostrate o uscite", () => {
    const x = event.hands.a[1], places = placesOf(replay([event, { type: "cards_shown", playerId: "a", cards: [x], shown: true }]), rooms);
    expect(places.size).toBe(40);
    expect([...places].filter(([, p]) => p.zone === "mano" && p.up).map(([c]) => c)).toEqual([x]);
  });

  it("anche con tante carte in mano non si esce dal proprio spazio", () => {
    const places = placesOf(replay([event, ...Array.from({ length: 9 }, (_, i) => sold("a", i * 3, 3))]), rooms);
    const xs = [...places.values()].flatMap((p) => (p.zone === "mano" && p.seat === 0 ? [p.x] : []));
    expect(xs).toHaveLength(31);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(0.8);
  });
});
