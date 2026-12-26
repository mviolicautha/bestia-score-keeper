import { context } from "./sounds";

/**
 * Musica di sottofondo della TV: un trio da sala da casinò (contrabbasso, piano elettrico, spazzole)
 * con un vibrafono che ogni tanto accenna una frase. È composta e suonata al volo come gli altri
 * suoni: nessun file da scaricare e nessun diritto d'autore. Non si ripete uguale a ogni giro.
 */

export type MusicVolume = "basso" | "medio" | "alto";
export type Instrument = "bass" | "keys" | "vibes" | "ride" | "brush";

/** Una nota: inizio e durata in movimenti dall'inizio della battuta, altezza MIDI (0 per le percussioni). */
export interface Note {
  instrument: Instrument;
  beat: number;
  beats: number;
  midi: number;
  gain: number;
}

const BPM = 104;
const BEAT = 60 / BPM;
export const BAR_SECONDS = 4 * BEAT;
/** L'ottavo in levare, "swingato": cade a due terzi del movimento. */
const SWING = 2 / 3;

type Quality = "maj" | "min" | "dom";
/** Terza, quinta o sesta, settima e nona: la fondamentale la suona il contrabbasso. */
const COLOR: Record<Quality, number[]> = { maj: [4, 7, 9, 14], min: [3, 7, 10, 14], dom: [4, 9, 10, 14] };
const FIFTH = 7;

const A: [number, Quality][] = [[5, "maj"], [2, "dom"], [7, "min"], [0, "dom"], [9, "min"], [2, "dom"], [7, "min"], [0, "dom"]];
const B: [number, Quality][] = [[0, "min"], [5, "dom"], [10, "maj"], [10, "maj"], [2, "min"], [7, "dom"], [7, "min"], [0, "dom"]];
/** Il giro: 32 battute, AABA in fa. */
const FORM = [...A, ...A, ...B, ...A];
export const FORM_BARS = FORM.length;

