/**
 * Suoni della vista TV e delle bustine, sintetizzati al volo (nessun file da scaricare).
 * I browser li permettono solo dopo un tocco: `unlock()` va chiamata da un clic.
 */

export type SoundKind = "bestia" | "win" | "big" | "pass" | SceneSound | WinSound | PackSound;

/** Suoni delle scenette della bestia (BestiaScene), a tempo con l'animazione. */
export type SceneSound =
  | "drago"
  | "bara"
  | "ghigliottina"
  | "squalo"
  | "plotone"
  | "meteorite"
  | "casa"
  | "esattori"
  | "albero"
  | "angeli"
  | "schiaffi"
  | "aura"
  | "banca"
  | "curioso"
  | "ali_drago"
  | "elfi"
  | "fata"
  | "fenice"
  | "cavallo"
  | "generale"
  | "ragazze"
  | "demone"
  | "uomo_alto"
  | "ragazzi"
  | "presidente"
  | "ammoscia"
  | "cinghiale"
  | "sei_sette"
  | "miniera"
  | "ragazza"
  | "vulcano"
  | "nuvola"
  | "bilancia"
  | "nave"
  | "flebo";

/** Suoni delle scenette della vittoria (scenes-win.tsx). */
export type WinSound =
  | "v_generica"
  | "v_drago"
  | "v_bara"
  | "v_ghigliottina"
  | "v_squalo"
  | "v_plotone"
  | "v_meteorite"
  | "v_casa"
  | "v_esattori"
  | "v_albero"
  | "v_angeli"
  | "v_poof"
  | "v_aura"
  | "v_banca"
  | "v_curioso"
  | "v_ali_drago"
  | "v_elfi"
  | "v_fata"
  | "v_fenice"
  | "v_cavallo"
  | "v_generale"
  | "v_ragazze"
  | "v_arcobaleno"
  | "v_demone"
  | "v_presidente"
  | "v_uomo_alto"
  | "v_fiero"
  | "v_ragazzi"
  | "v_cinghiale"
  | "v_sei_sette"
  | "v_miniera"
  | "v_ragazza"
  | "v_vulcano"
  | "v_nuvola"
  | "v_bilancia"
  | "v_nave"
  | "v_flebo";

/** Suoni delle bustine. */
export type PackSound = "shake" | "rip" | "flip" | "rare" | "epic" | "legendary" | "coins";

let ctx: AudioContext | null = null;

/** L'audio della pagina, condiviso con la musica di sottofondo (music.ts). */
export function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  return ctx;
}

/** Da chiamare dentro un clic: sblocca l'audio. true se ora i suoni possono partire. */
export async function unlock(): Promise<boolean> {
  const c = context();
  if (!c) return false;
  try {
    if (c.state === "suspended") await c.resume();
  } catch {
    return false;
  }
  return c.state === "running";
}

/** true se l'audio è già sbloccato (es. dopo un tocco precedente nella stessa pagina). */
export const isUnlocked = () => ctx?.state === "running";

