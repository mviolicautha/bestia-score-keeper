"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { GAME_CODE_ALPHABET, GAME_CODE_LENGTH } from "@/lib/tvLink";
import { createWire } from "./filo";
import { openRadio } from "./radio";
import { roomIn, rulesIn, Session, type Rules, type Saved, type View } from "./stanza";

const MADE = "sparatutto:crea", KEPT = "sparatutto:stanza", ME = "sparatutto:io";
/** Per quanto una stanza chiusa si può riaprire da dov'era, e la partita che c'era dentro. */
const ROOM_MS = 3 * 3600_000, GAME_MS = 15 * 60_000;
const read = (from: () => Storage, key: string): Record<string, unknown> | null => {
  try { return JSON.parse(from().getItem(key) ?? "null"); } catch { return null; }
};
const write = (to: () => Storage, key: string, value: unknown) => {
  try { to().setItem(key, JSON.stringify(value)); } catch { /* storage bloccato: si gioca lo stesso, ma non si riprende */ }
};
const session = () => window.sessionStorage, local = () => window.localStorage;
const word = (n: number, letters: string) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => letters[x % letters.length]).join("");

/** Prepara una stanza nuova e ne dà il codice: si apre davvero quando si entra. */
export function newRoom(rules: Rules): string {
  const code = word(GAME_CODE_LENGTH, GAME_CODE_ALPHABET);
  write(session, MADE, { code, rules });
  return code;
}
/** Chi è questa scheda: resta lo stesso se si ricarica la pagina. */
function myId(): string {
  const was = read(session, ME)?.id;
  if (typeof was === "string") return was;
  const id = word(12, "abcdefghijkmnpqrstuvwxyz23456789");
  write(session, ME, { id });
  return id;
}
function kept(code: string): Saved | null {
  const k = read(local, KEPT), at = Number(k?.at), room = roomIn(k?.room);
  if (k?.code !== code || !room || !(Date.now() - at < ROOM_MS)) return null;
  return { term: Number(k.term) || 0, room, dump: Date.now() - at < GAME_MS ? ((k.dump as Saved["dump"]) ?? null) : null };
}

const never = () => () => {};
const nothing = () => null;
/** La stanza con quel codice, finché la pagina è aperta. Senza `who` si aspetta di sapere come ci si chiama. */
export function useStanza(code: string, who: { name: string; character: CharacterConfig | null } | null): { session: Session | null; view: View | null } {
  const [now, setNow] = useState<Session | null>(null);
  const key = who && JSON.stringify(who);
  useEffect(() => {
    if (!key) return;
    const made = read(session, MADE), me = JSON.parse(key) as NonNullable<typeof who>, id = myId();
    const s = new Session({
      id, ...me, wire: (hear) => createWire(id, code, openRadio, hear), saved: kept(code), founder: made?.code === code ? rulesIn(made.rules) : undefined,
      save: (x) => write(local, KEPT, { code, at: Date.now(), ...x }),
    });
    const timer = setInterval(() => s.beat(performance.now()), 50);
    const look = () => s.hide(document.hidden), bye = () => s.hide(true);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pagehide", bye);
    window.addEventListener("pageshow", look);
    void Promise.resolve().then(() => setNow(s));
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pagehide", bye);
      window.removeEventListener("pageshow", look);
      const alone = s.alone;
      s.leave();
      s.close();
      setNow(null);
      // Da solo, o salutando, la partita è chiusa: nessuno la porta avanti. Se si chiude l'app (o si ricarica) di qui non si passa, e si riprende.
      if ((alone || left === code) && !window.location.pathname.endsWith(`/${code}`)) forget(code);
    };
  }, [code, key]);
  // Lo schermo resta acceso: se si spegne, per gli altri si è usciti.
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, over = false;
    const ask = () => { if (!document.hidden) void navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => {}); };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); void lock?.release(); };
  }, []);
  return { session: now, view: useSyncExternalStore(now?.subscribe ?? never, now?.view ?? nothing, nothing) };
}

/** Si esce apposta: la partita non resta «in corso», anche se gli altri vanno avanti. Con il codice si rientra sempre. */
let left = "";
export const leaveRoom = (code: string) => { left = code; };
function forget(code: string) {
  left = "";
  if (read(local, KEPT)?.code === code) try { window.localStorage.removeItem(KEPT); } catch { /* scade da sola */ }
}

/** L'ultima stanza di questo telefono, se la sua partita è ancora in corso e si può riprendere. */
export function lastRoom(): { code: string; at: number } | null {
  const k = read(local, KEPT), at = Number(k?.at);
  return typeof k?.code === "string" && k.live === true && Date.now() - at < GAME_MS ? { code: k.code, at } : null;
}
