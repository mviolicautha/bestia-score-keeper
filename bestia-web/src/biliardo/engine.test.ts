import { describe, expect, it } from "vitest";
import { LEVELS, computerShot, type Level } from "./computer";
import { placed, replay, shotProblem, targetsOf, type BiliardoEvent, type BiliardoState, type ShotEvent, type StartedEvent } from "./engine";
import { strike, type Outcome } from "./physics";
import { CUE_SPOT, rack, type Balls } from "./table";

const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const start = (o: Partial<StartedEvent> = {}): StartedEvent => ({
  type: "started", players: [{ id: "a", name: "Anna" }, { id: "b", name: "Bruno" }], teams: [["a"], ["b"]], target: 1, aid: true, rack: rack(dice(3)), ...o,
});
/** Un tiro di cui si decide l'esito: quali bilie cadono e cosa si tocca per primo. */
const shot = (s: BiliardoState, potted: number[], o: Partial<Outcome> = {}): ShotEvent => ({
  type: "shot", playerId: s.turn.playerId, dir: [1, 0], speed: 2, spin: [0, 0],
  result: { balls: Object.fromEntries(Object.entries(s.balls).filter(([n]) => !potted.includes(Number(n)))) as Balls, potted: potted.map((n) => [n, 0] as const), first: targetsOf(s, s.turn.side)[0], rail: true, ...o },
});
/** Gioca una serie di tiri decisi. */
function play(first: StartedEvent, steps: ((s: BiliardoState) => BiliardoEvent)[]) {
  const events: BiliardoEvent[] = [first];
  for (const step of steps) events.push(step(replay(events)));
  return { s: replay(events), events };
}
const quiet = (s: BiliardoState) => shot(s, []);
const pot = (...n: number[]) => (s: BiliardoState) => shot(s, n);

