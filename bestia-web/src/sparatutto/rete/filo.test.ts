import { expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createWire, type Msg, type OpenRadio } from "./filo";
import { supabaseRadio } from "./radio";

/** Un canale finto dove tutti sentono tutti, che conta i messaggi. */
function air() {
  const ears = new Map<number, (t: string) => void>();
  let n = 0;
  const log: string[] = [];
  const open: OpenRadio = (_, hear) => {
    const id = n++;
    ears.set(id, hear);
    return { up: true, send: (t) => { log.push(t); for (const [k, fn] of ears) if (k !== id) fn(t); }, close: () => ears.delete(id) };
  };
  return { open, log };
}

it("senza filo diretto passa tutto dalla riserva, raggruppato e sotto il limite", () => {
  const { open, log } = air(), got: Record<string, [string, Msg][]> = { a: [], b: [], c: [] };
  const [a, b, c] = ["a", "b", "c"].map((id) => createWire(id, "X", open, (from, m) => got[id].push([from, m])));
  a.shout({ k: "ciao" });
  b.shout({ k: "ciao" });
  c.shout({ k: "ciao" });
  let t = performance.now();
  for (const w of [a, b, c]) w.beat((t += 200));
  for (const w of [a, b, c]) w.beat((t += 200));
  for (const id of ["a", "b"]) c.meet(id);
  log.length = 0;
  a.tell({ k: "solo" }, "b");
  for (let i = 0; i < 100; i++) {
    t += 20;
    for (const w of [a, b, c]) { w.quick({ k: "io", i }); w.beat(t); }
  }
  expect(got.b.filter(([, m]) => m.k === "solo")).toEqual([["a", { k: "solo" }]]);
  expect(got.c.some(([, m]) => m.k === "solo")).toBe(false);
  expect(got.c.filter(([, m]) => m.k === "io").at(-1)![1].i as number).toBeGreaterThan(80);
  // Ogni messaggio Supabase lo conta una volta per chi lo manda e una per chi lo riceve: due secondi, in tre.
  expect((log.length * 3) / 2).toBeLessThan(85);
});

it("messaggi rotti o di un'altra versione non fanno danni", () => {
  let hear!: (t: string) => void;
  const got: Msg[] = [], quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  createWire("a", "X", (_, h) => { hear = h; return { up: true, send() {}, close() {} }; }, (_, m) => got.push(m));
  for (const t of ["boh", "null", '{"v":9,"f":"b","s":"1","to":null,"l":[{"k":"x"}]}', '{"v":2,"f":"b","s":"1","to":null,"l":[null,{"k":"bene"}]}']) hear(t);
  expect(got).toEqual([{ k: "bene" }]);
  quiet.mockRestore();
});

it("il canale di Supabase: manda solo quando è dentro, e se il server lo chiude lo riapre", async () => {
  vi.useFakeTimers();
  const made: { say: (s: string) => void; state: string; sent: unknown[]; fire: (p: unknown) => void }[] = [];
  const sb = {
    auth: { getSession: async () => ({ data: { session: null } }) }, realtime: { setAuth: async () => {}, isConnected: () => true }, removeChannel: vi.fn(),
    channel: () => {
      const c = { state: "joining", sent: [] as unknown[], say: (() => {}) as (s: string) => void, fire: (() => {}) as (p: unknown) => void, on(_: string, __: unknown, fn: (x: unknown) => void) { c.fire = (payload) => fn({ payload }); return c; }, subscribe(fn: (s: string) => void) { c.say = fn; return c; }, send(m: unknown) { c.sent.push(m); } };
      made.push(c);
      return c;
    },
  } as unknown as SupabaseClient;
  const got: string[] = [], r = supabaseRadio(sb, async () => "u", 1000)("X", (t) => got.push(t));
  await vi.advanceTimersByTimeAsync(1);
  r.send("presto");
  expect(made[0].sent).toEqual([]);
  made[0].state = "joined";
  made[0].say("SUBSCRIBED");
  r.send("ora");
  made[0].fire({ t: "ciao" });
  expect(made[0].sent).toEqual([{ type: "broadcast", event: "m", payload: { t: "ora" } }]);
  expect(got).toEqual(["ciao"]);
  made[0].say("CLOSED");
  expect(r.up).toBe(false);
  await vi.advanceTimersByTimeAsync(1100);
  expect(made).toHaveLength(2);
  r.close();
  expect(sb.removeChannel).toHaveBeenCalledOnce();
  vi.useRealTimers();
});
