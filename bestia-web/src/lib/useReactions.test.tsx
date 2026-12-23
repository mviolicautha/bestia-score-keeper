// @vitest-environment jsdom
import { StrictMode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactionId } from "./reactions";
import { REACTION_COOLDOWN_MS, setReactionsForTests, supabaseReactions, useReactions } from "./useReactions";

/** Filo finto: si vede quali canali sono aperti, cosa parte, e si può far arrivare qualunque cosa. */
function fakeWire() {
  const wire = { online: true, opened: [] as string[], live: [] as { gameId: string; receive: (payload: unknown) => void }[], sent: [] as unknown[] };
  setReactionsForTests((gameId, receive) => {
    const channel = { gameId, receive };
    wire.opened.push(gameId);
    wire.live.push(channel);
    return {
      send: (payload) => {
        if (wire.online) wire.sent.push(payload);
        return wire.online;
      },
      close: () => void wire.live.splice(wire.live.indexOf(channel), 1),
    };
  });
  return wire;
}

type Props = { gameId: string | null; onReaction?: (p: string, r: ReactionId) => void };
const mount = (gameId: Props["gameId"], onReaction?: Props["onReaction"], strict = false) =>
  renderHook((props: Props) => useReactions(props.gameId, props.onReaction), {
    initialProps: { gameId, onReaction } as Props,
    wrapper: strict ? StrictMode : undefined,
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  setReactionsForTests(null);
  vi.useRealTimers();
});

describe("mandare una reazione", () => {
  it("parte con solo giocatore e reazione, poi bisogna aspettare", () => {
    const wire = fakeWire();
    const { result } = mount("g1");
    expect(result.current.send("p1", "saluta")).toBe(true);
    vi.advanceTimersByTime(REACTION_COOLDOWN_MS - 1);
    expect(result.current.send("p1", "bevi")).toBe(false);
    vi.advanceTimersByTime(1);
    expect(result.current.send("p1", "bevi")).toBe(true);
    expect(wire.sent).toEqual([
      { playerId: "p1", reaction: "saluta" },
      { playerId: "p1", reaction: "bevi" },
    ]);
  });

  it("scollegato lo dice, e appena torna il collegamento si può mandare subito", () => {
    const wire = fakeWire();
    const { result } = mount("g1");
    wire.online = false;
    expect(result.current.send("p1", "saluta")).toBe(false);
    wire.online = true;
    expect(result.current.send("p1", "saluta")).toBe(true);
  });

  it("chiudere e riaprire il canale non azzera l'attesa", () => {
    fakeWire();
    const { result, rerender } = mount("g1");
    expect(result.current.send("p1", "saluta")).toBe(true);
    rerender({ gameId: null });
    rerender({ gameId: "g1" });
    expect(result.current.send("p1", "bevi")).toBe(false);
  });

  it("senza Supabase non fa niente e non dà errore", () => {
    const { result, unmount } = mount("g1", vi.fn());
    expect(result.current.send("p1", "saluta")).toBe(false);
    unmount();
  });
});

describe("ricevere le reazioni", () => {
  it("scarta quello che non è una reazione", () => {
    const wire = fakeWire();
    const got = vi.fn();
    mount("g1", got);
    for (const bad of [undefined, null, 3, "saluta", [], {}, { playerId: "p1" }, { playerId: 1, reaction: "saluta" }, { playerId: "p1", reaction: "boh" }, { playerId: "p1", reaction: ["saluta"] }]) {
      wire.live[0].receive(bad);
    }
    expect(got).not.toHaveBeenCalled();
    wire.live[0].receive({ playerId: "p1", reaction: "saluta" });
    expect(got).toHaveBeenCalledExactlyOnceWith("p1", "saluta");
  });

  it("di ogni giocatore ne passa una ogni secondo e mezzo, senza bloccare gli altri", () => {
    const wire = fakeWire();
    const got: string[] = [];
    mount("g1", (p, r) => void got.push(`${p} ${r}`));
    const { receive } = wire.live[0];
    receive({ playerId: "p1", reaction: "saluta" });
    vi.advanceTimersByTime(1000);
    receive({ playerId: "p1", reaction: "bevi" }); // troppo presto
    receive({ playerId: "p2", reaction: "bevi" });
    vi.advanceTimersByTime(500); // quella scartata non allunga l'attesa
    receive({ playerId: "p1", reaction: "dormi" });
    expect(got).toEqual(["p1 saluta", "p2 bevi", "p1 dormi"]);
  });

  it("onReaction può cambiare a ogni render senza riaprire il canale", () => {
    const wire = fakeWire();
    const [before, after] = [vi.fn(), vi.fn()];
    const { rerender } = mount("g1", before);
    rerender({ gameId: "g1", onReaction: after });
    wire.live[0].receive({ playerId: "p1", reaction: "saluta" });
    expect(before).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledOnce();
    expect(wire.opened).toEqual(["g1"]);
  });
});

