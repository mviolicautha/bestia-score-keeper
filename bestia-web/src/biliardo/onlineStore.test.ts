// @vitest-environment jsdom
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, expect, it, vi } from "vitest";
import { forgetKept } from "@/lib/kept";
import type { BiliardoEvent } from "./engine";
import { OnlineStore } from "./onlineStore";
import { rack } from "./table";

const start = (a: string, b: string): BiliardoEvent => ({ type: "started", players: [{ id: "p0", name: a }, { id: "p1", name: b }], teams: [["p0"], ["p1"]], target: 1, aid: true, rack: rack(() => 0.4) });
const row = (id: string, event_count: number, ended = false) => ({ id, code: id, title: "Biliardo del 2/1/2027", master_id: "io", group_id: "c", event_count, ended, updated_at: "2027-01-02T20:00:00Z" });

/** Un database finto: dice quali partite si sono riscaricate. */
function database(games: ReturnType<typeof row>[], events: Record<string, BiliardoEvent[]>) {
  const asked: string[][] = [], state = { broken: false };
  const from = (table: string) => {
    let ids: string[] = [];
    const q = {
      select: () => q, order: () => q, eq: () => q, limit: () => q,
      in: (_: string, list: string[]) => ((ids = list), q),
      range: () => {
        asked.push(ids);
        return Promise.resolve(state.broken ? { data: null, error: { message: "rete" } } : { data: ids.flatMap((id) => events[id].map((event) => ({ game_id: id, event }))), error: null });
      },
      then: (ok: (r: object) => unknown) => ok({ data: table === "biliardo_games" ? games : [], error: null }),
    };
    return q;
  };
  return { asked, state, store: new OnlineStore({ from: vi.fn(from) } as unknown as SupabaseClient, async () => "io") };
}

beforeEach(() => forgetKept());

it("l'elenco dice chi gioca e com'è andata, e riscarica solo le partite andate avanti", async () => {
  const games = [row("A", 2, true), row("B", 1)];
  const events = { A: [start("Ale", "Bruno"), { type: "resigned", playerId: "p0" } as BiliardoEvent], B: [start("Carla", "Dino")] };
  const { store, asked } = database(games, events);
  const list = await store.list();
  expect(list.map((g) => [g.match?.teams, g.match?.winner])).toEqual([[["Ale", "Bruno"], 1], [["Carla", "Dino"], null]]);
  expect(asked).toEqual([["A", "B"]]);
  expect((await store.groupGames("c"))[0].match?.teams).toEqual(["Ale", "Bruno"]);
  expect(asked).toHaveLength(1);
  games[1] = row("B", 2, true);
  events.B.push({ type: "resigned", playerId: "p1" });
  expect((await store.list())[1].match?.winner).toBe(0);
  expect(asked.slice(1)).toEqual([["B"]]);
});

it("se gli incontri non si leggono l'elenco c'è lo stesso", async () => {
  const { store, state } = database([row("A", 1)], { A: [start("Ale", "Bruno")] });
  state.broken = true;
  expect(await store.list()).toMatchObject([{ id: "A", title: "Biliardo del 2/1/2027" }]);
  state.broken = false;
  expect((await store.list())[0].match?.teams).toEqual(["Ale", "Bruno"]);
});
