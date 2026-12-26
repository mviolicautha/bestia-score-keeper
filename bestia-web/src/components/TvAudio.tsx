"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Megaphone, MegaphoneOff, Music2, Settings2, Sparkles, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { usePref } from "@/lib/prefs";
import { isUnlocked, play, unlock } from "@/lib/sounds";
import { startMusic, type Music, type MusicVolume } from "@/lib/music";
import { GOOD_VOICE, say, shortVoiceName, stopVoice, unlockVoice, useItalianVoices, voiceScore, voiceSupported, type VoiceOptions } from "@/lib/announcer";

const VOLUMES: readonly MusicVolume[] = ["basso", "medio", "alto"];

/**
 * L'audio della TV: suoni dei momenti, musica di sottofondo e annunciatore, scelti una volta su questo dispositivo.
 * Il browser fa partire l'audio solo dopo un tocco, quindi "attivo" vuol dire anche sbloccato.
 */
export function useTvAudio() {
  const [soundPref, setSoundPref] = usePref("tv-suoni", "off", ["on", "off"] as const);
  const [unlocked, setUnlocked] = useState(false);
  const soundOn = soundPref === "on" && (unlocked || isUnlocked());
  // l'annunciatore parla solo con i suoni attivi, ma si può zittire a parte
  const [voicePref, setVoicePref] = usePref("tv-voce", "on", ["on", "off"] as const);
  const canSpeak = voiceSupported();
  const voiceOn = soundOn && voicePref === "on" && canSpeak;
  // la voce: quella scelta, o la migliore italiana del dispositivo
  const voices = useItalianVoices();
  const [voiceName, setVoiceName] = usePref("tv-voce-nome", "", ["", ...voices.map((v) => v.name)]);
  const voice = voices.find((v) => v.name === voiceName) ?? voices[0] ?? null;
  // frasi complete (con prese in giro e importi) o brevi («Bestia per Luca!»)
  const [phrases, setPhrases] = usePref("tv-voce-frasi", "complete", ["complete", "brevi"] as const);
  /** Per i momenti: come parla l'annunciatore, null se è zitto. */
  const voiceOptions: VoiceOptions | null = voiceOn ? { name: voice?.name, short: phrases === "brevi" } : null;

  // musica di sottofondo: spenta finché non la si sceglie, e solo con i suoni attivi
  const [musicPref, setMusicPref] = usePref("tv-musica", "off", ["on", "off"] as const);
  const [musicVolume, setMusicVolume] = usePref<MusicVolume>("tv-musica-volume", "medio", VOLUMES);
  const musicOn = soundOn && musicPref === "on";
  // la ballerina sul tavolo 3D accompagna la musica, ma si può mandare a riposo
  const [dancerPref, setDancerPref] = usePref("tv-ballerina", "on", ["on", "off"] as const);
  // e così la moto in palio
  const [prizePref, setPrizePref] = usePref("tv-moto", "on", ["on", "off"] as const);
  const setMusicOn = (on: boolean) => setMusicPref(on ? "on" : "off");

  /** Accende tutto l'audio (da chiamare dentro un clic). */
  async function enable() {
    unlockVoice();
    const ok = await unlock();
    setUnlocked(ok);
    setSoundPref("on");
    if (ok) play("win");
  }
  function disable() {
    stopVoice();
    setSoundPref("off");
  }
  function setVoiceOn(on: boolean) {
    if (!on) {
      stopVoice();
      return setVoicePref("off");
    }
    unlockVoice();
    setVoicePref("on");
    say(["Annunciatore pronto!"], voice?.name);
  }
  function choosePhrases(p: "complete" | "brevi") {
    setPhrases(p);
    say(p === "brevi" ? ["Bestia per Luca!"] : ["Bestia!", "Luca fa il bis. Nessuno l'aveva chiesto."], voice?.name);
  }
  function chooseVoice(name: string) {
    setVoiceName(name);
    say([`Ciao, sono ${shortVoiceName(name)}.`], name);
  }

  return { soundPref, soundOn, voiceOn, canSpeak, voices, voice, phrases, voiceOptions, musicOn, musicVolume, dancerOn: dancerPref === "on", setDancerOn: (on: boolean) => setDancerPref(on ? "on" : "off"), prizeOn: prizePref === "on", setPrizeOn: (on: boolean) => setPrizePref(on ? "on" : "off"), setMusicOn, setMusicVolume, enable, disable, setVoiceOn, choosePhrases, chooseVoice };
}

export type TvAudio = ReturnType<typeof useTvAudio>;

