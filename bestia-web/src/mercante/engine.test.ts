import { describe, expect, it } from "vitest";
import { CARDS } from "./cards";
import {
  DECK_SIZE, MercanteError, SPLITS, aliveCards, balanceOf, callsAhead, canSee, cardsLeft, deal, isValidSplit, lotCards, nextPrizeCards, nextPrizes, prizeAmounts, replay,
  splitNameOf, transfersOf, undoPoint, historyOf,
  type MercanteEvent, type Secret, type Split,
} from "./engine";

/** Generatore ripetibile (mulberry32), per serate casuali che si possono rifare uguali. */
function seeded(seed: number) {
  let a = seed;
  return (max: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % max;
  };
}
const names = ["Anna", "Bruno", "Carla", "Dario", "Elena"].map((name, i) => ({ id: `p${i}`, name }));
const eq: Split = [...SPLITS.equilibrato.split];
/** Una partita vista da chi conduce: eventi pubblici e segreto, con le sue azioni. */
class Table {
  events: MercanteEvent[];
  secret: Secret;
  constructor(over = {}, rng = seeded(1)) {
    const d = deal({ players: names, entryCents: 500, handSize: 3, split: eq, foolRefund: false, ...over }, rng);
    this.events = [d.event];
    this.secret = d.secret;
  }
  get s() {
    return replay(this.events);
  }
  get lot() {
    return lotCards(this.events, this.secret);
  }
  add(...e: MercanteEvent[]) {
    replay([...this.events, ...e]);
    this.events.push(...e);
    return this;
  }
  sell(playerId: string, cents: number) {
    return this.add({ type: "sold", playerId, cents, cards: this.lot });
  }
  sellAll() {
    for (let i = 0; this.s.phase === "asta"; i++) this.sell(this.s.players[i % this.s.players.length].id, 100);
    return this;
  }
  call() {
    return this.add({ type: "called", card: callsAhead(this.s, this.secret)[0] });
  }
  skip() {
    return this.add({ type: "calls_skipped", cards: callsAhead(this.s, this.secret) });
  }
  prize() {
    return this.add({ type: "prize_revealed", cards: nextPrizeCards(this.s, this.secret) });
  }
}

describe("inizio", () => {
  it("dà le carte iniziali e mette gli ingressi nel piatto (5 giocatori a 5 € = 25 €)", () => {
    const { s } = new Table();
    expect(s.potCents).toBe(2500);
    expect(Object.values(s.hands).map((h) => h.length)).toEqual([3, 3, 3, 3, 3]);
    expect(s.toSell).toBe(25);
    expect(s.phase).toBe("asta");
  });

  it("accetta un altro numero di carte iniziali, anche tutte: allora niente asta", () => {
    expect(new Table({ handSize: 2 }).s.toSell).toBe(30);
    expect(new Table({ handSize: 8 }).s.phase).toBe("conta");
    expect(() => new Table({ handSize: 9 }).s).toThrow(/al massimo 8/);
  });

  it("rifiuta tavoli e premi non validi", () => {
    expect(() => new Table({ players: names.slice(0, 1) }).s).toThrow(MercanteError);
    expect(() => new Table({ players: [names[0], { id: "x", name: " anna " }] }).s).toThrow(/stesso nome/);
    expect(() => new Table({ split: [50, 30, 20, 10] }).s).toThrow(/100/);
  });

  it("gli eventi che vedono tutti non dicono cosa c'è nei lotti né quali carte vincono", () => {
    const t = new Table();
    const { hands, ...rest } = t.events[0] as Extract<MercanteEvent, { type: "started" }>;
    expect(Object.keys(rest).sort()).toEqual(["entryCents", "foolRefund", "handSize", "players", "split", "type"]);
    expect(Object.values(hands).flat()).toHaveLength(15);
    t.add({ type: "unsold" });
    expect(t.events[1]).toEqual({ type: "unsold" });
  });
});

