"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { getCharacter } from "@/lib/avatar/store";
import { useKept } from "@/lib/kept";
import { apply, replay, sameEvent, sideOf, type BiliardoEvent, type BiliardoState } from "./engine";
import { ConflictError, getStore, soon, type BiliardoStore, type GameInfo, type Snapshot } from "./store";

/** Se dopo tanto (ms) il tiro non è ancora salvato non si insiste: meglio dirlo e ridare la stecca. */
const GIVE_UP_MS = 12_000;
/** La partita si rilegge ogni pochi secondi: se per tanto (ms) non arriva niente, il collegamento è caduto. */
const DEAF_MS = 18_000;

const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : "Salvataggio non riuscito: riprova");

/** L'elenco delle partite. null: non ancora letto. */
export function useBiliardoGames() {
  const [games, setGames] = useKept<GameInfo[] | null>("partite:biliardo", null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const store = await getStore(), list = await store.list();
      setOnline(store.online);
      setGames(list);
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [setGames]);
  useEffect(() => {
    let stop = () => {}, alive = true;
    void getStore().then((store) => {
      if (!alive) return;
      stop = store.subscribe(null, () => void reload());
      void reload();
    });
    return () => {
      alive = false;
      stop();
    };
  }, [reload]);
  const remove = useCallback(async (id: string) => {
    try {
      await (await getStore()).remove(id);
    } catch (e) {
      setError(messageOf(e));
    }
    await reload();
  }, [reload]);
  return { games, online, error, remove };
}

export interface BiliardoHandle {
  status: "loading" | "missing" | "error" | "ready";
  snap: Snapshot | null;
  /** Gli eventi salvati, più il tiro appena fatto che si sta salvando. */
  events: readonly BiliardoEvent[];
  state: BiliardoState | null;
  online: boolean;
  /** Da un po' non si riesce a leggere la partita: i tiri degli altri non arrivano. */
  deaf: boolean;
  /** Questo dispositivo può tirare per quel giocatore? */
  plays: (playerId: string) => boolean;
  /** Salva un tiro, il triangolo nuovo o la resa; dà il messaggio d'errore, o null. */
  play: (e: BiliardoEvent) => Promise<string | null>;
  claim: (playerId: string) => Promise<string | null>;
  release: (playerId: string) => Promise<string | null>;
  saveCharacter: (character: CharacterConfig | null) => Promise<string | null>;
}

const NONE: readonly BiliardoEvent[] = [];

/** Una partita dal suo codice. */
export function useBiliardo(code: string): BiliardoHandle {
  const [id, setId] = useState<string | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<BiliardoHandle["status"]>("loading");
  const [store, setStore] = useState<BiliardoStore | null>(null);
  const [pending, setPending] = useState<{ after: number; event: BiliardoEvent } | null>(null);
  const latest = useRef<Snapshot | null>(null);
  /** Letture partite, e l'ultima che si è vista. */
  const asked = useRef(0), shown = useRef(0);
  const [deaf, setDeaf] = useState(false), heard = useRef(0);

  const reload = useCallback(async (gameId: string) => {
    const mine = ++asked.current, next = await soon((await getStore()).load(gameId, latest.current));
    // una lettura più vecchia arrivata in ritardo non deve coprire quella nuova
    if (mine < shown.current) return;
    shown.current = mine;
    heard.current = Date.now();
    setDeaf(false);
    if (next) replay(next.events.slice(0, 1)); // dati illeggibili: meglio dirlo che mostrare una pagina rotta
    latest.current = next;
    setSnap(next);
    setStatus(next ? "ready" : "missing");
  }, []);

  useEffect(() => {
    let alive = true, stop = () => {};
    void (async () => {
      try {
        const s = await getStore(), found = await soon(s.open(code));
        if (!alive) return;
        setStore(s);
        if (!found) return setStatus("missing");
        setId(found);
        const refresh = () => void reload(found).catch(() => alive && setStatus((x) => (latest.current ? x : "error")));
        stop = s.subscribe(found, refresh);
        refresh();
      } catch {
        if (alive) setStatus("error");
      }
    })();
    return () => {
      alive = false;
      stop();
    };
  }, [code, reload]);

  const online = store?.online ?? false;
  useEffect(() => {
    if (!online) return;
    // Con lo schermo spento non si legge: si riconta da quando si riaccende.
    const wake = () => { heard.current = Date.now(); };
    const timer = setInterval(() => document.visibilityState === "visible" && heard.current > 0 && setDeaf(Date.now() - heard.current > DEAF_MS), 2000);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [online]);

  const saved = snap?.events ?? NONE;
  const events = useMemo(() => (pending && pending.after === saved.length ? [...saved, pending.event] : saved), [saved, pending]);
  const state = useMemo(() => (events.length ? replay(events) : null), [events]);

  const play = useCallback(async (event: BiliardoEvent) => {
    const now = latest.current;
    if (!id || !now) return "Partita non trovata";
    const before = replay(now.events), after = apply(before, event);
    if (after === before) return event.type === "racked" && before.phase === "gioco" ? null : "La partita è andata avanti: guarda di nuovo il tavolo";
    setPending({ after: now.events.length, event });
    const since = Date.now();
    for (let attempt = 0; ; attempt++) {
      try {
        await soon((await getStore()).play(id, event, now.events.length, after.phase === "fine"));
        await reload(id).catch(() => null);
        return null;
      } catch (e) {
        await reload(id).catch(() => null);
        const last = latest.current?.events.at(-1);
        // Il tiro era arrivato, si era persa solo la risposta.
        if (latest.current && latest.current.events.length > now.events.length && last && sameEvent(last, event)) return null;
        if (!(e instanceof ConflictError) && attempt < 2 && Date.now() - since < GIVE_UP_MS && latest.current?.events.length === now.events.length) {
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
          continue;
        }
        setPending(null);
        // Il triangolo l'ha messo un altro un attimo prima: va bene lo stesso.
        if (event.type === "racked" && last?.type === "racked") return null;
        return messageOf(e);
      }
    }
  }, [id, reload]);

  const simple = useCallback(async (fn: (s: BiliardoStore) => Promise<void>) => {
    if (!id) return "Partita non trovata";
    try {
      await soon(fn(await getStore()));
      await reload(id).catch(() => null);
      return null;
    } catch (e) {
      void reload(id).catch(() => null);
      return messageOf(e);
    }
  }, [id, reload]);
  const claim = useCallback((playerId: string) => simple((s) => s.claim(id!, playerId, getCharacter(state?.players.find((p) => p.id === playerId)?.name ?? ""))), [simple, id, state]);
  const release = useCallback((playerId: string) => simple((s) => s.release(id!, playerId)), [simple, id]);
  const saveCharacter = useCallback((c: CharacterConfig | null) => simple((s) => s.saveCharacter(c)), [simple]);

  const plays = useCallback((playerId: string) => {
    if (!snap || !state || sideOf(state, playerId) === null) return false;
    if (!online) return true;
    // Chi ha creato la partita tira anche per chi non ha un telefono.
    return snap.mySeat === playerId || (snap.game.mine && !snap.seats.includes(playerId));
  }, [snap, state, online]);

  return { status, snap, events, state, online, deaf, plays, play, claim, release, saveCharacter };
}
