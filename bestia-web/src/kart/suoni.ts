/** Motore, derapate, botti e una tarantella: tutto fatto al momento. */
import { context, isUnlocked } from "@/lib/sounds";
import type { ItemId } from "./oggetti";

let hiss: AudioBuffer | null = null;
function noise(c: AudioContext) {
  if (hiss?.sampleRate === c.sampleRate) return hiss;
  hiss = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return hiss;
}
/** Da dove arriva: volume 0-1 e lato -1..1. */
export interface Place { near: number; side: number }
const HERE: Place = { near: 1, side: 0 };
const live = () => { const c = context(); return c && isUnlocked() ? c : null; };

function out(c: AudioContext, loud: number, seconds: number, t: number, { near, side }: Place, to: AudioNode = c.destination) {
  const g = c.createGain(), pan = c.createStereoPanner();
  g.gain.setValueAtTime(Math.max(0.0002, loud * near), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  pan.pan.value = side * 0.8;
  g.connect(pan).connect(to);
  return g;
}
function burst(seconds: number, loud: number, from: number, to: number, place = HERE, at = 0) {
  const c = live();
  if (!c || place.near < 0.04) return;
  const src = c.createBufferSource(), low = c.createBiquadFilter(), t = c.currentTime + at;
  src.buffer = noise(c);
  low.type = "lowpass";
  low.frequency.setValueAtTime(from, t);
  low.frequency.exponentialRampToValueAtTime(to, t + seconds);
  src.connect(low).connect(out(c, loud, seconds, t, place));
  src.start(t, Math.random() * 0.5, seconds + 0.02);
}
function tone(freq: number, to: number, seconds: number, loud: number, type: OscillatorType = "triangle", place = HERE, at = 0) {
  const c = live();
  if (!c || place.near < 0.04) return;
  const osc = c.createOscillator(), t = c.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  osc.connect(out(c, loud, seconds, t, place));
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}
const row = (list: readonly number[], step: number, long: number, loud: number, type: OscillatorType = "triangle") => list.forEach((f, i) => tone(f, f, long, loud, type, HERE, i * step));

const USED: Record<ItemId, (p: Place) => void> = {
  caffe: () => {}, moka: () => {},
  olio: (p) => { burst(0.4, 0.22, 900, 200, p); tone(300, 90, 0.35, 0.16, "sine", p); },
  boccia: (p) => { tone(190, 70, 0.3, 0.3, "sine", p); burst(0.2, 0.16, 1600, 300, p); },
  cinghiale: (p) => [0, 0.16, 0.3].forEach((t) => { tone(150, 85, 0.13, 0.24, "sawtooth", p, t); burst(0.1, 0.14, 900, 300, p, t); }),
  asso: (p) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.22, 0.13 , "square", p, i * 0.07)),
  autovelox: (p) => { burst(0.07, 0.35, 9000, 3000, p); tone(2400, 2400, 0.05, 0.12, "square", p, 0.03); },
};
export const sounds = {
  tick: () => tone(440, 440, 0.16, 0.18, "square"),
  go: () => tone(880, 880, 0.6, 0.18, "square"),
  boost(level: number) { burst(0.55, 0.16 + level * 0.05, 800, 5200); tone(170 + level * 40, 620 + level * 120, 0.4, 0.14, "sawtooth"); },
  spark: (level: number) => tone(700 + level * 260, 900 + level * 320, 0.12, 0.1, "square"),
  hop: () => tone(260, 480, 0.1, 0.1),
  trick: () => row([784, 988, 1319], 0.06, 0.16, 0.12),
  land: (hard: number) => { burst(0.2, 0.2 + 0.2 * hard, 700, 100); tone(110, 50, 0.16, 0.3 * hard + 0.1, "sine"); },
  crash: (hard: number, p = HERE) => { burst(0.25, 0.25 + 0.3 * hard, 2600, 150, p); tone(150, 48, 0.2, 0.3 * hard + 0.1, "triangle", p); },
  crate: (p = HERE) => { burst(0.18, 0.2, 5200, 900, p); [1047, 1319, 1568].forEach((f, i) => tone(f, f, 0.14, 0.09, "triangle", p, i * 0.05)); },
  roll: () => tone(900, 900, 0.03, 0.04, "square"),
  ready: () => row([659, 988], 0.09, 0.2, 0.14),
  use: (id: ItemId, p = HERE) => USED[id](p),
  hit: (p = HERE) => { tone(620, 90, 0.8, 0.2, "sawtooth", p); burst(0.3, 0.25, 1800, 200, p); },
  fine: () => { burst(0.08, 0.35, 9000, 3000); tone(520, 180, 0.5, 0.16, "sawtooth", HERE, 0.08); },
  lap: () => row([784, 1047], 0.1, 0.22, 0.14),
  last: () => row([784, 784, 784, 1047], 0.1, 0.22, 0.15, "square"),
  win: () => row([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 0.4, 0.15),
  end: () => row([523, 494, 440, 392], 0.18, 0.45, 0.13),
};

/** Il motore di chi gioca, e le gomme che strisciano: suonano sempre, cambia solo quanto. */
export class Motor {
  private parts: { c: AudioContext; a: OscillatorNode; b: OscillatorNode; g: GainNode; low: BiquadFilterNode; skid: AudioBufferSourceNode; sg: GainNode } | null = null;
  private start() {
    const c = live();
    if (!c) return null;
    const [a, b] = [c.createOscillator(), c.createOscillator()], g = c.createGain(), low = c.createBiquadFilter(), skid = c.createBufferSource(), sg = c.createGain(), band = c.createBiquadFilter();
    a.type = "sawtooth"; b.type = "square"; low.type = "lowpass"; band.type = "bandpass"; band.frequency.value = 1700; band.Q.value = 3.5;
    g.gain.value = sg.gain.value = 0;
    a.connect(low); b.connect(low); low.connect(g).connect(c.destination);
    skid.buffer = noise(c); skid.loop = true; skid.connect(band).connect(sg).connect(c.destination);
    a.start(); b.start(); skid.start();
    return (this.parts = { c, a, b, g, low, skid, sg });
  }
  /** `v` da 0 a 1 e oltre, `slide` quanto strisciano le gomme. */
  set(v: number, slide: number, loud: number) {
    const p = this.parts ?? (loud ? this.start() : null);
    if (!p) return;
    const t = p.c.currentTime, f = 48 + 105 * Math.min(1.5, v) + Math.sin(t * 23) * 1.5;
    p.a.frequency.setTargetAtTime(f, t, 0.06); p.b.frequency.setTargetAtTime(f * 0.503, t, 0.06);
    p.low.frequency.setTargetAtTime(320 + 1100 * v, t, 0.08);
    p.g.gain.setTargetAtTime(loud * (0.045 + 0.02 * v), t, 0.08); p.sg.gain.setTargetAtTime(loud * slide * 0.1, t, 0.05);
  }
  stop() {
    const p = this.parts;
    this.parts = null;
    if (!p) return;
    const t = p.c.currentTime;
    for (const g of [p.g, p.sg]) g.gain.setTargetAtTime(0, t, 0.05);
    for (const s of [p.a, p.b, p.skid]) s.stop(t + 0.4);
  }
}

/** Una tarantella in la minore, in 6/8: melodia, basso e tamburello. Otto battute, due volte diverse. Zero è una pausa. */
const TUNE = [
  [69, 71, 72, 76, 74, 72], [71, 72, 74, 72, 71, 69], [68, 69, 71, 74, 72, 71], [72, 71, 69, 69, 0, 64], [69, 71, 72, 76, 74, 72], [77, 76, 74, 76, 74, 72], [71, 72, 74, 71, 69, 68], [69, 0, 69, 69, 0, 0],
  [76, 76, 76, 79, 77, 76], [77, 76, 74, 74, 0, 74], [74, 74, 74, 77, 76, 74], [76, 74, 72, 72, 0, 72], [72, 71, 69, 77, 76, 74], [76, 74, 72, 71, 72, 74], [76, 71, 72, 74, 71, 68], [69, 0, 64, 69, 0, 0],
] as const;
const BASS = [45, 45, 40, 45, 45, 50, 40, 45, 48, 50, 43, 48, 50, 45, 40, 45] as const, MINOR = new Set([45, 50]);
export class Music {
  private at = 0;
  private n = 0;
  private bus: GainNode | null = null;
  /** Va chiamata spesso: prepara le note dei prossimi attimi. `fast` all'ultimo giro. */
  play(loud: number, fast = false) {
    const c = live();
    if (!c) return;
    if (!this.bus) { this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(c.destination); }
    this.bus.gain.setTargetAtTime(loud, c.currentTime, 0.12);
    if (!loud) { this.at = 0; return; }
    if (this.at < c.currentTime) this.at = c.currentTime + 0.06;
    const step = fast ? 0.122 : 0.142, hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
    while (this.at < c.currentTime + 0.25) {
      const bar = Math.floor(this.n / 6) % TUNE.length, k = this.n % 6, t = this.at, note = TUNE[bar][k], root = BASS[bar];
      const ring = (f: number, long: number, l: number, type: OscillatorType, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(out(c, l, long, t, HERE, this.bus!)); o.start(t); o.stop(t + long + 0.02); };
      // Due voci appena scordate: una fisarmonica alla buona.
      if (note) for (const d of [-7, 8]) ring(hz(note), step * 1.7, 0.1, "square", d);
      if (k === 0 || k === 3) ring(hz(k ? root + 7 : root), step * 2.4, 0.34, "triangle");
      if (k % 3) for (const i of [12, MINOR.has(root) ? 15 : 16, 19]) ring(hz(root + i), step * 0.9, 0.055, "triangle");
      const src = c.createBufferSource(), high = c.createBiquadFilter(), hard = k === 0 || k === 3;
      src.buffer = noise(c); high.type = "highpass"; high.frequency.value = hard ? 3500 : 7000;
      src.connect(high).connect(out(c, hard ? 0.13 : 0.06, hard ? 0.09 : 0.045, t, HERE, this.bus));
      src.start(t, Math.random() * 0.5, 0.12);
      this.at += step;
      this.n++;
    }
  }
  stop() { this.bus?.gain.setTargetAtTime(0, this.bus.context.currentTime, 0.05); const b = this.bus; this.bus = null; if (b) setTimeout(() => b.disconnect(), 500); }
}
