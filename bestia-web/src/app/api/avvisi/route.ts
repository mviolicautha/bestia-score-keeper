import webpush from "web-push";
import type { BiliardoEvent } from "@/biliardo/engine";
import { matchOf, type Match } from "@/biliardo/incontro";
import { pushKeys } from "@/lib/avvisi/chiavi";
import { noticeOf, sendable, type Called } from "@/lib/avvisi/testo";

/**
 * Avvisi sul telefono. GET dà la chiave pubblica con cui un telefono li accende (null: il sito non è configurato).
 * POST avvisa la compagnia di una partita appena creata: chi avvisare e con che parole lo decide il database, con
 * l'accesso di chi chiama (0027_avvisi.sql), quindi da fuori non si manda niente a nessuno.
 */
export const dynamic = "force-dynamic";
/** La partita è di stasera: un telefono spento più a lungo non deve ricevere l'invito domani. */
const TTL_S = 2 * 3600, TIMEOUT_MS = 8000, MATCH_MS = 3000;

export function GET() {
  return Response.json({ key: pushKeys()?.publicKey ?? null });
}

export async function POST(req: Request) {
  const keys = pushKeys(), url = process.env.NEXT_PUBLIC_SUPABASE_URL, apikey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!keys || !url || !apikey) return Response.json({ sent: 0, reason: "non configurato" }, { status: 503 });
  const token = req.headers.get("authorization");
  if (!token?.startsWith("Bearer ")) return Response.json({ sent: 0 }, { status: 401 });
  const ask = (await req.json().catch(() => null)) as { kind?: unknown; id?: unknown; group?: unknown; code?: unknown } | null;
  const rpc = (name: string, args: object) =>
    fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", cache: "no-store", headers: { apikey, authorization: token, "content-type": "application/json" }, body: JSON.stringify(args) });

  const kind = String(ask?.kind);
  const res = kind === "sparatutto" ? await rpc("call_to_square", { p_group: ask?.group, p_code: ask?.code }) : await rpc("call_friends", { p_kind: kind, p_game: ask?.id });
  if (!res.ok) return Response.json({ sent: 0, reason: "rifiutato" }, { status: res.status === 401 ? 401 : 400 });
  const called = (await res.json()) as Called | null;
  if (!called) return Response.json({ sent: 0 });

  /** Chi gioca a biliardo sta nel primo evento della partita. Se non arriva in fretta si avvisa senza. */
  const match = async (): Promise<Match | null> => {
    const first = await fetch(`${url}/rest/v1/biliardo_events?select=event&seq=eq.1&game_id=eq.${encodeURIComponent(String(ask?.id))}`, { cache: "no-store", headers: { apikey, authorization: token }, signal: AbortSignal.timeout(MATCH_MS) });
    return first.ok ? matchOf(((await first.json()) as { event: BiliardoEvent }[]).map((r) => r.event)) : null;
  };
  const notice = JSON.stringify(noticeOf(kind, called, kind === "biliardo" ? await match().catch(() => null) : null));
  const vapidDetails = { subject: `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "bestia-score-keeper.vercel.app"}`, ...keys };
  const done = await Promise.all(
    called.phones.filter((p) => sendable(p.endpoint)).map(async (p) => {
      try {
        await webpush.sendNotification({ endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } }, notice, { vapidDetails, TTL: TTL_S, urgency: "high", timeout: TIMEOUT_MS });
        return true;
      } catch (e) {
        // quel telefono non c'è più: app tolta o permesso ritirato
        if (e instanceof webpush.WebPushError && [404, 410].includes(e.statusCode)) await rpc("forget_push_phone", { p_endpoint: p.endpoint }).catch(() => undefined);
        return false;
      }
    }),
  );
  return Response.json({ sent: done.filter(Boolean).length });
}