/** Una nota: frequenza (anche in glissando), forma d'onda, inizio e durata in secondi. */
function tone(
  c: AudioContext,
  out: AudioNode,
  { from, to = from, type = "sine", at = 0, dur = 0.2, gain = 0.25 }: { from: number; to?: number; type?: OscillatorType; at?: number; dur?: number; gain?: number },
) {
  const t = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Rumore filtrato (carta, strappi). */
function noise(c: AudioContext, out: AudioNode, { at = 0, dur = 0.2, freq = 2000, to = freq, gain = 0.3 }: { at?: number; dur?: number; freq?: number; to?: number; gain?: number }) {
  const t = c.currentTime + at;
  const buffer = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(freq, t);
  if (to !== freq) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** Arpeggio veloce (note in Hz) a partire da `at` secondi. */
function arp(c: AudioContext, out: AudioNode, notes: number[], { at = 0, step = 0.08, dur = 0.2, type = "triangle", gain = 0.12 }: { at?: number; step?: number; dur?: number; type?: OscillatorType; gain?: number } = {}) {
  notes.forEach((f, i) => tone(c, out, { from: f, type, at: at + i * step, dur, gain }));
}

/** Lo scoppio di un fuoco d'artificio. */
function pop(c: AudioContext, out: AudioNode, at: number, gain = 0.4) {
  noise(c, out, { at, dur: 0.25, freq: 900, to: 300, gain });
  noise(c, out, { at: at + 0.05, dur: 0.4, freq: 5000, to: 3000, gain: gain * 0.25 });
}

/** Il "ta-da" finale, comune a tutte le vittorie. */
const TADA = [523, 659, 784, 1047];

function winSound(c: AudioContext, out: AudioNode, kind: WinSound) {
  switch (kind) {
    case "v_drago":
      [0.42, 0.77, 1.12, 1.47].forEach((t, i) => {
        tone(c, out, { from: 400, to: 1400, type: "sine", at: t, dur: 0.38, gain: 0.05 });
        pop(c, out, t + 0.38, 0.35 + (i % 2) * 0.1);
      });
      arp(c, out, TADA, { at: 1.1 });
      break;
    case "v_bara":
      tone(c, out, { from: 90, to: 140, type: "sawtooth", at: 0.1, dur: 0.4, gain: 0.05 });
      [0.3, 0.45, 0.6].forEach((at) => noise(c, out, { at, dur: 0.08, freq: 3000, gain: 0.08 }));
      tone(c, out, { from: 600, to: 900, type: "square", at: 0.95, dur: 0.35, gain: 0.06 });
      arp(c, out, TADA, { at: 1.2 });
      break;
    case "v_ghigliottina":
      noise(c, out, { at: 0.5, dur: 0.5, freq: 800, to: 4000, gain: 0.2 });
      tone(c, out, { from: 1568, type: "sine", at: 1.05, dur: 0.6, gain: 0.12 });
      arp(c, out, TADA, { at: 1.15 });
      break;
    case "v_squalo":
      noise(c, out, { at: 0.2, dur: 0.6, freq: 1200, to: 400, gain: 0.25 });
      [0.3, 0.5, 0.7].forEach((at) => tone(c, out, { from: 500, to: 1100, type: "sine", at, dur: 0.12, gain: 0.06 }));
      arp(c, out, [1047, 1319, 1568, 2093], { at: 1.2, type: "sine", gain: 0.1 });
      break;
    case "v_plotone":
      [0.8, 0.98, 1.16, 1.34].forEach((at) => pop(c, out, at, 0.3));
      arp(c, out, [392, 523, 659, 784], { at: 1.5, type: "square", gain: 0.06, step: 0.12, dur: 0.25 });
      break;
    case "v_meteorite":
      tone(c, out, { from: 3000, to: 900, type: "sine", at: 0.25, dur: 0.9, gain: 0.05 });
      [1.0, 1.15, 1.3, 1.45, 1.6, 1.75].forEach((at, i) => tone(c, out, { from: 1800 + (i % 3) * 300, type: "square", at, dur: 0.08, gain: 0.04 }));
      arp(c, out, TADA, { at: 1.3 });
      break;
    case "v_casa":
      [0.2, 0.5, 0.7, 1.1, 1.4, 1.9].forEach((at) => noise(c, out, { at, dur: 0.04, freq: 2500, gain: 0.12 }));
      tone(c, out, { from: 880, to: 1320, type: "sine", at: 1.6, dur: 0.25, gain: 0.08 });
      tone(c, out, { from: 1320, to: 660, type: "sine", at: 1.9, dur: 0.45, gain: 0.08 });
      break;
    case "v_esattori":
      [0.5, 0.78, 1.06].forEach((at) => noise(c, out, { at, dur: 0.1, freq: 2000, gain: 0.12 }));
      tone(c, out, { from: 2093, type: "square", at: 1.5, dur: 0.08, gain: 0.07 });
      tone(c, out, { from: 2637, type: "square", at: 1.58, dur: 0.35, gain: 0.07 });
      arp(c, out, TADA, { at: 1.7 });
      break;
    case "v_albero":
      [0.3, 0.5, 0.7, 0.9].forEach((at, i) => tone(c, out, { from: [1568, 1319, 1175, 1568][i], type: "sine", at, dur: 0.5, gain: 0.08 }));
      arp(c, out, TADA, { at: 1.4, type: "sine" });
      break;
    case "v_angeli":
      [523, 659, 784].forEach((f) => tone(c, out, { from: f, type: "sine", at: 0.4, dur: 1.6, gain: 0.07 }));
      [698, 880, 1047].forEach((f) => tone(c, out, { from: f, type: "sine", at: 1.4, dur: 1.4, gain: 0.07 }));
      break;
    case "v_poof":
      // ringhio, poi "puf!" e scintille
      tone(c, out, { from: 110, to: 90, type: "sawtooth", at: 0.2, dur: 1.0, gain: 0.08 });
      [0.3, 0.5, 0.7, 0.9].forEach((at) => noise(c, out, { at, dur: 0.12, freq: 700, gain: 0.12 }));
      noise(c, out, { at: 1.15, dur: 0.6, freq: 1500, to: 300, gain: 0.45 });
      arp(c, out, [1568, 1976, 2349, 2637, 3136], { at: 1.5, step: 0.05, type: "sine", gain: 0.06 });
      arp(c, out, TADA, { at: 1.8 });
      break;
    case "v_aura":
    case "v_fenice":
      tone(c, out, { from: 150, to: 900, type: "sawtooth", at: 0.3, dur: 1.2, gain: 0.05 });
      noise(c, out, { at: 0.3, dur: 1.2, freq: 600, to: 3000, gain: 0.08 });
      arp(c, out, TADA, { at: 1.4, gain: 0.14 });
      break;
    case "v_banca":
      tone(c, out, { from: 140, to: 50, type: "sine", at: 1.0, dur: 0.25, gain: 0.7 });
      noise(c, out, { at: 1.0, dur: 0.12, freq: 600, gain: 0.5 });
      arp(c, out, TADA, { at: 1.25 });
      break;
    case "v_curioso":
      [0.95, 1.07, 1.24, 1.41, 1.45, 1.58].forEach((at) => noise(c, out, { at, dur: 0.05, freq: 4000, gain: 0.3 }));
      arp(c, out, TADA, { at: 1.6 });
      break;
    case "v_ali_drago":
      [0.3, 0.75, 1.2, 1.65].forEach((at) => noise(c, out, { at, dur: 0.3, freq: 500, gain: 0.2 }));
      tone(c, out, { from: 500, to: 1200, type: "sine", at: 1.1, dur: 0.5, gain: 0.07 });
      arp(c, out, TADA, { at: 1.6 });
      break;
    case "v_elfi":
      [0.2, 0.4, 0.6, 0.8].forEach((at) => tone(c, out, { from: 2093, type: "sine", at, dur: 0.15, gain: 0.05 }));
      pop(c, out, 1.0, 0.25);
      arp(c, out, TADA, { at: 1.1 });
      break;
    case "v_fata":
      arp(c, out, [1568, 1760, 1976, 2093, 2349, 2637, 2960, 3136], { at: 0.8, step: 0.05, type: "sine", gain: 0.06 });
      arp(c, out, TADA, { at: 1.3, type: "sine" });
      break;
    case "v_cavallo":
      tone(c, out, { from: 700, to: 1200, type: "sawtooth", at: 0.3, dur: 0.15, gain: 0.05 });
      tone(c, out, { from: 1100, to: 600, type: "sawtooth", at: 0.45, dur: 0.4, gain: 0.05 });
      [523, 659, 784].forEach((f) => tone(c, out, { from: f, type: "triangle", at: 1.1, dur: 1.2, gain: 0.07 }));
      tone(c, out, { from: 2637, type: "sine", at: 1.9, dur: 0.6, gain: 0.05 });
      break;
    case "v_generale":
      arp(c, out, [392, 523, 659, 784, 659, 784], { at: 0.5, step: 0.15, dur: 0.2, type: "square", gain: 0.06 });
      tone(c, out, { from: 1047, type: "square", at: 1.45, dur: 0.5, gain: 0.06 });
      break;
    case "v_ragazze":
      tone(c, out, { from: 500, to: 380, type: "sine", at: 0.7, dur: 0.6, gain: 0.07 });
      arp(c, out, TADA, { at: 1.3, type: "sine" });
      break;
    case "v_arcobaleno":
      arp(c, out, [523, 659, 784, 1047, 1319, 1568, 2093], { at: 0.6, step: 0.07, dur: 0.35, gain: 0.12 });
      pop(c, out, 0.6, 0.2);
      pop(c, out, 1.0, 0.2);
      break;
    case "v_demone":
      for (let i = 0; i < 12; i++) noise(c, out, { at: 0.5 + i * 0.08, dur: 0.03, freq: 2500, gain: 0.1 });
      [0.9, 1.15, 1.4].forEach((at) => tone(c, out, { from: 880, type: "square", at, dur: 0.08, gain: 0.06 }));
      arp(c, out, [1047, 1319, 1568, 2093, 1568, 2093], { at: 1.55, step: 0.07, type: "square", gain: 0.06 });
      break;
    case "v_presidente":
      arp(c, out, [523, 659, 784], { at: 0.5, step: 0.12, dur: 0.14, type: "square", gain: 0.07 });
      tone(c, out, { from: 1047, type: "square", at: 0.86, dur: 0.3, gain: 0.07 });
      arp(c, out, [784, 1047, 1319, 1568], { at: 1.5, step: 0.1, dur: 0.3, type: "square", gain: 0.06 });
      break;
    case "v_uomo_alto":
      [0.6, 1.0, 1.4].forEach((at) => noise(c, out, { at, dur: 0.05, freq: 1800, gain: 0.3 }));
      tone(c, out, { from: 600, to: 900, type: "sine", at: 1.7, dur: 0.6, gain: 0.05 });
      break;
    case "v_fiero":
      tone(c, out, { from: 200, to: 700, type: "triangle", at: 0.4, dur: 0.5, gain: 0.1 });
      pop(c, out, 1.35, 0.35);
      noise(c, out, { at: 1.4, dur: 0.8, freq: 6000, to: 3000, gain: 0.06 });
      arp(c, out, TADA, { at: 1.5 });
      break;
    case "v_ragazzi":
      [0.7, 1.3].forEach((at) => {
        noise(c, out, { at, dur: 0.5, freq: 900, gain: 0.12 });
        tone(c, out, { from: 392, type: "square", at, dur: 0.15, gain: 0.05 });
        tone(c, out, { from: 523, type: "square", at: at + 0.18, dur: 0.25, gain: 0.05 });
      });
      arp(c, out, TADA, { at: 1.7 });
      break;
    case "v_cinghiale":
      // grugniti felici
      [0.4, 0.58, 1.0, 1.18].forEach((at, i) => tone(c, out, { from: 320 - (i % 2) * 40, to: 210, type: "sawtooth", at, dur: 0.13, gain: 0.07 }));
      arp(c, out, TADA, { at: 1.3 });
      break;
    case "v_sei_sette":
      for (let i = 0; i < 8; i++) tone(c, out, { from: i % 2 ? 660 : 440, to: i % 2 ? 990 : 660, type: "sine", at: 0.2 + i * 0.3, dur: 0.16, gain: 0.08 });
      arp(c, out, TADA, { at: 1.1 });
      break;
    case "v_miniera":
      [0.3, 0.45].forEach((at) => tone(c, out, { from: 2637, type: "square", at, dur: 0.08, gain: 0.05 }));
      for (let i = 0; i < 10; i++) tone(c, out, { from: 1568 + (i % 4) * 260, type: "square", at: 0.4 + i * 0.11, dur: 0.08, gain: 0.04 });
      arp(c, out, TADA, { at: 1.0 });
      break;
    case "v_ragazza":
      noise(c, out, { at: 0.95, dur: 0.05, freq: 2500, gain: 0.3 });
      tone(c, out, { from: 700, to: 1500, type: "sine", at: 0.95, dur: 0.1, gain: 0.12 });
      arp(c, out, [1047, 1319, 1568, 2093], { at: 1.25, type: "sine", gain: 0.08, step: 0.1 });
      break;
    case "v_vulcano":
      noise(c, out, { at: 0.3, dur: 0.7, freq: 150, gain: 0.3 });
      pop(c, out, 1.0, 0.5);
      for (let i = 0; i < 6; i++) tone(c, out, { from: 1976 + (i % 3) * 300, type: "square", at: 1.4 + i * 0.12, dur: 0.07, gain: 0.04 });
      arp(c, out, TADA, { at: 1.3 });
      break;
    case "v_nuvola":
      noise(c, out, { at: 0.3, dur: 1.2, freq: 500, to: 2500, gain: 0.12 });
      noise(c, out, { at: 1.5, dur: 1.1, freq: 2500, to: 500, gain: 0.12 });
      tone(c, out, { from: 600, to: 1300, type: "triangle", at: 0.6, dur: 0.3, gain: 0.08 });
      arp(c, out, TADA, { at: 1.4, type: "sine" });
      break;
    case "v_bilancia":
      tone(c, out, { from: 200, to: 240, type: "sawtooth", at: 0.3, dur: 0.4, gain: 0.03 });
      tone(c, out, { from: 140, to: 50, type: "sine", at: 1.27, dur: 0.25, gain: 0.5 });
      arp(c, out, TADA, { at: 1.35 });
      break;
    case "v_nave":
      tone(c, out, { from: 130, to: 95, type: "sawtooth", at: 0.5, dur: 0.5, gain: 0.1 });
      for (let i = 0; i < 6; i++) tone(c, out, { from: 1760 + (i % 3) * 300, type: "square", at: 1.0 + i * 0.13, dur: 0.07, gain: 0.04 });
      arp(c, out, TADA, { at: 1.3 });
      break;
    case "v_flebo":
      for (let i = 0; i < 6; i++) tone(c, out, { from: 1500, to: 800, type: "sine", at: 0.3 + i * 0.14, dur: 0.08, gain: 0.06 });
      tone(c, out, { from: 300, to: 1600, type: "sawtooth", at: 0.8, dur: 0.6, gain: 0.04 });
      arp(c, out, TADA, { at: 1.3 });
      break;
    default:
      // v_generica: la corona che scende e un ta-da
      tone(c, out, { from: 1200, to: 600, type: "sine", at: 0.5, dur: 0.6, gain: 0.04 });
      arp(c, out, TADA, { at: 0.9, gain: 0.14 });
      pop(c, out, 1.0, 0.2);
  }
}

export function play(kind: SoundKind) {
  const c = context();
  if (!c || c.state !== "running") return;
  const master = c.createGain();
  master.gain.value = 0.8;
  master.connect(c.destination);

  if (kind.startsWith("v_")) {
    winSound(c, master, kind as WinSound);
  } else if (kind === "bestia") {
    // "wah wah" che scende, con un tonfo: la bestia!
    const low = c.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 900;
    low.connect(master);
    tone(c, low, { from: 330, to: 300, type: "sawtooth", at: 0, dur: 0.32, gain: 0.3 });
    tone(c, low, { from: 280, to: 250, type: "sawtooth", at: 0.36, dur: 0.32, gain: 0.3 });
    tone(c, low, { from: 230, to: 110, type: "sawtooth", at: 0.72, dur: 0.75, gain: 0.32 });
    tone(c, master, { from: 120, to: 40, type: "sine", at: 0.72, dur: 0.35, gain: 0.5 });
  } else if (kind === "drago") {
    // il drago prende fiato, ruggisce col fuoco, e poi sfrigola
    noise(c, master, { at: 0.45, dur: 0.5, freq: 400, to: 1400, gain: 0.25 });
    noise(c, master, { at: 1.0, dur: 1.5, freq: 900, to: 300, gain: 0.6 });
    tone(c, master, { from: 90, to: 55, type: "sawtooth", at: 1.0, dur: 1.4, gain: 0.18 });
    noise(c, master, { at: 2.45, dur: 0.6, freq: 6000, gain: 0.18 });
    tone(c, master, { from: 600, to: 300, type: "triangle", at: 2.7, dur: 0.5, gain: 0.08 });
  } else if (kind === "bara") {
    // cigolio del coperchio, colpo sordo, accordo da funerale
    tone(c, master, { from: 180, to: 260, type: "sawtooth", at: 0.9, dur: 0.6, gain: 0.04 });
    tone(c, master, { from: 120, to: 35, type: "sine", at: 2.15, dur: 0.45, gain: 0.8 });
    noise(c, master, { at: 2.15, dur: 0.25, freq: 250, gain: 0.6 });
    [220, 262, 330].forEach((f) => tone(c, master, { from: f, type: "triangle", at: 2.7, dur: 1.4, gain: 0.07 }));
  } else if (kind === "ghigliottina") {
    // la lama che scende, il colpo metallico, la testa che rimbalza
    noise(c, master, { at: 0.88, dur: 0.26, freq: 900, to: 4500, gain: 0.35 });
    [1100, 1650, 2470].forEach((f) => tone(c, master, { from: f, type: "square", at: 1.14, dur: 0.45, gain: 0.05 }));
    tone(c, master, { from: 140, to: 50, type: "sine", at: 1.14, dur: 0.3, gain: 0.6 });
    tone(c, master, { from: 260, to: 780, type: "sine", at: 1.35, dur: 0.22, gain: 0.2 });
    tone(c, master, { from: 220, to: 600, type: "sine", at: 2.2, dur: 0.18, gain: 0.15 });
  } else if (kind === "squalo") {
    // risucchio, morso, masticate e ruttino
    noise(c, master, { at: 0.8, dur: 0.6, freq: 300, to: 2500, gain: 0.3 });
    noise(c, master, { at: 1.5, dur: 0.12, freq: 500, gain: 0.6 });
    tone(c, master, { from: 160, to: 60, type: "sine", at: 1.5, dur: 0.2, gain: 0.6 });
    [1.85, 2.23, 2.61].forEach((at) => noise(c, master, { at, dur: 0.1, freq: 700, gain: 0.35 }));
    tone(c, master, { from: 120, to: 75, type: "sawtooth", at: 3.1, dur: 0.45, gain: 0.18 });
  } else if (kind === "plotone") {
    // quattro spari e un tonfo
    [1.0, 1.18, 1.36, 1.54].forEach((at) => {
      noise(c, master, { at, dur: 0.16, freq: 1600, to: 400, gain: 0.7 });
      tone(c, master, { from: 110, to: 40, type: "sine", at, dur: 0.16, gain: 0.5 });
    });
    tone(c, master, { from: 100, to: 40, type: "sine", at: 2.65, dur: 0.3, gain: 0.6 });
    noise(c, master, { at: 2.65, dur: 0.2, freq: 300, gain: 0.4 });
  } else if (kind === "meteorite") {
    // fischio che scende, esplosione, "boing" dello schiacciato
    tone(c, master, { from: 2200, to: 500, type: "sine", at: 0.2, dur: 1.1, gain: 0.07 });
    noise(c, master, { at: 1.3, dur: 1.0, freq: 220, to: 80, gain: 0.9 });
    tone(c, master, { from: 80, to: 30, type: "sine", at: 1.3, dur: 0.8, gain: 0.7 });
    tone(c, master, { from: 180, to: 520, type: "sine", at: 1.5, dur: 0.3, gain: 0.18 });
  } else if (kind === "casa") {
    // crepitio del fuoco e un "aaah" che sale
    [0.1, 0.35, 0.5, 0.8, 1.1, 1.3, 1.7, 2.0, 2.2, 2.6, 2.9, 3.2].forEach((at, i) => noise(c, master, { at, dur: 0.05, freq: 3000 + (i % 3) * 1500, gain: 0.25 }));
    tone(c, master, { from: 520, to: 880, type: "sawtooth", at: 0.95, dur: 0.9, gain: 0.05 });
    noise(c, master, { at: 0.2, dur: 3.2, freq: 500, gain: 0.12 });
  } else if (kind === "esattori") {
    // fogli che volano, strappi, cassa che incassa
    [0.7, 0.85, 1.0, 1.15, 1.3, 1.45, 1.6].forEach((at) => noise(c, master, { at, dur: 0.1, freq: 2600, gain: 0.2 }));
    [1.9, 2.05, 2.2, 2.35].forEach((at) => noise(c, master, { at, dur: 0.18, freq: 1800, to: 5000, gain: 0.3 }));
    [1568, 2093].forEach((f, i) => tone(c, master, { from: f, type: "square", at: 2.8 + i * 0.09, dur: 0.3, gain: 0.07 }));
  } else if (kind === "albero") {
    // aghi che cadono, fischio del puntale, "bonk"
    tone(c, master, { from: 1800, to: 500, type: "sine", at: 1.0, dur: 0.7, gain: 0.07 });
    tone(c, master, { from: 600, to: 150, type: "square", at: 1.7, dur: 0.12, gain: 0.12 });
    tone(c, master, { from: 330, to: 990, type: "sine", at: 1.75, dur: 0.25, gain: 0.15 });
    [2.0, 2.2, 2.4].forEach((at, i) => tone(c, master, { from: 2093 + i * 300, type: "sine", at, dur: 0.15, gain: 0.04 }));
  } else if (kind === "angeli") {
    // coro: accordo maggiore che si gonfia, arpa che sale
    [262, 330, 392, 523].forEach((f) => tone(c, master, { from: f, type: "triangle", at: 0.2, dur: 3.2, gain: 0.06 }));
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(c, master, { from: f, type: "sine", at: 1.1 + i * 0.12, dur: 0.6, gain: 0.07 }));
  } else if (kind === "schiaffi") {
    [1.1, 1.6].forEach((at) => {
      noise(c, master, { at, dur: 0.08, freq: 3500, gain: 0.7 });
      tone(c, master, { from: 400, to: 200, type: "triangle", at, dur: 0.08, gain: 0.15 });
    });
    [2.1, 2.3, 2.5].forEach((at, i) => tone(c, master, { from: 2093 + i * 300, type: "sine", at, dur: 0.15, gain: 0.04 }));
  } else if (kind === "aura") {
    // ronzio che sfarfalla e si spegne
    tone(c, master, { from: 600, to: 70, type: "sawtooth", at: 0.6, dur: 2.2, gain: 0.06 });
    [0.8, 1.0, 1.3, 1.5, 1.9].forEach((at) => noise(c, master, { at, dur: 0.04, freq: 5000, gain: 0.2 }));
    noise(c, master, { at: 2.7, dur: 0.6, freq: 800, to: 300, gain: 0.15 });
  } else if (kind === "banca") {
    // timbro, poi "wah wah"
    tone(c, master, { from: 140, to: 50, type: "sine", at: 1.4, dur: 0.25, gain: 0.7 });
    noise(c, master, { at: 1.4, dur: 0.12, freq: 600, gain: 0.5 });
    tone(c, master, { from: 330, to: 300, type: "sawtooth", at: 1.9, dur: 0.3, gain: 0.08 });
    tone(c, master, { from: 280, to: 190, type: "sawtooth", at: 2.25, dur: 0.6, gain: 0.08 });
  } else if (kind === "presidente") {
    // squilli di tromba, la penna che scrive, il timbro e "wah wah"
    [0, 0.12, 0.24].forEach((at, i) => tone(c, master, { from: [523, 659, 784][i], type: "square", at: 1.2 + at, dur: 0.14, gain: 0.07 }));
    tone(c, master, { from: 1047, type: "square", at: 1.56, dur: 0.3, gain: 0.07 });
    noise(c, master, { at: 1.9, dur: 0.8, freq: 3500, to: 2500, gain: 0.08 });
    tone(c, master, { from: 140, to: 50, type: "sine", at: 2.9, dur: 0.25, gain: 0.7 });
    noise(c, master, { at: 2.9, dur: 0.12, freq: 600, gain: 0.5 });
    tone(c, master, { from: 330, to: 300, type: "sawtooth", at: 3.3, dur: 0.3, gain: 0.08 });
    tone(c, master, { from: 280, to: 190, type: "sawtooth", at: 3.65, dur: 0.6, gain: 0.08 });
  } else if (kind === "ammoscia") {
    // gonfiata, poi il palloncino che si sgonfia
    tone(c, master, { from: 300, to: 600, type: "triangle", at: 0.9, dur: 0.45, gain: 0.12 });
    tone(c, master, { from: 600, to: 120, type: "sawtooth", at: 1.4, dur: 1.4, gain: 0.06 });
    noise(c, master, { at: 1.4, dur: 1.3, freq: 1800, to: 500, gain: 0.12 });
    tone(c, master, { from: 180, to: 90, type: "sine", at: 2.9, dur: 0.4, gain: 0.2 });
  } else if (kind === "curioso") {
    // due scatti di macchina fotografica
    [1.5, 1.9].forEach((at) => {
      noise(c, master, { at, dur: 0.05, freq: 4000, gain: 0.4 });
      noise(c, master, { at: at + 0.07, dur: 0.06, freq: 2500, gain: 0.3 });
    });
    tone(c, master, { from: 1200, to: 2400, type: "sine", at: 2.3, dur: 0.3, gain: 0.05 });
  } else if (kind === "ali_drago") {
    // battiti d'ali, fischio di caduta, schianto
    for (let i = 0; i < 9; i++) noise(c, master, { at: 0.6 + i * 0.22, dur: 0.12, freq: 350, gain: 0.35 });
    tone(c, master, { from: 1500, to: 300, type: "sine", at: 2.75, dur: 0.4, gain: 0.07 });
    noise(c, master, { at: 3.15, dur: 0.5, freq: 250, gain: 0.8 });
    tone(c, master, { from: 110, to: 35, type: "sine", at: 3.15, dur: 0.4, gain: 0.7 });
  } else if (kind === "elfi") {
    // campanelli e "ta-daa"
    [1568, 1760, 1976, 2093, 1976, 1760].forEach((f, i) => tone(c, master, { from: f, type: "sine", at: 0.3 + i * 0.15, dur: 0.2, gain: 0.06 }));
    [523, 659, 784].forEach((f) => tone(c, master, { from: f, type: "triangle", at: 1.9, dur: 0.8, gain: 0.1 }));
  } else if (kind === "fata") {
    [2093, 2637, 3136, 3520, 4186, 3520, 3136, 2637].forEach((f, i) => tone(c, master, { from: f, type: "sine", at: 0.9 + i * 0.12, dur: 0.25, gain: 0.04 }));
    tone(c, master, { from: 800, to: 2400, type: "sine", at: 0.9, dur: 0.5, gain: 0.05 });
  } else if (kind === "fenice") {
    noise(c, master, { at: 1.0, dur: 1.6, freq: 900, to: 300, gain: 0.5 });
    tone(c, master, { from: 90, to: 50, type: "sawtooth", at: 1.0, dur: 1.4, gain: 0.15 });
    [523, 784, 1047, 1568].forEach((f, i) => tone(c, master, { from: f, type: "triangle", at: 3.0 + i * 0.08, dur: 0.5, gain: 0.1 }));
  } else if (kind === "cavallo") {
    // morso, masticate, nitrito
    noise(c, master, { at: 1.46, dur: 0.12, freq: 500, gain: 0.6 });
    [2.1, 2.4, 2.7, 3.0].forEach((at) => noise(c, master, { at, dur: 0.08, freq: 800, gain: 0.3 }));
    [0, 1, 2, 3, 4].forEach((i) => tone(c, master, { from: 900 - i * 80, to: 700 - i * 80, type: "sawtooth", at: 2.5 + i * 0.09, dur: 0.1, gain: 0.05 }));
  } else if (kind === "generale") {
    // rullo di tamburo e tromba per la medaglia
    for (let i = 0; i < 14; i++) noise(c, master, { at: 0.9 + i * 0.06, dur: 0.05, freq: 1800, gain: 0.25 });
    [392, 523, 659, 523].forEach((f, i) => tone(c, master, { from: f, type: "square", at: 1.8 + i * 0.16, dur: 0.18, gain: 0.05 }));
  } else if (kind === "ragazze") {
    tone(c, master, { from: 880, to: 660, type: "sine", at: 1.4, dur: 0.25, gain: 0.08 });
    tone(c, master, { from: 990, to: 740, type: "sine", at: 1.6, dur: 0.25, gain: 0.08 });
    [392, 370, 349, 330].forEach((f, i) => tone(c, master, { from: f, type: "triangle", at: 2.9 + i * 0.35, dur: 0.4, gain: 0.08 }));
  } else if (kind === "demone") {
    // risata cattiva e cassa della slot
    [0, 1, 2, 3, 4].forEach((i) => tone(c, master, { from: 160 - i * 6, to: 120 - i * 6, type: "sawtooth", at: 0.6 + i * 0.16, dur: 0.12, gain: 0.12 }));
    [1.2, 1.38, 1.56, 1.74, 1.92, 2.1].forEach((at) => tone(c, master, { from: 1319, type: "square", at, dur: 0.07, gain: 0.04 }));
    tone(c, master, { from: 110, to: 55, type: "sawtooth", at: 2.3, dur: 0.8, gain: 0.1 });
  } else if (kind === "uomo_alto") {
    // fruscio di interferenza e nota bassa
    noise(c, master, { at: 0.8, dur: 3.0, freq: 3000, gain: 0.15 });
    tone(c, master, { from: 55, type: "sawtooth", at: 0.6, dur: 3.2, gain: 0.08 });
    tone(c, master, { from: 58, type: "sawtooth", at: 0.6, dur: 3.2, gain: 0.08 });
  } else if (kind === "ragazzi") {
    // "ah ah ah" da più parti
    [0.7, 0.85, 1.0, 1.3, 1.45, 1.6, 1.9, 2.05].forEach((at, i) => tone(c, master, { from: 300 + (i % 3) * 60, to: 240 + (i % 3) * 60, type: "sawtooth", at, dur: 0.1, gain: 0.06 }));
  } else if (kind === "cinghiale") {
    // sbuffi, zoccoli, il colpo, il volo e la ricaduta
    [0.3, 0.68, 1.06].forEach((at) => noise(c, master, { at, dur: 0.25, freq: 420, gain: 0.35 }));
    tone(c, master, { from: 110, to: 80, type: "sawtooth", at: 0.3, dur: 0.8, gain: 0.1 });
    [1.1, 1.25, 1.4, 1.55].forEach((at) => tone(c, master, { from: 90, to: 50, type: "sine", at, dur: 0.12, gain: 0.4 }));
    noise(c, master, { at: 1.7, dur: 0.25, freq: 300, gain: 0.7 });
    tone(c, master, { from: 120, to: 40, type: "sine", at: 1.7, dur: 0.3, gain: 0.7 });
    tone(c, master, { from: 300, to: 1200, type: "sine", at: 1.75, dur: 0.6, gain: 0.07 });
    tone(c, master, { from: 1800, to: 500, type: "sine", at: 3.2, dur: 0.68, gain: 0.07 });
    tone(c, master, { from: 110, to: 40, type: "sine", at: 3.88, dur: 0.3, gain: 0.6 });
    tone(c, master, { from: 180, to: 520, type: "sine", at: 3.95, dur: 0.3, gain: 0.15 });
  } else if (kind === "sei_sette") {
    // boing alternati, il "clap" e la testa che vibra
    [0.3, 0.65, 1.0, 1.35, 1.7, 2.05, 2.4].forEach((at, i) => tone(c, master, { from: i % 2 ? 660 : 440, to: i % 2 ? 880 : 590, type: "sine", at, dur: 0.18, gain: 0.08 }));
    [2.7, 2.74].forEach((at) => noise(c, master, { at, dur: 0.08, freq: 3500, gain: 0.7 }));
    tone(c, master, { from: 320, to: 150, type: "triangle", at: 2.8, dur: 0.5, gain: 0.12 });
    [3.4, 3.6, 3.8].forEach((at, i) => tone(c, master, { from: 2093 + i * 300, type: "sine", at, dur: 0.15, gain: 0.04 }));
  } else if (kind === "miniera") {
    // passi che si allontanano, picconate nel buio, colpo di tosse
    for (let i = 0; i < 6; i++) noise(c, master, { at: 0.6 + i * 0.18, dur: 0.06, freq: 700, gain: 0.25 - i * 0.035 });
    [1.9, 2.35, 2.8].forEach((at) => {
      tone(c, master, { from: 2637, type: "square", at, dur: 0.12, gain: 0.05 });
      tone(c, master, { from: 3951, type: "sine", at, dur: 0.3, gain: 0.05 });
    });
    noise(c, master, { at: 3.4, dur: 0.6, freq: 200, gain: 0.3 });
    [4.2, 4.45].forEach((at) => noise(c, master, { at, dur: 0.15, freq: 900, gain: 0.35 }));
  } else if (kind === "ragazza") {
    // speranza... graffio del disco e trombone triste
    arp(c, master, [784, 988, 1175], { at: 0.7, type: "sine", gain: 0.07, step: 0.1, dur: 0.3 });
    noise(c, master, { at: 1.9, dur: 0.3, freq: 1500, to: 300, gain: 0.35 });
    [392, 370, 349, 294].forEach((f, i) => tone(c, master, { from: f, to: i === 3 ? 260 : f, type: "triangle", at: 2.4 + i * 0.35, dur: i === 3 ? 0.8 : 0.4, gain: 0.09 }));
  } else if (kind === "vulcano") {
    // brontolio, eruzione, cenere che cade, tosse
    noise(c, master, { at: 0.2, dur: 1.3, freq: 120, gain: 0.4 });
    tone(c, master, { from: 45, type: "sine", at: 0.2, dur: 1.3, gain: 0.25 });
    noise(c, master, { at: 1.5, dur: 1.2, freq: 220, to: 80, gain: 0.9 });
    tone(c, master, { from: 80, to: 30, type: "sine", at: 1.5, dur: 0.9, gain: 0.7 });
    noise(c, master, { at: 2.0, dur: 1.6, freq: 5000, gain: 0.05 });
    [3.8, 4.05].forEach((at) => noise(c, master, { at, dur: 0.15, freq: 900, gain: 0.35 }));
  } else if (kind === "nuvola") {
    // salto, "puf", caduta, la nuvola che sfreccia via
    tone(c, master, { from: 200, to: 600, type: "sine", at: 0.4, dur: 0.3, gain: 0.15 });
    noise(c, master, { at: 0.95, dur: 0.2, freq: 800, gain: 0.15 });
    tone(c, master, { from: 1200, to: 250, type: "sine", at: 1.5, dur: 0.6, gain: 0.08 });
    tone(c, master, { from: 90, to: 40, type: "sine", at: 2.1, dur: 0.25, gain: 0.4 });
    noise(c, master, { at: 2.9, dur: 0.6, freq: 600, to: 3000, gain: 0.25 });
    tone(c, master, { from: 400, to: 1600, type: "sine", at: 2.9, dur: 0.5, gain: 0.05 });
    [4.4, 4.6, 4.8].forEach((at, i) => tone(c, master, { from: 2093 + i * 300, type: "sine", at, dur: 0.15, gain: 0.04 }));
  } else if (kind === "bilancia") {
    // cigolii in bilico, colpo della bestia, timbro e "wah wah"
    [0.3, 0.6, 0.9, 1.2].forEach((at, i) => tone(c, master, { from: i % 2 ? 240 : 180, to: i % 2 ? 180 : 240, type: "sawtooth", at, dur: 0.28, gain: 0.03 }));
    tone(c, master, { from: 120, to: 35, type: "sine", at: 1.81, dur: 0.35, gain: 0.8 });
    noise(c, master, { at: 1.81, dur: 0.2, freq: 300, gain: 0.5 });
    tone(c, master, { from: 140, to: 50, type: "sine", at: 2.4, dur: 0.25, gain: 0.7 });
    noise(c, master, { at: 2.4, dur: 0.12, freq: 600, gain: 0.5 });
    tone(c, master, { from: 330, to: 300, type: "sawtooth", at: 2.8, dur: 0.3, gain: 0.08 });
    tone(c, master, { from: 280, to: 190, type: "sawtooth", at: 3.15, dur: 0.6, gain: 0.08 });
  } else if (kind === "nave") {
    // legno che scricchiola, lancio, splash, onde e un grido
    [0.2, 0.9, 1.6].forEach((at) => tone(c, master, { from: 150, to: 210, type: "sawtooth", at, dur: 0.5, gain: 0.03 }));
    noise(c, master, { at: 1.4, dur: 0.5, freq: 600, to: 2000, gain: 0.2 });
    noise(c, master, { at: 2.39, dur: 0.8, freq: 1200, to: 300, gain: 0.6 });
    tone(c, master, { from: 100, to: 45, type: "sine", at: 2.39, dur: 0.3, gain: 0.4 });
    noise(c, master, { at: 2.8, dur: 2.2, freq: 450, gain: 0.1 });
    tone(c, master, { from: 500, to: 720, type: "sawtooth", at: 3.8, dur: 0.5, gain: 0.05 });
  } else if (kind === "flebo") {
    // gocce, gorgoglio della sacca vuota, cuore in astinenza e slot
    for (let i = 0; i < 7; i++) tone(c, master, { from: 1400, to: 700, type: "sine", at: 0.3 + i * 0.26, dur: 0.08, gain: 0.07 });
    noise(c, master, { at: 2.0, dur: 0.35, freq: 400, to: 200, gain: 0.3 });
    for (let i = 0; i < 5; i++) tone(c, master, { from: 70, to: 45, type: "sine", at: 2.2 + i * 0.32, dur: 0.12, gain: 0.45 });
    [3.1, 3.25, 3.4, 3.55].forEach((at) => tone(c, master, { from: 1319, type: "square", at, dur: 0.07, gain: 0.04 }));
  } else if (kind === "win") {
    // monete: arpeggio veloce
    [988, 1319, 1568].forEach((f, i) => tone(c, master, { from: f, type: "square", at: i * 0.08, dur: 0.18, gain: 0.08 }));
  } else if (kind === "big") {
    // piatto d'oro: arpeggio lungo e scintillio
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(c, master, { from: f, type: "triangle", at: i * 0.07, dur: 0.35, gain: 0.16 }));
    [2637, 3136, 2637, 3520].forEach((f, i) => tone(c, master, { from: f, type: "sine", at: 0.55 + i * 0.09, dur: 0.25, gain: 0.06 }));
  } else if (kind === "shake") {
    // fruscio di carta: rumore filtrato breve
    noise(c, master, { dur: 0.12, freq: 2400, gain: 0.25 });
  } else if (kind === "rip") {
    // strappo: rumore che sale, poi un "pop"
    noise(c, master, { dur: 0.32, freq: 1800, to: 5200, gain: 0.45 });
    tone(c, master, { from: 180, to: 60, type: "sine", at: 0.28, dur: 0.25, gain: 0.5 });
  } else if (kind === "flip") {
    tone(c, master, { from: 520, to: 880, type: "triangle", dur: 0.09, gain: 0.12 });
  } else if (kind === "rare") {
    [784, 1175].forEach((f, i) => tone(c, master, { from: f, type: "triangle", at: i * 0.09, dur: 0.3, gain: 0.14 }));
  } else if (kind === "epic") {
    [523, 784, 1047, 1568].forEach((f, i) => tone(c, master, { from: f, type: "triangle", at: i * 0.08, dur: 0.4, gain: 0.15 }));
    tone(c, master, { from: 2093, to: 3136, type: "sine", at: 0.35, dur: 0.4, gain: 0.05 });
  } else if (kind === "legendary") {
    // fanfara: rullo che sale, accordo d'oro e scintillio
    tone(c, master, { from: 90, to: 260, type: "sawtooth", dur: 0.6, gain: 0.08 });
    [523, 659, 784, 1047].forEach((f) => tone(c, master, { from: f, type: "triangle", at: 0.6, dur: 1.1, gain: 0.12 }));
    [1568, 2093, 2637, 3136, 2637, 3520, 4186].forEach((f, i) => tone(c, master, { from: f, type: "sine", at: 0.7 + i * 0.08, dur: 0.3, gain: 0.05 }));
    tone(c, master, { from: 110, to: 40, type: "sine", at: 0.6, dur: 0.5, gain: 0.5 });
  } else if (kind === "coins") {
    [1319, 1568, 1976, 2349].forEach((f, i) => tone(c, master, { from: f, type: "square", at: i * 0.06, dur: 0.12, gain: 0.05 }));
  } else {
    // mano passata: un colpetto discreto
    tone(c, master, { from: 700, to: 500, type: "sine", dur: 0.12, gain: 0.12 });
  }
}