describe("asta", () => {
  it("ogni lotto ha da 1 a 3 carte e i soldi vanno nel piatto", () => {
    const { s } = new Table().sell("p0", 1500).sell("p1", 400).sell("p0", 700);
    expect(s.potCents).toBe(2500 + 2600);
    expect(s.spent.p0).toBe(500 + 2200);
    for (const sale of s.sales) expect([1, 2, 3]).toContain(sale.cards.length);
    expect(s.hands.p1).toHaveLength(3 + s.sales[1].cards.length);
  });

  it("escono lotti di tutte e tre le grandezze", () => {
    const sizes = new Set(new Table().sellAll().s.sales.map((x) => x.cards.length));
    expect([...sizes].sort()).toEqual([1, 2, 3]);
  });

  it("la grandezza dei lotti è a caso, con le tre possibilità alla pari", () => {
    const count: Record<number, number> = {};
    for (let i = 0; i < 300; i++) {
      const { secret } = deal({ players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], entryCents: 500, handSize: 3, split: [...SPLITS.equilibrato.split], foolRefund: false });
      for (const n of secret.lots) count[n] = (count[n] ?? 0) + 1;
    }
    expect(Object.keys(count)).toEqual(["1", "2", "3"]);
    for (const n of Object.values(count)) expect(Math.abs(n / (300 * 40) - 1 / 3)).toBeLessThan(0.03); // 7 volte lo scarto tipico
  });

  it("se nessuno offre le carte tornano in fondo al mazzo, senza perdersi", () => {
    const t = new Table();
    const first = t.lot;
    t.add({ type: "unsold" });
    expect(t.s).toMatchObject({ toSell: 25, potCents: 2500, lot: 2 });
    expect(t.lot).not.toEqual(first);
    t.sellAll();
    expect(t.s.sales.flatMap((x) => x.cards).slice(-first.length)).toEqual(first);
  });

  it("non si vendono carte già di qualcuno", () => {
    const t = new Table();
    expect(() => t.add({ type: "sold", playerId: "p0", cents: 100, cards: [t.s.hands.p1[0]] })).toThrow(/Lotto/);
  });
});

describe("offerte dai telefoni", () => {
  const bid = (playerId: string, lot: number, cents: number): MercanteEvent => ({ type: "bid", playerId, lot, cents });

  it("vale la più alta; quelle basse, tardive o storte si ignorano", () => {
    const t = new Table().add(bid("p0", 1, 200), bid("p1", 1, 300), bid("p2", 1, 300), bid("p3", 1, 250), bid("p9", 1, 900), bid("p4", 2, 900));
    t.add({ type: "bid", playerId: "p0", lot: 1, cents: "999" } as unknown as MercanteEvent);
    expect(t.s.bids).toEqual([
      { playerId: "p1", cents: 300 },
      { playerId: "p0", cents: 200 },
    ]);
    expect(t.s.potCents).toBe(2500);
    t.sell("p1", 300).add(bid("p0", 1, 1000));
    expect(t.s.bids).toEqual([]);
  });

  it("dopo un lotto andato a vuoto un'offerta vecchia non vale per il nuovo", () => {
    expect(new Table().add({ type: "unsold" }, bid("p0", 1, 500)).s.bids).toEqual([]);
  });
});

