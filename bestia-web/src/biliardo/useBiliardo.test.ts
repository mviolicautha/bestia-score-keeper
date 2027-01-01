// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BiliardoEvent, StartedEvent } from "./engine";
import { strike } from "./physics";
import { rack } from "./table";
import type { BiliardoStore, Snapshot } from "./store";
import { useBiliardo } from "./useBiliardo";

const store = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("./store", async (real) => ({ ...(await real<typeof import("./store")>()), getStore: async () => store.current }));

const started: StartedEvent = { type: "started", target: 1, aid: true, rack: rack(() => 0.4), players: [{ id: "a", name: "Anna" }, { id: "b", name: "Bea" }], teams: [["a"], ["b"]] };
const hit = { dir: [1, 0] as [number, number], speed: 4, spin: [0, 0] as [number, number] };
const shot: BiliardoEvent = { type: "shot", playerId: "a", ...hit, result: strike(started.rack, hit).outcome };
const never = () => new Promise<never>(() => {});

/** Il database finto: `net` decide come risponde la rete. */
function fake() {
  const db: BiliardoEvent[] = [started], net = { load: null as null | (() => Promise<Snapshot>), play: null as null | (() => Promise<never>) };
  const snap = (): Snapshot => ({ game: { id: "g", code: "ABCDE", title: "Prova", mine: true, ended: false } as Snapshot["game"], events: [...db], seats: ["a"], mySeat: "a", faces: {} });
  let ring = () => {};
  const s = {
    online: true, open: async () => "g", subscribe: (_: unknown, fn: () => void) => { ring = fn; return () => {}; },
    load: () => (net.load ? net.load() : Promise.resolve(snap())),
    play: (_: string, e: BiliardoEvent) => (net.play ? net.play() : Promise.resolve(void db.push(e))),
  } as unknown as BiliardoStore;
  return { s, db, net, ring: () => ring() };
}

beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => void vi.useRealTimers());

it("se la rete sparisce a metà del salvataggio non si resta bloccati: si dice, e si può ritirare", async () => {
  const f = fake();
  store.current = f.s;
  const { result } = renderHook(() => useBiliardo("ABCDE"));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  f.net.play = f.net.load = never;
  let said: string | null | undefined;
  act(() => void result.current.play(shot).then((m) => { said = m; }));
  await act(() => vi.advanceTimersByTimeAsync(30_000));
  expect(said).toMatch(/connessione/i);
  expect(result.current.events).toHaveLength(1);
  f.net.play = f.net.load = null;
  await act(async () => { said = await result.current.play(shot); });
  expect(said).toBeNull();
  expect(result.current.events).toHaveLength(2);
});

it("una lettura che non torna non nasconde le altre", async () => {
  const f = fake();
  store.current = f.s;
  const { result } = renderHook(() => useBiliardo("ABCDE"));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  let answer = () => {};
  f.db.push(shot);
  const slow = (await f.s.load("g"))!;
  f.net.load = () => new Promise((ok) => { answer = () => ok(slow); });
  act(() => f.ring());
  await act(() => vi.advanceTimersByTimeAsync(10));
  const first = answer;
  f.net.load = never;
  act(() => f.ring());
  await act(() => vi.advanceTimersByTimeAsync(10));
  await act(async () => first());
  await waitFor(() => expect(result.current.events).toHaveLength(2));
});

it("se le letture si fermano mentre si aspetta l'altro lo si dice, e quando tornano l'avviso sparisce", async () => {
  const f = fake();
  store.current = f.s;
  const { result } = renderHook(() => useBiliardo("ABCDE"));
  await waitFor(() => expect(result.current.status).toBe("ready"));
  f.net.load = never;
  await act(() => vi.advanceTimersByTimeAsync(12_000));
  expect(result.current.deaf).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(result.current.deaf).toBe(true);
  f.net.load = null;
  f.db.push(shot);
  act(() => f.ring());
  await waitFor(() => expect(result.current.events).toHaveLength(2));
  expect(result.current.deaf).toBe(false);
});
