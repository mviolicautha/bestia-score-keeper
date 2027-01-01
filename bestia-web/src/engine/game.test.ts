import { describe, expect, it } from "vitest";
import {
  activePlayers,
  applyEvent,
  EngineError,
  handPayouts,
  isPotClean,
  maxSplitHands,
  moneyInvariant,
  potOnTable,
  splitHandsLeft,
  replay,
  splitCents,
  type GameEvent,
  type GameState,
} from "./index";

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio"];

/** Partita da 0,30 € con i primi `n` giocatori (id = iniziale minuscola). */
function setup(n = 5, bet = 30): GameEvent[] {
  return [
    { type: "game_started", baseBetCents: bet },
    ...NAMES.slice(0, n).map((name) => ({
      type: "player_added" as const,
      playerId: name[0].toLowerCase(),
      name,
    })),
  ];
}

const bal = (s: GameState) => Object.fromEntries(s.players.map((p) => [p.id, p.balanceCents]));

function expectError(events: GameEvent[], code: string) {
  try {
    replay(events);
  } catch (e) {
    expect(e).toBeInstanceOf(EngineError);
    expect((e as EngineError).code).toBe(code);
    return;
  }
  throw new Error(`atteso errore ${code}`);
}

describe("il mazzo passa sempre di uno", () => {
  const seats = ["a", "b", "c", "d", "e"];
  // ogni vincitore × ogni combinazione di bestie (nessuna, una, più di una, vincitore compreso) × ogni mazziere
  it.each([false, true])("dopo ogni mano, con qualsiasi bestia (piatto diviso: %s)", (split) => {
    for (let dealer = 0; dealer < 5; dealer++) {
      const before: GameEvent[] = [...setup(), ...Array.from({ length: 5 + dealer }, () => ({ type: "hand_passed" as const }))];
      if (split) before.push({ type: "pot_split", hands: 2 });
      const { state } = replay(before);
      expect(state.dealerId).toBe(seats[dealer]);
      for (const winner of seats) {
        for (let mask = 0; mask < 32; mask++) {
          const losers = seats.filter((_, i) => mask & (1 << i)).map((id) => [id]);
          const after = applyEvent(state, { type: "hand_played", winners: [{ playerIds: [winner], tricks: 3 }], losers }).state;
          expect(after.dealerId).toBe(seats[(dealer + 1) % 5]);
        }
      }
      expect(applyEvent(state, { type: "misdeal" }).state.dealerId).toBe(seats[(dealer + 1) % 5]);
    }
  });
});