describe("canali aperti", () => {
  it("nessuno senza partita; si cambia con la partita; smontando si chiude", () => {
    const wire = fakeWire();
    const { rerender, unmount } = mount(null);
    expect(wire.opened).toEqual([]);
    rerender({ gameId: "g1" });
    rerender({ gameId: "g2" });
    expect(wire.live.map((c) => c.gameId)).toEqual(["g2"]);
    unmount();
    expect(wire.live).toEqual([]);
  });

  it("con StrictMode (che monta due volte) ne resta uno solo e la reazione arriva una volta", () => {
    const wire = fakeWire();
    const got = vi.fn();
    const { unmount } = mount("g1", got, true);
    expect(wire.opened).toEqual(["g1", "g1"]);
    expect(wire.live).toHaveLength(1);
    wire.live[0].receive({ playerId: "p1", reaction: "saluta" });
    expect(got).toHaveBeenCalledOnce();
    unmount();
    expect(wire.live).toEqual([]);
  });
});

describe("canale di Supabase", () => {
  /** Finto client: registra in che ordine viene usato e lascia comandare lo stato del canale. */
  function fakeClient() {
    const log: string[] = [];
    const channels: ReturnType<typeof fakeChannel>[] = [];
    const fakeChannel = () => {
      const ch = {
        state: "joining",
        receive: null as unknown as (m: unknown) => void,
        status: null as unknown as (s: string) => void,
        send: vi.fn(async () => "ok"),
        on: (type: string, filter: { event: string }, cb: (m: unknown) => void) => {
          log.push(`on ${type} ${filter.event}`);
          ch.receive = cb;
          return ch;
        },
        subscribe: (cb: (s: string) => void) => {
          ch.status = cb;
          return ch;
        },
      };
      return ch;
    };
    const sb = {
      auth: { getSession: async () => ({ data: { session: { access_token: "gettone" } } }) },
      realtime: { setAuth: async (token: string) => void log.push(`setAuth ${token}`), isConnected: () => true },
      channel: (topic: string) => {
        log.push(`channel ${topic}`);
        const ch = fakeChannel();
        channels.push(ch);
        return ch;
      },
      // come quello vero: avvisa CLOSED mentre si toglie
      removeChannel: (ch: (typeof channels)[number]) => {
        log.push("removeChannel");
        ch.status("CLOSED");
      },
    };
    return { sb: sb as unknown as SupabaseClient, log, channels };
  }
  const settle = () => vi.advanceTimersByTimeAsync(0);

  it("prima l'accesso, poi il canale della partita; manda solo quando è dentro", async () => {
    const f = fakeClient();
    const got = vi.fn();
    const user = vi.fn(async () => {
      f.log.push("user");
      return "u";
    });
    const wire = supabaseReactions(f.sb, user)("g1", got);
    expect(wire.send({ playerId: "p1", reaction: "saluta" })).toBe(false);
    await settle();
    expect(f.log).toEqual(["user", "setAuth gettone", "channel reazioni:g1", "on broadcast reazione"]);
    const [ch] = f.channels;
    expect(wire.send({ playerId: "p1", reaction: "saluta" })).toBe(false);
    expect(ch.send).not.toHaveBeenCalled(); // niente ripiego sulla chiamata REST
    ch.state = "joined";
    expect(wire.send({ playerId: "p1", reaction: "saluta" })).toBe(true);
    expect(ch.send).toHaveBeenCalledExactlyOnceWith({ type: "broadcast", event: "reazione", payload: { playerId: "p1", reaction: "saluta" } });
    ch.receive({ type: "broadcast", event: "reazione", payload: { playerId: "p2", reaction: "bevi" } });
    expect(got).toHaveBeenCalledExactlyOnceWith({ playerId: "p2", reaction: "bevi" });
  });

  it("se il server chiude il canale ne apre un altro; se lo chiudo io, no", async () => {
    const f = fakeClient();
    const wire = supabaseReactions(f.sb, async () => "u", 3000)("g1", vi.fn());
    await settle();
    f.channels[0].status("CLOSED");
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.channels).toHaveLength(2);
    wire.close();
    expect(f.log.at(-1)).toBe("removeChannel");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f.channels).toHaveLength(2);
  });

  it("chiuso prima che l'accesso finisca non apre niente; se l'accesso fallisce riprova", async () => {
    const f = fakeClient();
    supabaseReactions(f.sb, async () => "u")("g1", vi.fn()).close();
    await settle();
    expect(f.channels).toHaveLength(0);

    const user = vi.fn(async () => "u").mockRejectedValueOnce(new Error("senza rete"));
    supabaseReactions(f.sb, user, 3000)("g1", vi.fn());
    await settle();
    expect(f.channels).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.channels).toHaveLength(1);
  });
});
