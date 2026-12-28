"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { PlayerId } from "@/engine";
import { parseFans, type Fan } from "./fans";
import { isReaction, type ReactionId } from "./reactions";
import { ensureUser, getSupabase, isSupabaseConfigured } from "./supabase";

/** Quanto aspettare tra una propria reazione e la successiva. */
export const REACTION_COOLDOWN_MS = 3000;
/** Chi riceve non si fida: di ognuno ne passa una ogni tanto, anche se ne arrivano di più. */
const PLAYER_GAP_MS = 1500;

/** Il filo tra i dispositivi di una partita: quello vero è di Supabase, i test ne mettono uno finto. */
export type OpenReactions = (
  gameId: string,
  onPayload: (payload: unknown) => void,
  /** Chi c'è in platea adesso, così come lo dicono gli altri dispositivi (compreso chi si è seduto da qui). */
  onFans: (fans: unknown[]) => void,
) => {
  /** false se in questo momento non è collegato: non è partito niente. */
  send: (payload: { playerId: PlayerId; reaction: ReactionId }) => boolean;
  /** Mi siedo in platea (o cambio nome e personaggio); null = mi alzo. Se cade la rete ci si risiede da soli. */
  sit: (fan: Fan | null) => void;
  close: () => void;
};

/**
 * Canale "broadcast" pubblico di Supabase: nessuna tabella, il messaggio arriva solo a chi è collegato.
 * Se cade la rete o il telefono va in standby, realtime-js si ricollega e rientra nel canale da solo;
 * non lo fa se è il server a chiudere il canale (CLOSED, es. accesso scaduto): lì se ne apre uno nuovo.
 */
export function supabaseReactions(sb: SupabaseClient, user: () => Promise<string>, retryMs = 3000): OpenReactions {
  return (gameId, onPayload, onFans) => {
    let closed = false;
    let seated: Fan | null = null;
    let channel: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      channel = null;
      if (!closed) onFans([]);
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
      const ch = sb.channel(`reazioni:${gameId}`);
      channel = ch
        .on("broadcast", { event: "reazione" }, (message) => onPayload(message.payload))
        .on("presence", { event: "sync" }, () => onFans(Object.values(ch.presenceState()).flat()))
        .subscribe((status) => {
          if (status === "CLOSED") again();
          // anche dopo una riconnessione: per il server me n'ero andato
          else if (status === "SUBSCRIBED" && seated) void ch.track({ ...seated });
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
      sit(fan) {
        seated = fan;
        if (channel?.state !== "joined") return; // ci pensa SUBSCRIBED
        void (fan ? channel.track({ ...fan }) : channel.untrack());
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

const NOBODY: Fan[] = [];

/**
 * Le reazioni della partita, da telefono a TV, e chi la guarda dalla platea: passano e basta, non si
 * salvano da nessuna parte. `gameId` null = scollegato. `onReaction` arriva per quelle degli altri
 * dispositivi, mai per le proprie: con l'id di un giocatore o di uno spettatore (isFanId).
 * `me`: mi siedo in platea anch'io.
 */
export function useReactions(
  gameId: string | null,
  onReaction?: (id: string, reaction: ReactionId) => void,
  me: Fan | null = null,
): {
  /** false se non è partita: non ancora collegati, o troppo presto dopo la precedente. */
  send: (id: string, reaction: ReactionId) => boolean;
  /** Chi c'è in platea, in ordine di arrivo. */
  fans: Fan[];
} {
  const [crowd, setCrowd] = useState<{ gameId: string; key: string; fans: Fan[] } | null>(null);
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
    }, (raw) => {
      // La presenza riavvisa anche quando non è cambiato niente: l'elenco resta lo stesso.
      const fans = parseFans(raw), key = JSON.stringify(fans);
      setCrowd((was) => (was?.gameId === gameId && was.key === key ? was : { gameId, key, fans }));
    });
    channel.current = mine;
    return () => {
      channel.current = null;
      mine.close();
      setCrowd(null);
    };
  }, [gameId]);

  // dopo l'effetto che apre il canale: a ogni canale nuovo ci si risiede
  const seat = me && JSON.stringify(me);
  useEffect(() => {
    channel.current?.sit(seat ? (JSON.parse(seat) as Fan) : null);
  }, [gameId, seat]);

  const send = useCallback((playerId: PlayerId, reaction: ReactionId) => {
    const now = Date.now();
    if (now - sentAt.current < REACTION_COOLDOWN_MS || !channel.current?.send({ playerId, reaction })) return false;
    sentAt.current = now;
    return true;
  }, []);

  return { send, fans: crowd && crowd.gameId === gameId ? crowd.fans : NOBODY };
}