describe("avvio e giocatori", () => {
  it("il primo giocatore fa il mazziere e versa la messa", () => {
    const { state } = replay(setup());
    expect(state.dealerId).toBe("a");
    expect(state.potCents).toBe(30);
    expect(bal(state)).toEqual({ a: -30, b: 0, c: 0, d: 0, e: 0 });
    expect(moneyInvariant(state)).toBe(0);
  });

  it("non si può aggiungere un giocatore con il piatto sporco", () => {
    expectError(
      [...setup(), { type: "hand_passed" }, { type: "player_added", playerId: "f", name: "Fabio" }],
      "POT_NOT_CLEAN",
    );
  });

  it("rifiuta nomi duplicati e tavolo pieno", () => {
    expectError([...setup(), { type: "player_added", playerId: "x", name: "anna" }], "DUPLICATE_NAME");
    expectError(
      [
        { type: "game_started", baseBetCents: 30, rules: { maxPlayers: 2 } },
        { type: "player_added", playerId: "a", name: "A" },
        { type: "player_added", playerId: "b", name: "B" },
        { type: "player_added", playerId: "c", name: "C" },
      ],
      "TABLE_FULL",
    );
  });

  it("servono almeno 5 giocatori per passare o giocare", () => {
    expectError([...setup(4), { type: "hand_passed" }], "NOT_ENOUGH_PLAYERS");
  });

  it("chi esce può rientrare con lo stesso id e tiene il saldo", () => {
    const events: GameEvent[] = [
      ...setup(6),
      { type: "hand_played", winners: [{ playerIds: ["b"], tricks: 3 }], losers: [] },
      { type: "player_left", playerId: "b" },
      { type: "player_added", playerId: "b", name: "Bruno" },
    ];
    const { state } = replay(events);
    expect(state.players.find((p) => p.id === "b")).toMatchObject({ active: true, balanceCents: 30 });
  });

  it("chi arriva si siede dove vuole nel giro: il mazzo passa da lui quando tocca al suo posto", () => {
    const { state } = replay([
      ...setup(5),
      { type: "player_added", playerId: "f", name: "Fabio", seatAfter: "a" },
      { type: "hand_passed" },
    ]);
    expect(state.players.map((p) => p.id)).toEqual(["a", "f", "b", "c", "d", "e"]);
    expect(state.dealerId).toBe("f"); // siede subito dopo Anna, che faceva le carte
  });

  it("chi rientra può cambiare posto e tiene il saldo", () => {
    const { state } = replay([
      ...setup(6),
      { type: "hand_played", winners: [{ playerIds: ["b"], tricks: 3 }], losers: [] },
      { type: "player_left", playerId: "b" },
      { type: "player_added", playerId: "b", name: "Bruno", seatAfter: "e" },
    ]);
    expect(state.players.map((p) => p.id)).toEqual(["a", "c", "d", "e", "b", "f"]);
    expect(state.players.find((p) => p.id === "b")).toMatchObject({ active: true, balanceCents: 30 });
  });

  it("ci si siede solo accanto a chi è al tavolo", () => {
    expectError([...setup(), { type: "player_added", playerId: "f", name: "Fabio", seatAfter: "zz" }], "INVALID_SEAT");
    expectError([...setup(), { type: "player_added", playerId: "f", name: "Fabio", seatAfter: "f" }], "INVALID_SEAT");
    expectError(
      [...setup(6), { type: "player_left", playerId: "c" }, { type: "player_added", playerId: "g", name: "Gino", seatAfter: "c" }],
      "INVALID_SEAT",
    );
  });
});

describe("passa", () => {
  it("il mazzo gira e il nuovo mazziere versa la messa", () => {
    const { state } = replay([...setup(), { type: "hand_passed" }, { type: "hand_passed" }]);
    expect(state.dealerId).toBe("c");
    expect(state.potCents).toBe(90);
    expect(bal(state)).toEqual({ a: -30, b: -30, c: -30, d: 0, e: 0 });
    expect(state.handsPassed).toBe(2);
  });

  it("passa giro: come passare una volta a testa, in un evento solo", () => {
    const events: GameEvent[] = [...setup(6), { type: "player_left", playerId: "b" }, { type: "hand_passed" }];
    const one = replay([...events, { type: "round_passed" }]);
    const many = replay([...events, ...Array.from({ length: 5 }, () => ({ type: "hand_passed" as const }))]);
    expect(one.state).toEqual(many.state);
    expect(one.state.dealerId).toBe("c");
    const { ante, net } = one.history.at(-1)!.outcome;
    expect(ante).toEqual({ a: -30, c: -30, d: -30, e: -30, f: -30 });
    expect(Object.values(net).every((c) => c === 0)).toBe(true);
    expectError([...setup(4), { type: "round_passed" }], "NOT_ENOUGH_PLAYERS");
  });

  it("dopo l'ultimo posto torna al primo, saltando chi è uscito", () => {
    const events: GameEvent[] = [...setup(6), { type: "player_left", playerId: "b" }];
    let { state } = replay(events);
    for (let i = 0; i < 4; i++) state = applyEvent(state, { type: "hand_passed" }).state;
    expect(state.dealerId).toBe("f");
    state = applyEvent(state, { type: "hand_passed" }).state;
    expect(state.dealerId).toBe("a");
    state = applyEvent(state, { type: "hand_passed" }).state;
    expect(state.dealerId).toBe("c");
  });
});

