import { context } from "@/lib/sounds";
import type { Moment } from "./tavolo3d/regia";

/**
 * La musica e i suoni della fiera: un valzer da giostra per organetto, chitarra e tamburello. È composto apposta e
 * suonato al volo, come quello della Bestia: nessun file da scaricare e nessun diritto d'autore.
 */

export type Loudness = "piano" | "forte";
export type Voice = "organetto" | "basso" | "chitarra" | "tamburello";
/** Inizio e durata in movimenti dall'inizio della battuta, altezza MIDI (0 per il tamburello). */
export interface Note { voice: Voice; beat: number; beats: number; midi: number; gain: number }

const BPM = 138, BEAT = 60 / BPM;
/** Tre movimenti. */
export const BAR_SECONDS = 3 * BEAT;

type Chord = [root: number, ...rest: number[]];
const G: Chord = [55, 59, 62], C: Chord = [60, 64, 67], D7: Chord = [50, 57, 60, 66], G7: Chord = [55, 59, 65], Em: Chord = [52, 59, 64, 67], Am: Chord = [57, 60, 64];
/** Una battuta: l'accordo e la melodia (altezza, movimenti). */
type Bar = [Chord, ...[midi: number, beats: number][]];
const A: Bar[] = [
  [G, [71, 1], [74, 1], [79, 1]], [G, [78, 2], [76, 1]], [D7, [69, 1], [72, 1], [78, 1]], [D7, [76, 2], [74, 1]],
  [D7, [72, 1], [74, 1], [76, 1]], [D7, [69, 1], [71, 1], [72, 1]], [G, [71, 3]], [G, [71, 2], [74, 1]],
  [G, [79, 1], [78, 1], [79, 1]], [G7, [83, 2], [81, 1]], [C, [79, 1], [76, 1], [72, 1]], [C, [76, 3]],
  [G, [74, 1], [71, 1], [67, 1]], [D7, [69, 1], [72, 1], [66, 1]], [G, [67, 3]], [G, [67, 1]],
];
const B: Bar[] = [
  [Em, [76, 2], [79, 1]], [Em, [83, 2], [79, 1]], [Am, [81, 1], [79, 1], [76, 1]], [Am, [72, 3]],
  [D7, [74, 2], [78, 1]], [D7, [81, 2], [78, 1]], [G, [79, 1], [78, 1], [76, 1]], [G, [74, 3]],
  [C, [76, 1], [79, 1], [84, 1]], [C, [83, 2], [81, 1]], [G, [79, 1], [74, 1], [71, 1]], [G, [74, 3]],
  [Am, [72, 1], [76, 1], [81, 1]], [D7, [78, 2], [81, 1]], [G, [79, 3]], [G, [79, 1]],
];
/** Il giro: AABA, poi un ritornello in cui l'organetto riposa e resta la chitarra. */
const FORM = [A, A, B, A, B, A].flatMap((part, i) => part.map((bar) => ({ bar, part: i })));
export const FORM_BARS = FORM.length;

