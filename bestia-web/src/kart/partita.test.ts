// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { Controls } from "./comandi";
import { World } from "./mondo";
import { DEFAULT, dropRace, lapKey, lineup, loadChoice, loadRace, loadTally, saveChoice, saveRace, saveResult, setupOf } from "./partita";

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
  saveChoice({ ...DEFAULT, track: "cortona", people, laps: 5, engine: "150" });
  expect(loadChoice()).toMatchObject({ track: "cortona", laps: 5, engine: "150", people: [{ name: "Anna" }, { name: "Gino" }] });
  window.localStorage.setItem("kart:partita", '{"track":"monza","laps":99,"engine":"razzo","size":4}');
  expect(loadChoice()).toMatchObject({ track: "camucia", laps: DEFAULT.laps, engine: DEFAULT.engine, size: 4, people: [] });
});

it("vittorie e record: il tempo peggiore non cancella il migliore", () => {
  const w = new World(setupOf({ ...DEFAULT, people, size: 4, laps: 2 }));
  Object.assign(w.me, { laps: [50, 48], done: 98, place: 1 });
  expect(saveResult(w)).toEqual({ lap: true, total: true });
  Object.assign(w.me, { laps: [52, 47], done: 99, place: 4 });
  expect(saveResult(w)).toEqual({ lap: true, total: false });
  expect(loadTally()).toEqual({ races: 2, wins: 1, podiums: 1, laps: { "100": 47 }, total: { "100-2": 98 } });
});

it("al Parterre, che è lungo, si fanno meno giri", () => {
  saveChoice({ ...DEFAULT, track: "parterre", laps: 5 });
  expect(loadChoice()).toMatchObject({ track: "parterre", laps: 2 });
  saveChoice({ ...DEFAULT, track: "parterre", laps: 1 });
  expect(loadChoice()).toMatchObject({ track: "parterre", laps: 1 });
});

it("ogni pista ha i suoi record, e quelli di prima restano di Camucia", () => {
  for (const [track, time] of [["camucia", 50], ["cortona", 41]] as const) {
    const w = new World(setupOf({ ...DEFAULT, track, people, size: 1, laps: 2 }));
    Object.assign(w.me, { laps: [time, time], done: time * 2, place: 1 });
    expect(saveResult(w)).toEqual({ lap: true, total: true });
  }
  const { laps, total } = loadTally();
  expect([laps[lapKey("camucia", "100")], laps[lapKey("cortona", "100")]]).toEqual([50, 41]);
  expect(laps["100"]).toBe(50);
  expect(total).toEqual({ "100-2": 100, "cortona-100-2": 82 });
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

describe("gara interrotta", () => {
  const choice = { ...DEFAULT, track: "parterre" as const, people, laps: 1, size: 4 }, go = { steer: 0.1, gas: true, brake: false, drift: false, use: false };
  const halfway = () => { const w = new World(setupOf(choice)); for (let i = 0; i < 60 * 25; i++) w.step(1 / 60, go); return w; };
  it("si riprende identica: stessi posti, stesse casse, e da lì va avanti uguale", () => {
    const w = halfway();
    saveRace(w);
    const back = loadRace(choice)!;
    expect(back.save()).toEqual(w.save());
    const same = [w, back].map((x) => World.from(JSON.parse(JSON.stringify(x.save())), () => 0.4));
    for (const x of same) for (let i = 0; i < 300; i++) x.step(1 / 60, go);
    expect(same[1].save()).toEqual(same[0].save());
  });
  it("non si riprende se è vecchia, di un'altra scelta, di un'altra versione, buttata via o appena al via", () => {
    saveRace(new World(setupOf(choice)));
    expect(loadRace(choice)).toBeNull();
    saveRace(halfway());
    expect(loadRace({ ...choice, laps: 2 })).toBeNull();
    const raw = window.localStorage.getItem("kart:in-corso")!, kept = JSON.parse(raw);
    for (const bad of [{ ...kept, at: Date.now() - 31 * 60_000 }, { ...kept, lap: 5 }, { ...kept, race: { ...kept.race, karts: kept.race.karts.map(() => ({ x: 1 })) } }, { at: Date.now() }]) { window.localStorage.setItem("kart:in-corso", JSON.stringify(bad)); expect(loadRace(choice)).toBeNull(); }
    window.localStorage.setItem("kart:in-corso", raw);
    expect(loadRace(choice)).not.toBeNull();
    dropRace();
    expect(loadRace(choice)).toBeNull();
  });
});
