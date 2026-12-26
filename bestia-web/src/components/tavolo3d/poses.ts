/**
 * Pose e gesti costruiti nel codice: busto dritto, spalle al loro posto, mani appoggiate (sulle cosce o sul tavolo).
 * Le clip di Meshy tenevano la schiena curva, la testa china, le mani sospese a mezz'aria e si alzavano dentro il tavolo.
 *
 * Le gambe sedute vengono da una clip già fatta; a ogni fotogramma le braccia si ricalcolano (due ossa: spalla e gomito)
 * partendo da dove deve stare il polso, così la mano ferma resta ferma e quella che si muove passa dove si vuole.
 * Ogni gesto parte dalla posa d'attesa del personaggio e ci ritorna.
 */
import * as THREE from "three";
import type { PlayPose } from "./suonare";

type Side = 1 | -1;
type Vec = readonly [number, number, number];
/** Dove poggia un polso (metri, z in avanti), verso dove punta la mano (gradi verso l'interno) e quanto si apre il gomito. */
interface Hand { at: Vec; inward: number; pitch: number; elbow: number }
export interface IdlePose {
  id: string;
  label: string;
  /** Busto in avanti e di lato, in gradi. */
  lean: number;
  side: number;
  /** Testa: giù (+) o su, e inclinata. */
  nod: number;
  tilt: number;
  left: Hand;
  right: Hand;
  /** Gambe: ginocchia aperte e piede tirato indietro (+) o avanti, sinistro e destro, in gradi. */
  open: number;
  tuck: readonly [number, number];
  seconds: number;
}

/** Il polso sta 4 cm sopra quello su cui poggia: le cosce (0,53 m) o il panno (0,75 m). */
const THIGH: Hand = { at: [0.135, 0.568, 0.13], inward: 24, pitch: -8, elbow: 1.1 };
const TABLE: Hand = { at: [0.13, 0.797, 0.35], inward: 48, pitch: -3, elbow: 0.9 };

export const IDLE_POSES: readonly IdlePose[] = [
  { id: "attesa_dritto", label: "Attesa", lean: 5, side: 1, nod: 1, tilt: 2, left: THIGH, right: { ...THIGH, at: [0.12, 0.566, 0.15], inward: 38 }, open: 9, tuck: [4, -8], seconds: 7 },
  // Al tavolo: avambracci sul bordo, una mano più avanti dell'altra.
  { id: "attesa_tavolo", label: "Mani sul tavolo", lean: 8, side: -1, nod: 3, tilt: 1, left: TABLE, right: { ...TABLE, at: [0.15, 0.797, 0.40], inward: 34 }, open: 6, tuck: [-6, 12], seconds: 8 },
  { id: "attesa_gomito", label: "Una mano sul tavolo", lean: 7, side: 4, nod: 2, tilt: -4, left: { ...TABLE, at: [0.10, 0.797, 0.36], inward: 62 }, right: { ...THIGH, inward: 34 }, open: 10, tuck: [10, -4], seconds: 9 },
  { id: "attesa_conserte", label: "Braccia sul tavolo", lean: 10, side: 1, nod: 1, tilt: 3, left: { ...TABLE, at: [0.045, 0.80, 0.31], inward: 78, elbow: 1.3 }, right: { ...TABLE, at: [0.06, 0.803, 0.385], inward: 74, elbow: 1.3 }, open: 4, tuck: [14, 14], seconds: 10 },
];

/**
 * Mano in un gesto. x è verso l'esterno (vale per le due mani): dove sta il polso, dove puntano le dita, dove guarda il
 * palmo, da che parte va il gomito. `head`: la posizione segue la testa quando si muove.
 */
export interface Grip { at: Vec; to: Vec; palm: Vec; elbow?: Vec; head?: boolean }
/** Un momento di un gesto. Il busto è in gradi rispetto all'attesa; una mano non detta resta (o torna) dov'era appoggiata. */
interface Key {
  t: number;
  /** Avanti, di lato (+ verso la sua destra), girato. */
  lean?: number; side?: number; yaw?: number;
  /** Testa: giù, inclinata, girata. */
  nod?: number; tilt?: number; look?: number;
  /** Quanto si alza dallo sgabello (metri). */
  rise?: number;
  l?: Grip; r?: Grip;
  /** Pugno chiuso 0-1; indice e pollice si possono tenere stesi. */
  fistL?: number; fistR?: number; indexR?: number; thumbR?: number;
  glass?: number;
}
export interface GesturePose { id: string; label: string; seconds: number; keys: (onTable: boolean) => Key[] }

/** n+1 momenti da `from` a `to`. */
const beat = (from: number, to: number, n: number, key: (i: number) => Omit<Key, "t">): Key[] =>
  Array.from({ length: n + 1 }, (_, i) => ({ t: from + ((to - from) * i) / n, ...key(i) }));

