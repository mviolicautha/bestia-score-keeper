/** Come si muove chi suona nella band: ogni gesto dura una battuta e si ripete, a tempo con lib/music.ts. */
import type { Grip } from "./poses";

/** Dove sono busto e mani in un momento della battuta (gradi e metri, come nei gesti di poses.ts). */
export interface Playing { lean: number; side: number; nod: number; tilt: number; look: number; l: Grip; r: Grip; fistL?: number; fistR?: number }
export interface PlayPose {
  id: string;
  /** Quanto si alza dallo sgabello (metri): il contrabbasso si suona in piedi. */
  rise: number;
  /** Gambe, come nelle pose d'attesa. */
  open: number;
  tuck: readonly [number, number];
  /** `beat`: da 0 a 4. */
  at: (beat: number) => Playing;
}

/** Il levare "swingato", come nella musica. */
const UP = 2 / 3;
/** Da 0 a 1 e di nuovo a 0 attorno ai colpi: ci si prepara prima e ci si rilassa dopo. */
const hit = (beat: number, at: readonly number[], before = 0.3, after = 0.6) =>
  Math.max(0, ...at.map((h) => {
    const d = ((beat - h + 6) % 4) - 2;
    const k = d < 0 ? 1 + d / before : 1 - d / after;
    return k <= 0 ? 0 : k * k * (3 - 2 * k);
  }));
const wave = (beat: number, cycles: number, late = 0) => Math.sin((beat / 4) * Math.PI * 2 * cycles - late);

export const PLAYING: readonly PlayPose[] = [
  { id: "suona_contrabbasso", rise: 0.33, open: 8, tuck: [0, 0], at: (b) => {
    const pluck = hit(b, [0, 2, 3 + UP], 0.35, 0.35), shift = 0.05 * wave(b, 1);
    return {
      lean: 4 + pluck, side: 4 * wave(b, 1), nod: 5 + 6 * hit(b, [0, 1, 2, 3]), tilt: 6 + 3 * wave(b, 1, 0.6), look: 9,
      l: { at: [0.25 + 0.1 * shift, 1.27 + shift, 0.35 - 0.2 * shift], to: [-0.9, 0.4, 0.1], palm: [-0.3, 0.1, -1], elbow: [1, -0.6, 0] },
      r: { at: [0.05 + 0.06 * pluck - 0.06 * (1 - pluck), 0.9, 0.45 + 0.03 * (1 - pluck)], to: [-1, -0.35, 0.05], palm: [0, 0, -1], elbow: [1, -0.3, 0] },
      fistL: 0.55, fistR: 0.25 + 0.3 * pluck,
    };
  } },
  { id: "suona_piano", rise: 0, open: 6, tuck: [-4, 8], at: (b) => {
    const chord = hit(b, [0], 0.5, 2.6), answer = hit(b, [2 + UP], 0.4, 0.5), roam = 0.03 * wave(b, 1, 0.8);
    const hand = (x: number, down: number): Grip => ({ at: [x, 0.9 - 0.07 * down, 0.37], to: [-0.12, -0.18, 1], palm: [0, -1, -0.1], elbow: [0.9, -1, -0.25] });
    return {
      lean: 7 + 2 * chord, side: 6 * wave(b, 1), nod: 6 + 6 * hit(b, [1, 3]), tilt: 5 * wave(b, 1, 0.5), look: 6 * wave(b, 1, 1),
      l: hand(0.19 + roam, chord), r: hand(0.15 - roam, Math.max(chord * 0.8, answer)), fistL: 0.18, fistR: 0.18,
    };
  } },
  { id: "suona_chitarra", rise: 0, open: 10, tuck: [6, -8], at: (b) => {
    const strum = hit(b, [0, 1 + UP, 2 + UP], 0.3, 0.4), slide = 0.03 * wave(b, 1);
    return {
      lean: 6, side: -2 + 4.5 * wave(b, 1, 0.4), nod: 8 + 6 * hit(b, [1, 3]), tilt: -4 + 3 * wave(b, 1), look: 8 + 6 * wave(b, 1, 0.7),
      l: { at: [0.4 + slide, 0.86 + slide * 0.35, 0.27], to: [-0.45, 0.75, 0.25], palm: [-0.35, 0.15, -1], elbow: [0.7, -1, 0] },
      r: { at: [0.17, 0.87 - 0.12 * strum, 0.325], to: [-1, -0.3 - 0.3 * strum, 0.05], palm: [0, 0, -1], elbow: [1, -0.1, -0.2] },
      fistL: 0.6, fistR: 0.45,
    };
  } },
  { id: "suona_batteria", rise: 0, open: 16, tuck: [2, -10], at: (b) => {
    const tap = hit(b, [1, 3], 0.45, 0.35), turn = (b / 2) * Math.PI * 2;
    const hand = (x: number, y: number, z: number): Grip => ({ at: [x, y, z], to: [-0.55, -0.1, 0.8], palm: [-0.15, -1, 0], elbow: [1, -0.8, -0.1] });
    return {
      lean: 5, side: 5 * wave(b, 1), nod: 3 + 7 * hit(b, [1, 3]), tilt: 4 * wave(b, 1), look: 7 * wave(b, 1, 0.5),
      // La destra gira sul rullante, la sinistra batte sul 2 e sul 4.
      l: hand(0.2, 0.96 - 0.135 * tap, 0.3), r: hand(0.17 + 0.07 * Math.cos(turn), 0.835, 0.31 + 0.055 * Math.sin(turn)),
      fistL: 0.95, fistR: 0.95,
    };
  } },
];
