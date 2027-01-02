/** I suoni del paese: clacson, botti, motore, campane e treno. Bassi e morbidi: si sentono a lungo. */
import { context, isUnlocked } from "@/lib/sounds";
import { burst, sounds as shots, tone, type Place } from "@/sparatutto/suoni";
import type { News } from "./paese";

const HERE: Place = { near: 1, side: 0 };
/** Fin dove arriva ogni suono (metri): a quella distanza è a metà. */
export const REACH: Record<News["what"], number> = { clacson: 14, botto: 13, porta: 7, motore: 9, ali: 8, soldi: 99, lavoro: 99, tardi: 99, carta: 99, multa: 99, ahi: 10, campana: 190, fischio: 190, tutte: 99, spesa: 99, niente: 99, sparo: 7, doppietta: 7 };
const notes = (list: readonly number[], gap: number, long: number, loud: number) => list.forEach((f, i) => tone(f, f, long, loud, "triangle", HERE, i * gap));

export const sounds: Record<News["what"], (p: Place, hard: number) => void> = {
  clacson(p) { for (const f of [311, 392]) tone(f, f * 0.99, 0.34, 0.11, "triangle", p); tone(156, 154, 0.34, 0.1, "sawtooth", p); },
  botto(p, hard) { burst(0.25 + 0.3 * hard, 0.25 + 0.4 * hard, 1900, 120, p); tone(120, 45, 0.22, 0.2 + 0.3 * hard, "triangle", p); if (hard > 0.5) burst(0.5, 0.12, 5200, 1800, p, 0.05); },
  porta(p) { burst(0.07, 0.3, 900, 160, p); tone(110, 60, 0.09, 0.25, "sine", p); },
  motore(p) { for (let i = 0; i < 4; i++) tone(62 + i * 4, 58, 0.09, 0.16, "sawtooth", p, 0.12 + i * 0.1); tone(70, 120, 0.4, 0.14, "triangle", p, 0.52); },
  ali(p) { for (let i = 0; i < 9; i++) burst(0.06, 0.1 * (1 - i / 12), 1500, 500, p, i * 0.075 + Math.random() * 0.02); },
  soldi() { notes([523, 659, 784], 0.08, 0.3, 0.13); burst(0.1, 0.06, 4200, 2200, HERE, 0.26); },
  lavoro() { notes([392, 523], 0.1, 0.28, 0.12); },
  spesa() { notes([523, 440], 0.09, 0.22, 0.11); burst(0.07, 0.07, 3600, 1900, HERE, 0.05); },
  niente() { tone(247, 233, 0.16, 0.1, "triangle", HERE); },
  tardi() { notes([330, 262], 0.18, 0.4, 0.12); },
  carta() { burst(0.08, 0.1, 2600, 900, HERE); notes([440, 554, 659], 0.07, 0.32, 0.12); },
  tutte() { notes([392, 494, 587, 784, 587, 784], 0.13, 0.5, 0.14); },
  multa() { tone(587, 587, 0.16, 0.1, "triangle", HERE); tone(587, 587, 0.24, 0.1, "triangle", HERE, 0.22); },
  sparo: (p) => shots.shot("pistola", p),
  doppietta: (p) => shots.shot("doppietta", p),
  ahi(p) { tone(290, 190, 0.22, 0.15, "triangle", p); burst(0.12, 0.2, 700, 180, p); },
  // Una campana non è una nota sola: i parziali non tornano, e quello basso resta.
  campana(p) { for (const [k, l, s] of [[1, 0.16, 3.2], [0.5, 0.12, 4], [1.19, 0.08, 2.1], [2, 0.05, 1.2]] as const) tone(262 * k, 261 * k, s, l, "sine", p); },
  fischio(p) { for (const f of [330, 415]) { tone(f, f, 0.5, 0.1, "triangle", p); tone(f, f * 0.97, 0.9, 0.1, "triangle", p, 0.6); } },
};

/** Un rumore che continua: il motore di chi guida e il treno che passa. */
export class Hum {
  private nodes: { a: OscillatorNode; b: OscillatorNode; low: BiquadFilterNode; gain: GainNode } | null = null;
  constructor(private readonly base: number, private readonly top: number) {}
  /** `turn`: quanto gira, da 0 a 1; `loud`: quanto si sente. */
  set(turn: number, loud: number) {
    const c = context();
    if (!c || !isUnlocked()) return;
    if (!this.nodes) {
      if (loud <= 0) return;
      const a = c.createOscillator(), b = c.createOscillator(), low = c.createBiquadFilter(), gain = c.createGain();
      a.type = "sawtooth"; b.type = "triangle"; low.type = "lowpass"; gain.gain.value = 0;
      a.connect(low); b.connect(low); low.connect(gain).connect(c.destination);
      a.start(); b.start();
      this.nodes = { a, b, low, gain };
    }
    const { a, b, low, gain } = this.nodes, f = this.base + (this.top - this.base) * turn, t = c.currentTime;
    a.frequency.setTargetAtTime(f, t, 0.05); b.frequency.setTargetAtTime(f * 1.505, t, 0.05);
    low.frequency.setTargetAtTime(190 + 520 * turn, t, 0.08);
    gain.gain.setTargetAtTime(loud, t, 0.09);
  }
  stop() {
    const n = this.nodes, c = context();
    this.nodes = null;
    if (!n || !c) return;
    n.gain.gain.setTargetAtTime(0, c.currentTime, 0.05);
    for (const o of [n.a, n.b]) o.stop(c.currentTime + 0.4);
    n.a.onended = () => n.gain.disconnect();
  }
}
/** Il motore cambia marcia: sale, scala e risale. Da km/h a quanto gira. */
export const revs = (speed: number) => { const gears = [0, 6, 12, 19, 40], g = gears.findLastIndex((v) => speed >= v), from = gears[g], to = gears[g + 1] ?? 60; return Math.min(1, (g ? 0.38 : 0.06) + ((speed - from) / (to - from)) * (g ? 0.5 : 0.75)); };