describe("mano giocata", () => {
  it("un vincitore con 3 prese prende tutto, la bestia paga il piatto", () => {
    const { state, history } = replay([
      ...setup(),
      { type: "hand_passed" }, // piatto 60, mazziere b
      { type: "hand_played", winners: [{ playerIds: ["c"], tricks: 3 }], losers: [["d"]] },
    ]);
    // c +60, d -60; nuovo piatto = 60 (bestia) + 30 (messa di c, nuovo mazziere)
    expect(bal(state)).toEqual({ a: -30, b: -30, c: 60 - 30, d: -60, e: 0 });
    expect(state.potCents).toBe(90);
    expect(state.dealerId).toBe("c");
    expect(history.at(-1)!.outcome.deltas).toEqual({ c: 30, d: -60 });
    expect(moneyInvariant(state)).toBe(0);
  });

  it("chi vince e diventa mazziere: il netto è la vincita, la messa è a parte", () => {
    const { history } = replay([
      ...setup(),
      { type: "hand_passed" }, // piatto 60, mazziere b
      { type: "hand_played", winners: [{ playerIds: ["c"], tricks: 3 }], losers: [["d"]] },
    ]);
    const { outcome } = history.at(-1)!;
    expect(outcome.dealerAfter).toBe("c");
    expect(outcome.ante).toEqual({ c: -30 });
    expect(outcome.net).toEqual({ c: 60, d: -60 });
    expect(outcome.betCents).toBe(30);
  });

  it("la messa restituita al mazziere che esce e quella del nuovo stanno nello stesso esito", () => {
    const { history } = replay([...setup(), { type: "player_left", playerId: "a" }]);
    const { outcome } = history.at(-1)!;
    expect(outcome.ante).toEqual({ a: 30, b: -30 });
    expect(outcome.net).toEqual({ a: 0, b: 0 });
  });

  it("tre vincitori prendono 1/3 a testa", () => {
    const { state } = replay([
      ...setup(),
      { type: "hand_passed" },
      { type: "hand_passed" }, // piatto 90
      {
        type: "hand_played",
        winners: [
          { playerIds: ["a"], tricks: 1 },
          { playerIds: ["b"], tricks: 1 },
          { playerIds: ["e"], tricks: 1 },
        ],
        losers: [],
      },
    ]);
    // a, b, e +30 ciascuno; nessuna bestia, quindi d (nuovo mazziere) versa la messa
    expect(bal(state)).toEqual({ a: 0, b: 0, c: -30, d: -30, e: 30 });
    expect(state.potCents).toBe(30);
  });

  it("due vincitori: 2/3 e 1/3", () => {
    const { state } = replay([
      ...setup(),
      { type: "hand_passed" },
      { type: "hand_passed" }, // piatto 90, mazziere c
      {
        type: "hand_played",
        winners: [
          { playerIds: ["a"], tricks: 2 },
          { playerIds: ["e"], tricks: 1 },
        ],
        losers: [],
      },
    ]);
    expect(state.players.find((p) => p.id === "a")!.balanceCents).toBe(-30 + 60);
    expect(state.players.find((p) => p.id === "e")!.balanceCents).toBe(30);
    // nessuna bestia: il piatto riparte dalla sola messa del nuovo mazziere (d)
    expect(state.potCents).toBe(30);
    expect(state.dealerId).toBe("d");
  });

  it("le società dividono vincite e bestie, senza perdere centesimi", () => {
    const { state } = replay([
      ...setup(),
      // piatto 30: società b+c prende 1 presa (10), d prende 2 (20); bestia la società a+e (paga 30 in due)
      {
        type: "hand_played",
        winners: [
          { playerIds: ["c", "b"], tricks: 1 },
          { playerIds: ["d"], tricks: 2 },
        ],
        losers: [["e", "a"]],
      },
    ]);
    expect(bal(state)).toEqual({ a: -30 - 15, b: 5 - 30, c: 5, d: 20, e: -15 });
    expect(state.potCents).toBe(30 + 30);
    expect(moneyInvariant(state)).toBe(0);
  });

  it("più bestie: ogni gruppo paga l'intero piatto", () => {
    const { state } = replay([
      ...setup(),
      { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["b"], ["c"]] },
    ]);
    expect(state.potCents).toBe(60 + 30);
    expect(bal(state)).toMatchObject({ a: 0, b: -30 - 30, c: -30 });
  });

  it("un vincitore può anche andare in bestia (caso ibrido)", () => {
    const { state } = replay([
      ...setup(),
      {
        type: "hand_played",
        winners: [
          { playerIds: ["a"], tricks: 2 },
          { playerIds: ["b"], tricks: 1 },
        ],
        losers: [["b"]],
      },
    ]);
    expect(state.players.find((p) => p.id === "b")).toMatchObject({
      balanceCents: 10 - 30 - 30,
      stats: { handsWon: 1, tricks: 1, bestie: 1 },
    });
  });

  it("valida prese e gruppi", () => {
    const base = [...setup()];
    expectError([...base, { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 2 }], losers: [] }], "INVALID_WINNERS");
    expectError(
      [
        ...base,
        {
          type: "hand_played",
          winners: [
            { playerIds: ["a"], tricks: 2 },
            { playerIds: ["a"], tricks: 1 },
          ],
          losers: [],
        },
      ],
      "INVALID_WINNERS",
    );
    expectError(
      [...base, { type: "hand_played", winners: [{ playerIds: ["zz"], tricks: 3 }], losers: [] }],
      "UNKNOWN_PLAYER",
    );
  });
});

