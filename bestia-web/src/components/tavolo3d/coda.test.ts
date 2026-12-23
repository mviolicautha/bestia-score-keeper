import { describe, expect, it } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { Queue, sameEvent } from "./coda";

const join = (id: string): GameEvent => ({ type: "player_added", playerId: id, name: id });
const start: GameEvent[] = [
  { type: "game_started", baseBetCents: 30 },
  ...["a", "b", "c", "d", "e"].map(join),
];
const pass: GameEvent = { type: "hand_passed" }, bet: GameEvent = { type: "bet_changed", baseBetCents: 60 };
/** Chi vince prende tutto: resta solo la messa, e allora il tavolo può cambiare. */
const win: GameEvent = { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [] };
/** Come i dati che arrivano dall'app: ogni volta oggetti nuovi. */
const game = (...events: GameEvent[]) => replay(structuredClone([...start, ...events]));
const open = (...events: GameEvent[]) => {
  const queue = new Queue(game(...events).history);
  return { queue, sync: (now: number, ...next: GameEvent[]) => { const { history, state } = game(...next); return queue.sync(history, state, now); } };
};

describe("coda delle mani da mostrare", () => {
  it("non mostra il passato e aspetta un attimo prima di partire", () => {
    const { queue, sync } = open(pass);
    expect(queue.next(9999, false)).toBeNull();
    expect(sync(1000, pass, pass)).toBe(true);
    expect(queue.next(1100, false)).toBeNull();
    expect(queue.next(1300, false)).toMatchObject({ entry: { event: pass } });
    expect(queue.next(1400, false)).toBeNull();
  });

  it("ferma finché il tavolo è coperto", () => {
    const { queue, sync } = open();
    sync(0, pass);
    expect(queue.next(5000, true)).toBeNull();
    expect(queue.next(5001, false)).toMatchObject({ entry: { event: pass } });
  });

  it("ogni passo porta la partita com'era subito dopo", () => {
    const { queue, sync } = open();
    sync(0, win, join("f"), pass);
    const steps = [1, 2, 3].map(() => queue.next(1000, false));
    [game(win), game(win, join("f")), game(win, join("f"), pass)].forEach(({ state }, i) => expect(steps[i]).toMatchObject({ state }));
  });

  it("più di due mani arretrate: salta; gli altri eventi non contano", () => {
    const a = open(), b = open();
    a.sync(0, pass, pass, pass);
    expect(a.queue.next(1000, false)).toBe("salta");
    expect(a.queue.length).toBe(0);
    b.sync(0, bet, win, join("f"), win, join("g"));
    expect(b.queue.next(1000, false)).toMatchObject({ entry: { event: bet } });
  });

  it("annulla e cronologia diversa svuotano la coda", () => {
    const { queue, sync } = open(pass);
    sync(0, pass, pass);
    expect(sync(10, pass)).toBe(false);
    expect(queue.length).toBe(0);
    expect(sync(20, bet)).toBe(false);
    expect(sync(30, bet, pass)).toBe(true);
    expect(queue.length).toBe(1);
  });

  it("lo stesso evento con le chiavi in un altro ordine resta lo stesso", () => {
    expect(sameEvent({ type: "x", w: [{ a: 1, b: 2 }] }, { w: [{ b: 2, a: 1 }], type: "x" })).toBe(true);
    expect(sameEvent({ type: "x", w: [1] }, { type: "x", w: [1, 2] })).toBe(false);
  });
});
