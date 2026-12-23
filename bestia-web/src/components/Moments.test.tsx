// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { Moments } from "./Moments";

const START: GameEvent[] = [
  { type: "game_started", baseBetCents: 30 },
  ...["Anna", "Bruno", "Carla", "Dario", "Elena"].map((name, i) => ({ type: "player_added" as const, playerId: `p${i}`, name })),
];
const BESTIA: GameEvent = { type: "hand_played", winners: [{ playerIds: ["p0"], tricks: 3 }], losers: [["p1"]] };
const VINCE: GameEvent = { type: "hand_played", winners: [{ playerIds: ["p0"], tricks: 3 }], losers: [] };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Mostra i momenti di questi eventi; `last` è l'ultima cosa detta da onCover, `said` tutte. */
function watch(events: GameEvent[]) {
  const said: boolean[] = [];
  const view = (list: GameEvent[]) => <Moments {...replay(list)} sound={false} onCover={(on) => said.push(on)} />;
  const { rerender, unmount } = render(view(events));
  return { said, last: () => said.at(-1), show: (list: GameEvent[]) => rerender(view(list)), unmount };
}

describe("onCover: lo schermo è coperto da una scenetta", () => {
  it("vero per bestia e vincita finché durano, falso per mano passata e piatto diviso", () => {
    const { last, show } = watch(START);
    expect(last()).toBe(false);
    const events = [...START];
    for (const [event, covers] of [
      [BESTIA, true],
      [{ type: "pot_split", hands: 2 }, false],
      [VINCE, true],
      [{ type: "hand_passed" }, false],
      [{ type: "misdeal" }, true],
    ] as [GameEvent, boolean][]) {
      events.push(event);
      show(events.slice());
      expect(last(), event.type).toBe(covers);
      act(() => vi.advanceTimersByTime(6000));
      expect(last(), event.type).toBe(false);
    }
  });

  it("scenetta sostituita, annullata o smontata a metà: non resta mai coperto", () => {
    const { said, last, show, unmount } = watch(START);
    show([...START, BESTIA]);
    act(() => vi.advanceTimersByTime(3000));
    show([...START, BESTIA, VINCE]);
    expect(last()).toBe(true);
    show([...START, BESTIA]); // annulla
    expect(last()).toBe(false);
    show([...START, BESTIA, VINCE]);
    expect(last()).toBe(true);
    show([...START, BESTIA, VINCE, { type: "hand_passed" }]);
    expect(last()).toBe(false);
    show([...START, BESTIA, VINCE, { type: "hand_passed" }, BESTIA]);
    expect(last()).toBe(true);
    unmount();
    expect(last()).toBe(false);
    const n = said.length;
    act(() => vi.advanceTimersByTime(10000));
    expect(said).toHaveLength(n);
  });
});