describe("messa, uscite e fine partita", () => {
  it("cambiare la messa a piatto pulito aggiorna il versamento del mazziere", () => {
    const { state } = replay([...setup(), { type: "bet_changed", baseBetCents: 60 }]);
    expect(state.potCents).toBe(60);
    expect(bal(state).a).toBe(-60);
  });

  it("la messa deve essere divisibile per 3 e non cambia a piatto sporco", () => {
    expectError([...setup(), { type: "bet_changed", baseBetCents: 50 }], "INVALID_BET");
    expectError([...setup(), { type: "hand_passed" }, { type: "bet_changed", baseBetCents: 60 }], "POT_NOT_CLEAN");
  });

  it("se esce il mazziere riprende la messa e il prossimo versa la sua", () => {
    const { state } = replay([...setup(6), { type: "player_left", playerId: "a" }]);
    expect(bal(state)).toMatchObject({ a: 0, b: -30 });
    expect(state.dealerId).toBe("b");
    expect(state.potCents).toBe(30);
    expect(activePlayers(state)).toHaveLength(5);
  });

  it("fine partita: la messa torna al mazziere e i saldi si azzerano a vicenda", () => {
    const { state } = replay([
      ...setup(),
      { type: "hand_passed" },
      { type: "hand_played", winners: [{ playerIds: ["c"], tricks: 3 }], losers: [] },
      { type: "game_ended" },
    ]);
    expect(state.status).toBe("ended");
    expect(state.potCents).toBe(0);
    expect(Object.values(bal(state)).reduce((a, b) => a + b, 0)).toBe(0);
    expectError([...setup(), { type: "game_ended" }, { type: "hand_passed" }], "GAME_ENDED");
  });

  it("non si chiude con il piatto sporco", () => {
    expectError([...setup(), { type: "hand_passed" }, { type: "game_ended" }], "POT_NOT_CLEAN");
  });
});