/** Le note della battuta `n` (0, 1, 2… all'infinito). */
export function composeBar(n: number): Note[] {
  const { bar: [chord, ...tune], part } = FORM[n % FORM_BARS], notes: Note[] = [];
  const rest = part === 4, second = part === 1 || part === 5;
  // Um-pa-pa: il basso sul primo movimento (fondamentale, poi quinta), la chitarra sugli altri due.
  notes.push({ voice: "basso", beat: 0, beats: 0.9, midi: chord[0] - 12 - (n % 2 && chord[0] > 52 ? 5 : 0), gain: 0.3 });
  for (const beat of [1, 2]) chord.slice(1).forEach((midi, i) => notes.push({ voice: "chitarra", beat: beat + i * 0.025, beats: 0.55, midi, gain: beat === 1 ? 0.085 : 0.065 }));
  for (const beat of [0, 1, 2]) notes.push({ voice: "tamburello", beat, beats: 0.25, midi: 0, gain: beat ? 0.03 : 0.05 });
  let at = 0;
  tune.forEach(([midi, beats], i) => {
    if (rest) notes.push({ voice: "chitarra", beat: at, beats: beats + 0.6, midi, gain: 0.16 });
    else {
      // Alla ripresa la nota lunga si divide con un mordente, come fa chi gira la manovella da anni.
      if (second && beats >= 2 && i === 0) {
        notes.push({ voice: "organetto", beat: at, beats: 0.32, midi, gain: 0.09 }, { voice: "organetto", beat: at + 0.33, beats: 0.32, midi: midi + (midi % 12 === 11 || midi % 12 === 6 ? 1 : 2), gain: 0.07 });
        notes.push({ voice: "organetto", beat: at + 0.67, beats: beats - 0.72, midi, gain: 0.09 });
      } else notes.push({ voice: "organetto", beat: at, beats: beats * 0.94, midi, gain: 0.09 });
      if (part >= 2) notes.push({ voice: "organetto", beat: at, beats: beats * 0.9, midi: under(midi, chord), gain: 0.04 });
    }
    at += beats;
  });
  return notes;
}
/** La nota dell'accordo appena sotto la melodia. */
function under(midi: number, chord: Chord) {
  for (let m = midi - 3; m > midi - 12; m--) if (chord.some((c) => (m - c) % 12 === 0)) return m;
  return midi - 12;
}

