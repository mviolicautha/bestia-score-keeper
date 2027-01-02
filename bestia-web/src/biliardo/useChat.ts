"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTextPref } from "@/lib/prefs";
import { getStore, soon, type ChatMessage } from "./store";

/** Quanto resta a vista sul tavolo un messaggio appena arrivato. */
const SHOWN_MS = 7_000;
const NONE: readonly ChatMessage[] = [];

export interface Chat {
  /** null: qui la chat non c'è (o non si è ancora letta). */
  messages: readonly ChatMessage[] | null;
  /** Gli ultimi arrivati dagli altri, da far vedere per un po' sul tavolo. */
  fresh: readonly ChatMessage[];
  unread: number;
  /** Letti tutti. */
  markRead: () => void;
  /** Dà il messaggio d'errore, o null. */
  say: (text: string) => Promise<string | null>;
}

/** La chat di una partita online. `gameId` null: niente chat. */
export function useChat(gameId: string | null): Chat {
  const [messages, setMessages] = useState<readonly ChatMessage[] | null>(null);
  const [fresh, setFresh] = useState<readonly ChatMessage[]>(NONE);
  // Solo dell'ultima partita: "partita:messaggio".
  const [mark, setMark] = useTextPref("biliardo-chat-letta");
  const latest = useRef<readonly ChatMessage[] | null>(null), timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const reload = useCallback(async (): Promise<readonly ChatMessage[] | null> => {
    if (!gameId) return null;
    const next = await soon((await getStore()).chat(gameId)), before = latest.current;
    if (!next) return next;
    if (before) {
      const late = (next.at(-1)?.id ?? 0) < (before.at(-1)?.id ?? 0), same = next.length === before.length && next.every((m, i) => m.id === before[i].id);
      if (late || same) return next;
    }
    latest.current = next;
    setMessages(next);
    // Due messaggi scritti insieme possono comparire in ordine inverso: conta se si erano già visti, non solo il numero.
    const news = before ? next.filter((m) => !m.mine && m.id > (before[0]?.id ?? 0) && !before.some((b) => b.id === m.id)).slice(-3) : [];
    if (news.length === 0) return next;
    setFresh((list) => [...list, ...news].slice(-3));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setFresh((list) => list.filter((m) => !news.includes(m)));
    }, SHOWN_MS);
    timers.current.add(timer);
    return next;
  }, [gameId]);

  useEffect(() => {
    if (!gameId) return;
    let alive = true, stop = () => {};
    const pending = timers.current;
    void (async () => {
      const store = await getStore();
      // Se manca solo la rete si ascolta lo stesso: i messaggi arrivano quando torna.
      const there = await reload().then((list) => list !== null, () => true);
      if (alive && there) stop = store.subscribeChat(gameId, () => void reload().catch(() => null));
    })();
    return () => {
      alive = false;
      stop();
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, [gameId, reload]);

  const read = gameId && mark.startsWith(`${gameId}:`) ? Number(mark.slice(gameId.length + 1)) || 0 : 0;
  const last = messages?.at(-1)?.id ?? 0;
  const markRead = useCallback(() => {
    if (last > read) setMark(`${gameId}:${last}`);
  }, [gameId, last, read, setMark]);

  const say = useCallback(async (text: string) => {
    if (!gameId) return "Partita non trovata";
    const before = latest.current?.at(-1)?.id ?? 0;
    try {
      await soon((await getStore()).say(gameId, text));
      await reload().catch(() => null);
      return null;
    } catch (e) {
      // Se si è persa solo la risposta il messaggio c'è già: non va scritto due volte.
      const now = await reload().catch(() => null);
      if (now?.some((m) => m.mine && m.id > before && m.text === text)) return null;
      return e instanceof Error && e.message ? e.message : "Messaggio non inviato: riprova";
    }
  }, [gameId, reload]);

  return { messages, fresh, unread: (messages ?? NONE).filter((m) => !m.mine && m.id > read).length, markRead, say };
}