/** Suona la musica finché la partita è a schermo (`playing`), più piano durante le scenette (`ducked`). */
export function useTvMusic({ musicOn, musicVolume }: Pick<TvAudio, "musicOn" | "musicVolume">, playing: boolean, ducked: boolean) {
  const music = useRef<Music | null>(null);
  const on = musicOn && playing;
  useEffect(() => {
    if (!on) return;
    music.current = startMusic(musicVolume);
    return () => {
      music.current?.stop();
      music.current = null;
    };
    // il volume cambia qui sotto, senza ricominciare il brano
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  useEffect(() => music.current?.setVolume(musicVolume), [on, musicVolume]);
  useEffect(() => music.current?.duck(ducked), [on, ducked]);
}

const chip = "flex items-center gap-[0.4em] rounded-full px-[0.9em] py-[0.35em] text-[0.8em] font-bold ring-1 transition";

/**
 * Nell'intestazione della TV: con l'audio spento il pulsante per attivarlo, altrimenti "Audio" che
 * apre le impostazioni (musica, voce, annunciatore, spegnere tutto).
 */
export function TvAudioButton({ audio }: { audio: TvAudio }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // si chiude toccando fuori o con Esc (anche dal telecomando)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!audio.soundOn) {
    return (
      <button onClick={() => void audio.enable()} className={`${chip} bg-gold-400/15 text-gold-400 ring-gold-400/40`} aria-pressed={false}>
        <VolumeX className="h-[1.1em] w-[1.1em]" />
        {audio.soundPref === "on" ? "Tocca per i suoni" : "Attiva i suoni"}
      </button>
    );
  }

  const { voice } = audio;
  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen((o) => !o)} className={`${chip} bg-night-800 text-white/70 ring-white/10`} aria-expanded={open} aria-haspopup="dialog">
        <Volume2 className="h-[1.1em] w-[1.1em]" />
        Audio
        {audio.voiceOn && voice ? <span className="font-semibold text-white/45">· voce {shortVoiceName(voice.name)}</span> : null}
        <Settings2 className="h-[1em] w-[1em] text-white/40" />
      </button>

      {open && (
        <div role="dialog" aria-label="Impostazioni audio" className="absolute right-0 top-[calc(100%+0.5em)] z-40 w-[22em] rounded-[1em] bg-night-800 p-[1em] text-[0.8em] shadow-2xl ring-1 ring-white/10">
          <div className="mb-[0.8em] flex items-center justify-between">
            <p className="text-[1.1em] font-black">Audio</p>
            <button onClick={() => setOpen(false)} className="rounded-full p-[0.2em] text-white/50 hover:text-white" aria-label="Chiudi">
              <X className="h-[1.2em] w-[1.2em]" />
            </button>
          </div>

          <button
            onClick={() => audio.setMusicOn(!audio.musicOn)}
            className="flex w-full items-center gap-[0.6em] rounded-[0.7em] px-[0.7em] py-[0.5em] text-left hover:bg-white/5"
            role="switch"
            aria-checked={audio.musicOn}
          >
            <Music2 className={`h-[1.2em] w-[1.2em] ${audio.musicOn ? "text-gold-400" : "text-white/40"}`} />
            <span className="flex-1">
              <span className="block font-bold">Musica di sottofondo</span>
              <span className="block text-[0.85em] text-white/50">Jazz lento da locale notturno</span>
            </span>
            <Toggle on={audio.musicOn} />
          </button>
          {audio.musicOn && (
            <div role="radiogroup" aria-label="Volume della musica" className="mx-[0.7em] mb-[0.6em] mt-[0.3em] grid grid-cols-3 gap-[0.3em] rounded-[0.7em] bg-white/5 p-[0.25em]">
              {VOLUMES.map((v) => (
                <button
                  key={v}
                  role="radio"
                  aria-checked={audio.musicVolume === v}
                  onClick={() => audio.setMusicVolume(v)}
                  className={`rounded-[0.5em] py-[0.35em] text-center font-bold capitalize transition ${audio.musicVolume === v ? "bg-gold-400 text-night-950" : "text-white/70 hover:bg-white/5"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          )}
          {/* gli spettacoli sul fondo del tavolo 3D: affiancati, se no il pannello non ci sta in altezza */}
          {audio.musicOn && (
            <div role="group" aria-label="Sul tavolo 3D" className="mx-[0.7em] mb-[0.4em] grid grid-cols-2 gap-[0.3em]">
              {[
                { label: "Ballerina", icon: Sparkles, on: audio.dancerOn, set: audio.setDancerOn },
                { label: "Moto in palio", icon: Trophy, on: audio.prizeOn, set: audio.setPrizeOn },
              ].map(({ label, icon: Icon, on, set }) => (
                <button
                  key={label}
                  onClick={() => set(!on)}
                  role="switch"
                  aria-checked={on}
                  className={`flex items-center justify-center gap-[0.4em] whitespace-nowrap rounded-[0.7em] py-[0.5em] font-bold ring-1 transition ${on ? "bg-gold-400/15 text-gold-400 ring-gold-400/40" : "text-white/50 ring-white/10 hover:bg-white/5"}`}
                >
                  <Icon className="h-[1.1em] w-[1.1em]" />
                  {label}
                </button>
              ))}
            </div>
          )}

          {audio.canSpeak && (
            <>
              <button
                onClick={() => audio.setVoiceOn(!audio.voiceOn)}
                className="flex w-full items-center gap-[0.6em] rounded-[0.7em] px-[0.7em] py-[0.5em] text-left hover:bg-white/5"
                role="switch"
                aria-checked={audio.voiceOn}
              >
                {audio.voiceOn ? <Megaphone className="h-[1.2em] w-[1.2em] text-gold-400" /> : <MegaphoneOff className="h-[1.2em] w-[1.2em] text-white/40" />}
                <span className="flex-1">
                  <span className="block font-bold">Annunciatore</span>
                  <span className="block text-[0.85em] text-white/50">Dice i nomi e legge le prese in giro</span>
                </span>
                <Toggle on={audio.voiceOn} />
              </button>

              <p className="mt-[0.8em] px-[0.7em] text-[0.75em] font-bold uppercase tracking-[0.15em] text-white/40">Frasi</p>
              <div role="radiogroup" aria-label="Frasi dell'annunciatore" className={`mx-[0.7em] mt-[0.3em] grid grid-cols-2 gap-[0.3em] rounded-[0.7em] bg-white/5 p-[0.25em] ${audio.voiceOn ? "" : "pointer-events-none opacity-40"}`}>
                {(
                  [
                    ["complete", "Complete", "con le prese in giro"],
                    ["brevi", "Brevi", "«Bestia per Luca!»"],
                  ] as const
                ).map(([value, label, hint]) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={audio.phrases === value}
                    disabled={!audio.voiceOn}
                    onClick={() => audio.choosePhrases(value)}
                    className={`rounded-[0.5em] px-[0.5em] py-[0.35em] text-center transition ${audio.phrases === value ? "bg-gold-400 text-night-950" : "text-white/70 hover:bg-white/5"}`}
                  >
                    <span className="block font-bold">{label}</span>
                    <span className={`block text-[0.8em] ${audio.phrases === value ? "text-night-950/70" : "text-white/40"}`}>{hint}</span>
                  </button>
                ))}
              </div>

              <p className="mt-[0.8em] px-[0.7em] text-[0.75em] font-bold uppercase tracking-[0.15em] text-white/40">Voce</p>
              {audio.voices.length === 0 ? (
                <p className="px-[0.7em] py-[0.4em] text-white/60">Nessuna voce italiana su questo dispositivo: apri la TV con Edge.</p>
              ) : (
                <ul className={`mt-[0.2em] max-h-[12em] overflow-y-auto ${audio.voiceOn ? "" : "pointer-events-none opacity-40"}`}>
                  {audio.voices.map((v) => {
                    const chosen = v.name === voice?.name;
                    return (
                      <li key={v.name}>
                        <button
                          onClick={() => audio.chooseVoice(v.name)}
                          title={v.name}
                          className="flex w-full items-center gap-[0.6em] rounded-[0.7em] px-[0.7em] py-[0.4em] text-left hover:bg-white/5"
                          aria-pressed={chosen}
                          disabled={!audio.voiceOn}
                        >
                          <Check className={`h-[1.1em] w-[1.1em] ${chosen ? "text-gold-400" : "invisible"}`} />
                          <span className="flex-1 font-semibold">{shortVoiceName(v.name)}</span>
                          <span className="text-[0.85em] text-white/40">{voiceScore(v) >= GOOD_VOICE ? "naturale" : "base"}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {voice && voiceScore(voice) < GOOD_VOICE && <p className="mt-[0.4em] px-[0.7em] text-[0.85em] text-white/50">Qui ci sono solo voci base: con Edge sono molto migliori.</p>}
            </>
          )}

          <button
            onClick={() => {
              setOpen(false);
              audio.disable();
            }}
            className="mt-[1em] flex w-full items-center justify-center gap-[0.5em] rounded-[0.7em] bg-white/5 py-[0.6em] font-bold text-white/80 ring-1 ring-white/10 hover:bg-white/10"
          >
            <VolumeX className="h-[1.1em] w-[1.1em]" />
            Disattiva tutto l&apos;audio
          </button>
        </div>
      )}
    </div>
  );
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`relative h-[1.3em] w-[2.3em] shrink-0 rounded-full transition ${on ? "bg-gold-400" : "bg-white/15"}`} aria-hidden>
      <span className={`absolute top-[0.15em] h-[1em] w-[1em] rounded-full bg-white shadow transition-all ${on ? "left-[1.15em]" : "left-[0.15em]"}`} />
    </span>
  );
}