const wave = (x: number): Grip => ({ at: [0.3 + x * 0.09, 1.12, 0.16], to: [0.08 + x * 0.7, 1, 0.08], palm: [0, 0, 1], elbow: [0.8, -1, -0.1] });
const clapL = (x: number): Grip => ({ at: [x, 0.945, 0.265], to: [-0.02, 0.45, 0.9], palm: [-1, 0, 0], elbow: [0.9, -1, 0] });
const clapR = (x: number): Grip => ({ ...clapL(x), at: [x, 0.955, 0.27], to: [0, 0.55, 0.83] });
const UP: Grip = { at: [0.27, 1.32, 0.08], to: [0.12, 1, 0.05], palm: [-0.35, 0, 1], elbow: [1, -0.4, 0.1] };
const up = (y: number, x = 0): Grip => ({ ...UP, at: [UP.at[0] + x, UP.at[1] + y, UP.at[2]] });
const temples = (y = 0): Grip => ({ at: [0.205, 1.135 + y, 0.06], to: [-0.42, 1, -0.02], palm: [-1, -0.25, 0], elbow: [1, -0.5, 0.35], head: true });
const megaphone: Grip = { at: [0.125, 0.995, 0.165], to: [-0.16, 0.66, 0.75], palm: [-1, -0.05, -0.25], elbow: [0.9, -1, 0.1], head: true };
const thumb = (y: number): Grip => ({ at: [0.17, 0.98 + y, 0.29], to: [-0.25, 0.05, 1], palm: [-1, 0, -0.25], elbow: [0.6, -1, 0] });
const wag = (x: number): Grip => ({ at: [0.2 + x * 0.02, 1.03, 0.24], to: [x * 0.42, 1, 0.12], palm: [0, -0.1, 1], elbow: [0.7, -1, 0] });
const open = (y: number, out = 0): Grip => ({ at: [0.21 + out, 0.93 + y, 0.29], to: [0.15 + out, 0.25, 1], palm: [-0.45, 1, 0], elbow: [0.5, -1, -0.1] });
const hold: Grip = { at: [0.17, 0.87, 0.31], to: [-0.3, 0.05, 1], palm: [-1, 0, -0.3], elbow: [0.7, -1, 0] };
const sip = (tip: number): Grip => ({ at: [0.125, 1.045 + tip * 0.02, 0.265], to: [-0.95, 0.1, -0.02 + tip * 0.02], palm: [-0.05, -0.35 * tip, -1], elbow: [1, -0.75, 0.1], head: true });
const foldL: Grip = { at: [-0.05, 0.86, 0.165], to: [-1, 0.28, -0.25], palm: [-0.2, -0.1, -1], elbow: [1, -0.75, 0] };
const foldR: Grip = { at: [-0.03, 0.83, 0.215], to: [-1, 0.2, -0.3], palm: [-0.2, -0.1, -1], elbow: [1, -0.75, 0] };
const shield = (y: number): Grip => ({ at: [0.1, 1.13 + y, 0.25], to: [-0.3, 1, 0.05], palm: [-0.1, 0, 1], elbow: [0.9, -0.8, 0.2] });
const reach = (at: Vec, inward: number): Grip => ({ at, to: [-inward, -0.12, 1], palm: [0, -1, -0.12], elbow: [0.9, -1, -0.25] });

