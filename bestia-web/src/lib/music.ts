import { context } from "./sounds";

/**
 * Musica di sottofondo della TV: jazz lento da locale notturno (contrabbasso, piano elettrico caldo,
 * spazzole) con una chitarra che ogni tanto accenna una frase. È composta e suonata al volo come gli
 * altri suoni: nessun file da scaricare e nessun diritto d'autore. Non si ripete uguale a ogni giro.
 */

export type MusicVolume = "basso" | "medio" | "alto";
export type Instrument = "bass" | "keys" | "guitar" | "ride" | "brush";

/** Una nota: inizio e durata in movimenti dall'inizio della battuta, altezza MIDI (0 per le percussioni). */
export interface Note {
  instrument: Instrument;
  beat: number;
  beats: number;
  midi: number;
  gain: number;
}

const BPM = 68;
const BEAT = 60 / BPM;
export const BAR_SECONDS = 4 * BEAT;
/** L'ottavo in levare, "swingato": cade a due terzi del movimento. */
const SWING = 2 / 3;

type Quality = "maj" | "min" | "half" | "dom" | "alt";
/** Terza, quinta (o sesta), settima e nona: la fondamentale la suona il contrabbasso. */
const COLOR: Record<Quality, number[]> = {
  maj: [4, 7, 11, 14],
  min: [3, 7, 10, 14],
  half: [3, 6, 10, 12],
  dom: [4, 9, 10, 14],
  alt: [4, 8, 10, 13],
};

const A: [number, Quality][] = [[2, "min"], [2, "min"], [7, "min"], [7, "min"], [4, "half"], [9, "alt"], [2, "min"], [9, "alt"]];
const B: [number, Quality][] = [[7, "min"], [0, "dom"], [5, "maj"], [10, "maj"], [4, "half"], [9, "alt"], [2, "min"], [9, "alt"]];
/** Il giro: 24 battute, AAB in re minore. */
const FORM = [...A, ...A, ...B];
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

/** Dove cade il secondo accordo, più piano (il primo è sempre sull'uno, lungo). */
const ANSWERS = [null, 2 + SWING, 3 + SWING, null];
/** Frasi della chitarra: poche note, attacchi rilassati. */
const PHRASES = [
  [SWING, 1 + SWING, 2],
  [1, 2 + SWING],
  [SWING, 1, 2 + SWING],
  [1 + SWING, 3],
];

/** Le note della battuta `bar` (0, 1, 2… all'infinito). */
export function composeBar(bar: number): Note[] {
  const [root, quality] = FORM[bar % FORM_BARS];
  const [nextRoot] = FORM[(bar + 1) % FORM_BARS];
  const color = COLOR[quality];
  const notes: Note[] = [];

  // contrabbasso in due: fondamentale lunga, quinta, e a volte un semitono verso il prossimo accordo
  const low = within(root, 28);
  notes.push({ instrument: "bass", beat: 0, beats: 2.1, midi: low, gain: 0.34 });
  notes.push({ instrument: "bass", beat: 2, beats: 1.6, midi: low + (quality === "half" ? 6 : 7), gain: 0.27 });
  if (chance(bar, 1) < 0.45) notes.push({ instrument: "bass", beat: 3 + SWING, beats: 0.4, midi: within(nextRoot, 28) + 1, gain: 0.2 });

  // piano elettrico: un accordo lungo, appena arpeggiato, e a volte una risposta
  const voicing = color.map((c) => within(root + c, 50)).sort((x, y) => x - y);
  voicing.forEach((midi, i) => notes.push({ instrument: "keys", beat: i * 0.03, beats: 3.8, midi, gain: 0.06 }));
  const answer = ANSWERS[Math.floor(chance(bar, 3) * ANSWERS.length)];
  if (answer) voicing.slice(1).forEach((midi) => notes.push({ instrument: "keys", beat: answer, beats: 1.3, midi, gain: 0.03 }));

  // spazzole: un fruscio che gira, più marcato sul 2 e sul 4, e il piatto appena sfiorato
  for (let beat = 0; beat < 4; beat++) {
    notes.push({ instrument: "brush", beat, beats: 0.95, midi: 0, gain: beat % 2 ? 0.032 : 0.016 });
    if (beat % 2) notes.push({ instrument: "ride", beat: beat + SWING, beats: 0.5, midi: 0, gain: 0.007 });
  }

  // chitarra: un giro sì e uno no, una battuta di frase e una di respiro
  const chorus = Math.floor(bar / FORM_BARS);
  if (chorus % 2 === 0 && bar % 2 === 1 && chance(bar, 9) < 0.8) {
    const scale = [0, 12].flatMap((o) => color.map((c) => within(root + c, 57) + o)).sort((x, y) => x - y).slice(0, 6);
    const phrase = PHRASES[Math.floor(chance(bar, 4) * PHRASES.length)];
    let step = 2 + Math.floor(chance(bar, 5) * 3);
    phrase.forEach((beat, i) => {
      // un filo in ritardo, come chi suona senza fretta
      notes.push({ instrument: "guitar", beat: beat + 0.04, beats: i === phrase.length - 1 ? 3 : 1.4, midi: scale[step], gain: 0.13 });
      step = Math.min(scale.length - 1, Math.max(0, step + (chance(bar, 6 + i) < 0.65 ? -1 : 1)));
    });
  }
  return notes;
}

