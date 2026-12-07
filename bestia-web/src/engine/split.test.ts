import { describe, expect, it } from "vitest";
import {
  activePlayers,
  applyEvent,
  EngineError,
  handPayouts,
  initialState,
  isPotClean,
  MAX_SPLIT_HANDS,
  maxSplitHands,
  moneyInvariant,
  potOnTable,
  replay,
  splitHandsLeft,
  validateEvent,
  type GameEvent,
  type GameState,
  type PlayerId,
} from "./index";

/**
 * Piatto diviso: il master divide un piatto alto in più mani uguali.
 * Ogni mano sale con le messe come un piatto normale; le bestie vanno nel piatto successivo.
 */

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio"];

function setup(n = 5, bet = 30): GameEvent[] {
  return [
    { type: "game_started", baseBetCents: bet },
    ...NAMES.slice(0, n).map((name) => ({ type: "player_added" as const, playerId: name[0].toLowerCase(), name })),
  ];
}

const win = (id: PlayerId, losers: PlayerId[][] = []): GameEvent => ({
  type: "hand_played",
  winners: [{ playerIds: [id], tricks: 3 }],
  losers,
});
const split = (hands: number): GameEvent => ({ type: "pot_split", hands });
const PASS: GameEvent = { type: "hand_passed" };
const MISDEAL: GameEvent = { type: "misdeal" };

/** Due bestie sulla prima mano: piatto 90 (60 di bestie + 30 di messa), fa le carte Bruno. */
const bigPot = (): GameEvent[] => [...setup(5), win("a", [["b"], ["c"]])];
/** Quattro bestie: piatto 150, fa le carte Bruno. */
const pot150 = (): GameEvent[] => [...setup(5), win("a", [["b"], ["c"], ["d"], ["e"]])];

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

/** Controlli che devono valere dopo ogni evento. */
function checkState(s: GameState, where = "") {
  expect(moneyInvariant(s), where).toBe(0);
  expect(s.potCents, where).toBeGreaterThanOrEqual(0);
  if (s.split) {
    expect(isPotClean(s), where).toBe(false);
    expect(s.split.current, where).toBeGreaterThanOrEqual(0);
    expect(s.split.current, where).toBeLessThan(s.split.hands.length);
    expect(s.split.nextPotCents, where).toBeGreaterThanOrEqual(0);
    expect(splitHandsLeft(s), where).toBe(s.split.hands.length - s.split.current - 1);
  } else {
    expect(splitHandsLeft(s), where).toBe(0);
    expect(potOnTable(s), where).toBe(s.potCents);
  }
}

describe("piatto diviso: messe e passa", () => {
  it("più passa di fila: la mano divisa sale di una messa ogni volta", () => {
    const events = [...bigPot(), split(2), PASS, PASS, PASS];
    const { state, history } = replay(events);
    expect(state.potCents).toBe(45 + 3 * 30);
    expect(state.split).toEqual({ hands: [45, 45], current: 0, nextPotCents: 0 });
    expect(state.handsPassed).toBe(3);
    expect(state.dealerId).toBe("e"); // b → c → d → e
    expect(potOnTable(state)).toBe(135 + 45);
    expect(history.slice(-3).map((h) => h.outcome.potAfter)).toEqual([75, 105, 135]);
    checkState(state);
  });

  it("dopo una mano giocata la messa del nuovo mazziere va sulla mano divisa successiva", () => {
    const { state, history } = replay([...bigPot(), split(3), win("d")]);
    expect(state.split).toEqual({ hands: [30, 30, 30], current: 1, nextPotCents: 0 });
    expect(state.potCents).toBe(30 + 30);
    expect(history.at(-1)!.outcome.deltas).toEqual({ d: 30, c: -30 });
    checkState(state);
  });

  it("la mano divisa finisce solo quando si gioca: passa e carte date male non la consumano", () => {
    const { state } = replay([...bigPot(), split(3), PASS, MISDEAL, win("d")]);
    // passa: Carla versa → 60; carte date male: Carla paga 60 (al piatto dopo), Dario versa → 90;
    // Dario vince i 90 della prima mano; Elena versa sulla seconda → 30 + 30
    expect(state.split).toEqual({ hands: [30, 30, 30], current: 1, nextPotCents: 60 });
    expect(state.potCents).toBe(60);
    expect(bal(state)).toMatchObject({ c: -30 - 30 - 60, d: -30 + 90, e: -30 });
    checkState(state);
  });
});