/** Gli id sono quelli delle vecchie clip: il tavolo li chiama per nome. */
export const GESTURES: readonly GesturePose[] = [
  { id: "gioca_carta", label: "Gioca una carta", seconds: 1.25, keys: () => [
    // Su, avanti e giù sul panno.
    { t: 0.3, lean: 2, r: reach([0.13, 0.89, 0.40], 0.4) },
    { t: 0.62, lean: 6, nod: 3, r: reach([0.07, 0.83, 0.47], 0.15) },
    { t: 0.78, lean: 5, nod: 3, r: reach([0.07, 0.815, 0.47], 0.15) },
  ] },
  { id: "Stand_Wave_and_Sit_Down", label: "Saluta", seconds: 2.9, keys: () => [
    ...beat(0.5, 2.2, 7, (i) => ({ lean: -2, side: -2, nod: -3, tilt: 5, look: -4, r: wave(i % 2 ? -0.6 : 0.6) })),
  ] },
  { id: "Sit_Cheer_with_Left_Hand", label: "Esulta", seconds: 2.9, keys: () => [
    { t: 0.45, lean: -5, nod: -7, l: up(0), r: up(0) },
    ...beat(0.65, 2.05, 6, (i) => ({ lean: -4, side: i % 2 ? 4 : -4, nod: -7, tilt: i % 2 ? -5 : 5, l: up(i % 2 ? 0.02 : -0.05, i % 2 ? 0 : 0.03), r: up(i % 2 ? -0.05 : 0.02, i % 2 ? 0.03 : 0) })),
  ] },
  { id: "Sitting_Clap", label: "Applaude", seconds: 3.2, keys: () => [
    { t: 0.42, lean: 1, nod: -2, l: clapL(0.12), r: clapR(0.13) },
    ...beat(0.56, 2.52, 14, (i) => ({ lean: i % 2 ? 1 : 2, nod: i % 2 ? -2 : 0, tilt: 3 * Math.sin(i * 0.7), l: clapL(i % 2 ? 0.075 : 0.028), r: clapR(i % 2 ? 0.12 : 0.028) })),
  ] },
  { id: "Sit_Hands_on_Head_Lean_Back", label: "Mani in testa", seconds: 4.2, keys: () => [
    { t: 0.55, lean: -4, nod: -6, l: temples(), r: temples() },
    { t: 1.1, lean: -7, nod: -10, l: temples(0.01), r: temples(0.01) },
    { t: 1.7, lean: 3, nod: 12, look: 0, l: temples(), r: temples() },
    { t: 2.1, lean: 4, nod: 13, look: 9, l: temples(), r: temples() },
    { t: 2.5, lean: 4, nod: 13, look: -9, l: temples(), r: temples() },
    { t: 2.9, lean: 4, nod: 12, look: 7, l: temples(), r: temples() },
    { t: 3.3, lean: 3, nod: 10, l: temples(), r: temples() },
  ] },
  { id: "Seated_Fist_Pump", label: "Pugno", seconds: 2.5, keys: () => [
    { t: 0.42, lean: -3, side: -2, nod: -4, r: { at: [0.23, 1.2, 0.2], to: [0, 1, 0.1], palm: [-0.7, 0, -0.7], elbow: [0.8, -1, 0] }, fistR: 1 },
    { t: 0.66, lean: 7, side: 3, nod: 4, r: { at: [0.23, 0.99, 0.23], to: [-0.1, 1, 0.35], palm: [-0.7, 0, -0.7], elbow: [0.5, -1, -0.5] }, fistR: 1 },
    { t: 0.95, lean: 2, nod: 0, r: { at: [0.23, 1.1, 0.23], to: [0, 1, 0.2], palm: [-0.7, 0, -0.7], elbow: [0.6, -1, -0.2] }, fistR: 1 },
    { t: 1.18, lean: 7, side: 3, nod: 4, r: { at: [0.23, 0.99, 0.23], to: [-0.1, 1, 0.35], palm: [-0.7, 0, -0.7], elbow: [0.5, -1, -0.5] }, fistR: 1 },
    { t: 1.6, lean: 5, side: 2, nod: 2, r: { at: [0.23, 1.0, 0.23], to: [-0.1, 1, 0.35], palm: [-0.7, 0, -0.7], elbow: [0.5, -1, -0.5] }, fistR: 1 },
  ] },
  { id: "Stand_Cheer_and_Sit_Down", label: "In piedi!", seconds: 3.7, keys: () => {
    // Si alza a metà, con i piedi fermi: in piedi del tutto finirebbe dentro il tavolo.
    const fists = (y: number): Grip => ({ at: [0.27, 1.5 + y, 0.12], to: [0.05, 1, 0.05], palm: [-0.35, 0, 1], elbow: [1, -0.4, 0.1] });
    return [
      { t: 0.3, lean: 9, nod: -4, rise: 0.02, l: { at: [0.24, 0.97, 0.24], to: [-0.1, 1, 0.3], palm: [-1, 0, 0] }, r: { at: [0.24, 0.97, 0.24], to: [-0.1, 1, 0.3], palm: [-1, 0, 0] }, fistL: 1, fistR: 1 },
      { t: 0.75, lean: -4, nod: -6, rise: 0.2, l: fists(0), r: fists(0), fistL: 1, fistR: 1 },
      ...beat(0.98, 1.9, 4, (i) => ({ lean: -3, side: i % 2 ? 2 : -2, nod: -6, rise: i % 2 ? 0.2 : 0.165, l: fists(i % 2 ? 0 : -0.09), r: fists(i % 2 ? 0 : -0.09), fistL: 1, fistR: 1 })),
      { t: 2.5, lean: 7, nod: -2, rise: 0.05, l: { at: [0.25, 1.0, 0.24], to: [0, 0.6, 0.8], palm: [-0.6, -0.8, 0] }, r: { at: [0.25, 1.0, 0.24], to: [0, 0.6, 0.8], palm: [-0.6, -0.8, 0] } },
      { t: 3.1, lean: 2, rise: 0 },
    ];
  } },
  { id: "Sit_Thumbs_Up_Right", label: "Pollice", seconds: 2.6, keys: () => [
    { t: 0.45, lean: 1, nod: -3, tilt: 5, r: thumb(0.03), fistR: 1, thumbR: 1 },
    { t: 0.68, lean: 4, nod: 4, tilt: 5, r: thumb(-0.01), fistR: 1, thumbR: 1 },
    { t: 0.95, lean: 3, nod: -1, tilt: 6, r: thumb(0.015), fistR: 1, thumbR: 1 },
    { t: 1.75, lean: 3, nod: -1, tilt: 6, r: thumb(0.012), fistR: 1, thumbR: 1 },
  ] },
  { id: "Sit_Finger_Wag_No", label: "No no", seconds: 2.9, keys: () => [
    ...beat(0.48, 2.1, 7, (i) => ({ lean: 1, nod: 1, look: i % 2 ? 10 : -10, tilt: 2, r: wag(i % 2 ? 1 : -1), fistR: 1, indexR: 1 })),
  ] },
  { id: "Sit_Shout_Hands_on_Mouth", label: "Urla", seconds: 2.6, keys: () => [
    { t: 0.45, lean: -5, nod: -3, l: megaphone, r: megaphone },
    { t: 0.75, lean: 8, nod: -8, l: megaphone, r: megaphone },
    { t: 1.05, lean: 5, nod: -5, l: megaphone, r: megaphone },
    { t: 1.3, lean: 9, nod: -8, l: megaphone, r: megaphone },
    { t: 1.8, lean: 7, nod: -7, l: megaphone, r: megaphone },
  ] },
  { id: "Sitting_Answering_Questions", label: "Chiacchiera", seconds: 6.6, keys: () => [
    { t: 0.6, lean: 2, look: -14, tilt: 3, r: open(0.03) },
    { t: 1.0, lean: 3, look: -16, nod: 3, r: open(-0.02, 0.02) },
    { t: 1.5, lean: 2, look: -14, tilt: 4, r: open(0.03, 0.04) },
    { t: 2.1, look: 4, nod: 1, r: open(-0.01) },
    { t: 2.8, lean: 2, look: 16, tilt: -4, l: open(0.03) },
    { t: 3.2, lean: 3, look: 18, nod: 3, l: open(-0.02, 0.02) },
    { t: 3.8, lean: -1, look: 6, nod: -3, l: open(0.05, 0.03), r: open(0.05, 0.03) },
    { t: 4.3, lean: -2, look: -4, tilt: 7, nod: -2, l: open(0.07, 0.06), r: open(0.07, 0.06) },
    { t: 4.9, lean: 0, look: -6, tilt: 5, l: open(0.04, 0.04), r: open(0.04, 0.04) },
  ] },
  { id: "Sit_and_Drink", label: "Beve", seconds: 5, keys: () => [
    { t: 0.5, lean: 2, nod: 4, look: -4, r: hold, fistR: 0.35, glass: 0 },
    { t: 0.8, lean: 2, nod: 4, look: -4, r: hold, fistR: 0.5, glass: 1 },
    { t: 1.5, nod: 0, r: sip(0), fistR: 0.5, glass: 1 },
    { t: 2.0, lean: -4, nod: -11, r: sip(1), fistR: 0.5, glass: 1 },
    { t: 2.9, lean: -5, nod: -14, r: sip(1.2), fistR: 0.5, glass: 1 },
    { t: 3.3, lean: -1, nod: -2, r: sip(0), fistR: 0.5, glass: 1 },
    { t: 4.0, lean: 2, nod: 3, look: -4, r: hold, fistR: 0.5, glass: 1 },
    { t: 4.3, lean: 2, nod: 2, r: hold, fistR: 0.4, glass: 0 },
  ] },
  { id: "Sit_and_Doze_Off", label: "Si appisola", seconds: 9, keys: () => [
    { t: 1.4, lean: 3, nod: 10, tilt: 3 },
    { t: 1.9, lean: 2, nod: 4, tilt: 3 },
    { t: 3.4, lean: 6, side: 3, nod: 19, tilt: 8 },
    { t: 4.6, lean: 5, side: 3, nod: 17, tilt: 9 },
    { t: 5.9, lean: 7, side: 4, nod: 21, tilt: 10 },
    { t: 7.0, lean: 7, side: 4, nod: 20, tilt: 10 },
    // Si sveglia di colpo e si guarda attorno.
    { t: 7.25, lean: -4, nod: -7 },
    { t: 7.7, lean: -2, nod: -2, look: 14 },
    { t: 8.2, lean: -1, nod: 0, look: -12 },
  ] },
  { id: "Sit_on_Chair_Arms_Crossed", label: "Braccia conserte", seconds: 5, keys: () => [
    { t: 0.4, lean: -1, l: { ...foldL, at: [0.1, 0.9, 0.22] }, r: { ...foldR, at: [0.12, 0.88, 0.27] } },
    { t: 0.75, lean: -3, nod: 1, l: foldL, r: foldR },
    { t: 1.7, lean: -3, nod: 1, look: 12, tilt: -3, l: foldL, r: foldR },
    { t: 2.8, lean: -3, nod: -2, look: -10, tilt: 3, l: foldL, r: foldR },
    { t: 4.0, lean: -2, l: foldL, r: foldR },
    { t: 4.35, lean: -1, l: { ...foldL, at: [0.1, 0.9, 0.22] }, r: { ...foldR, at: [0.12, 0.88, 0.27] } },
  ] },
  { id: "Sit_Dodge", label: "Schiva", seconds: 2.6, keys: () => [
    { t: 0.3, lean: 3, side: 13, yaw: -8, nod: 8, tilt: 8, l: shield(0), r: shield(0.02) },
    { t: 0.5, lean: 6, side: 19, yaw: -10, nod: 12, tilt: 10, l: shield(-0.03), r: shield(-0.01) },
    { t: 1.1, lean: 6, side: 18, yaw: -9, nod: 11, tilt: 9, l: shield(-0.03), r: shield(-0.01) },
    { t: 1.55, lean: 2, side: 5, nod: 2, look: 8, l: shield(-0.08), r: shield(-0.07) },
  ] },
  { id: "Angry_To_Tantrum_Sit", label: "Scenata", seconds: 3.6, keys: (onTable) => {
    // Pugni sul tavolo (o sulle ginocchia), poi braccia al cielo.
    const y = onTable ? 0.815 : 0.61, z = onTable ? 0.36 : 0.23;
    const fist = (h: number): Grip => ({ at: [0.17, y + h, z - h * 0.25], to: [-0.12, 0.05 + h * 2.5, 1], palm: [-1, 0, -0.1], elbow: [0.9, -1, -0.1] });
    return [
      { t: 0.35, lean: -2, nod: -4, l: fist(0.2), r: fist(0.2), fistL: 1, fistR: 1 },
      ...beat(0.55, 1.95, 7, (i) => ({ lean: i % 2 ? 3 : 7, nod: i % 2 ? 2 : 8, look: [8, 0, -8, 0][i % 4], l: fist(i % 2 ? 0.17 : 0), r: fist(i % 2 ? 0.17 : 0), fistL: 1, fistR: 1 })),
      { t: 2.45, lean: -5, nod: -9, l: { ...open(0.2, 0.09), to: [0.4, 1, 0.5] }, r: { ...open(0.2, 0.09), to: [0.4, 1, 0.5] } },
      { t: 2.85, lean: -4, nod: -5, look: 6, l: { ...open(0.17, 0.09), to: [0.4, 1, 0.5] }, r: { ...open(0.17, 0.09), to: [0.4, 1, 0.5] } },
    ];
  } },
];
/** Pose che hanno senso solo con un tavolo davanti. */
export const AT_TABLE = new Set(["attesa_tavolo", "attesa_gomito", "attesa_conserte", "gioca_carta"]);