describe("invariante sui soldi", () => {
  it("in partite casuali saldi + piatto fanno sempre 0", () => {
    let seed = 42;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    for (let game = 0; game < 200; game++) {
      let { state } = replay(setup(5 + rnd(2), 30 * (1 + rnd(3))));
      for (let step = 0; step < 40; step++) {
        const ids = activePlayers(state).map((p) => p.id);
        const shuffled = [...ids].sort(() => rnd(3) - 1);
        let event: GameEvent;
        if (rnd(4) === 0) {
          event = { type: "hand_passed" };
        } else {
          const layout = [[3], [2, 1], [1, 1, 1]][rnd(3)];
          let k = 0;
          const winners = layout.map((tricks) => {
            const size = rnd(4) === 0 && k + 2 <= ids.length - (layout.length - 1) ? 2 : 1;
            const playerIds = shuffled.slice(k, k + size);
            k += size;
            return { playerIds, tricks: tricks as 1 | 2 | 3 };
          });
          const losers = rnd(3) === 0 ? [] : [[shuffled[ids.length - 1]]];
          event = { type: "hand_played", winners, losers };
        }
        state = applyEvent(state, event).state;
        expect(moneyInvariant(state)).toBe(0);
        expect(state.players.every((p) => Number.isInteger(p.balanceCents))).toBe(true);
      }
    }
  });
});

describe("handPayouts (anteprima)", () => {
  it("calcola vincite e bestie senza la messa del nuovo mazziere", () => {
    const { state } = replay([...setup(), { type: "hand_passed" }]); // piatto 60
    const { payouts, collected } = handPayouts(
      state,
      [
        { playerIds: ["c", "d"], tricks: 2 },
        { playerIds: ["e"], tricks: 1 },
      ],
      [["a"]],
    );
    expect(payouts).toEqual({ c: 20, d: 20, e: 20, a: -60 });
    expect(collected).toBe(60);
  });
});

describe("splitCents", () => {
  it("non perde né crea centesimi", () => {
    expect(splitCents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitCents(30, [2, 1])).toEqual([20, 10]);
    expect(splitCents(7, [1, 1, 1, 1])).toEqual([2, 2, 2, 1]);
  });
});

describe("tavolo che si forma: togliere e spostare", () => {
  it("toglie del tutto chi si è seduto per sbaglio, prima della prima mano", () => {
    const { state } = replay([...setup(5), { type: "player_removed", playerId: "c" }]);
    expect(state.players.map((p) => p.id)).toEqual(["a", "b", "d", "e"]);
    expect(state.dealerId).toBe("a");
    expect(moneyInvariant(state)).toBe(0);
  });

  it("se si toglie il mazziere riprende la messa e il mazzo passa al prossimo", () => {
    const { state } = replay([...setup(5), { type: "player_removed", playerId: "a" }]);
    expect(state.dealerId).toBe("b");
    expect(bal(state)).toEqual({ b: -30, c: 0, d: 0, e: 0 });
    expect(state.potCents).toBe(30);
    expect(moneyInvariant(state)).toBe(0);
  });

  it("togliendo l'unico giocatore il prossimo che arriva fa le carte", () => {
    const { state } = replay([
      { type: "game_started", baseBetCents: 30 },
      { type: "player_added", playerId: "a", name: "Anna" },
      { type: "player_removed", playerId: "a" },
      { type: "player_added", playerId: "b", name: "Bruno" },
    ]);
    expect(state.dealerId).toBe("b");
    expect(state.potCents).toBe(30);
    expect(state.players[0].joinOrder).toBe(0);
  });

  it("i colori non si ripetono dopo aver tolto qualcuno", () => {
    const { state } = replay([...setup(5), { type: "player_removed", playerId: "b" }, { type: "player_added", playerId: "f", name: "Fabio" }]);
    const orders = state.players.map((p) => p.joinOrder);
    expect(new Set(orders).size).toBe(orders.length);
  });

  it("dopo la prima mano non si può più togliere nessuno", () => {
    expectError([...setup(5), { type: "hand_passed" }, { type: "player_removed", playerId: "c" }], "TABLE_LOCKED");
    expectError([...setup(5), { type: "misdeal" }, { type: "player_removed", playerId: "c" }], "TABLE_LOCKED");
  });

  it("cambia posto nel giro senza toccare i soldi", () => {
    const { state } = replay([...setup(5), { type: "hand_passed" }, { type: "player_moved", playerId: "e", seatAfter: "a" }]);
    expect(state.players.map((p) => p.id)).toEqual(["a", "e", "b", "c", "d"]);
    expect(state.dealerId).toBe("b");
    expect(moneyInvariant(state)).toBe(0);
    expectError([...setup(5), { type: "player_moved", playerId: "e", seatAfter: "e" }], "INVALID_SEAT");
  });
});

