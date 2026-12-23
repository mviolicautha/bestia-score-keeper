"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { PlayerId } from "@/engine";
import { isReaction, type ReactionId } from "./reactions";
import { ensureUser, getSupabase, isSupabaseConfigured } from "./supabase";

/** Quanto aspettare tra una propria reazione e la successiva. */
export const REACTION_COOLDOWN_MS = 3000;
/** Chi riceve non si fida: di ogni giocatore ne passa una ogni tanto, anche se ne arrivano di più. */
const PLAYER_GAP_MS = 1500;

/** Il filo tra i dispositivi di una partita: quello vero è di Supabase, i test ne mettono uno finto. */
export type OpenReactions = (gameId: string, onPayload: (payload: unknown) => void) => {
  /** false se in questo momento non è collegato: non è partito niente. */
  send: (payload: { playerId: PlayerId; reaction: ReactionId }) => boolean;
  close: () => void;
};

/**
 * Canale "broadcast" pubblico di Supabase: nessuna tabella, il messaggio arriva solo a chi è collegato.
 * Se cade la rete o il telefono va in standby, realtime-js si ricollega e rientra nel canale da solo;
 * non lo fa se è il server a chiudere il canale (CLOSED, es. accesso scaduto): lì se ne apre uno nuovo.
 */
export function supabaseReactions(sb: SupabaseClient, user: () => Promise<string>, retryMs = 3000): OpenReactions {
  return (gameId, onPayload) => {
    let closed = false;
    let channel: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      channel = null;
      if (!closed) retry = setTimeout(() => void open(), retryMs);
    };
    const open = async () => {
      try {
        await user();
        const { data } = await sb.auth.getSession();
        if (data.session) await sb.realtime.setAuth(data.session.access_token);
      } catch {
        return again();
      }
      if (closed) return;
      // Il nome è uguale per tutti, quindi una sola iscrizione alla volta per pagina: con il canale già
      // aperto sb.channel() ridarebbe lo stesso. Riaprire subito dopo close() va bene: removeChannel lo
      // toglie dall'elenco all'istante, senza aspettare la risposta del server.
      channel = sb
        .channel(`reazioni:${gameId}`)
        .on("broadcast", { event: "reazione" }, (message) => onPayload(message.payload))
        .subscribe((status) => {
          if (status === "CLOSED") again();
        });
    };
    void open();
    return {
      send(payload) {
        // finché non è nel canale (o mentre si ricollega) channel.send() ripiegherebbe su una chiamata REST
        if (channel?.state !== "joined" || !sb.realtime.isConnected()) return false;
        void channel.send({ type: "broadcast", event: "reazione", payload });
        return true;
      },
      close() {
        closed = true;
        clearTimeout(retry);
        if (channel) void sb.removeChannel(channel);
      },
    };
  };
}

let transport: OpenReactions | null = null;

/** null se Supabase non è configurato (app solo locale): non c'è nessuno con cui scambiarsele. */
function getTransport(): OpenReactions | null {
  if (!transport && isSupabaseConfigured) transport = supabaseReactions(getSupabase(), () => ensureUser());
  return transport;
}

/** Solo per i test. */
export function setReactionsForTests(t: OpenReactions | null) {
  transport = t;
}

/**
 * Le reazioni della partita, da telefono a TV: passano e basta, non si salvano da nessuna parte.
 * `gameId` null = scollegato. `onReaction` arriva per quelle degli altri dispositivi, mai per le proprie.
 */
export function useReactions(gameId: string | null, onReaction?: (playerId: PlayerId, reaction: ReactionId) => void): {
  /** false se non è partita: non ancora collegati, o troppo presto dopo la precedente. */
  send: (playerId: PlayerId, reaction: ReactionId) => boolean;
} {
  const channel = useRef<ReturnType<OpenReactions> | null>(null);
  const sentAt = useRef(-Infinity);
  const notify = useEffectEvent((playerId: PlayerId, reaction: ReactionId) => onReaction?.(playerId, reaction));

  useEffect(() => {
    const open = getTransport();
    if (!gameId || !open) return;
    const lastOf = new Map<PlayerId, number>();
    const mine = open(gameId, (payload) => {
      const { playerId, reaction } = (payload ?? {}) as Record<string, unknown>;
      if (typeof playerId !== "string" || !isReaction(reaction)) return;
      const now = Date.now();
      if (now - (lastOf.get(playerId) ?? -Infinity) < PLAYER_GAP_MS) return;
      lastOf.set(playerId, now);
      notify(playerId, reaction);
    });
    channel.current = mine;
    return () => {
      channel.current = null;
      mine.close();
    };
  }, [gameId]);

  const send = useCallback((playerId: PlayerId, reaction: ReactionId) => {
    const now = Date.now();
    if (now - sentAt.current < REACTION_COOLDOWN_MS || !channel.current?.send({ playerId, reaction })) return false;
    sentAt.current = now;
    return true;
  }, []);

  return { send };
}