const rad = THREE.MathUtils.degToRad;
const { smoothstep } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const euler = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(x), rad(y), rad(z), "YXZ"));

/** Forma delle mani e bicchiere, un gruppo di valori a fotogramma: li applica Character3D. */
export const SHAPES = ["fingersL", "indexL", "thumbL", "fingersR", "indexR", "thumbR", "glass"] as const;
export interface Motion { clip: THREE.AnimationClip; shapes: Float32Array | null }

/** Valori di una curva morbida che passa per tutti i momenti senza superarli (pendenze armoniche). */
export function sample(times: readonly number[], values: readonly number[][], t: number): number[] {
  let i = 0;
  while (i < times.length - 2 && t > times[i + 1]) i++;
  const h = times[i + 1] - times[i], u = THREE.MathUtils.clamp((t - times[i]) / h, 0, 1);
  return values[i].map((a, k) => {
    const slope = (j: number) => {
      if (j <= 0 || j >= times.length - 1) return 0;
      const d0 = (values[j][k] - values[j - 1][k]) / (times[j] - times[j - 1]), d1 = (values[j + 1][k] - values[j][k]) / (times[j + 1] - times[j]);
      return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
    };
    const b = values[i + 1][k], u2 = u * u, u3 = u2 * u;
    return a * (2 * u3 - 3 * u2 + 1) + b * (3 * u2 - 2 * u3) + h * (slope(i) * (u3 - 2 * u2 + u) + slope(i + 1) * (u3 - u2));
  });
}

