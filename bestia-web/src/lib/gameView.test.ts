import { describe, expect, it } from "vitest";
import { formatCents, replay, type GameEvent } from "@/engine";
import { analyzeNight, nicknamesOf } from "./stats";
import { debtsOf, leaderOf, nameOf, nicknamesFor, rankingOf } from "./gameView";

// Anna, Bruno, Carla, Dario, Elena; messa 0,30. Anna fa le carte.
const events: GameEvent[] = [
  { type: "game_started", baseBetCents: 30 },
  ...["Anna", "Bruno", "Carla", "Dario", "Elena"].map((name) => ({ type: "player_added" as const, playerId: name[0].toLowerCase(), name })),
  // Carla vince 0,30, Dario paga 0,30, Bruno versa la messa: a -30, b -30, c +30, d -30, e 0
  { type: "hand_played", winners: [{ playerIds: ["c"], tricks: 3 }], losers: [["d"]] },
];

// Elena prende il piatto senza bestie: il piatto torna alla sola messa e la partita si chiude.
const ended: GameEvent[] = [...events, { type: "hand_played", winners: [{ playerIds: ["e"], tricks: 3 }], losers: [] }, { type: "game_ended" }];

describe("vista della partita", () => {
  it("classifica per saldo; a parità resta l'ordine dei posti", () => {
    const { state } = replay(events);
    expect(rankingOf(state).map((p) => p.id)).toEqual(["c", "e", "a", "b", "d"]);
    expect(leaderOf(state)?.id).toBe("c");
    expect(leaderOf(null)).toBeUndefined();
  });

  it("nomi dei giocatori, ? per chi non c'è", () => {
    const name = nameOf(replay(events).state);
    expect(name("c")).toBe("Carla");
    expect(name("zz")).toBe("?");
  });

  it("chi paga chi: i conti si chiudono", () => {
    const { state } = replay(ended);
    const debts = debtsOf(state);
    const net: Record<string, number> = {};
    for (const t of debts) {
      net[t.from] = (net[t.from] ?? 0) - t.amountCents;
      net[t.to] = (net[t.to] ?? 0) + t.amountCents;
    }
    for (const p of state.players) expect(net[p.id] ?? 0).toBe(p.balanceCents);
  });

  it("soprannomi: come nicknamesOf, con il formato scelto", () => {
    const { state, history } = replay(ended);
    const fmt = (c: number) => `${c}c`;
    expect(nicknamesFor(state, history, fmt)).toEqual(nicknamesOf(analyzeNight(state, history), fmt));
    expect(nicknamesFor(state, history)).toEqual(nicknamesOf(analyzeNight(state, history), (c, signed) => formatCents(c, { signed })));
  });
});
