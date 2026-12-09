import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { collectibles, RARITY } from "./packs";
import { acceptability, ago, freeDuplicates, offerable, sortOffers, TRADE, wantable, type TradeOffer } from "./trades";

const migration = (name: string) => readFileSync(join(__dirname, "../../../supabase/migrations", name), "utf8");
const sql = migration("0016_scambi.sql");
/** Il prezzo vale l'ultima versione di create_trade_offer. */
const priceSql = migration("0017_regalo_scambi.sql");

const [W, A, B, C] = collectibles.map((i) => i.id);
const offer = (o: Partial<TradeOffer>): TradeOffer => ({
  id: 1,
  groupId: "g",
  groupName: "Amici",
  mine: false,
  author: { name: "Anna", character: null },
  wanted: W,
  options: [A, B],
  status: "open",
  taker: null,
  given: null,
  createdAt: "2026-12-09T10:00:00Z",
  closedAt: null,
  ...o,
});

describe("scambi", () => {
  it("prezzo e limiti sono quelli del database", () => {
    expect(priceSql).toContain(`if w.coins < ${TRADE.price} then raise exception 'not_enough_coins'`);
    expect(priceSql).toContain(`set coins = coins - ${TRADE.price} where`);
    expect(sql).toContain(`status = 'open') >= ${TRADE.maxOffers} then`);
    expect(sql).toContain(`cardinality(v_ids) not between 1 and ${TRADE.maxOptions} then`);
    expect(RARITY[W]).toBeDefined();
  });

  it("i doppioni bloccati in un annuncio non sono liberi né offribili", () => {
    const dups = [
      { id: 1, itemId: A, offerId: 9 },
      { id: 2, itemId: A },
      { id: 3, itemId: B },
      { id: 4, itemId: B, offerId: null },
      { id: 5, itemId: C, offerId: 9 },
    ];
    expect(freeDuplicates(dups).map((d) => d.id)).toEqual([2, 3, 4]);
    // un doppione per pezzo
    expect(offerable(dups).map((d) => d.id)).toEqual([2, 3]);
  });

  it("si accetta solo con un doppione libero del pezzo cercato e un pezzo offerto che manca", () => {
    const owned = new Set([W, A]);
    expect(acceptability(offer({}), owned, [{ id: 1, itemId: W }])).toEqual({
      hasWanted: true,
      options: [
        { item: A, owned: true },
        { item: B, owned: false },
      ],
      canAccept: true,
    });
    // il doppione è bloccato in un mio annuncio
    expect(acceptability(offer({}), owned, [{ id: 1, itemId: W, offerId: 3 }]).canAccept).toBe(false);
    // ho già tutti i pezzi offerti
    expect(acceptability(offer({ options: [A] }), owned, [{ id: 1, itemId: W }]).canAccept).toBe(false);
  });

  it("in bacheca prima gli annunci che posso accettare, poi gli altri, poi i miei", () => {
    const owned = new Set([W]);
    const dups = [{ id: 1, itemId: W }];
    const mine = offer({ id: 1, mine: true, createdAt: "2026-12-09T12:00:00Z" });
    const other = offer({ id: 2, wanted: C, createdAt: "2026-12-09T11:00:00Z" });
    const good = offer({ id: 3, createdAt: "2026-12-08T10:00:00Z" });
    expect(sortOffers([mine, other, good], owned, dups).map((o) => o.id)).toEqual([3, 2, 1]);
  });

  it("si cercano solo i pezzi che mancano", () => {
    const list = wantable(new Set([W, A]));
    expect(list.some((i) => i.id === W || i.id === A)).toBe(false);
    expect(list.length).toBe(collectibles.length - 2);
  });

  it("date in giorni italiani", () => {
    const now = new Date("2026-12-09T10:00:00Z");
    expect(ago("2026-12-09T00:30:00Z", now)).toBe("oggi");
    // 23:30 UTC dell'8 = 00:30 del 9 a Roma: è oggi
    expect(ago("2026-12-08T23:30:00Z", now)).toBe("oggi");
    expect(ago("2026-12-08T12:00:00Z", now)).toBe("ieri");
    expect(ago("2026-12-05T12:00:00Z", now)).toBe("4 giorni fa");
  });
});