describe("scambi", () => {
  const offer = (t: Table, over = {}): MercanteEvent => ({ type: "trade_offered", id: "t1", playerId: "p0", to: "p1", give: [t.s.hands.p0[0]], take: [t.s.hands.p1[0]], cents: 150, ...over });

  it("accettato, passano le carte e i soldi tra i due, non dal piatto", () => {
    const t = new Table();
    const [a, b] = [t.s.hands.p0[0], t.s.hands.p1[0]];
    t.add(offer(t), { type: "trade_accepted", id: "t1", playerId: "p1" });
    expect(t.s.hands.p0).toContain(b);
    expect(t.s.hands.p1).toContain(a);
    expect(t.s.potCents).toBe(2500);
    expect([balanceOf(t.s, "p0"), balanceOf(t.s, "p1")]).toEqual([-650, -350]);
    expect(t.s.trades).toEqual([]);
  });

  it("lo accetta solo chi l'ha ricevuto; lo chiude uno dei due", () => {
    const t = new Table();
    t.add(offer(t), { type: "trade_accepted", id: "t1", playerId: "p0" }, { type: "trade_accepted", id: "t1", playerId: "p2" }, { type: "trade_closed", id: "t1", playerId: "p2" });
    expect(t.s.trades).toHaveLength(1);
    expect(t.add({ type: "trade_closed", id: "t1", playerId: "p1" }).s.trades).toEqual([]);
  });

  it("decade se una delle carte cambia mano o esce", () => {
    const t = new Table();
    const card = t.s.hands.p0[0];
    t.add(offer(t), offer(t, { id: "t2", to: "p2", take: [t.s.hands.p2[0]] }), { type: "trade_accepted", id: "t2", playerId: "p2" });
    expect(t.s.hands.p2).toContain(card);
    expect(t.s.trades).toEqual([]);

    const u = new Table().sellAll();
    const out = callsAhead(u.s, u.secret)[0];
    const owner = u.s.players.find((p) => u.s.hands[p.id].includes(out))!.id;
    u.add({ type: "trade_offered", id: "x", playerId: owner, to: owner === "p0" ? "p1" : "p0", give: [out], take: [], cents: -100 });
    expect(u.s.trades).toHaveLength(1);
    expect(u.call().s.trades).toEqual([]);
  });

  it("le carte partono coperte; le mostra solo chi le ha, e passando di mano tornano coperte", () => {
    const t = new Table();
    const [a, b] = [t.s.hands.p0[0], t.s.hands.p1[0]];
    expect(t.s.shown).toEqual([]);
    expect([canSee(t.s, a, "p0"), canSee(t.s, a, "p1"), canSee(t.s, a, null)]).toEqual([true, false, false]);
    t.add({ type: "cards_shown", playerId: "p0", cards: [a, b], shown: true });
    expect(t.s.shown).toEqual([a]);
    expect(canSee(t.s, a, "p1")).toBe(true);
    // dati storti dal telefono: nessun effetto
    t.add({ type: "cards_shown", playerId: "p0", cards: "ciao" as never, shown: true }, { type: "cards_shown", playerId: "boh", cards: [a], shown: false });
    expect(t.s.shown).toEqual([a]);
    t.add(offer(t), { type: "trade_accepted", id: "t1", playerId: "p1" });
    expect(t.s.shown).toEqual([]);
    t.add({ type: "cards_shown", playerId: "p1", cards: [a], shown: true }, { type: "cards_shown", playerId: "p1", cards: [a], shown: false });
    expect(canSee(t.s, a, "p0")).toBe(false);
  });

  it("proposte impossibili o storte si ignorano", () => {
    const t = new Table();
    t.add(offer(t, { give: [], take: [] }), offer(t, { to: "p0" }), offer(t, { give: [t.s.hands.p2[0]] }), offer(t, { give: "ciao" }), offer(t, { cents: 1.5 }), offer(t, { id: 7 }));
    expect(t.s.trades).toEqual([]);
    const end = new Table().sellAll().skip();
    expect(end.add(offer(end)).s.trades).toEqual([]);
  });
});

