"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

/**
 * Gli avvisi su questo telefono:
 * - "no": non si può (app locale, sito non configurato, browser che non li ha);
 * - "installa": iPhone e iPad li danno solo all'app aggiunta alla schermata Home;
 * - "bloccati": il permesso è stato negato, si cambia solo dalle impostazioni del telefono.
 */
export type PushState = "no" | "installa" | "bloccati" | "spenti" | "accesi";

const can = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const onIPhone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

let asked: Promise<string | null> | null = null;
/** La chiave pubblica del sito; null se gli avvisi non sono configurati. */
function siteKey(): Promise<string | null> {
  asked ??= fetch("/api/avvisi")
    .then(async (r) => ((await r.json()) as { key: string | null }).key)
    .catch(() => {
      asked = null; // senza rete si richiede la prossima volta
      return null;
    });
  return asked;
}
/** Il sito sa mandare avvisi? Per chiamare gli altri basta questo: il proprio telefono può anche non averli. */
export function usePushSite(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    if (isSupabaseConfigured) void siteKey().then((key) => alive && setOk(!!key));
    return () => {
      alive = false;
    };
  }, []);
  return ok;
}
/** Solo per i test. */
export const forgetKey = () => void (asked = null);

const mine = async () => (await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription()) ?? null;

async function save(sub: PushSubscription) {
  const { keys } = sub.toJSON();
  const { error } = await getSupabase().rpc("save_push_phone", { p_endpoint: sub.endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth });
  if (error) throw new Error(error.code === "PGRST202" ? "Per gli avvisi va eseguito 0027_avvisi.sql (vedi SUPABASE.md)" : "Non sono riuscito ad accendere gli avvisi: riprova");
}

async function subscribe(key: string) {
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription(), want = bytes(key);
  const has = old?.options.applicationServerKey, same = !!has && new Uint8Array(has).every((b, i) => b === want[i]);
  // il segreto del sito è cambiato: con la chiave di prima non arriverebbe più niente
  if (old && !same) await old.unsubscribe();
  await save((same && old) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want })));
  return reg;
}

async function look(): Promise<PushState> {
  const key = isSupabaseConfigured ? await siteKey() : null;
  if (!key) return "no";
  if (!can()) return onIPhone() ? "installa" : "no";
  if (Notification.permission === "denied") return "bloccati";
  if (Notification.permission !== "granted" || !(await mine())) return "spenti";
  // si risalva ogni volta: l'indirizzo può essere cambiato, o il telefono essere passato a un altro account
  await subscribe(key).catch(() => undefined);
  return "accesi";
}

/** Solo per chi ha un account. null: non si sa ancora. `turn` va chiamata da un tocco, se no il telefono non chiede il permesso. */
export function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    let alive = true;
    look().then(
      (s) => alive && setState(s),
      () => alive && setState("no"),
    );
    return () => {
      alive = false;
    };
  }, []);

  const turn = useCallback(async (on: boolean): Promise<void> => {
    if (!on) {
      await mute();
      setState("spenti");
      return;
    }
    const answer = await Notification.requestPermission();
    if (answer !== "granted") {
      setState(answer === "denied" ? "bloccati" : "spenti");
      return;
    }
    const key = await siteKey();
    if (!key) throw new Error("Non riesco a collegarmi: riprova");
    const reg = await subscribe(key);
    setState("accesi");
    // la prova che arrivano davvero
    await reg.showNotification("Avvisi accesi", { body: "Ti scrivo qui quando parte una partita della tua compagnia.", icon: "/icons/icon-192.png", badge: "/icons/avviso.png", tag: "accesi" }).catch(() => undefined);
  }, []);
  return { state, turn };
}

/** Spegne gli avvisi su questo telefono. Va fatto anche prima di uscire dall'account, se no continuano ad arrivare. */
export async function mute(): Promise<void> {
  if (!isSupabaseConfigured || !can()) return;
  const sub = await mine();
  if (!sub) return;
  await getSupabase().rpc("forget_push_phone", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** Chi chiamare: una partita appena creata in una compagnia, o una stanza dello sparatutto. */
export type Call = { kind: "bestia" | "mercante" | "biliardo"; id: string } | { kind: "sparatutto"; group: string; code: string };

/** Avvisa la compagnia. Dice quanti telefoni; null se non è andata. Non ferma mai la partita. */
export async function callFriends(call: Call): Promise<number | null> {
  try {
    const { data } = await getSupabase().auth.getSession();
    if (!data.session) return null;
    const res = await fetch("/api/avvisi", { method: "POST", keepalive: true, headers: { authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" }, body: JSON.stringify(call) });
    return res.ok ? ((await res.json()) as { sent: number }).sent : null;
  } catch {
    return null;
  }
}