describe("regole della palla 8", () => {
  it("si comincia spaccando, con la bianca dietro la linea", () => {
    const s = replay([start()]);
    expect(s).toMatchObject({ phase: "gioco", breaking: true, hand: "testa", turn: { side: 0, playerId: "a" }, groups: null });
    expect(shotProblem(s, { ...shot(s, []), place: [0.2, 0] })).toBe("La bianca lì non ci sta");
    expect(shotProblem(s, { ...shot(s, []), place: [-0.9, 0.2] })).toBeNull();
  });

  it("sulla spaccata chi imbuca tira ancora ma le bilie non si dividono", () => {
    const { s } = play(start(), [pot(3)]);
    expect(s).toMatchObject({ groups: null, turn: { playerId: "a" }, hand: null, breaking: false });
    expect(s.tally.a).toMatchObject({ potted: 1, best: 1 });
  });

  it("la prima imbucata buona divide le bilie", () => {
    const { s } = play(start(), [quiet, pot(12)]);
    expect(s.groups).toEqual(["piene", "mezze"]);
    expect(s.last).toMatchObject({ assigned: "mezze", again: true });
    expect(s.turn.playerId).toBe("b");
  });

  it("imbucare solo quelle dell'altro passa il turno senza fallo", () => {
    const { s } = play(start(), [quiet, pot(12), pot(3)]);
    expect(s.last).toMatchObject({ foul: null, again: false });
    expect(s).toMatchObject({ hand: null, turn: { playerId: "a" } });
  });

  it("i falli danno la bilia in mano all'altro", () => {
    const foul = (o: Partial<Outcome>, potted: number[] = []) => play(start(), [quiet, pot(12), (s) => shot(s, potted, o)]).s;
    expect(foul({ first: null })).toMatchObject({ last: { foul: "niente" }, hand: "ovunque", turn: { playerId: "a" } });
    expect(foul({ first: 3 })).toMatchObject({ last: { foul: "sbagliata" }, hand: "ovunque" });
    expect(foul({ rail: false })).toMatchObject({ last: { foul: "sponda" } });
    const scratch = foul({}, [0, 13]);
    expect(scratch).toMatchObject({ last: { foul: "bianca", again: false }, hand: "ovunque" });
    expect(scratch.balls[0]).toBeDefined();
    expect(scratch.balls[13]).toBeUndefined();
    expect(scratch.tally.b.fouls).toBe(1);
  });

  it("bianca in buca spaccando: l'altro la mette dietro la linea", () => {
    expect(play(start(), [pot(0)]).s).toMatchObject({ hand: "testa", turn: { playerId: "b" } });
  });

  it("la nera caduta spaccando torna al suo posto", () => {
    const { s } = play(start(), [pot(8)]);
    expect(s.balls[8]).toBeDefined();
    expect(s).toMatchObject({ phase: "gioco", turn: { playerId: "a" } });
  });

  it("la nera chiude la partita: vinta se è l'ultima, persa se no", () => {
    const solids = [1, 2, 3, 4, 5, 6, 7];
    expect(play(start(), [pot(...solids.slice(0, 1)), pot(2), ...[3, 4, 5, 6, 7].map((n) => pot(n)), pot(8)]).s).toMatchObject({ phase: "fine", winner: 0, last: { black: "vinta" } });
    expect(play(start(), [quiet, pot(2), pot(8)]).s).toMatchObject({ phase: "fine", winner: 0, last: { black: "persa", side: 1 } });
    const clear = [pot(1), ...[2, 3, 4, 5, 6, 7].map((n) => pot(n))];
    expect(play(start(), [...clear, pot(8, 0)]).s).toMatchObject({ winner: 1, last: { black: "persa" } });
    // L'ultima piena e la nera insieme: persa.
    expect(play(start(), [...clear.slice(0, 6), pot(7, 8)]).s).toMatchObject({ winner: 1 });
  });

  it("al meglio di più partite si spacca una volta per uno", () => {
    const quick = [quiet, pot(2), pot(8)];
    const racked = (s: BiliardoState): BiliardoEvent => ({ type: "racked", playerId: "b", rack: { ...rack(dice(9)), 0: CUE_SPOT }, ...(s && {}) });
    const one = play(start({ target: 2 }), quick);
    expect(one.s).toMatchObject({ phase: "triangolo", score: [1, 0] });
    const two = play(start({ target: 2 }), [...quick, racked]);
    expect(two.s).toMatchObject({ phase: "gioco", frame: 2, breaking: true, groups: null, turn: { playerId: "b" } });
    expect(Object.keys(two.s.balls)).toHaveLength(16);
  });

  it("a squadre tirano a turno, anche dopo una serie", () => {
    const four = start({ players: ["a", "b", "c", "d"].map((id) => ({ id, name: id })), teams: [["a", "c"], ["b", "d"]] });
    const order = [quiet, quiet, pot(3), quiet, quiet, quiet].map((_, i, all) => play(four, all.slice(0, i)).s.turn.playerId);
    expect(order).toEqual(["a", "b", "c", "c", "d", "a"]);
  });

  it("chi si ritira perde, e gli eventi fuori turno non contano", () => {
    expect(play(start(), [() => ({ type: "resigned", playerId: "a" })]).s).toMatchObject({ phase: "fine", winner: 1, resigned: "a" });
    const s = replay([start()]);
    expect(replay([start(), { ...shot(s, [3]), playerId: "b" }])).toEqual(s);
    expect(replay([start(), { ...shot(s, [3]), result: { ...shot(s, [3]).result, potted: [] } }])).toEqual(s);
    expect(() => replay([])).toThrow();
    expect(() => replay([start({ teams: [["a"], ["a"]] })])).toThrow();
  });
});

describe("il computer", () => {
  /** Una partita intera, computer contro computer. */
  function match(levels: [Level, Level], seed: number) {
    const random = dice(seed), events: BiliardoEvent[] = [start({ rack: rack(random) })];
    let s = replay(events);
    for (let i = 0; i < 150 && s.phase === "gioco"; i++) {
      const { place, ...how } = computerShot(s, levels[s.turn.side], random);
      const e: ShotEvent = { type: "shot", playerId: s.turn.playerId, ...how, ...(place && { place }), result: strike(placed(s.balls, place), how).outcome };
      expect(shotProblem(s, e)).toBeNull();
      events.push(e);
      s = replay(events);
    }
    return s;
  }

  it("finisce le partite, e il campione batte il principiante", () => {
    let won = 0;
    for (let i = 1; i <= 6; i++) {
      const champion = (i % 2) as 0 | 1, s = match(champion === 0 ? ["campione", "principiante"] : ["principiante", "campione"], i * 1237);
      expect(s.phase).toBe("fine");
      if (s.winner === champion) won++;
    }
    expect(won).toBeGreaterThanOrEqual(5);
  }, 60_000);

  it("ogni livello ha un nome", () => expect(Object.values(LEVELS).every((l) => l.label)).toBe(true));
});