describe("annulla", () => {
  it("toglie l'ultima vendita anche se dopo sono arrivate offerte, e torna lo stesso lotto", () => {
    const t = new Table();
    const lot = t.lot;
    t.add({ type: "bid", playerId: "p2", lot: 1, cents: 300 }).sell("p2", 300).add({ type: "bid", playerId: "p1", lot: 2, cents: 100 });
    const u = undoPoint(t.events)!;
    expect(u).toEqual({ keep: 2, label: "la vendita" });
    t.events = t.events.slice(0, u.keep);
    expect(t.lot).toEqual(lot);
    expect(t.s.bids[0].cents).toBe(300);
  });

  it("uno scambio registrato da chi conduce se ne va per intero", () => {
    const t = new Table();
    t.add({ type: "trade_offered", id: "a", playerId: "p0", to: "p1", give: [t.s.hands.p0[0]], take: [], cents: 0 }, { type: "trade_accepted", id: "a", playerId: "p1" });
    expect(undoPoint(t.events)).toEqual({ keep: 1, label: "lo scambio" });
    expect(undoPoint(t.events.slice(0, 1))).toBeNull();
  });

  it("lo storico dice tutto senza svelare le carte coperte, e da ogni riga si torna a prima", () => {
    const t = new Table();
    const card = t.s.hands.p0[0];
    t.sell("p1", 250).add({ type: "bid", playerId: "p2", lot: 2, cents: 100 }, { type: "unsold" });
    t.add({ type: "trade_offered", id: "a", playerId: "p0", to: "p1", give: [card], take: [], cents: -150 }, { type: "bid", playerId: "p2", lot: 3, cents: 100 }, { type: "trade_accepted", id: "a", playerId: "p1" });
    t.add({ type: "trade_accepted", id: "a", playerId: "p1" }); // un secondo tocco: non è successo niente
    const [a, b] = t.s.players.map((p) => p.name);
    const n = t.s.sales[0].cards.length;
    const rows = historyOf(t.events);
    expect(rows.map((h) => h.text)).toEqual([`Lotto 1 a ${b}`, "Lotto 2 rimesso nel mazzo", `Scambio tra ${a} e ${b}`]);
    expect(rows[0].detail.replace(/\s/g, " ")).toBe(`${n === 1 ? "1 carta" : `${n} carte`} per 2,50 €`);
    expect(rows[2].detail.replace(/\s/g, " ")).toBe("1 carta per 1,50 €");
    expect(JSON.stringify(rows)).not.toContain(CARDS[card - 1].name);
    expect(replay(t.events.slice(0, rows[2].keep)).trades).toHaveLength(1); // la proposta torna aperta
    expect(replay(t.events.slice(0, rows[0].keep)).sales).toEqual([]);

    const end = new Table().sellAll().call().skip();
    while (end.s.phase !== "fine") end.prize();
    const all = historyOf(end.events);
    expect(all.at(-1)!.text).toBe("Primo premio e Premio del tonto");
    for (const h of all) expect(() => replay(end.events.slice(0, h.keep))).not.toThrow();
  });
});

describe("premi", () => {
  it("i tre profili fanno 100 e si riconoscono", () => {
    for (const [name, p] of Object.entries(SPLITS)) {
      expect(isValidSplit(p.split)).toBe(true);
      expect(splitNameOf([...p.split])).toBe(name);
    }
    expect(splitNameOf([50, 30, 10, 10])).toBeNull();
  });

  it("l'aggressivo premia il primo più dell'equilibrato, il conservativo meno", () => {
    const first = (n: keyof typeof SPLITS) => prizeAmounts(10000, [...SPLITS[n].split], false, 500).primo;
    expect(first("aggressivo")).toBeGreaterThan(first("equilibrato"));
    expect(first("equilibrato")).toBeGreaterThan(first("conservativo"));
  });

  it("divide sempre tutto il piatto, a passi di 50 centesimi dal secondo in giù", () => {
    for (const { split } of Object.values(SPLITS))
      for (const pot of [0, 30, 700, 5130, 5175, 12345])
        for (const refund of [false, true]) {
          const a = prizeAmounts(pot, [...split], refund, 500);
          expect(Object.values(a).reduce((x, y) => x + y, 0)).toBe(pot);
          expect([a.secondo, a.terzo, a.quarto].every((v) => v % 50 === 0)).toBe(true);
          expect(a.primo >= a.secondo && a.secondo >= a.terzo && a.terzo >= a.quarto).toBe(true);
          expect(a.tonto).toBe(refund ? Math.min(500, pot) : 0);
        }
  });

  it("la divisione si cambia fino a quando non si gira la prima carta", () => {
    const change: MercanteEvent = { type: "split_changed", split: [...SPLITS.aggressivo.split], foolRefund: true };
    expect(new Table().sellAll().add(change).s.amounts.tonto).toBe(500);
    expect(() => new Table().sellAll().call().add(change)).toThrow(/estrazione è iniziata/);
  });

  it("quarto, terzo, secondo; poi primo e tonto insieme, e vince chi ha la carta", () => {
    const t = new Table().sellAll().skip();
    const steps: string[][] = [];
    while (t.s.phase === "premi") {
      const next = nextPrizes(t.s);
      const before = t.s.prizes.length;
      t.prize();
      const shown = t.s.prizes.slice(before);
      expect(shown.map((r) => r.prize)).toEqual(next);
      for (const r of shown) expect(aliveCards(t.s, r.playerId)).toContain(r.card);
      steps.push(shown.map((r) => r.prize));
    }
    expect(steps).toEqual([["quarto"], ["terzo"], ["secondo"], ["primo", "tonto"]]);
    expect(t.s.phase).toBe("fine");
    expect(nextPrizes(t.s)).toEqual([]);
    expect(() => t.prize()).toThrow(MercanteError);
  });

  it("senza il tonto i premi sono quattro e il piatto va tutto lì; con il tonto, il suo vale 0 €", () => {
    const t = new Table({ fool: false }).sellAll();
    expect(t.s.callsLeft).toBe(36);
    t.skip();
    const steps: string[][] = [];
    while (t.s.phase === "premi") {
      steps.push([...nextPrizes(t.s)]);
      t.prize();
    }
    expect(steps).toEqual([["quarto"], ["terzo"], ["primo", "secondo"]]);
    expect(t.s.prizes.reduce((a, p) => a + p.cents, 0)).toBe(t.s.potCents);
    expect(new Table({ fool: true }).sellAll().s.amounts.tonto).toBe(0);
  });

  it("prima dell'ultimo giro restano due carte, e non se ne scopre una sola", () => {
    const t = new Table().sellAll().skip().prize().prize().prize();
    expect(cardsLeft(t.s)).toEqual([...nextPrizeCards(t.s, t.secret)].sort((a, b) => a - b));
    expect(cardsLeft(t.s)).toHaveLength(2);
    expect(() => t.add({ type: "prize_revealed", cards: [cardsLeft(t.s)[0]] })).toThrow(/non valido/);
    // annullare l'ultimo giro ricopre tutte e due
    t.prize();
    expect(undoPoint(t.events)).toEqual({ keep: t.events.length - 1, label: "il premio scoperto" });
  });

  it("la stessa carta non può uscire due volte", () => {
    const t = new Table().sellAll().call();
    expect(() => t.add({ type: "called", card: t.s.called[0] })).toThrow(/già uscita/);
  });
});

