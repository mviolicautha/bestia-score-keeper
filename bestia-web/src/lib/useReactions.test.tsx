// @vitest-environment jsdom
import { StrictMode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newFanId, type Fan } from "./fans";
import type { ReactionId } from "./reactions";
import { REACTION_COOLDOWN_MS, setReactionsForTests, supabaseReactions, useReactions } from "./useReactions";

/** Filo finto: si vede quali canali sono aperti, cosa parte, e si può far arrivare qualunque cosa. */
function fakeWire() {
  const wire = { online: true, opened: [] as string[], live: [] as { gameId: string; receive: (payload: unknown) => void; seated: (fans: unknown[]) => void; me: Fan | null }[], sent: [] as unknown[] };
  setReactionsForTests((gameId, receive, seated) => {
    const channel = { gameId, receive, seated, me: null as Fan | null };
    wire.opened.push(gameId);
    wire.live.push(channel);
    return {
      send: (payload) => {
        if (wire.online) wire.sent.push(payload);
        return wire.online;
      },
      sit: (fan) => void (channel.me = fan),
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
        track: vi.fn(async () => "ok"),
        untrack: vi.fn(async () => "ok"),
        sync: null as unknown as () => void,
        presence: {} as Record<string, unknown[]>,
        presenceState: () => ch.presence,
        on: (type: string, filter: { event: string }, cb: (m: unknown) => void) => {
          log.push(`on ${type} ${filter.event}`);
          if (type === "presence") ch.sync = cb as () => void;
          else ch.receive = cb;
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
    const wire = supabaseReactions(f.sb, user)("g1", got, vi.fn());
    expect(wire.send({ playerId: "p1", reaction: "saluta" })).toBe(false);
    await settle();
    expect(f.log).toEqual(["user", "setAuth gettone", "channel reazioni:g1", "on broadcast reazione", "on presence sync"]);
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
    const wire = supabaseReactions(f.sb, async () => "u", 3000)("g1", vi.fn(), vi.fn());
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
    supabaseReactions(f.sb, async () => "u")("g1", vi.fn(), vi.fn()).close();
    await settle();
    expect(f.channels).toHaveLength(0);

    const user = vi.fn(async () => "u").mockRejectedValueOnce(new Error("senza rete"));
    supabaseReactions(f.sb, user, 3000)("g1", vi.fn(), vi.fn());
    await settle();
    expect(f.channels).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(3000);
    expect(f.channels).toHaveLength(1);
  });

  it("ci si siede appena collegati, e di nuovo dopo ogni riconnessione; alzandosi si avvisa", async () => {
    const f = fakeClient(), onFans = vi.fn();
    const wire = supabaseReactions(f.sb, async () => "u", 3000)("g1", vi.fn(), onFans);
    await settle();
    wire.sit(PINA);
    const [ch] = f.channels;
    expect(ch.track).not.toHaveBeenCalled(); // non è ancora dentro
    ch.state = "joined";
    ch.status("SUBSCRIBED");
    expect(ch.track).toHaveBeenCalledExactlyOnceWith(PINA);
    ch.presence = { a: [PINA], b: [{ ...PINA, id: "platea:b" }] };
    ch.sync();
    expect(onFans).toHaveBeenLastCalledWith([PINA, { ...PINA, id: "platea:b" }]);
    ch.status("SUBSCRIBED"); // è tornata la rete
    expect(ch.track).toHaveBeenCalledTimes(2);
    wire.sit(null);
    expect(ch.untrack).toHaveBeenCalledOnce();
    ch.status("SUBSCRIBED");
    expect(ch.track).toHaveBeenCalledTimes(2);
    ch.status("CLOSED"); // senza canale non si sa più chi c'è
    expect(onFans).toHaveBeenLastCalledWith([]);
  });
});

const PINA: Fan = { id: "platea:a", name: "Zia Pina", character: null, since: 5 };

describe("la platea", () => {
  const seat = (gameId: string | null, me: Fan | null) =>
    renderHook((p: { gameId: string | null; me: Fan | null }) => useReactions(p.gameId, undefined, p.me), { initialProps: { gameId, me } });

  it("mi siedo sul canale della partita, anche quando si riapre; mi alzo e cambio nome", () => {
    const wire = fakeWire();
    const { rerender } = seat("g1", PINA);
    expect(wire.live[0].me).toEqual(PINA);
    rerender({ gameId: "g2", me: PINA });
    expect(wire.live.map((c) => [c.gameId, c.me])).toEqual([["g2", PINA]]);
    rerender({ gameId: "g2", me: { ...PINA, name: "Pina" } });
    expect(wire.live[0].me?.name).toBe("Pina");
    rerender({ gameId: "g2", me: null });
    expect(wire.live[0].me).toBeNull();
    expect(wire.opened).toEqual(["g1", "g2"]);
  });

  it("chi c'è, in ordine di arrivo: resta lo stesso elenco se non cambia niente, e si svuota col canale", () => {
    const wire = fakeWire();
    const { result, rerender } = seat("g1", null);
    const beppe = { ...PINA, id: "platea:b", name: "Beppe", since: 1 };
    act(() => wire.live[0].seated([PINA, beppe]));
    const before = result.current.fans;
    expect(before.map((f) => f.name)).toEqual(["Beppe", "Zia Pina"]);
    act(() => wire.live[0].seated([{ ...beppe, presence_ref: "x" }, PINA]));
    expect(result.current.fans).toBe(before);
    rerender({ gameId: null, me: null });
    expect(result.current.fans).toEqual([]);
  });

  it("non si fida di quello che arriva", () => {
    const wire = fakeWire();
    const { result } = seat("g1", null);
    const bad = [null, 3, {}, { ...PINA, id: "p1" }, { ...PINA, id: "platea:" + "x".repeat(99) }, { ...PINA, name: 7 }, { ...PINA, name: " \n\u200b " }];
    act(() => wire.live[0].seated([...bad, PINA, PINA, { id: newFanId(), name: "  Lo\n zio \u202e" + "o".repeat(50), character: { hair: "boh", hat: 3 }, since: "ieri" }]));
    expect(result.current.fans).toEqual([{ id: expect.stringMatching(/^platea:/), name: "Lo zio oooooooooooooo".slice(0, 20), character: {}, since: 0 }, PINA]);
    act(() => wire.live[0].seated(Array.from({ length: 500 }, (_, i) => ({ ...PINA, id: `platea:${i}` }))));
    expect(result.current.fans).toHaveLength(40);
  });
});
