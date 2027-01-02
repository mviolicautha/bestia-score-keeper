import { createPublicKey, verify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import webpush from "web-push";
import { GET, POST } from "@/app/api/avvisi/route";
import { matchOf } from "@/biliardo/incontro";
import { rack } from "@/biliardo/table";
import { pushKeys } from "./chiavi";
import { noticeOf, sendable } from "./testo";

const SECRET = "una frase lunga a caso per i test";
const phone = (endpoint: string) => ({ endpoint, p256dh: pushKeys("la chiave di un telefono finto")!.publicKey, auth: "AAAAAAAAAAAAAAAAAAAAAA" });
const called = (...endpoints: string[]) => ({ title: "Venerdì", code: "AB2CD", group: "Martedì", from: "Ale", phones: endpoints.map(phone) });

describe("le chiavi", () => {
  it("escono dal segreto sempre uguali, diverse per segreti diversi, e non da uno corto", () => {
    expect(pushKeys(SECRET)).toEqual(pushKeys(SECRET));
    expect(pushKeys(SECRET)!.publicKey).not.toBe(pushKeys(SECRET + "!")!.publicKey);
    expect(pushKeys("corto")).toBeNull();
    expect(pushKeys("")).toBeNull();
  });

  it("firmano un avviso che il servizio di notifica accetta con la chiave pubblica", () => {
    const keys = pushKeys(SECRET)!, p = phone("https://fcm.googleapis.com/fcm/send/x");
    const { headers, body } = webpush.generateRequestDetails({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, "ciao", { vapidDetails: { subject: "https://esempio.it", ...keys } });
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(String(headers.Authorization))!;
    expect(k).toBe(keys.publicKey);
    const raw = Buffer.from(keys.publicKey, "base64url"), [h, c, s] = jwt.split(".");
    const pub = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: raw.subarray(1, 33).toString("base64url"), y: raw.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${h}.${c}`), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))).toBe(true);
    expect(body!.length).toBeGreaterThan(20);
  });
});

it("l'avviso dice chi, che cosa e dove, e apre la partita giusta", () => {
  expect(noticeOf("bestia", called())).toEqual({ title: "Ale gioca a Bestia", body: "Venerdì · Martedì\nTocca per entrare", url: "/g/AB2CD", tag: "bestia:AB2CD" });
  expect(noticeOf("mercante", called()).url).toBe("/mercante/g/AB2CD");
  expect(noticeOf("biliardo", called()).url).toBe("/biliardo/g/AB2CD");
  expect(noticeOf("sparatutto", { ...called(), title: null, from: null })).toMatchObject({ title: "Un amico ti aspetta in piazza", body: "Martedì\nTocca per entrare", url: "/sparatutto/s/AB2CD" });
});

const start = (teams: [string[], string[]], target = 1) => ({
  type: "started" as const, players: teams.flat().map((name) => ({ id: name, name })), teams, target, aid: true, rack: rack(() => 0.4),
});

it("del biliardo l'avviso dice chi sfida chi, e a quanto si gioca", () => {
  const notice = (teams: [string[], string[]], o = {}, target = 1) => noticeOf("biliardo", { ...called(), title: "Biliardo del 2/1/2027", ...o }, matchOf([start(teams, target)]));
  expect(notice([["Ale"], ["Bruno"]])).toEqual({ title: "Ale sfida Bruno a biliardo", body: "Partita secca · Martedì\nTocca per giocare o guardare", url: "/biliardo/g/AB2CD", tag: "biliardo:AB2CD" });
  // chi ha preparato la partita viene prima anche se spacca l'altro
  expect(notice([["Bruno", "Carla"], ["Dino", "ale"]], { title: "La rivincita" }, 3)).toMatchObject({ title: "Dino e ale sfidano Bruno e Carla a biliardo", body: "Si arriva a 3 · La rivincita · Martedì\nTocca per giocare o guardare" });
  expect(notice([["Bruno"], ["Carla"]], { title: "Bruno vs Carla" })).toMatchObject({ title: "Biliardo: Bruno vs Carla", body: "Partita secca · Martedì\nTocca per giocare o guardare" });
});

it("si manda solo ai servizi di notifica dei browser", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/Q", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x"]) expect(sendable(ok), ok).toBe(true);
  for (const no of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.it/x", "https://evilpush.apple.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://fcm.googleapis.com:8443/x", "boh"]) expect(sendable(no), no).toBe(false);
});

describe("il sito che manda", () => {
  const rpc = vi.fn<(name: string, args: unknown, auth: string) => Response>();
  const send = vi.spyOn(webpush, "sendNotification");
  const post = (body: unknown, auth: string | null = "Bearer ale") => POST(new Request("https://x.it/api/avvisi", { method: "POST", headers: auth ? { authorization: auth } : {}, body: JSON.stringify(body) }));
  beforeEach(() => {
    vi.stubEnv("AVVISI_SEGRETO", SECRET);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.it");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => rpc(url.split("/rpc/")[1], JSON.parse(String(init.body)), new Headers(init.headers).get("authorization")!));
    rpc.mockReset().mockReturnValue(Response.json(null));
    send.mockReset().mockResolvedValue({ statusCode: 201, body: "", headers: {} });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("manda a tutti i telefoni con l'accesso di chi chiama, e dice a quanti", async () => {
    rpc.mockReturnValue(Response.json(called("https://fcm.googleapis.com/a", "https://web.push.apple.com/b", "https://evil.it/c")));
    expect(await (await post({ kind: "bestia", id: "g1" })).json()).toEqual({ sent: 2 });
    expect(rpc.mock.calls).toEqual([["call_friends", { p_kind: "bestia", p_game: "g1" }, "Bearer ale"]]);
    expect(send.mock.calls.map(([s]) => s.endpoint)).toEqual(["https://fcm.googleapis.com/a", "https://web.push.apple.com/b"]);
    expect(JSON.parse(String(send.mock.calls[0][1])).url).toBe("/g/AB2CD");
  });

  it("del biliardo legge chi gioca con l'accesso di chi chiama; se non ci riesce avvisa lo stesso", async () => {
    const site = globalThis.fetch, read = vi.fn<(url: string, auth: string | null) => Response>();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => (url.includes("/rpc/") ? site(url, init) : read(url, new Headers(init.headers).get("authorization"))));
    rpc.mockReturnValue(Response.json(called("https://fcm.googleapis.com/a")));
    const title = async () => {
      send.mockClear();
      rpc.mockReturnValue(Response.json(called("https://fcm.googleapis.com/a")));
      expect(await (await post({ kind: "biliardo", id: "g1" })).json()).toEqual({ sent: 1 });
      return JSON.parse(String(send.mock.calls[0][1])).title;
    };
    read.mockReturnValueOnce(Response.json([{ event: start([["Ale"], ["Bruno"]]) }]));
    expect(await title()).toBe("Ale sfida Bruno a biliardo");
    expect(read).toHaveBeenCalledWith("https://db.it/rest/v1/biliardo_events?select=event&seq=eq.1&game_id=eq.g1", "Bearer ale");
    read.mockReturnValueOnce(Response.json({}, { status: 500 }));
    expect(await title()).toBe("Ale gioca a biliardo");
    read.mockReturnValueOnce(Response.json([]));
    expect(await title()).toBe("Ale gioca a biliardo");
  });

  it("dimentica i telefoni che non esistono più, e solo quelli", async () => {
    rpc.mockImplementation((name) => (name === "call_to_square" ? Response.json(called("https://fcm.googleapis.com/via", "https://fcm.googleapis.com/giu")) : new Response(null, { status: 204 })));
    send.mockImplementation(async (s) => {
      throw new webpush.WebPushError("no", s.endpoint.endsWith("via") ? 410 : 500, {}, "", s.endpoint);
    });
    expect(await (await post({ kind: "sparatutto", group: "c1", code: "AB2CD" })).json()).toEqual({ sent: 0 });
    expect(rpc.mock.calls.map(([name, args]) => [name, args])).toEqual([["call_to_square", { p_group: "c1", p_code: "AB2CD" }], ["forget_push_phone", { p_endpoint: "https://fcm.googleapis.com/via" }]]);
  });

  it("se il database dice di no, o non si è collegati, non parte niente", async () => {
    expect(await (await post({ kind: "bestia", id: "g1" })).json()).toEqual({ sent: 0 });
    rpc.mockReturnValue(Response.json({ code: "PGRST202" }, { status: 404 }));
    expect((await post({ kind: "bestia", id: "g1" })).status).toBe(400);
    rpc.mockClear();
    expect((await post({ kind: "bestia", id: "g1" }, null)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("senza il segreto gli avvisi non ci sono; con il segreto esce solo la chiave pubblica", async () => {
    expect(await GET().json()).toEqual({ key: pushKeys(SECRET)!.publicKey });
    vi.stubEnv("AVVISI_SEGRETO", "");
    expect(await GET().json()).toEqual({ key: null });
    expect((await post({ kind: "bestia", id: "g1" })).status).toBe(503);
  });
});