describe("piatto diviso: bestie", () => {
  it("carte date male sull'ultima mano: la bestia va nel nuovo piatto", () => {
    const events = [...bigPot(), split(2), win("a"), MISDEAL];
    let { state } = replay(events);
    // prima mano: Anna vince 45, Carla versa → seconda mano 75; Carla sbaglia e paga 75
    expect(state.split).toEqual({ hands: [45, 45], current: 1, nextPotCents: 75 });
    expect(state.potCents).toBe(45 + 30 + 30);
    expect(state.dealerId).toBe("d");
    checkState(state);
    state = replay([...events, win("e")]).state;
    expect(state.split).toBeNull();
    expect(state.potCents).toBe(75 + 30); // la bestia di Carla + la messa di Elena
    expect(state.dealerId).toBe("e");
    checkState(state);
  });

  it("una società in bestia divide la mano divisa tra i suoi membri", () => {
    const { state, history } = replay([...bigPot(), split(2), win("a", [["d", "e"]])]);
    expect(history.at(-1)!.outcome.deltas).toMatchObject({ a: 45, d: -23, e: -22 });
    expect(state.split!.nextPotCents).toBe(45);
    checkState(state);
  });

  it("tre bestie nella stessa mano divisa: ognuna paga l'intera mano", () => {
    const { state } = replay([...bigPot(), split(2), win("a", [["c"], ["d"], ["e"]])]);
    expect(state.split!.nextPotCents).toBe(3 * 45);
    expect(state.potCents).toBe(45 + 30);
    expect(potOnTable(state)).toBe(135 + 75);
    checkState(state);
  });

  it("chi vince e va anche in bestia nella mano divisa", () => {
    const { state, history } = replay([...bigPot(), split(2), win("a", [["a"]])]);
    expect(history.at(-1)!.outcome.deltas.a).toBe(0);
    expect(state.split!.nextPotCents).toBe(45);
    checkState(state);
  });

  it("le bestie di tutte le mani divise si sommano nel nuovo piatto", () => {
    const { state } = replay([...pot150(), split(3), win("a", [["b"]]), win("c", [["d"], ["e"]]), win("e", [["a"]])]);
    // mani da 50: 50 + 2×(50+30) + (50+30)... la terza mano vale 50 + 30 di messa
    expect(state.split).toBeNull();
    expect(state.potCents).toBe(50 + 2 * 80 + 80 + 30);
    checkState(state);
  });
});

describe("piatto diviso: importi", () => {
  it("vincite 2/3 e 1/3 su una mano con centesimi dispari", () => {
    const { state } = replay([...pot150(), split(4)]);
    expect(state.split!.hands).toEqual([38, 38, 37, 37]);
    const { payouts, collected } = handPayouts(
      state,
      [
        { playerIds: ["a"], tricks: 2 },
        { playerIds: ["b"], tricks: 1 },
      ],
      [["c"]],
    );
    expect(payouts).toEqual({ a: 25, b: 13, c: -38 });
    expect(collected).toBe(38);
  });

  it("l'anteprima usa la mano in corso, messe comprese", () => {
    const { state } = replay([...bigPot(), split(2), PASS]);
    expect(handPayouts(state, [{ playerIds: ["a"], tricks: 3 }], [["b"]])).toEqual({ payouts: { a: 75, b: -75 }, collected: 75 });
  });

  it("le mani sommano sempre al piatto e differiscono al massimo di un centesimo", () => {
    for (const bet of [30, 60, 90, 120]) {
      for (let losers = 1; losers <= 4; losers++) {
        const ids = ["b", "c", "d", "e"].slice(0, losers).map((id) => [id]);
        const base = [...setup(5, bet), win("a", ids), PASS];
        const s = replay(base).state;
        for (let n = 2; n <= maxSplitHands(s); n++) {
          const hands = replay([...base, split(n)]).state.split!.hands;
          expect(hands.reduce((a, b) => a + b, 0)).toBe(s.potCents);
          expect(Math.max(...hands) - Math.min(...hands)).toBeLessThanOrEqual(1);
          expect(Math.min(...hands)).toBeGreaterThanOrEqual(bet);
          expect([...hands].sort((a, b) => b - a)).toEqual(hands); // i centesimi in più alle prime
        }
      }
    }
  });

  it(`un piatto enorme si divide al massimo in ${MAX_SPLIT_HANDS} mani`, () => {
    const events = [...pot150(), win("a", [["b"], ["c"], ["d"], ["e"]])]; // 600 + 30
    expect(maxSplitHands(replay(events).state)).toBe(MAX_SPLIT_HANDS);
    expect(replay([...events, split(5)]).state.split!.hands).toEqual([126, 126, 126, 126, 126]);
    expectError([...events, split(6)], "INVALID_SPLIT");
  });

  it("un piatto da due messe si divide in due mani da una messa", () => {
    const events = [...setup(5), PASS];
    expect(maxSplitHands(replay(events).state)).toBe(2);
    expect(replay([...events, split(2)]).state.split!.hands).toEqual([30, 30]);
  });

  it("il massimo dipende da quante messe ci sono nel piatto", () => {
    expect(maxSplitHands(replay(bigPot()).state)).toBe(3); // 90 / 30
    expect(maxSplitHands(replay(pot150()).state)).toBe(5);
    expect(maxSplitHands(replay(setup(5)).state)).toBe(0); // piatto pulito
  });

  it("rifiuta numeri di mani non validi", () => {
    for (const n of [0, 1, -2, 2.5, Number.NaN, 4]) expectError([...bigPot(), split(n)], "INVALID_SPLIT");
  });
});