// --- il suono -----------------------------------------------------------------------------------

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function filter(c: BaseAudioContext, out: AudioNode, type: BiquadFilterType, frequency: number, q = 0.5) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  f.connect(out);
  return f;
}

function noiseBuffer(c: BaseAudioContext, channels: number, seconds: number, shape: (t: number) => number) {
  const buffer = c.createBuffer(channels, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  for (let ch = 0; ch < channels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / data.length);
  }
  return buffer;
}

function voice(c: BaseAudioContext, out: AudioNode, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine", attack = 0.02) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

/** Prepara gli strumenti su un'uscita; la funzione restituita suona una battuta dall'istante dato. */
export function createBand(c: BaseAudioContext, out: AudioNode): (notes: Note[], at: number) => void {
  // filtri, rumore e riverbero sono condivisi da tutte le note: sulla TV conta restare leggeri
  const room = c.createConvolver();
  room.buffer = noiseBuffer(c, 2, 1.6, (t) => (1 - t) ** 3);
  const send = c.createGain();
  send.gain.value = 0.35;
  send.connect(filter(c, room, "lowpass", 2200));
  room.connect(out);
  const wet = (node: AudioNode) => {
    node.connect(send);
    return node;
  };
  const bassTone = filter(c, out, "lowpass", 380);
  const keysTone = wet(filter(c, out, "lowpass", 1100));
  const guitarTone = wet(filter(c, out, "lowpass", 1000));
  const cymbal = wet(filter(c, out, "highpass", 6000));
  const snare = wet(filter(c, out, "bandpass", 1800, 0.4));
  const hiss = noiseBuffer(c, 1, 2, () => 1);

  return (notes, start) => {
    for (const n of notes) {
      const at = start + n.beat * BEAT;
      const dur = n.beats * BEAT;
      const f = hz(n.midi);
      if (n.instrument === "ride" || n.instrument === "brush") {
        const src = c.createBufferSource();
        const g = c.createGain();
        src.buffer = hiss;
        // la spazzola striscia (cresce e cala), il piatto si spegne e basta
        g.gain.setValueAtTime(n.instrument === "brush" ? 0.001 : n.gain, at);
        if (n.instrument === "brush") g.gain.exponentialRampToValueAtTime(n.gain, at + dur * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        src.connect(g).connect(n.instrument === "ride" ? cymbal : snare);
        src.start(at, n.beat * 0.2, dur);
      } else if (n.instrument === "bass") {
        voice(c, bassTone, f, at, dur, n.gain, "triangle");
      } else if (n.instrument === "guitar") {
        voice(c, guitarTone, f, at, dur, n.gain, "triangle", 0.01);
      } else {
        // due oscillatori appena scordati: il suono ondeggia, caldo, invece di essere un "bip"
        voice(c, keysTone, f * 0.9985, at, dur, n.gain * 0.6, "triangle", 0.035);
        voice(c, keysTone, f * 1.0015, at, dur, n.gain * 0.6, "sine", 0.035);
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

/** Da quando suona (orologio dell'audio) la battuta zero; null se la musica è ferma. */
let origin: number | null = null;
/** A che battuta è la musica che si sente adesso, con la frazione: la band al tavolo 3D suona a tempo. */
export function musicBars(): number | null {
  const c = context();
  return origin === null || !c ? null : Math.max(0, (c.currentTime - origin) / BAR_SECONDS);
}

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
      origin = next - bar * BAR_SECONDS;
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
      origin = null;
      setGain(0);
      setTimeout(() => master.disconnect(), FADE_SECONDS * 2000);
    },
  };
}
