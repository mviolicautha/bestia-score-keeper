"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { getCharacter } from "@/lib/avatar/store";
import { useKept } from "@/lib/kept";
import { newId } from "@/lib/repository";
import {
  MercanteError, callsAhead, historyOf, lotCards, masterMoves, nextPrizeCards, replay, tradeProblem, undoPoint,
  type HistoryEntry, type MercanteEvent, type MercanteState, type PhoneEvent, type Sale, type Secret, type Split, type TradeTerms,
} from "./engine";
import { ConflictError, SeatTakenError, getStore, type GameInfo, type MercanteStore, type Snapshot } from "./store";

const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : "Salvataggio non riuscito: riprova");

/** L'elenco delle partite. null: non ancora letto. */
export function useMercanteGames() {
  const [games, setGames] = useKept<GameInfo[] | null>("partite:mercante", null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      const store = await getStore();
      const list = await store.list();
      setOnline(store.online);
      setGames(list);
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, [setGames]);
  useEffect(() => {
    let stop = () => {};
    let alive = true;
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
  const remove = useCallback(
    async (id: string) => {
      try {
        await (await getStore()).remove(id);
      } catch (e) {
        setError(messageOf(e));
      }
      await reload();
    },
    [reload],
  );
  return { games, online, error, remove };
}

/** Il codice scritto a mano o arrivato col QR → la partita. */
export function useMercanteCode(code: string): { status: "loading" | "missing" | "error" | "ready"; id: string | null } {
  const [found, setFound] = useState<{ code: string; id: string | null; error: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    getStore()
      .then((s) => s.open(code))
      .then((id) => alive && setFound({ code, id, error: false }))
      .catch(() => alive && setFound({ code, id: null, error: true }));
    return () => {
      alive = false;
    };
  }, [code]);
  if (found?.code !== code) return { status: "loading", id: null };
  return { status: found.error ? "error" : found.id ? "ready" : "missing", id: found.id };
}

/** Quello che serve a chi conduce per costruire le sue azioni, riletto fresco ogni volta. */
interface Now {
  s: MercanteState;
  events: MercanteEvent[];
  secret: Secret;
}

/** Le azioni restituiscono il messaggio d'errore, o null se sono andate. */
export interface MasterActions {
  sell: (playerId: string, cents: number) => Promise<Sale | string>;
  unsold: () => Promise<string | null>;
  /** "E uno…", poi "e due…": lo vedono la TV e i telefoni. */
  count: () => Promise<string | null>;
  setSplit: (split: Split, foolRefund: boolean) => Promise<string | null>;
  /** `split`: la divisione scelta, se non è ancora stata salvata. */
  call: (split?: { split: Split; foolRefund: boolean }) => Promise<string | null>;
  skipCalls: () => Promise<string | null>;
  revealPrize: () => Promise<string | null>;
  /** Scambio detto a voce, registrato da chi conduce. */
  trade: (terms: TradeTerms) => Promise<string | null>;
  acceptTrade: (id: string) => Promise<string | null>;
  closeTrade: (id: string) => Promise<string | null>;
  /** Mostra o ricopre le carte di chi non ha un telefono. */
  show: (playerId: string, cards: number[], shown: boolean) => Promise<string | null>;
  /** Annulla l'ultima cosa fatta o, con `keep`, torna a quel punto dello storico. */
  undo: (keep?: number) => Promise<string | null>;
}

export interface MercanteHandle {
  status: "loading" | "missing" | "error" | "ready";
  snap: Snapshot | null;
  state: MercanteState | null;
  online: boolean;
  /** Un salvataggio è in corso. */
  busy: boolean;
  /** Cosa toglierebbe "annulla"; null se non c'è niente. */
  undoLabel: string | null;
  /** Tutto quello che è successo, dal primo fatto all'ultimo. */
  history: HistoryEntry[];
  master: MasterActions;
  play: (e: PhoneEvent) => Promise<string | null>;
  claim: (playerId: string) => Promise<string | null>;
  /** Il mio personaggio, appena cambiato nell'editor: va nel profilo, quindi su TV e telefoni. */
  saveCharacter: (character: CharacterConfig | null) => Promise<string | null>;
  release: (playerId: string) => Promise<string | null>;
}

export function useMercante(id: string | null): MercanteHandle {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<MercanteHandle["status"]>("loading");
  const [store, setStore] = useState<MercanteStore | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef<Snapshot | null>(null);
  const turn = useRef(0);

  const reload = useCallback(async (): Promise<Snapshot | null> => {
    if (!id) return null;
    const mine = ++turn.current;
    const next = await (await getStore()).load(id, latest.current);
    // una lettura più vecchia arrivata in ritardo non deve coprire quella nuova
    if (mine !== turn.current) return next;
    if (next) replay(next.events); // dati illeggibili: meglio dirlo che mostrare una pagina rotta
    latest.current = next;
    setSnap(next);
    setStatus(next ? "ready" : "missing");
    return next;
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    let stop = () => {};
    const refresh = () => void reload().catch(() => alive && setStatus((s) => (latest.current ? s : "error")));
    void getStore().then((s) => {
      if (!alive) return;
      setStore(s);
      stop = s.subscribe(id, refresh);
      refresh();
    });
    return () => {
      alive = false;
      stop();
    };
  }, [id, reload]);

  const state = useMemo(() => (snap ? replay(snap.events) : null), [snap]);

  /**
   * Un'azione di chi conduce: si parte da quello che ha sullo schermo e, se nel frattempo è
   * arrivato altro, si rilegge e si riprova, ma solo se la partita è ancora allo stesso punto.
   */
  const write = useCallback(
    async (attempt: (now: Now) => Promise<unknown> | void): Promise<string | null> => {
      const seen = latest.current;
      if (!id || !seen) return "Partita non trovata";
      setBusy(true);
      try {
        for (let i = 0; ; i++) {
          const now = i === 0 ? seen : await reload();
          if (!now) return "Partita non trovata";
          if (!now.secret) return "Solo chi conduce può farlo";
          if (masterMoves(now.events) !== masterMoves(seen.events)) return "La partita è già andata avanti da un altro dispositivo";
          try {
            await attempt({ s: replay(now.events), events: now.events, secret: now.secret });
            await reload().catch(() => null);
            return null;
          } catch (e) {
            if (!(e instanceof ConflictError) || i >= 4) throw e;
          }
        }
      } catch (e) {
        void reload().catch(() => null);
        return e instanceof ConflictError ? "Troppe azioni insieme: riprova" : messageOf(e);
      } finally {
        setBusy(false);
      }
    },
    [id, reload],
  );

  const append = useCallback(
    (build: (now: Now) => MercanteEvent[]) =>
      write(async (now) => {
        const added = build(now);
        const after = replay([...now.events, ...added]); // azione non valida: lancia prima di salvare
        await (await getStore()).append(id!, added, now.events.length, after.phase === "fine");
      }),
    [id, write],
  );

  const master = useMemo<MasterActions>(
    () => ({
      sell: async (playerId, cents) => {
        const top = latest.current ? (replay(latest.current.events).bids[0]?.cents ?? 0) : 0;
        let sale: Sale | null = null;
        const error = await append(({ s, events, secret }) => {
          if ((s.bids[0]?.cents ?? 0) !== top) throw new MercanteError("È appena arrivata un'altra offerta: guarda prima di aggiudicare");
          const cards = lotCards(events, secret);
          sale = { lot: s.lot ?? 0, playerId, cents, cards };
          return [{ type: "sold", playerId, cents, cards }];
        });
        return error ?? sale!;
      },
      unsold: () => append(() => [{ type: "unsold" }]),
      count: () => {
        const seen = latest.current ? replay(latest.current.events) : null;
        return append(({ s }) => {
          if ((s.bids[0]?.cents ?? 0) !== (seen?.bids[0]?.cents ?? 0)) throw new MercanteError("È appena arrivata un'altra offerta: il conto ricomincia");
          return s.lot === null || s.count === 2 ? [] : [{ type: "counted", lot: s.lot, n: s.count === 0 ? 1 : 2 }];
        });
      },
      setSplit: (split, foolRefund) => append(() => [{ type: "split_changed", split, foolRefund }]),
      call: (change) =>
        append(({ s, secret }) => [...(change ? [{ type: "split_changed", ...change } as const] : []), { type: "called", card: callsAhead(s, secret)[0] }]),
      skipCalls: () => append(({ s, secret }) => [{ type: "calls_skipped", cards: callsAhead(s, secret) }]),
      revealPrize: () => append(({ s, secret }) => [{ type: "prize_revealed", cards: nextPrizeCards(s, secret) }]),
      trade: (terms) => {
        const tradeId = newId();
        return append(({ s }) => {
          const problem = tradeProblem(s, terms); // il motore lo ignorerebbe in silenzio
          if (problem) throw new MercanteError(problem);
          return [
            { type: "trade_offered", id: tradeId, ...terms },
            { type: "trade_accepted", id: tradeId, playerId: terms.to },
          ];
        });
      },
      acceptTrade: (tradeId) =>
        append(({ s }) => {
          const t = s.trades.find((x) => x.id === tradeId);
          if (!t) throw new MercanteError("Questo scambio non è più possibile");
          return [{ type: "trade_accepted", id: tradeId, playerId: t.to }];
        }),
      closeTrade: (tradeId) =>
        append(({ s }) => {
          const t = s.trades.find((x) => x.id === tradeId);
          return t ? [{ type: "trade_closed", id: tradeId, playerId: t.playerId }] : [];
        }),
      show: (playerId, cards, shown) => append(() => [{ type: "cards_shown", playerId, cards, shown }]),
      undo: (keep) => {
        const seen = undoPoint(latest.current?.events ?? [])?.keep;
        return write(async ({ events }) => {
          const point = undoPoint(events);
          if (!point) return;
          if (point.keep !== seen) throw new MercanteError("È appena arrivato altro: guarda prima di annullare");
          const store = await getStore();
          const to = keep ?? point.keep;
          await store.undo(id!, to, events.length);
          // le carte mostrate o ricoperte nel frattempo restano come le ha volute chi le ha
          const shown = events.slice(to).filter((e) => e.type === "cards_shown");
          if (shown.length > 0) await store.append(id!, shown, to, false).catch(() => null);
        });
      },
    }),
    [append, write, id],
  );

  /** Azioni dal telefono: niente confronto, le mette in fila il database. */
  const simple = useCallback(
    async (fn: (s: MercanteStore) => Promise<void>): Promise<string | null> => {
      setBusy(true);
      try {
        await fn(await getStore());
        await reload().catch(() => null);
        return null;
      } catch (e) {
        void reload().catch(() => null);
        return e instanceof SeatTakenError ? "Questo giocatore è già collegato a un altro telefono" : messageOf(e);
      } finally {
        setBusy(false);
      }
    },
    [reload],
  );
  const play = useCallback((e: PhoneEvent) => simple((s) => s.play(id!, e)), [simple, id]);
  const claim = useCallback(
    (playerId: string) => {
      const name = state?.players.find((p) => p.id === playerId)?.name ?? "";
      return simple((s) => s.claim(id!, playerId, getCharacter(name)));
    },
    [simple, id, state],
  );
  const saveCharacter = useCallback((c: CharacterConfig | null) => simple((s) => s.saveCharacter(c)), [simple]);
  const release = useCallback((playerId: string) => simple((s) => s.release(id!, playerId)), [simple, id]);

  const events = snap?.events;
  const history = useMemo(() => (events && state ? historyOf(events) : []), [events, state]);
  const undoLabel = history.at(-1)?.label ?? null;
  return { status, snap, state, online: store?.online ?? false, busy, undoLabel, history, master, play, claim, saveCharacter, release };
}
