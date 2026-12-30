"use client";

import { useEffect, useRef, useState } from "react";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { usePref } from "@/lib/prefs";
import { isUnlocked, unlock } from "@/lib/sounds";
import type { MercanteEvent, MercanteState } from "./engine";
import { effectsOf, sound, startFairSound, type FairSound } from "./musica";
import { Regia } from "./tavolo3d/regia";
import type { Shown } from "./tavolo3d/scena";

const NEXT = { piano: "forte", forte: "spenti", spenti: "piano" } as const;

/**
 * Dove si suona: ognuno ha la sua scelta. Sul telefono, in una partita vera, si parte in silenzio: la musica la fa la TV,
 * e tanti telefoni nella stessa stanza non andrebbero a tempo.
 */
export type Place = "tv" | "posto" | "prova";

/**
 * Accende musica e suoni della fiera finché è a schermo, e a ogni tocco cambia volume. Il browser li lascia partire solo
 * dopo un tocco: finché non arriva, il pulsante lo dice.
 */
export function SoundButton({ where, hushed = false, className, label = false }: { where: Place; /** Musica bassa: si sta scoprendo qualcosa. */ hushed?: boolean; className: string; label?: boolean }) {
  const [volume, setVolume] = usePref(`mercante-suoni-${where}`, where === "posto" ? "spenti" : "piano", ["piano", "forte", "spenti"] as const);
  const [ready, setReady] = useState(isUnlocked);
  const playing = useRef<FairSound | null>(null), button = useRef<HTMLButtonElement>(null);
  const on = volume !== "spenti";

  useEffect(() => {
    if (ready || !on) return;
    // Sul pulsante ci pensa il pulsante: se no lo stesso tocco accenderebbe la musica e ne cambierebbe il volume.
    const wake = (e: Event) => {
      if (!button.current?.contains(e.target as Node)) void unlock().then(setReady);
    };
    // Su iPhone l'audio parte solo quando il dito si alza.
    document.addEventListener("pointerup", wake);
    document.addEventListener("keydown", wake);
    return () => {
      document.removeEventListener("pointerup", wake);
      document.removeEventListener("keydown", wake);
    };
  }, [ready, on]);
  useEffect(() => {
    if (!ready || !on) return;
    playing.current = startFairSound("piano");
    return () => {
      playing.current?.stop();
      playing.current = null;
    };
  }, [ready, on]);
  useEffect(() => {
    if (volume !== "spenti") playing.current?.setVolume(volume);
  }, [ready, volume]);
  useEffect(() => playing.current?.duck(hushed), [ready, on, hushed]);

  const waiting = on && !ready, Icon = !on || waiting ? VolumeX : volume === "piano" ? Volume1 : Volume2;
  return (
    <button
      ref={button}
      onClick={() => {
        if (waiting) return void unlock().then(setReady);
        setVolume(NEXT[volume]);
        if (!on) void unlock().then(setReady);
      }}
      aria-label={waiting ? "Tocca per la musica" : on ? `Musica: ${volume}` : "Musica spenta"}
      className={className}
    >
      <Icon className="h-[1.2em] w-[1.2em] shrink-0" />
      {label && "Musica"}
    </button>
  );
}

/** I suoni di quello che la fiera in 3D sta mostrando, nel momento in cui lo mostra. */
export function useShownSounds({ moment, open, beat, state }: Shown) {
  useEffect(() => {
    if (moment) effectsOf(moment, open).forEach((e) => sound(e));
    // Un momento nuovo ha sempre un `beat` nuovo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, open]);
  useCountSound(state);
}
/** Gli stessi suoni per la vista normale, dove le cose si vedono appena succedono. */
export function useEventSounds(events: MercanteEvent[] | undefined, state: MercanteState | null, on: boolean) {
  const regia = useRef<Regia | null>(null);
  useEffect(() => {
    if (!events || !on) return void (regia.current = null);
    if (!regia.current) return void (regia.current = new Regia(events));
    regia.current.sync(events);
    let last = null;
    for (let s = regia.current.next(); s; s = regia.current.next()) if (s !== "salta") last = s.moment;
    effectsOf(last, true, true).forEach((e) => sound(e));
  }, [events, on]);
  useCountSound(on ? state : null);
}
/** "E uno…", "e due…": un colpo di martelletto. */
function useCountSound(state: MercanteState | null) {
  const count = state?.count ?? 0;
  useEffect(() => {
    if (count > 0) sound("colpo");
  }, [count]);
}
/** La musica si abbassa mentre si gira una carta o un premio. */
export const hushedBy = ({ moment }: Shown) => moment?.kind === "premio" || moment?.kind === "uscita";