/** Mano nello spazio del personaggio: posizione, orientamento, gomito, quanto segue la testa. */
const grip = (s: Side, g: Grip): number[] => {
  const m = (a: Vec) => new THREE.Vector3(a[0] * s, a[1], a[2]);
  const x = m(g.to).normalize().multiplyScalar(s), y = m(g.palm).negate();
  y.addScaledVector(x, -y.dot(x)).normalize();
  const turned = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  return [...m(g.at).toArray(), ...turned.toArray(), ...m(g.elbow ?? [0.8, -1, 0]).toArray(), g.head ? 1 : 0];
};
const restGrip = (s: Side, h: Hand): number[] => [h.at[0] * s, h.at[1], h.at[2], ...euler(-h.pitch, -s * (90 + h.inward), 0).toArray(), s * h.elbow, -1, -0.25, 0];

interface Trunk { lean: number; side: number; yaw: number; nod: number; tilt: number; neck: number; look: number; rise: number }
const LEGS = ["UpLeg", "Leg", "Foot", "ToeBase"] as const;

/** Prepara pose d'attesa e gesti per il corpo base; `seat` è la clip da cui prendere bacino e gambe. */
export function createPoser(body: THREE.Object3D, seat: THREE.AnimationClip) {
  body.updateMatrixWorld(true);
  const bones = new Map<string, THREE.Object3D>();
  body.traverse((o) => { if ((o as THREE.Bone).isBone) bones.set(o.name, o); });
  const saved = [...bones.values()].map((b) => ({ b, q: b.quaternion.clone(), p: b.position.clone() }));
  const rest = new Map([...bones].map(([n, b]) => [n, b.getWorldQuaternion(new THREE.Quaternion())]));
  const restore = () => {
    for (const { b, q, p } of saved) { b.quaternion.copy(q); b.position.copy(p); }
    body.updateMatrixWorld(true);
  };

  // Bacino e gambe della clip seduta, al primo fotogramma.
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(seat).play();
  mixer.setTime(0);
  body.updateMatrixWorld(true);
  const legs = (["Left", "Right"] as const).flatMap((s) => LEGS.map((n) => `${s}${n}`)).filter((n) => bones.has(n));
  const legWorld = new Map(legs.map((n) => [n, bones.get(n)!.getWorldQuaternion(new THREE.Quaternion())]));
  const hips = bones.get("Hips")!, hipsAt = hips.position.clone(), hipsWorld = hips.getWorldPosition(new THREE.Vector3());
  mixer.stopAllAction();
  mixer.uncacheRoot(body);
  restore();

  const names = ["Hips", ...legs, "Spine02", "Spine01", "Spine", "neck", "Head", "LeftShoulder", "RightShoulder", "LeftArm", "RightArm", "LeftForeArm", "RightForeArm", "LeftHand", "RightHand"].filter((n) => bones.has(n));
  const at = (n: string) => bones.get(n)!.getWorldPosition(new THREE.Vector3());
  /** Mette l'osso nel mondo a `turn` × orientamento a riposo. */
  const set = (name: string, turn: THREE.Quaternion) => setWorld(name, turn.clone().multiply(rest.get(name)!));
  const setWorld = (name: string, world: THREE.Quaternion) => {
    const b = bones.get(name)!;
    b.quaternion.copy(b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
    b.updateMatrixWorld(true);
  };
  /** Dove si piega un arto di due ossa lunghe a e b, dalla parte di `pole`. */
  const bend = (from: THREE.Vector3, line: THREE.Vector3, d: number, a: number, b: number, pole: THREE.Vector3) => {
    const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    return from.clone().addScaledVector(line, a * cos).addScaledVector(pole.projectOnPlane(line).normalize(), a * Math.sqrt(1 - cos * cos));
  };

  const arm = (s: Side, hand: readonly number[]) => {
    const n = s === 1 ? "Left" : "Right";
    const out = X.clone().multiplyScalar(s);
    const shoulder = at(`${n}Arm`), a = at(`${n}ForeArm`).distanceTo(shoulder), b = at(`${n}Hand`).distanceTo(at(`${n}ForeArm`));
    const line = new THREE.Vector3().fromArray(hand).sub(shoulder);
    const palm = new THREE.Quaternion().fromArray(hand, 3).normalize();
    const d = Math.min(line.length(), (a + b) * 0.985);
    line.normalize();
    const elbow = bend(shoulder, line, d, a, b, new THREE.Vector3().fromArray(hand, 7));
    const upper = new THREE.Quaternion().setFromUnitVectors(out, elbow.clone().sub(shoulder).normalize());
    set(`${n}Arm`, upper);
    const fore = shoulder.clone().addScaledVector(line, d).sub(elbow).normalize();
    // Un polso non si piega più di così: oltre, la mano segue l'avambraccio.
    const fingers = out.clone().applyQuaternion(palm), over = fingers.angleTo(fore) - WRIST;
    if (over > 0) palm.premultiply(new THREE.Quaternion().setFromAxisAngle(fingers.cross(fore).normalize(), over));
    // L'avambraccio divide la torsione tra gomito e polso.
    const along = new THREE.Quaternion().setFromUnitVectors(out.clone().applyQuaternion(upper), fore).multiply(upper);
    const flat = new THREE.Quaternion().setFromUnitVectors(out.clone().applyQuaternion(palm), fore).multiply(palm);
    set(`${n}ForeArm`, along.slerp(flat, 0.55));
    set(`${n}Hand`, palm);
  };

  /** Tutto il corpo in una posa: le gambe tengono i piedi fermi anche quando ci si alza. */
  const place = (p: IdlePose, v: Trunk, left: readonly number[], right: readonly number[]) => {
    hips.position.copy(hipsAt);
    // Bacino un po' indietro e schiena appena curva: seduti comodi, non sull'attenti.
    set("Hips", euler(-7, 0, 0));
    const sit = () => {
      for (const n of legs) {
        const s = n.startsWith("Left") ? 1 : -1;
        const turn = euler(n.endsWith("Leg") && !n.endsWith("UpLeg") ? p.tuck[s === 1 ? 0 : 1] : 0, s * p.open, 0);
        setWorld(n, turn.multiply(legWorld.get(n)!));
      }
    };
    sit();
    if (v.rise > 0) {
      const seated = (["Left", "Right"] as const).map((n) => ({ n, knee: at(`${n}Leg`), foot: at(`${n}Foot`), hip: at(`${n}UpLeg`), q: LEGS.map((l) => bones.get(n + l)?.getWorldQuaternion(new THREE.Quaternion())) }));
      hips.position.copy(hips.parent!.worldToLocal(hipsWorld.clone().add(new THREE.Vector3(0, v.rise, v.rise * 0.3))));
      hips.updateMatrixWorld(true);
      for (const { n, knee, foot, hip, q } of seated) {
        const from = at(`${n}UpLeg`), a = knee.distanceTo(hip), b = foot.distanceTo(knee), line = foot.clone().sub(from), d = Math.min(line.length(), (a + b) * 0.995);
        const bent = bend(from, line.normalize(), d, a, b, knee.clone().sub(from));
        const swing = (u: THREE.Vector3, w: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(u.normalize(), w.normalize());
        setWorld(`${n}UpLeg`, swing(knee.clone().sub(hip), bent.clone().sub(from)).multiply(q[0]!));
        setWorld(`${n}Leg`, swing(foot.clone().sub(knee), foot.clone().sub(bent)).multiply(q[1]!));
        for (const k of [2, 3]) if (q[k]) setWorld(n + LEGS[k], q[k]!);
      }
    }
    set("Spine02", euler(v.lean * 0.35 - 3, v.yaw * 0.3, -v.side * 0.35));
    set("Spine01", euler(v.lean * 0.75, v.yaw * 0.6, -v.side * 0.7));
    const chest = euler(v.lean, v.yaw, -v.side);
    set("Spine", chest);
    set("neck", euler(v.lean * 0.6 + v.nod * 0.4, v.neck, -v.tilt * 0.4));
    const head = euler(v.nod, v.look, -v.tilt);
    set("Head", head);
    const headAt = at("Head");
    for (const s of [1, -1] as const) {
      const hand = [...(s === 1 ? left : right)], follow = hand[10];
      if (follow > 0) {
        const wrist = new THREE.Vector3().fromArray(hand), moved = wrist.clone().sub(HEAD_AT).applyQuaternion(head).add(headAt);
        wrist.lerp(moved, follow).toArray(hand);
        new THREE.Quaternion().slerp(head, follow).multiply(new THREE.Quaternion().fromArray(hand, 3).normalize()).toArray(hand, 3);
      }
      const n = s === 1 ? "LeftShoulder" : "RightShoulder";
      set(n, chest);
      // La clavicola si alza un po' con il braccio basso (senza, la spalla "cade": il modello nasce a T) e con il braccio in alto.
      const from = at(s === 1 ? "LeftArm" : "RightArm"), high = new THREE.Vector3().fromArray(hand).sub(from).normalize().y;
      const lift = SHOULDER_LIFT * smoothstep(-high, -0.1, 0.35) + 13 * smoothstep(high, 0.2, 1);
      set(n, chest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, s * rad(lift))));
      arm(s, hand);
    }
  };

  const record = (id: string, seconds: number, frames: number, pose: (t: number, f: number) => void) => {
    const times: number[] = [], values = new Map<string, number[]>(names.map((n) => [n, []])), hipsPath: number[] = [];
    for (let f = 0; f <= frames; f++) {
      const t = (f / frames) * seconds;
      times.push(t);
      pose(t, f);
      for (const n of names) values.get(n)!.push(...bones.get(n)!.quaternion.toArray());
      hipsPath.push(...hips.position.toArray());
    }
    restore();
    return new THREE.AnimationClip(id, seconds, [
      ...names.map((n) => new THREE.QuaternionKeyframeTrack(`${n}.quaternion`, times, values.get(n)!)),
      new THREE.VectorKeyframeTrack("Hips.position", times, hipsPath),
    ]);
  };

  return {
    idle: (p: IdlePose): Motion => {
      const left = restGrip(1, p.left), right = restGrip(-1, p.right);
      return { shapes: null, clip: record(p.id, p.seconds, Math.round(p.seconds * 6), (time) => {
        const t = (time / p.seconds) * Math.PI * 2;
        // Spostamenti di peso lenti: il busto oscilla di un grado, la testa un po' di più e in ritardo.
        const yaw = 1.5 * Math.sin(t + 0.4);
        place(p, {
          lean: p.lean + 0.8 * Math.sin(t), side: p.side + 0.9 * Math.sin(t + 1), yaw, rise: 0,
          nod: p.nod + 1.2 * Math.sin(2 * t - 0.5), tilt: p.tilt + 1.2 * Math.sin(t + 0.9), neck: yaw + 2 * Math.sin(t - 0.6), look: yaw + 5 * Math.sin(t - 0.8),
        }, left, right);
      }) };
    },
    /** Chi suona: una battuta che si ripete, lunga `seconds`. */
    loop: (m: PlayPose, seconds: number): Motion => {
      const p: IdlePose = { ...IDLE_POSES[0], id: m.id, open: m.open, tuck: m.tuck };
      const frames = Math.round(seconds * MOTION_FPS), shapes = new Float32Array((frames + 1) * SHAPES.length);
      return { shapes, clip: record(m.id, seconds, frames, (time, f) => {
        const { l, r, fistL = 0, fistR = 0, ...v } = m.at(((time / seconds) * 4) % 4);
        shapes.set([fistL, fistL, -0.35 * fistL, fistR, fistR, -0.35 * fistR, 0], f * SHAPES.length);
        place(p, { ...v, yaw: 0, neck: v.look * 0.4, rise: m.rise }, grip(1, l), grip(-1, r));
      }) };
    },
    gesture: (g: GesturePose, p: IdlePose): Motion => {
      const middle = g.keys(p.left.at[1] > LOW);
      // Dalle cosce la strada è più lunga: un attimo in più per salire e per tornare giù.
      const extra = middle.some((k) => (k.l && p.left.at[1] < LOW) || (k.r && p.right.at[1] < LOW)) ? 0.22 : 0, seconds = g.seconds + 2 * extra;
      const keys: Key[] = [{ t: 0 }, ...middle.map((k) => ({ ...k, t: k.t + extra })), { t: seconds }];
      const times = keys.map((k) => k.t);
      const trunk = keys.map((k) => [k.lean ?? 0, k.side ?? 0, k.yaw ?? 0, k.nod ?? 0, k.tilt ?? 0, k.look ?? 0, k.rise ?? 0,
        // Indice e pollice sono forme a parte: l'indice si chiude con il pugno; il pollice si alza da solo, o nel pugno si stringe un po' contro le dita.
        k.fistL ?? 0, k.fistL ?? 0, -0.35 * (k.fistL ?? 0), k.fistR ?? 0, (k.fistR ?? 0) * (1 - (k.indexR ?? 0)), k.thumbR ?? -0.35 * (k.fistR ?? 0), k.glass ?? 0]);
      const path = (s: Side) => {
        const still = s === 1 ? p.left : p.right, home = restGrip(s, still), ts: number[] = [], vs: number[][] = [];
        const add = (t: number, v: number[]) => {
          const last = vs.at(-1);
          // Stesso verso del momento prima, se no la mano fa il giro lungo.
          if (last && v[3] * last[3] + v[4] * last[4] + v[5] * last[5] + v[6] * last[6] < 0) v = v.map((x, i) => (i > 2 && i < 7 ? -x : x));
          ts.push(t);
          vs.push(v);
        };
        // Dalle cosce la mano sale vicino al corpo, dietro il bordo del tavolo.
        const via = grip(s, VIA);
        keys.forEach((k, i) => {
          const hand = s === 1 ? k.l : k.r, before = i > 0 && (s === 1 ? keys[i - 1].l : keys[i - 1].r);
          const low = still.at[1] < LOW, height = (hand || before || VIA).at[1];
          if (low && i > 0 && !!hand !== !!before && height > 0.8) add(keys[i - 1].t + (k.t - keys[i - 1].t) * (hand ? 0.5 : 0.45), via);
          add(k.t, hand ? grip(s, hand) : home);
        });
        return (t: number) => sample(ts, vs, t);
      };
      const left = path(1), right = path(-1);
      const frames = Math.round(seconds * MOTION_FPS), shapes = new Float32Array((frames + 1) * SHAPES.length);
      const clip = record(g.id, seconds, frames, (t, f) => {
        const [lean, side, yaw, nod, tilt, look, rise, ...hands] = sample(times, trunk, t);
        shapes.set(hands, f * SHAPES.length);
        place(p, { lean: p.lean + lean, side: p.side + side, yaw, nod: p.nod + nod, tilt: p.tilt + tilt, neck: yaw + look * 0.4, look: yaw + look, rise }, left(t), right(t));
      });
      return { clip, shapes };
    },
  };
}
export type Poser = ReturnType<typeof createPoser>;

