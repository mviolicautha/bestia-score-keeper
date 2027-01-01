import { describe, expect, it } from "vitest";
import { computerShot } from "./computer";
import { placed, replay, type BiliardoEvent, type StartedEvent } from "./engine";
import { strike } from "./physics";
import { careerOf, groupStatsOf } from "./stats";
import type { FinishedGame } from "./store";
import { rack } from "./table";

const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const PEOPLE = { a: "Anna", b: "Bruno", c: "Carla", d: "Dino" } as const;
type Id = keyof typeof PEOPLE;
/** Una partita in cui `loser` si arrende dopo `shots` tiri del computer per tutti. */
function game(n: number, teams: [Id[], Id[]], loser: Id, more: Partial<FinishedGame> = {}, shots = 0): FinishedGame {
  const random = dice(n + 7), first: StartedEvent = { type: "started", players: teams.flat().map((id) => ({ id, name: PEOPLE[id] })), teams, target: 1, aid: true, rack: rack(random) };
  const events: BiliardoEvent[] = [first];
  for (let i = 0; i < shots; i++) {
    const s = replay(events), { place, ...hit } = computerShot(s, "principiante", random);
    events.push({ type: "shot", playerId: s.turn.playerId, ...hit, ...(place && { place }), result: strike(placed(s.balls, place), hit).outcome });
  }
  events.push({ type: "resigned", playerId: loser });
  return { game: { id: `g${n}`, code: "AAAAA", title: `Partita ${n}`, updatedAt: `2026-12-${10 + n}T20:00:00Z`, ended: true, mine: false, groupId: null }, events, profiles: {}, members: {}, mySeat: null, ...more };
}

describe("statistiche del biliardo", () => {
  it("vittorie, serie e testa a testa, dalla mia parte", () => {
    const mine = { mySeat: "a", profiles: { a: "io", b: "pb" } };
    const c = careerOf([game(3, [["b"], ["a"]], "b", mine), game(1, [["a"], ["b"]], "a", mine), game(2, [["a"], ["b"]], "b", mine), game(4, [["a"], ["b"]], "b", mine, 3)], "Anna");
    expect(c).toMatchObject({ matches: 4, won: 3, streak: 3, longestStreak: 3 });
    expect(c.shots).toBeGreaterThan(0);
    expect(c.rivals).toEqual([{ key: "p:pb", name: "Bruno", won: 3, lost: 1 }]);
  });

  it("in quattro il compagno non è un avversario", () => {
    const c = careerOf([game(1, [["a", "c"], ["b", "d"]], "d")], "anna ");
    expect(c.mates).toEqual([{ key: "n:carla", name: "Carla", won: 1, lost: 0 }]);
    expect(c.rivals.map((r) => r.name)).toEqual(["Bruno", "Dino"]);
  });

  it("le partite in cui non c'ero, non finite o rovinate non contano", () => {
    const open = game(1, [["a"], ["b"]], "a");
    open.events.pop();
    const broken = { ...game(2, [["a"], ["b"]], "a"), events: [{ type: "resigned", playerId: "a" }] as BiliardoEvent[] };
    expect(careerOf([open, broken, game(3, [["c"], ["b"]], "b")], "Anna").matches).toBe(0);
  });

  it("nella compagnia ognuno è il suo membro, anche se ha cambiato nome", () => {
    const s = groupStatsOf([game(1, [["a"], ["b"]], "b", { members: { a: "m1" } }), game(2, [["a"], ["b"]], "b", { members: { a: "m1" } }), game(3, [["a"], ["d"]], "a")], [{ id: "m1", name: "Annina" }, { id: "m2", name: "Bruno" }]);
    expect(s.matches).toBe(3);
    expect(s.people.map((p) => [p.key, p.name, p.won, p.matches])).toEqual([["m:m1", "Annina", 2, 2], ["n:dino", "Dino", 1, 1], ["n:anna", "Anna", 0, 1], ["m:m2", "Bruno", 0, 2]]);
  });
});