describe("carte date male", () => {
  it("il mazziere va in bestia: paga il piatto, che raddoppia, e il mazzo passa", () => {
    const { state } = replay([...setup(5), { type: "hand_passed" }, { type: "misdeal" }]);
    // piatto 60 con mazziere b: b paga 60, piatto 120, poi c versa la messa
    expect(state.dealerId).toBe("c");
    expect(state.potCents).toBe(150);
    expect(bal(state)).toEqual({ a: -30, b: -90, c: -30, d: 0, e: 0 });
    expect(state.players.find((p) => p.id === "b")!.stats.bestie).toBe(1);
    expect(state.misdeals).toBe(1);
    expect(state.handsPlayed).toBe(0);
    expect(moneyInvariant(state)).toBe(0);
  });

  it("serve il numero minimo di giocatori", () => {
    expectError([...setup(4), { type: "misdeal" }], "NOT_ENOUGH_PLAYERS");
  });
});

describe("colori dei giocatori", () => {
  it("ognuno tiene il suo colore anche se qualcuno si siede in mezzo", () => {
    const { state } = replay([...setup(5), { type: "player_added", playerId: "f", name: "Fabio", seatAfter: "a" }]);
    expect(state.players.map((p) => [p.id, p.joinOrder])).toEqual([["a", 0], ["f", 5], ["b", 1], ["c", 2], ["d", 3], ["e", 4]]);
  });
});