export const MOTION_FPS = 24;
/** Gradi di cui si alza la clavicola quando il braccio è abbassato. */
const SHOULDER_LIFT = 9;
/** Quanto si piega al massimo un polso. */
const WRIST = rad(58);
/** Sotto questa altezza la mano è appoggiata sulle cosce, non sul tavolo. */
const LOW = 0.7;
/** Osso della testa da seduti: le mani "sulla testa" sono misurate da qui. */
const HEAD_AT = new THREE.Vector3(0, 1.05, 0.026);
const VIA: Grip = { at: [0.25, 0.8, 0.13], to: [-0.3, 0.8, 0.45], palm: [-0.8, 0, -0.5], elbow: [1, -0.6, -0.5] };

const KNUCKLES = 0.5, CURL = rad(42), FIST = rad(300);
const v = new THREE.Vector3();
/** Dove finiscono le dita (frazione della mano) a seconda di dove si è di traverso: indice, medio, anulare, mignolo. */
const fingerEnd = (z: number) => (z < -0.222 ? 0.7 : z < -0.09 ? 0.86 : z < 0.07 ? 1 : 0.95);

/**
 * Le mani nascono piatte come palette e lo scheletro non ha dita: si piegano una volta sola nella forma, dalle nocche
 * in giù, così appoggiate sembrano rilassate. Pugno, indice e pollice sono forme aggiunte (morph) da accendere nei gesti,
 * nell'ordine di SHAPES.
 */