/** Casualità ripetibile tra 0 e 1: la stessa battuta suona sempre uguale. */
function chance(bar: number, salt: number): number {
  let h = Math.imul(bar + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

/** Porta una nota nell'ottava che parte da `low`. */
const within = (note: number, low: number) => low + ((((note - low) % 12) + 12) % 12);

const COMPS = [
  [0, 1 + SWING],
  [SWING, 3],
  [1 + SWING, 3 + SWING],
  [0, 2 + SWING],
];
const PHRASES = [
  [0, SWING, 1, 2],
  [SWING, 1, 1 + SWING, 3],
  [0, 1 + SWING, 2 + SWING],
  [1, 1 + SWING, 2, 2 + SWING, 3],
];

/** Le note della battuta `bar` (0, 1, 2… all'infinito). */
export function composeBar(bar: number): Note[] {
  const [root, quality] = FORM[bar % FORM_BARS];
  const [nextRoot] = FORM[(bar + 1) % FORM_BARS];
  const color = COLOR[quality];
  const notes: Note[] = [];

  // contrabbasso che cammina: fondamentale, due note dell'accordo, e un semitono verso il prossimo
  const low = within(root, 33);
  const third = low + color[0];
  const fifth = low + FIFTH;
  const target = within(nextRoot, 33);
  const middle = chance(bar, 1) < 0.5 ? [third, fifth] : [fifth, third];
  [low, ...middle, target + (chance(bar, 2) < 0.5 ? 1 : -1)].forEach((midi, beat) =>
    notes.push({ instrument: "bass", beat, beats: 0.9, midi, gain: beat === 0 ? 0.3 : 0.25 }),
  );

  // piano elettrico: due accordi per battuta, in posti diversi
  const comp = COMPS[Math.floor(chance(bar, 3) * COMPS.length)];
  for (const beat of comp) {
    for (const c of color) notes.push({ instrument: "keys", beat, beats: 1.4, midi: within(root + c, 54), gain: 0.045 });
  }

  // spazzole: piatto sui movimenti col levare swingato, colpetto sul 2 e sul 4
  for (let beat = 0; beat < 4; beat++) {
    notes.push({ instrument: "ride", beat, beats: 0.3, midi: 0, gain: beat % 2 ? 0.035 : 0.025 });
    if (beat % 2) {
      notes.push({ instrument: "ride", beat: beat + SWING, beats: 0.2, midi: 0, gain: 0.018 });
      notes.push({ instrument: "brush", beat, beats: 0.35, midi: 0, gain: 0.05 });
    }
  }

  // vibrafono: un giro sì e uno no, due battute di frase e due di respiro
  const chorus = Math.floor(bar / FORM_BARS);
  if (chorus % 2 === 0 && bar % 4 < 2) {
    const scale = [0, 12].flatMap((o) => color.map((c) => within(root + c, 67) + o)).sort((x, y) => x - y);
    const phrase = PHRASES[Math.floor(chance(bar, 4) * PHRASES.length)];
    let step = 2 + Math.floor(chance(bar, 5) * 3);
    phrase.forEach((beat, i) => {
      notes.push({ instrument: "vibes", beat, beats: i === phrase.length - 1 ? 2.5 : 1.2, midi: scale[step], gain: 0.07 });
      step = Math.min(scale.length - 2, Math.max(0, step + (chance(bar, 6 + i) < 0.5 ? -1 : 1)));
    });
  }
  return notes;
}

// --- il suono -----------------------------------------------------------------------------------

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function voice(c: BaseAudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** Prepara gli strumenti su un'uscita; la funzione restituita suona una battuta dall'istante dato. */
export function createBand(c: BaseAudioContext, out: AudioNode): (notes: Note[], at: number) => void {
  // filtri e rumore sono condivisi da tutte le note: sulla TV conta restare leggeri
  const bassTone = c.createBiquadFilter();
  bassTone.type = "lowpass";
  bassTone.frequency.value = 700;
  bassTone.connect(out);
  const cymbal = c.createBiquadFilter();
  cymbal.type = "highpass";
  cymbal.frequency.value = 6500;
  cymbal.connect(out);
  const snare = c.createBiquadFilter();
  snare.type = "bandpass";
  snare.frequency.value = 2400;
  snare.Q.value = 0.6;
  snare.connect(out);
  const hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  return (notes, start) => {
    for (const n of notes) {
      const at = start + n.beat * BEAT;
      const dur = n.beats * BEAT;
      if (n.instrument === "ride" || n.instrument === "brush") {
        const src = c.createBufferSource();
        const g = c.createGain();
        src.buffer = hiss;
        g.gain.setValueAtTime(n.gain, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        src.connect(g).connect(n.instrument === "ride" ? cymbal : snare);
        src.start(at, (n.beat * 0.13) % 0.5, dur);
      } else if (n.instrument === "bass") {
        voice(c, bassTone, hz(n.midi), at, dur, n.gain, "triangle");
      } else {
        // fondamentale morbida più un armonico che si spegne subito: il "ding" del martelletto
        voice(c, out, hz(n.midi), at, dur, n.gain);
        voice(c, out, hz(n.midi) * (n.instrument === "vibes" ? 4 : 2), at, dur * 0.35, n.gain * 0.25);
      }
    }
  };
}

/** Sotto agli effetti: quelli più delicati (la vincita) sono molto più piano della musica a piena forza. */
const LEVEL: Record<MusicVolume, number> = { basso: 0.12, medio: 0.25, alto: 0.5 };
/** Quanto resta della musica mentre c'è una scenetta o parla l'annunciatore. */
const DUCK = 0.2;
/** Le battute si preparano in anticipo: se la pagina rallenta la musica non si interrompe. */
const AHEAD_SECONDS = 1.5;
const TICK_MS = 250;
const FADE_SECONDS = 0.6;

export interface Music {
  setVolume(volume: MusicVolume): void;
  /** Abbassa la musica (scenetta a schermo) o la riporta su. */
  duck(on: boolean): void;
  stop(): void;
}

const speaking = () => "speechSynthesis" in window && window.speechSynthesis.speaking;

/** Fa partire la musica; null se il browser non ha ancora sbloccato l'audio. */
export function startMusic(volume: MusicVolume): Music | null {
  const c = context();
  if (!c || c.state !== "running") return null;
  const master = c.createGain();
  master.gain.value = 0;
  master.connect(c.destination);
  const playBar = createBand(c, master);

  let level = LEVEL[volume];
  let ducked = false;
  let bar = 0;
  let next = c.currentTime + 0.1;
  const setGain = (value: number) => master.gain.setTargetAtTime(value, c.currentTime, FADE_SECONDS / 3);

  function tick() {
    setGain(level * (ducked || speaking() ? DUCK : 1));
    // dopo una lunga pausa (TV in standby) si riparte da adesso, senza recuperare le battute perse
    if (next < c!.currentTime) next = c!.currentTime + 0.1;
    while (next < c!.currentTime + AHEAD_SECONDS) {
      playBar(composeBar(bar++), next);
      next += BAR_SECONDS;
    }
  }
  tick();
  const timer = setInterval(tick, TICK_MS);

  return {
    setVolume(v) {
      level = LEVEL[v];
      tick();
    },
    duck(on) {
      ducked = on;
      tick();
    },
    stop() {
      clearInterval(timer);
      setGain(0);
      setTimeout(() => master.disconnect(), FADE_SECONDS * 2000);
    },
  };
}
