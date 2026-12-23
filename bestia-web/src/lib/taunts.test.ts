import { describe, expect, it } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { tauntAt } from "./taunts";

const start: GameEvent[] = [
  { type: "game_started", baseBetCents: 30 },
  ...["Anna", "Bruno", "Carla", "Dario", "Elena"].map((name, i) => ({ type: "player_added" as const, playerId: `p${i}`, name })),
];
const win = (id: string): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [id], tricks: 3 }], losers: [] });
const bestia = (winner: string, ...losers: string[]): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [winner], tricks: 3 }], losers: losers.map((l) => [l]) });
const last = (events: GameEvent[]) => {
  const { state, history } = replay(events);
  return tauntAt(history, history.length - 1, state);
};

describe("prese in giro dopo la bestia", () => {
  it("niente frase se nessuno va in bestia", () => {
    expect(last([...start, win("p0")])).toBeNull();
    expect(last([...start, { type: "hand_passed" }])).toBeNull();
  });

  it("prima mano della serata", () => {
    expect(last([...start, bestia("p0", "p1")])).toMatch(/Bruno/);
    expect(last([...start, bestia("p0", "p1")])).toMatch(/Prima mano|ghiaccio/);
  });

  it("bestie di fila battono tutto il resto (tranne le carte date male)", () => {
    expect(last([...start, win("p0"), bestia("p0", "p1"), bestia("p2", "p1")])).toMatch(/Due di fila per Bruno|Bruno fa il bis/);
    expect(last([...start, win("p0"), bestia("p0", "p1"), bestia("p2", "p1"), bestia("p3", "p1")])).toMatch(/3 bestie di fila/);
  });

  it("terza bestia della serata, non di fila", () => {
    const t = last([...start, win("p0"), bestia("p0", "p1"), win("p2"), bestia("p2", "p1"), win("p3"), bestia("p3", "p1")]);
    expect(t).toMatch(/terza|Terza/);
    expect(t).toMatch(/Bruno/);
  });

  it("aveva vinto la mano prima", () => {
    expect(last([...start, win("p0"), win("p1"), bestia("p2", "p1")])).toMatch(/mano prima/);
  });

  it("piatto pesante: quanto ha pagato e in cosa", () => {
    // il piatto cresce con tre bestie che si rimettono in gioco, poi Elena paga tutto (almeno 10 messe)
    const events = [...start, win("p0"), bestia("p0", "p1", "p2", "p3"), bestia("p1", "p0", "p2", "p3"), bestia("p1", "p4")];
    const { state, history } = replay(events);
    const before = history.at(-2)!.balances.p4 ?? 0;
    const paid = before - (history.at(-1)!.balances.p4 ?? 0);
    expect(paid).toBeGreaterThanOrEqual(300);
    expect(tauntAt(history, history.length - 1, state)).toMatch(/Elena ha appena pagato|con quei soldi/);
  });

  it("carte date male", () => {
    expect(last([...start, win("p0"), { type: "misdeal" }])).toMatch(/carte|Contare/);
  });

  it("bestia di gruppo", () => {
    expect(last([...start, win("p0"), win("p1"), bestia("p0", "p2", "p3", "p4")])).toMatch(/Bestia di gruppo: 3/);
  });

  it("stessa mano, stessa frase", () => {
    const events = [...start, win("p0"), win("p2"), bestia("p0", "p3")];
    expect(last(events)).toBe(last(events));
  });
});