export function relaxHands(body: THREE.Object3D) {
  body.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    const { geometry: g, skeleton, bindMatrix } = o as THREE.SkinnedMesh;
    const pos = g.getAttribute("position"), nor = g.getAttribute("normal"), index = g.getAttribute("skinIndex"), weight = g.getAttribute("skinWeight");
    const back = bindMatrix.clone().invert(), turn = new THREE.Matrix3().getNormalMatrix(bindMatrix), turnBack = new THREE.Matrix3().getNormalMatrix(back);
    let P: Float32Array | null = null, N: Float32Array | null = null;
    const morphs: { p: Float32Array; n: Float32Array }[] = [];
    for (const s of [1, -1] as const) {
      const bone = skeleton.bones.findIndex((b) => b.name === (s === 1 ? "LeftHand" : "RightHand"));
      if (bone < 0) continue;
      const wrist = v.setFromMatrixPosition(skeleton.boneInverses[bone].clone().invert()).x * s, wristZ = v.z;
      const hand: { i: number; p: THREE.Vector3 }[] = [];
      for (let i = 0; i < pos.count; i++) {
        let k = 0;
        for (let c = 0; c < 4; c++) if (index.getComponent(i, c) === bone) k += weight.getComponent(i, c);
        if (k > 0.5) hand.push({ i, p: new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(bindMatrix) });
      }
      const length = hand.reduce((m, h) => Math.max(m, h.p.x * s), 0) - wrist;
      if (length <= 0.05) continue;
      const from = wrist + length * KNUCKLES;
      const row = hand.filter((h) => Math.abs(h.p.x * s - from) < length * 0.08);
      const mid = row.reduce((a, h) => a + h.p.y, 0) / Math.max(1, row.length);
      if (!P || !N) {
        P = new Float32Array(pos.count * 3);
        N = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).toArray(P, i * 3); v.fromBufferAttribute(nor, i).toArray(N, i * 3); }
        for (let k = 0; k < 6; k++) morphs.push({ p: new Float32Array(pos.count * 3), n: new Float32Array(pos.count * 3) });
      }
      const first = s === 1 ? 0 : 3;
      for (const { i, p } of hand) {
        const n = new THREE.Vector3().fromBufferAttribute(nor, i).applyMatrix3(turn).normalize();
        const x = (p.x * s - wrist) / length, z = (p.z - wristZ) / length;
        /** La fila delle dita diventa un arco verso il palmo: quanto si piega in tutto, da dove a dove. */
        const curled = (start: number, end: number, angle: number) => {
          const u = p.x * s - start, bent = angle / (end - start), a = bent * Math.max(0, u), h = p.y - mid;
          if (u <= 0) return { p: p.clone(), n: n.clone() };
          return { p: new THREE.Vector3(s * (start + Math.sin(a) / bent + Math.sin(a) * h), mid - (1 - Math.cos(a)) / bent + Math.cos(a) * h, p.z), n: n.clone().applyAxisAngle(Z, -s * a) };
        };
        const relaxed = curled(from, wrist + length, CURL);
        v.copy(relaxed.p).applyMatrix4(back).toArray(P, i * 3);
        v.copy(relaxed.n).applyMatrix3(turnBack).normalize().toArray(N, i * 3);
        const morph = (k: number, to: { p: THREE.Vector3; n: THREE.Vector3 }) => {
          v.copy(to.p).applyMatrix4(back).toArray(morphs[k].p, i * 3);
          v.copy(to.n).applyMatrix3(turnBack).normalize().toArray(morphs[k].n, i * 3);
          for (let c = 0; c < 3; c++) { morphs[k].p[i * 3 + c] -= P![i * 3 + c]; morphs[k].n[i * 3 + c] -= N![i * 3 + c]; }
        };
        // Il pollice è la parte che sporge in avanti, prima delle nocche.
        const isThumb = x < 0.62 ? smoothstep(z, 0.165 + 0.25 * (x - 0.34) - 0.02, 0.165 + 0.25 * (x - 0.34) + 0.025) : 0;
        if (isThumb < 0.5) {
          const end = fingerEnd(z), start = end < 0.8 ? 0.44 : KNUCKLES;
          // Le dita corte si chiudono con lo stesso raggio, non più strette.
          const angle = Math.min(FIST, (end - start) / 0.082);
          if (x > start) morph(first + (z > 0.07 ? 1 : 0), curled(wrist + length * start, wrist + length * end, angle));
        }
        if (isThumb > 0 && x > 0.2) {
          const a = s * rad(-58) * isThumb * smoothstep(x, 0.2, 0.36);
          const pivot = new THREE.Vector3(s * (wrist + length * 0.24), mid, wristZ + length * 0.15);
          morph(first + 2, { p: p.clone().sub(pivot).applyAxisAngle(Y, a).add(pivot), n: n.clone().applyAxisAngle(Y, a) });
        }
      }
    }
    if (!P || !N) return;
    g.setAttribute("position", new THREE.BufferAttribute(P, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
    g.morphAttributes.position = morphs.map((m) => new THREE.BufferAttribute(m.p, 3));
    g.morphAttributes.normal = morphs.map((m) => new THREE.BufferAttribute(m.n, 3));
    g.morphTargetsRelative = true;
    o.updateMorphTargets();
  });
}
const Y = new THREE.Vector3(0, 1, 0);