describe("piatto diviso: quando si può", () => {
  it("non prima dell'inizio né dopo la fine della partita", () => {
    expect(maxSplitHands(initialState())).toBe(0);
    expectError([split(2)], "NOT_STARTED");
    const ended = [...setup(5), { type: "game_ended" } as GameEvent];
    expect(maxSplitHands(replay(ended).state)).toBe(0);
    expectError([...ended, split(2)], "GAME_ENDED");
  });

  it("non con meno giocatori del minimo", () => {
    expectError([...setup(4), split(2)], "NOT_ENOUGH_PLAYERS");
  });

  it("non due volte: prima si giocano tutte le mani", () => {
    expectError([...bigPot(), split(2), PASS, split(2)], "INVALID_SPLIT");
    expectError([...bigPot(), split(3), win("a"), split(2)], "INVALID_SPLIT");
  });

  it("finché ci sono mani divise niente cambi al tavolo, messa o fine partita", () => {
    const events = [...bigPot(), split(3), win("a"), win("b")]; // ultima mano: 30 + 30
    const { state } = replay(events);
    expect(splitHandsLeft(state)).toBe(0);
    for (const ev of [
      { type: "player_added", playerId: "f", name: "Fabio" },
      { type: "player_left", playerId: "e" },
      { type: "bet_changed", baseBetCents: 60 },
      { type: "game_ended" },
    ] as GameEvent[]) {
      expect(validateEvent(state, ev), ev.type).toMatch(/piatto/);
    }
  });

  it("si può cambiare posto: il mazzo segue il nuovo giro", () => {
    const { state } = replay([...bigPot(), split(2), { type: "player_moved", playerId: "e", seatAfter: "b" }, win("a")]);
    expect(state.dealerId).toBe("e");
    checkState(state);
  });
});

describe("piatto diviso: dopo", () => {
  it("se nessuno va in bestia si torna a piatto pulito e si può chiudere", () => {
    const events = [...bigPot(), split(2), win("a"), win("d")];
    const { state } = replay(events);
    expect(state.split).toBeNull();
    expect(state.potCents).toBe(30);
    expect(isPotClean(state)).toBe(true);
    const end = replay([...events, { type: "game_ended" }]).state;
    expect(end.status).toBe("ended");
    expect(end.players.reduce((a, p) => a + p.balanceCents, 0)).toBe(0);
  });

  it("il nuovo piatto si può dividere ancora, più volte di seguito", () => {
    const events: GameEvent[] = [...pot150()];
    let rounds = 0;
    for (let i = 0; i < 4; i++) {
      const s = replay(events).state;
      if (maxSplitHands(s) < 2) break;
      events.push(split(2), win("a", [["b"], ["c"]]), win("d", [["e"]]));
      rounds++;
      checkState(replay(events).state, `giro ${i}`);
    }
    expect(rounds).toBe(4);
    const { state, history } = replay(events);
    expect(history.filter((h) => h.event.type === "pot_split")).toHaveLength(4);
    expect(state.split).toBeNull();
  });

  it("le statistiche contano anche le mani divise", () => {
    const { state } = replay([...bigPot(), split(2), win("d", [["e"]]), PASS, win("d", [["b"]])]);
    const d = state.players.find((p) => p.id === "d")!;
    expect(d.stats).toEqual({ handsWon: 2, tricks: 6, bestie: 0 });
    expect(state.players.find((p) => p.id === "e")!.stats.bestie).toBe(1);
    expect(state.handsPlayed).toBe(3);
    expect(state.handsPassed).toBe(1);
  });

  it("il piatto massimo della serata resta quello prima della divisione", () => {
    const { state } = replay([...pot150(), split(5), win("a"), win("b")]);
    expect(state.maxPotCents).toBe(150);
  });
});

