// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { isEmpty, normalize } from "@/lib/avatar/catalog";
import { Controls } from "./comandi";
import { World } from "./mondo";
import { DEFAULT, lineup, loadChoice, loadTally, NOTHING, REGULARS, resultOf, saveChoice, saveResult, setupOf } from "./partita";

beforeEach(() => window.localStorage.clear());
const people = (...names: string[]) => names.map((name) => ({ name }));
const teams = (list: { team: number }[]) => [0, 1].map((t) => list.filter((p) => p.team === t).length);

describe("chi scende in campo", () => {
  it("i posti vuoti li riempiono quelli del bar, con le squadre pari", () => {
    const list = lineup({ people: people("Anna", "Bruno", "Gino"), size: 6, mode: "squadre" });
    expect(list).toHaveLength(6);
    expect(teams(list)).toEqual([3, 3]);
    expect(list[0]).toMatchObject({ name: "Anna", team: 0, filler: false });
    // Gino c'è già: non ne arriva un altro.
    expect(list.filter((p) => p.name === "Gino")).toHaveLength(1);
  });
  it("le squadre scelte a mano restano, e se non bastano i posti si aggiungono avversari", () => {
    const list = lineup({ people: people("Anna", "Bruno", "Carla").map((p) => ({ ...p, team: 0 as const })), size: 6, mode: "squadre" });
    expect(list.slice(0, 3).map((p) => p.team)).toEqual([0, 0, 0]);
    expect(teams(list)).toEqual([3, 3]);
    expect(teams(lineup({ people: people("A", "B", "C", "D", "E", "F", "G", "H"), size: 8, mode: "squadre" }))).toEqual([4, 4]);
  });
  it("i vestiti di quelli del bar esistono", () => {
    for (const r of REGULARS) expect(isEmpty(normalize(r.character)), r.name).toBe(false);
  });
});

describe("salvataggi", () => {
  it("si ritrova l'ultima scelta; roba rotta si ignora", () => {
    expect(loadChoice()).toEqual(DEFAULT);
    const mine = { ...DEFAULT, map: "chinon" as const, mode: "tutti" as const, goal: 25, size: 4, people: [{ name: "Anna", character: null }] };
    saveChoice(mine);
    expect(loadChoice()).toEqual(mine);
    window.localStorage.setItem("sparatutto:partita", JSON.stringify({ map: "venezia", mode: "boh", goal: 7, size: 99, people: [{ name: 3 }, null, { name: "Bruno", team: 5 }] }));
    expect(loadChoice()).toEqual({ ...DEFAULT, people: [{ name: "Bruno", character: null }] });
    window.localStorage.setItem("sparatutto:partita", "{rotto");
    expect(loadChoice()).toEqual(DEFAULT);
  });
  it("i conti si sommano, e il pari non è una vittoria", () => {
    const w = new World(setupOf({ ...DEFAULT, people: people("Anna"), size: 4 }));
    expect(loadTally()).toEqual(NOTHING);
    expect(resultOf(w)).toBe("pari");
    saveResult(w);
    Object.assign(w.me, { kills: 9, deaths: 2, heads: 3, best: 4 });
    expect(resultOf(w)).toBe("vinta");
    saveResult(w);
    expect(loadTally()).toEqual({ matches: 2, wins: 1, kills: 9, deaths: 2, heads: 3, most: 9, streak: 4 });
    w.fighters[1].kills = 20;
    expect(resultOf(w)).toBe("persa");
  });
});

describe("comandi", () => {
  const make = () => new Controls(new World(setupOf({ ...DEFAULT, people: people("Anna") })));
  it("i tasti si sommano alla levetta; capriola e ricarica valgono una volta", () => {
    const c = make();
    expect(c.key("KeyW", true)).toBe(true);
    c.key("KeyD", true);
    c.key("Space", true);
    expect(c.key("KeyM", true)).toBe(false);
    expect(c.intent()).toMatchObject({ right: 1, ahead: 1, roll: true });
    c.key("KeyD", false);
    expect(c.intent()).toMatchObject({ right: 0, ahead: 1, roll: false });
    c.trigger(true);
    c.release();
    expect(c.intent()).toMatchObject({ right: 0, ahead: 0, fire: false });
  });
  it("il mouse a destra gira a destra, in su alza la mira, e non oltre", () => {
    const c = make(), from = c.intent().yaw;
    c.look(100, 0, false);
    expect(c.intent().yaw).toBeLessThan(from);
    c.look(0, -9999, false);
    expect(c.intent().pitch).toBeLessThan(1);
    expect(c.intent().pitch).toBeGreaterThan(0.5);
  });
});
