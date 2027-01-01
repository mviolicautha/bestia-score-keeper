"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { ensureUser, getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { Aim } from "./regia";
import type { Point } from "./table";

/** Quante volte al secondo parte la propria mira, al massimo. */
const GAP_MS = 120;
const isPoint = (p: unknown): p is Point => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "number" && Number.isFinite(x));

/** La mira arrivata da un altro telefono, se è fatta bene. */
export function parseAim(raw: unknown): { playerId: string; aim: Aim } | null {
  const { playerId, dir, pull, spin, place } = (raw ?? {}) as Record<string, unknown>;
  if (typeof playerId !== "string" || !isPoint(dir) || Math.abs(Math.hypot(...dir) - 1) > 0.01 || typeof pull !== "number" || !(pull >= 0 && pull <= 1)) return null;
  return { playerId, aim: { dir, pull, spin: isPoint(spin) ? spin : [0, 0], ...(isPoint(place) && { place }) } };
}

/**
 * La mira in diretta, da telefono a telefono e alla TV: gli altri vedono l'omino girare attorno al tavolo mentre ci si
 * pensa. Passa e basta, non si salva; se non arriva, il tiro si vede lo stesso.
 */
export function useLiveAim(gameId: string | null, onAim: (playerId: string, aim: Aim) => void) {
  const channel = useRef<RealtimeChannel | null>(null);
  const sentAt = useRef(0), later = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useEffectEvent(onAim);
  useEffect(() => {
    if (!gameId || !isSupabaseConfigured) return;
    const sb = getSupabase();
    let closed = false;
    void (async () => {
      await ensureUser();
      const { data } = await sb.auth.getSession();
      if (data.session) await sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      channel.current = sb.channel(`biliardo-mira:${gameId}`).on("broadcast", { event: "mira" }, ({ payload }) => {
        const got = parseAim(payload);
        if (got) notify(got.playerId, got.aim);
      }).subscribe();
    })().catch(() => {
      /* senza diretta si vede il tiro quando parte */
    });
    return () => {
      closed = true;
      clearTimeout(later.current);
      if (channel.current) void sb.removeChannel(channel.current);
      channel.current = null;
    };
  }, [gameId]);

  return useCallback((playerId: string, aim: Aim) => {
    const send = () => {
      sentAt.current = Date.now();
      if (channel.current?.state === "joined") void channel.current.send({ type: "broadcast", event: "mira", payload: { playerId, ...aim } });
    };
    clearTimeout(later.current);
    const wait = sentAt.current + GAP_MS - Date.now();
    if (wait <= 0) send();
    else later.current = setTimeout(send, wait); // l'ultima posizione arriva sempre
  }, []);
}