describe("piatto diviso in più mani", () => {
  // Due bestie: il piatto sale a 90 (60 di bestie + 30 di messa) e fa le carte Bruno.
  const bigPot = (): GameEvent[] => [
    ...setup(5),
    { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["b"], ["c"]] },
  ];

  it("divide il piatto in mani uguali, senza muovere soldi", () => {
    const before = replay(bigPot()).state;
    expect(before.potCents).toBe(90);
    expect(maxSplitHands(before)).toBe(3);
    const { state, history } = replay([...bigPot(), { type: "pot_split", hands: 2 }]);
    expect(state.potCents).toBe(45);
    expect(state.split).toEqual({ hands: [45, 45], current: 0, nextPotCents: 0 });
    expect(splitHandsLeft(state)).toBe(1);
    expect(potOnTable(state)).toBe(90);
    expect(bal(state)).toEqual(bal(before));
    expect(history.at(-1)!.outcome.deltas).toEqual({});
    expect(moneyInvariant(state)).toBe(0);
  });

  it("le bestie delle mani divise formano il piatto successivo, le messe alzano la mano", () => {
    const events: GameEvent[] = [
      ...bigPot(),
      { type: "pot_split", hands: 2 },
      // prima mano da 45: vince Dario, Elena va in bestia e paga 45
      { type: "hand_played", winners: [{ playerIds: ["d"], tricks: 3 }], losers: [["e"]] },
    ];
    let { state } = replay(events);
    expect(state.potCents).toBe(45 + 30); // la seconda mano, con la messa del nuovo mazziere
    expect(state.dealerId).toBe("c");
    expect(state.split).toEqual({ hands: [45, 45], current: 1, nextPotCents: 45 });
    expect(bal(state)).toMatchObject({ d: 45, e: -45, c: -30 - 30 }); // bestia da 30 e messa
    expect(moneyInvariant(state)).toBe(0);
    expect(maxSplitHands(state)).toBe(0); // già diviso

    // seconda mano: vince Anna, nessuna bestia → si torna al piatto unico
    events.push({ type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [] });
    state = replay(events).state;
    expect(state.split).toBeNull();
    expect(state.potCents).toBe(45 + 30); // la bestia di Elena e la messa di Dario
    expect(state.dealerId).toBe("d");
    expect(state.handsPlayed).toBe(3);
    expect(moneyInvariant(state)).toBe(0);
    // e il nuovo piatto si può dividere di nuovo
    expect(maxSplitHands(state)).toBe(2);
    expect(replay([...events, { type: "pot_split", hands: 2 }]).state.split!.hands).toEqual([38, 37]);
  });

  it("i centesimi che avanzano vanno alle prime mani", () => {
    const { state } = replay([...bigPot(), { type: "hand_passed" }, { type: "pot_split", hands: 4 }]);
    // 90 + 30 = 120 → 4 mani da 30
    expect(state.split!.hands).toEqual([30, 30, 30, 30]);
    // quattro bestie: 120 + 30 di messa = 150 → 4 mani da 37,50 €, arrotondate al centesimo
    const odd = replay([
      ...setup(5),
      { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["b"], ["c"], ["d"], ["e"]] },
      { type: "pot_split", hands: 4 },
    ]).state;
    expect(odd.split!.hands).toEqual([38, 38, 37, 37]);
    expect(moneyInvariant(odd)).toBe(0);
  });

  it("passa durante il piatto diviso: si rigioca la mano, che sale con la messa", () => {
    const { state } = replay([...bigPot(), { type: "pot_split", hands: 2 }, { type: "hand_passed" }]);
    expect(state.potCents).toBe(45 + 30);
    expect(state.split).toEqual({ hands: [45, 45], current: 0, nextPotCents: 0 });
    expect(state.dealerId).toBe("c");
    expect(moneyInvariant(state)).toBe(0);
  });

  it("carte date male durante il piatto diviso: la bestia del mazziere va al piatto successivo", () => {
    const { state } = replay([...bigPot(), { type: "pot_split", hands: 2 }, { type: "misdeal" }]);
    expect(state.potCents).toBe(45 + 30); // si rigioca la mano, con la messa del nuovo mazziere
    expect(state.split).toEqual({ hands: [45, 45], current: 0, nextPotCents: 45 });
    expect(bal(state).b).toBe(-30 - 30 - 45); // bestia, messa e carte date male
    expect(moneyInvariant(state)).toBe(0);
  });

  it("finché ci sono mani divise il piatto non è pulito", () => {
    const events: GameEvent[] = [...bigPot(), { type: "pot_split", hands: 3 }];
    const { state } = replay(events);
    expect(state.potCents).toBe(30); // una mano vale quanto la messa
    expect(isPotClean(state)).toBe(false);
    expectError([...events, { type: "game_ended" }], "POT_NOT_CLEAN");
    expectError([...events, { type: "player_added", playerId: "f", name: "Fabio" }], "POT_NOT_CLEAN");
  });

  it("rifiuta divisioni non valide", () => {
    expectError([...setup(5), { type: "pot_split", hands: 2 }], "INVALID_SPLIT"); // piatto pulito
    expectError([...bigPot(), { type: "pot_split", hands: 1 }], "INVALID_SPLIT");
    expectError([...bigPot(), { type: "pot_split", hands: 4 }], "INVALID_SPLIT"); // mani sotto la messa
    expectError([...bigPot(), { type: "pot_split", hands: 2 }, { type: "pot_split", hands: 2 }], "INVALID_SPLIT");
  });
});
