/** Spari, scoppi e avvisi, fatti al momento. Quello che succede lontano si sente piano e dal suo lato. */
import { context, isUnlocked } from "@/lib/sounds";
import type { WeaponId } from "./armi";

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

function out(c: AudioContext, loud: number, seconds: number, at: number, { near, side }: Place) {
  const g = c.createGain(), pan = c.createStereoPanner(), t = c.currentTime + at;
  g.gain.setValueAtTime(Math.max(0.0002, loud * near), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  pan.pan.value = side * 0.8;
  g.connect(pan).connect(c.destination);
  return g;
}
function ready(place: Place) {
  const c = context();
  return c && isUnlocked() && place.near > 0.03 ? c : null;
}
export function burst(seconds: number, loud: number, from: number, to: number, place: Place, at = 0) {
  const c = ready(place);
  if (!c) return;
  const src = c.createBufferSource(), low = c.createBiquadFilter(), t = c.currentTime + at;
  src.buffer = noise(c);
  low.type = "lowpass";
  // Da lontano arrivano solo i bassi.
  low.frequency.setValueAtTime(from * (0.35 + 0.65 * place.near), t);
  low.frequency.exponentialRampToValueAtTime(to, t + seconds);
  src.connect(low).connect(out(c, loud, seconds, at, place));
  src.start(t, Math.random() * 0.5, seconds + 0.02);
}
export function tone(freq: number, to: number, seconds: number, loud: number, type: OscillatorType = "sine", place: Place = HERE, at = 0) {
  const c = ready(place);
  if (!c) return;
  const osc = c.createOscillator(), t = c.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  osc.connect(out(c, loud, seconds, at, place));
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

const SHOTS: Record<WeaponId, (p: Place) => void> = {
  pistola: (p) => { burst(0.16, 0.3, 5200, 500, p); tone(240, 70, 0.1, 0.25, "triangle", p); },
  doppietta: (p) => { burst(0.34, 0.5, 4200, 180, p); tone(150, 42, 0.22, 0.45, "triangle", p); },
  mitra: (p) => { burst(0.09, 0.22, 6200, 900, p); tone(190, 80, 0.06, 0.16, "triangle", p); },
  bombarda: (p) => { burst(0.2, 0.25, 1400, 200, p); tone(130, 320, 0.13, 0.35, "sine", p); },
};
export const sounds = {
  shot: (w: WeaponId, p: Place) => SHOTS[w](p),
  boom(p: Place) { burst(0.9, 0.7, 2400, 60, p); tone(95, 28, 0.6, 0.6, "sine", p); },
  hit: (head: boolean) => { tone(head ? 1500 : 950, head ? 2100 : 900, 0.07, 0.14, "triangle"); if (head) tone(2100, 2600, 0.09, 0.1, "triangle", HERE, 0.06); },
  ouch: () => { burst(0.14, 0.3, 900, 200, HERE); tone(170, 80, 0.14, 0.25, "sawtooth"); },
  kill: () => [660, 990].forEach((f, i) => tone(f, f, 0.2, 0.13, "triangle", HERE, i * 0.08)),
  out: () => tone(330, 75, 0.6, 0.2, "sawtooth"),
  reload(seconds: number) { burst(0.05, 0.16, 3000, 1200, HERE); burst(0.06, 0.22, 2600, 700, HERE, seconds - 0.12); },
  empty: () => burst(0.03, 0.14, 4000, 2500, HERE),
  roll: () => burst(0.3, 0.1, 900, 250, HERE),
  pick: (food: boolean) => (food ? [520, 700] : [440, 660, 880]).forEach((f, i) => tone(f, f * 1.02, 0.13, 0.12, "triangle", HERE, i * 0.06)),
  tick: () => tone(520, 520, 0.1, 0.13, "square"),
  go: () => tone(1040, 1040, 0.4, 0.14, "square"),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.45, 0.15, "triangle", HERE, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.98, 0.5, 0.13, "triangle", HERE, i * 0.2)),
};