describe("piatto diviso: cronologia degli effetti", () => {
  it("ogni evento dice com'era il piatto diviso prima e dopo", () => {
    const { history } = replay([...bigPot(), split(2), win("a"), win("b")]);
    const [splitEv, first, last] = history.slice(-3).map((h) => h.outcome);
    expect(splitEv).toMatchObject({ potBefore: 90, potAfter: 45, deltas: {}, splitBefore: null });
    expect(splitEv.splitAfter).toEqual({ hands: [45, 45], current: 0, nextPotCents: 0 });
    expect(first.splitBefore!.current).toBe(0);
    expect(first.splitAfter!.current).toBe(1);
    expect(last.splitBefore!.current).toBe(1);
    expect(last.splitAfter).toBeNull();
    expect(history.slice(0, -3).every((h) => h.outcome.splitBefore === null && h.outcome.splitAfter === null)).toBe(true);
  });

  it("gli effetti salvati non cambiano se lo stato va avanti", () => {
    const { history } = replay([...bigPot(), split(2), win("a", [["b"]])]);
    expect(history.at(-2)!.outcome.splitAfter).toEqual({ hands: [45, 45], current: 0, nextPotCents: 0 });
  });

  it("annullare a ogni passo riporta sempre a uno stato valido", () => {
    const events = [...pot150(), split(3), PASS, win("a", [["b"]]), MISDEAL, win("c"), PASS, win("d", [["e"], ["a"]]), split(2), win("b")];
    for (let cut = 1; cut <= events.length; cut++) checkState(replay(events.slice(0, cut)).state, `primi ${cut} eventi`);
  });

  it("applicare un evento non modifica lo stato di partenza", () => {
    const { state } = replay([...bigPot(), split(2)]);
    const copy = structuredClone(state);
    applyEvent(state, win("a", [["b"]]));
    applyEvent(state, MISDEAL);
    expect(state).toEqual(copy);
  });
});

/** Generatore pseudo-casuale deterministico (mulberry32). */
function rng(seed: number) {
  let t = seed >>> 0;
  return (n: number) => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return Math.floor((((r ^ (r >>> 14)) >>> 0) / 4294967296) * n);
  };
}

describe("piatto diviso: serate casuali", () => {
  it("in 400 serate con tante divisioni i conti tornano sempre", () => {
    let splits = 0;
    let splitHandsPlayed = 0;
    for (let game = 0; game < 400; game++) {
      const rnd = rng(7000 + game);
      const n = 5 + rnd(4);
      const events: GameEvent[] = setup(n, 30 * (1 + rnd(3)));
      let state = replay(events).state;
      // per ogni divisione: quante mani ci si aspetta e quante ne sono state giocate
      let open: { hands: number; played: number } | null = null;

      for (let step = 0; step < 80; step++) {
        const ids = activePlayers(state).map((p) => p.id);
        const pick = () => ids[rnd(ids.length)];
        let ev: GameEvent;
        const max = maxSplitHands(state);
        const r = rnd(20);
        if (max >= 2 && r < 6) ev = split(2 + rnd(max - 1));
        else if (r < 9) ev = PASS;
        else if (r < 10) ev = MISDEAL;
        else {
          const w = pick();
          const losers = ids.filter((id) => id !== w && rnd(4) === 0).map((id) => [id]);
          ev = rnd(3) === 0
            ? { type: "hand_played", winners: [{ playerIds: [w], tricks: 2 }, { playerIds: [ids.find((x) => x !== w)!], tricks: 1 }], losers: losers.filter((g) => g[0] !== ids.find((x) => x !== w)) }
            : win(w, losers);
        }
        const where = `serata ${game}, passo ${step}: ${JSON.stringify(ev)}`;
        expect(validateEvent(state, ev), where).toBeNull();
        const before = state;
        const res = applyEvent(state, ev);
        state = res.state;
        events.push(ev);
        checkState(state, where);

        if (ev.type === "pot_split") {
          splits++;
          expect(open, where).toBeNull();
          expect(state.split!.hands.reduce((a, b) => a + b, 0), where).toBe(before.potCents);
          expect(potOnTable(state), where).toBe(potOnTable(before));
          expect(res.outcome.deltas, where).toEqual({});
          open = { hands: ev.hands, played: 0 };
        } else if (open) {
          // durante la divisione il piatto che si forma può solo crescere
          expect(state.split?.nextPotCents ?? Infinity, where).toBeGreaterThanOrEqual(before.split!.nextPotCents);
          if (ev.type === "hand_played") {
            open.played++;
            splitHandsPlayed++;
          }
          if (open.played === open.hands) {
            expect(state.split, where).toBeNull();
            open = null;
          } else {
            expect(state.split!.current, where).toBe(open.played);
          }
        }
      }
      // rigiocare da capo dà lo stesso stato
      expect(replay(events).state).toEqual(state);
    }
    expect(splits).toBeGreaterThan(400);
    expect(splitHandsPlayed).toBeGreaterThan(1000);
  }, 60_000);
});