// ---- Gli strumenti

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function kit(c: BaseAudioContext, out: AudioNode) {
  const filter = (type: BiquadFilterType, frequency: number, q = 0.6, to: AudioNode = out) => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    f.connect(to);
    return f;
  };
  const hissBuffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), data = hissBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const osc = (to: AudioNode, type: OscillatorType, f: number, at: number, dur: number, gain: number, o: { attack?: number; hold?: boolean; end?: number } = {}) => {
    const v = c.createOscillator(), g = c.createGain(), attack = Math.min(o.attack ?? 0.01, dur / 2);
    v.type = type;
    v.frequency.setValueAtTime(f, at);
    if (o.end) v.frequency.exponentialRampToValueAtTime(o.end, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + attack);
    if (o.hold) g.gain.setValueAtTime(gain, Math.max(at + attack, at + dur - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    v.connect(g).connect(to);
    v.start(at);
    v.stop(at + dur + 0.02);
  };
  const hiss = (to: AudioNode, at: number, dur: number, gain: number, swell = false) => {
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = hissBuffer;
    s.loop = true;
    g.gain.setValueAtTime(swell ? 0.001 : gain, at);
    if (swell) g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(g).connect(to);
    s.start(at, Math.random());
    s.stop(at + dur + 0.02);
  };
  return { filter, osc, hiss };
}
type KitOf = ReturnType<typeof kit>;

/** Prepara gli strumenti su un'uscita; la funzione restituita suona una battuta dall'istante dato. */
export function createPlayers(c: BaseAudioContext, out: AudioNode) {
  const { filter, osc, hiss } = kit(c, out);
  const pipes = filter("lowpass", 2600), strings = filter("lowpass", 1700), low = filter("lowpass", 420), jingle = filter("highpass", 6500);
  return (notes: Note[], start: number) => {
    for (const n of notes) {
      const at = start + n.beat * BEAT, dur = n.beats * BEAT, f = hz(n.midi);
      if (n.voice === "tamburello") hiss(jingle, at, dur, n.gain);
      else if (n.voice === "basso") osc(low, "triangle", f, at, dur, n.gain);
      else if (n.voice === "chitarra") osc(strings, "triangle", f, at, dur, n.gain, { attack: 0.006 });
      else {
        // Due canne appena scordate e quella dell'ottava: è il tremolio dell'organetto.
        osc(pipes, "triangle", f * 0.997, at, dur, n.gain * 0.7, { attack: 0.025, hold: true });
        osc(pipes, "triangle", f * 1.004, at, dur, n.gain * 0.7, { attack: 0.025, hold: true });
        osc(pipes, "sine", f * 2, at, dur, n.gain * 0.3, { attack: 0.015, hold: true });
      }
    }
  };
}

// ---- I suoni

export type Effect = "offerta" | "colpo" | "martello" | "monete" | "carta" | "fuori" | "rullo" | "rullo lungo" | "premio" | "trionfo" | "botto";

/** Suona un effetto dall'istante `at`. */
export function playEffect(c: BaseAudioContext, out: AudioNode, name: Effect, at: number, tools: KitOf = kit(c, out)) {
  const { osc, hiss, filter } = tools;
  const knock = (t: number, k: number) => {
    osc(out, "sine", 210, t, 0.13, 0.5 * k, { attack: 0.002, end: 85 });
    hiss(filter("bandpass", 1500, 1), t, 0.05, 0.5 * k);
  };
  const brass = (midis: number[], t: number, dur: number, k = 1) => {
    const horn = filter("lowpass", 1900);
    for (const m of midis) for (const d of [0.996, 1.004]) osc(horn, "sawtooth", hz(m) * d, t, dur, (0.09 * k) / Math.sqrt(midis.length), { attack: 0.03, hold: true });
  };
  switch (name) {
    case "offerta": osc(out, "sine", hz(83), at, 0.35, 0.14); return osc(out, "sine", hz(88), at + 0.08, 0.4, 0.11);
    case "colpo": return knock(at, 0.8);
    // A tempo con il martelletto sul tavolo (scena.ts, sell).
    case "martello": return [0.3, 0.66, 1.02].forEach((t, i) => knock(at + t, i === 2 ? 1 : 0.6));
    case "monete": for (let i = 0; i < 7; i++) osc(out, "sine", hz(93 + ((i * 5) % 9)), at + 0.25 + i * 0.07, 0.16, 0.06, { attack: 0.002 }); return;
    case "carta": return hiss(filter("bandpass", 2600, 0.8), at, 0.14, 0.22);
    case "fuori": osc(out, "triangle", hz(62), at, 0.28, 0.16, { end: hz(60) }); return osc(out, "triangle", hz(57), at + 0.26, 0.5, 0.16, { end: hz(53) });
    case "rullo":
    case "rullo lungo": {
      const skin = filter("bandpass", 900, 0.5), long = name === "rullo" ? 1.75 : 2.55;
      for (let t = 0; t < long; t += 0.052) hiss(skin, at + t, 0.06, 0.08 + 0.26 * (t / long) ** 2);
      return;
    }
    case "premio": brass([67, 71, 74], at, 0.16); brass([67, 71, 74], at + 0.18, 0.16); return brass([71, 74, 79], at + 0.36, 0.9);
    case "trionfo":
      hiss(filter("highpass", 4000), at, 1.6, 0.22);
      ([[[62, 67, 71], 0, 0.18], [[62, 67, 71], 0.2, 0.18], [[67, 71, 74], 0.4, 0.18], [[71, 74, 79], 0.6, 0.55], [[67, 71, 74], 1.2, 0.18], [[71, 74, 79, 83], 1.4, 1.7]] as const).forEach(([m, t, d]) => brass([...m], at + t, d, 1.25));
      return;
    case "botto":
      osc(out, "sine", 95, at, 0.7, 0.3, { attack: 0.004, end: 38 });
      hiss(filter("lowpass", 1100), at, 0.8, 0.3);
      for (let i = 0; i < 9; i++) hiss(filter("highpass", 5000), at + 0.25 + Math.random() * 0.8, 0.05, 0.07);
  }
}

/** Che suoni fa quello che succede. `open`: si è appena scoperto; nella vista normale è tutto già scoperto. */
export function effectsOf(m: Moment | null, open: boolean, still = false): Effect[] {
  switch (m?.kind) {
    case "offerta": return ["offerta"];
    case "vendita": return open ? [...(still ? (["colpo"] as const) : []), ...(m.sale.cents > 0 ? (["monete"] as const) : [])] : ["martello"];
    case "mostrate": return open ? ["carta"] : [];
    case "scambio": return ["carta"];
    case "salto": return ["carta"];
    case "uscita": return open ? ["fuori"] : [];
    case "premio": return open ? [m.results.some((r) => r.prize === "primo") ? "trionfo" : "premio"] : [m.results.length > 1 ? "rullo lungo" : "rullo"];
    default: return [];
  }
}

// ---- Accendere e spegnere

const LEVEL: Record<Loudness, number> = { piano: 0.22, forte: 0.6 };
/** Quanto resta della musica mentre si scopre qualcosa. */
const DUCK = 0.12;
const AHEAD_SECONDS = 1.5, TICK_MS = 250;

export interface FairSound { setVolume: (v: Loudness) => void; duck: (on: boolean) => void; stop: () => void }

/** Quello che suona adesso, uno solo per pagina; null se è spento. */
let playing: { origin: number; effects: GainNode; tools: KitOf } | null = null;

/** A che battuta è la musica, con la frazione: chi suona nella scena va a tempo. null se è ferma. */
export function fairBars(): number | null {
  const c = context();
  return playing && c ? Math.max(0, (c.currentTime - playing.origin) / BAR_SECONDS) : null;
}
/** Un effetto, se l'audio della fiera è acceso. */
export function sound(name: Effect, delay = 0) {
  const c = context();
  if (c && playing) playEffect(c, playing.effects, name, c.currentTime + 0.02 + delay, playing.tools);
}

/** Fa partire musica e suoni; null se il browser non ha ancora sbloccato l'audio. */
export function startFairSound(volume: Loudness): FairSound | null {
  const c = context();
  if (!c || c.state !== "running") return null;
  const music = c.createGain(), effects = c.createGain(), limit = c.createDynamicsCompressor(), out = c.createGain();
  music.gain.value = 0;
  effects.gain.value = LEVEL[volume] * 1.6;
  music.connect(limit);
  effects.connect(limit);
  // Schiaccia solo i colpi più forti (martello, fanfara): misurato, anche a "forte" non arriva a gracchiare.
  limit.threshold.value = -14;
  limit.ratio.value = 8;
  limit.attack.value = 0.002;
  out.gain.value = 1.25;
  limit.connect(out).connect(c.destination);
  const playBar = createPlayers(c, music), mine = (playing = { origin: c.currentTime, effects, tools: kit(c, effects) });
  let level = LEVEL[volume], ducked = false, bar = 0, next = c.currentTime + 0.1;
  // Con lo schermo spento o la scheda nascosta si tace.
  const fade = () => {
    music.gain.setTargetAtTime(document.hidden ? 0 : level * (ducked ? DUCK : 1), c.currentTime, 0.2);
    effects.gain.setTargetAtTime(document.hidden ? 0 : level * 1.6, c.currentTime, 0.1);
  };
  const tick = () => {
    // Dopo una lunga pausa (TV in standby) si riparte da adesso, senza recuperare le battute perse.
    if (document.hidden) return;
    if (next < c.currentTime) next = c.currentTime + 0.1;
    while (next < c.currentTime + AHEAD_SECONDS) {
      mine.origin = next - bar * BAR_SECONDS;
      playBar(composeBar(bar++), next);
      next += BAR_SECONDS;
    }
  };
  fade();
  tick();
  const timer = setInterval(tick, TICK_MS);
  document.addEventListener("visibilitychange", fade);
  return {
    setVolume(v) {
      level = LEVEL[v];
      fade();
    },
    duck(on) {
      ducked = on;
      fade();
    },
    stop() {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", fade);
      if (playing === mine) playing = null;
      for (const g of [music, effects]) g.gain.setTargetAtTime(0, c.currentTime, 0.12);
      setTimeout(() => out.disconnect(), 1200);
    },
  };
}
