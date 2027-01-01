import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { patientFetch } from "./supabase";

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (exp: number) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp, role: "authenticated" })}.firma`;
const session = (exp: number) => ({ access_token: token(exp), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: "u1", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" } });
const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });

/** Un telefono con l'accesso da rinnovare; la prima richiesta di rinnovo si perde nel cambio di rete. */
function phone(wrap: (f: typeof fetch) => typeof fetch) {
  const memory = new Map([["s", JSON.stringify(session(Math.floor(Date.now() / 1000) - 10))]]);
  let asked = 0;
  const net: typeof fetch = (url, init) => {
    if (!String(url).includes("/auth/v1/token")) return Promise.resolve(json([{ id: 1 }]));
    if (asked++ > 0) return Promise.resolve(json(session(Math.floor(Date.now() / 1000) + 3600)));
    return new Promise((_, no) => init?.signal?.addEventListener("abort", () => no(new DOMException("persa", "AbortError"))));
  };
  return createClient("http://x.test", "anon", {
    global: { fetch: wrap(net) },
    auth: { storageKey: "s", persistSession: true, autoRefreshToken: false, storage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v), removeItem: (k) => void memory.delete(k) } },
  });
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("se il rinnovo dell'accesso si perde, le altre richieste non restano ferme per sempre", async () => {
  for (const [wrap, answers] of [[(f: typeof fetch) => f, false], [patientFetch, true]] as const) {
    const sb = phone(wrap);
    let got: unknown = null;
    void Promise.resolve(sb.from("partite").select("id")).then((r) => { got = r.data; });
    await vi.advanceTimersByTimeAsync(120_000);
    expect(!!got).toBe(answers);
  }
});