describe("serate casuali", () => {
  it("carte e soldi tornano sempre, con offerte e scambi in mezzo", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seeded(seed);
      const n = 2 + rng(9);
      const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `G${i}` }));
      const split = [...Object.values(SPLITS)[rng(3)].split] as Split;
      const t = new Table({ players, entryCents: rng(20) * 50, handSize: rng(Math.floor(40 / n) + 1), split, foolRefund: rng(2) === 1, fool: rng(2) === 1 }, rng);
      const some = (id: string) => t.s.hands[id].filter(() => rng(4) === 0);
      for (let k = 0; t.s.phase !== "fine"; k++) {
        if (rng(3) === 0) {
          const [a, b] = [`p${rng(n)}`, `p${rng(n)}`];
          t.add({ type: "trade_offered", id: `t${k}`, playerId: a, to: b, give: some(a), take: some(b), cents: (rng(20) - 10) * 50 }, { type: "trade_accepted", id: `t${k}`, playerId: b });
        }
        if (t.s.phase === "asta") {
          t.add({ type: "bid", playerId: `p${rng(n)}`, lot: t.s.lot! + rng(2), cents: rng(40) * 50 });
          if (rng(6) === 0) t.add({ type: "unsold" });
          else t.sell(`p${rng(n)}`, rng(40) * 50);
        } else if (t.s.phase === "conta") {
          if (rng(20) === 0) t.skip();
          else t.call();
        } else t.prize();
        const held = Object.values(t.s.hands).flat();
        expect(new Set(held).size).toBe(held.length);
        expect(held.length + t.s.toSell).toBe(DECK_SIZE);
      }
      const { s } = t;
      expect(new Set([...s.called, ...s.prizes.map((p) => p.card)]).size).toBe(DECK_SIZE);
      expect(s.prizes.reduce((a, p) => a + p.cents, 0)).toBe(s.potCents);
      expect(players.reduce((a, p) => a + balanceOf(s, p.id), 0)).toBe(0);
      const settled = Object.fromEntries(players.map((p) => [p.id, balanceOf(s, p.id)]));
      for (const x of transfersOf(s)) {
        settled[x.from] += x.amountCents;
        settled[x.to] -= x.amountCents;
      }
      expect(Object.values(settled).every((v) => v === 0)).toBe(true);
    }
  });
});
