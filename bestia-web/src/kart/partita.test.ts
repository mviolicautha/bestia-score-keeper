// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { Controls } from "./comandi";
import { World } from "./mondo";
import { DEFAULT, lineup, loadChoice, loadTally, saveChoice, saveResult, setupOf } from "./partita";

beforeEach(() => window.localStorage.clear());
const people = [{ name: "Anna" }, { name: "Gino" }];

it("i posti vuoti li riempiono quelli del bar, senza doppioni; a tempo si corre da soli", () => {
  const all = lineup({ people, size: 6 });
  expect(all.map((p) => p.name)).toHaveLength(6);
  expect(all.filter((p) => p.name === "Gino")).toHaveLength(1);
  expect(all.slice(0, 2).map((p) => p.filler)).toEqual([false, false]);
  expect(lineup({ people, size: 1 }).map((p) => p.name)).toEqual(["Anna"]);
});

it("la scelta si ritrova, e quella rovinata torna com'era all'inizio", () => {
  saveChoice({ ...DEFAULT, people, laps: 5, engine: "150" });
  expect(loadChoice()).toMatchObject({ laps: 5, engine: "150", people: [{ name: "Anna" }, { name: "Gino" }] });
  window.localStorage.setItem("kart:partita", '{"laps":99,"engine":"razzo","size":4}');
  expect(loadChoice()).toMatchObject({ laps: DEFAULT.laps, engine: DEFAULT.engine, size: 4, people: [] });
});

it("vittorie e record: il tempo peggiore non cancella il migliore", () => {
  const w = new World(setupOf({ ...DEFAULT, people, size: 4, laps: 2 }));
  Object.assign(w.me, { laps: [50, 48], done: 98, place: 1 });
  expect(saveResult(w)).toEqual({ lap: true, total: true });
  Object.assign(w.me, { laps: [52, 47], done: 99, place: 4 });
  expect(saveResult(w)).toEqual({ lap: true, total: false });
  expect(loadTally()).toEqual({ races: 2, wins: 1, podiums: 1, laps: { "100": 47 }, total: { "100-2": 98 } });
});

it("con le dita il gas è sempre giù, e durante il conto alla rovescia lo dà il tasto grande", () => {
  const w = new World(setupOf({ ...DEFAULT, people })), c = new Controls(w);
  c.setAuto(true);
  expect(c.intent().gas).toBe(false);
  c.press("drift", true);
  expect(c.intent().gas).toBe(true);
  c.press("drift", false);
  w.phase = "gara";
  expect(c.intent().gas).toBe(true);
  c.press("brake", true);
  expect(c.intent()).toMatchObject({ gas: false, brake: true });
  c.release();
  c.use();
  expect([c.intent().use, c.intent().use]).toEqual([true, false]);
});

it("ogni pista ha i suoi giri e i suoi record", () => {
  saveChoice({ ...DEFAULT, track: "parterre", laps: 5 });
  expect(loadChoice()).toMatchObject({ track: "parterre", laps: 2 });
  window.localStorage.setItem("kart:partita", '{"laps":5}');
  expect(loadChoice()).toMatchObject({ track: "camucia", laps: 5 });
  for (const [track, time] of [["camucia", 50], ["parterre", 110]] as const) {
    const w = new World(setupOf({ ...DEFAULT, track, laps: 2, size: 1 }));
    Object.assign(w.me, { laps: [time, time], done: time * 2, place: 1 });
    expect(saveResult(w)).toEqual({ lap: true, total: true });
  }
  expect(loadTally()).toMatchObject({ laps: { "100": 50, "parterre:100": 110 }, total: { "100-2": 100, "parterre:100-2": 220 } });
});
