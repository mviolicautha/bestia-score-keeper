/**
 * Il numero alla pertica: otto battute che si ripetono, a tempo con lib/music.ts. Passi attorno al palo, giro in volo,
 * stella, bandiera, discesa e inchino. Le pose sono punti e direzioni; le ossa si calcolano a ogni fotogramma.
 *
 * Spazio: il palo è l'asse y, lei sta dalla parte di +x e guarda verso +z (il pubblico, quando il giro è a zero).
 */
import * as THREE from "three";
import { sample } from "./poses";

type Vec = readonly [number, number, number];
/** Una mano: sul palo a un'altezza, o libera in un punto. */
type Hold = number | Vec;
interface Pose {
  /** Bacino: posizione; poi quanto si piega avanti, si gira e si inclina di lato (gradi, - verso il palo). */
  hips: Vec; tilt?: Vec;
  /** Petto e testa, come sopra ma rispetto al mondo. */
  chest?: Vec; head?: Vec;
  /** Cosce e stinchi: dove puntano. */
  thighL: Vec; shinL: Vec; thighR: Vec; shinR: Vec;
  l: Hold; r: Hold;
  /** Passi a terra: 1 = le gambe camminano. */
  walk?: number;
}

const DOWN: Vec = [0, -1, 0];
const STAND: Pose = { hips: [0.4, 0.98, 0], tilt: [0, 0, 2], chest: [-2, 0, -4], head: [-4, 0, -6], thighL: [0.03, -1, 0.02], shinL: DOWN, thighR: [0, -1, 0.06], shinR: [0.02, -1, -0.04], l: [0.98, 1.36, 0.12], r: 1.42 };
const SPIN: Pose = { hips: [0.4, 1.1, 0], tilt: [4, 0, -12], chest: [-4, -6, -16], head: [-6, 0, -5], thighL: [0.5, -0.45, 0.6], shinL: [0.25, -0.55, -0.8], thighR: [-0.25, -0.75, 0.5], shinR: [-0.12, -0.45, -0.85], l: 1.2, r: 1.74 };
const STAR: Pose = { hips: [0.42, 1.1, 0], tilt: [0, 0, -14], chest: [-4, 0, -20], head: [-6, 0, -6], thighL: [0.93, 0.1, 0.12], shinL: [0.95, 0.14, 0.06], thighR: [-0.3, -0.95, 0.1], shinR: [-0.2, -0.97, 0.02], l: [1.0, 1.66, 0.1], r: 1.74 };
const FLAG: Pose = { hips: [0.6, 1.2, 0.05], tilt: [0, 0, -74], chest: [0, 0, -68], head: [-8, 0, -40], thighL: [0.84, 0.5, 0.1], shinL: [0.86, 0.48, 0.04], thighR: [0.95, -0.22, -0.06], shinR: [0.6, -0.5, -0.6], l: 1.62, r: 1.0 };
const GLIDE: Pose = { hips: [0.34, 1.0, 0], tilt: [2, 0, -10], chest: [-6, 0, -16], head: [-10, 0, -6], thighL: [0.3, -0.3, 0.9], shinL: [0.28, -0.25, 0.92], thighR: [-0.05, -0.8, 0.5], shinR: [-0.05, -0.5, -0.85], l: [0.92, 1.3, 0.35], r: 1.66 };
const BOW: Pose = { hips: [0.44, 0.93, 0], tilt: [8, 0, 0], chest: [4, 0, -8], head: [-6, 0, -10], thighL: [0.1, -0.86, 0.46], shinL: [0.1, -0.97, 0.1], thighR: [0, -0.93, -0.18], shinR: [0, -0.85, -0.5], l: [0.88, 1.8, 0.1], r: 1.4 };

/** Battute del numero, e a che battuta arriva ogni posa (con i giri fatti fin lì, in tutto un numero intero). */
export const BARS = 8;
/** Senza posa: a metà tra quella prima e quella dopo, con la mano sinistra che passa davanti al corpo. */
const KEYS: readonly { t: number; turn: number; pose?: Pose; pass?: Vec }[] = [
  { t: 0, turn: 0, pose: { ...STAND, l: [0.95, 1.5, 0.2] } },
  { t: 0.35, turn: 0.1, pose: { ...STAND, walk: 1 } },
  { t: 1.6, turn: 0.85, pose: { ...STAND, walk: 1 } },
  { t: 1.82, turn: 0.98, pass: [0.62, 1.3, 0.4] },
  { t: 2.05, turn: 1.17, pose: SPIN },
  { t: 3.1, turn: 2.35, pose: { ...SPIN, hips: [0.33, 1.06, 0] } },
  { t: 3.3, turn: 2.55, pass: [0.68, 1.36, 0.4] },
  { t: 3.55, turn: 2.8, pose: STAR },
  { t: 4.4, turn: 3.6, pose: { ...STAR, hips: [0.4, 1.08, 0] } },
  { t: 4.65, turn: 3.82, pass: [0.45, 1.72, 0.34] },
  { t: 4.95, turn: 4.05, pose: FLAG },
  { t: 5.8, turn: 4.75, pose: FLAG },
  { t: 6.05, turn: 5.0, pass: [0.4, 1.5, 0.42] },
  { t: 6.35, turn: 5.3, pose: GLIDE },
  { t: 7.1, turn: 5.95, pose: { ...GLIDE, hips: [0.34, 0.95, 0] } },
  { t: 7.5, turn: 6, pose: BOW },
  { t: 7.75, turn: 6, pose: BOW },
  { t: BARS, turn: 6, pose: { ...STAND, l: [0.95, 1.5, 0.2] } },
];
/** Passi fatti in una battuta: uno a battito. */
const STEPS = 4;

const hold = (h: Hold) => (typeof h === "number" ? [0, h, 0, 1] : [...h, 0]);
const flat = (p: Pose) => [...p.hips, ...(p.tilt ?? [0, 0, 0]), ...(p.chest ?? [0, 0, 0]), ...(p.head ?? [0, 0, 0]), ...p.thighL, ...p.shinL, ...p.thighR, ...p.shinR, ...hold(p.l), ...hold(p.r), p.walk ?? 0];
const TIMES = KEYS.map((k) => k.t), TURNS = KEYS.map((k) => [k.turn]);

const POSES = KEYS.map(({ pose, pass }, i) => {
  if (pose) return flat(pose);
  const a = flat(KEYS[i - 1].pose!), b = flat(KEYS[i + 1].pose!), hand = a.length - 9;
  return a.map((x, k) => (k >= hand && k < hand + 3 ? pass![k - hand] : (x + b[k]) / 2));
});

/** A che punto è il giro attorno al palo (radianti) a una certa battuta. */
export const turnAt = (bar: number) => -Math.PI * 2 * sample(TIMES, TURNS, bar)[0];

const rad = THREE.MathUtils.degToRad;
const euler = (v: THREE.Vector3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(v.x), rad(v.y), -rad(v.z), "YXZ"));
const UP = new THREE.Vector3(0, 1, 0);
const between = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const mix = (a: THREE.Quaternion, b: THREE.Quaternion, k: number) => a.clone().slerp(b, k);

/** Tutti i valori della posa a una battuta: serve alle prove. */
export const poseAt = (bar: number) => sample(TIMES, POSES, bar);

/** Prepara le ossa di `root` (corpo a T) e dà la funzione che le mette in posa; `pole` è il raggio del palo. */
export function createDance(root: THREE.Object3D, pole: number) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), away = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(inverse));
  interface Bone { bone: THREE.Object3D; up: string | null; rest: THREE.Quaternion; at: THREE.Vector3; turn: THREE.Quaternion; now: THREE.Vector3 }
  const bones = new Map<string, Bone>();
  root.traverse((o) => {
    if (!(o as THREE.Bone).isBone) return;
    bones.set(o.name, {
      bone: o, up: (o.parent as THREE.Bone).isBone ? o.parent!.name : null, rest: away.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion())),
      at: o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse), turn: new THREE.Quaternion(), now: new THREE.Vector3(),
    });
  });
  const get = (n: string) => bones.get(n)!, hips = get("Hips"), frame = hips.bone.parent!;
  const toFrame = frame.matrixWorld.clone().invert().multiply(root.matrixWorld), frameTurn = away.clone().multiply(frame.getWorldQuaternion(new THREE.Quaternion())).invert();
  const gap = (a: string, b: string) => get(b).at.clone().sub(get(a).at);
  /** Gira un osso (rispetto a com'è a T) e lo attacca al suo genitore. */
  const set = (n: string, turn: THREE.Quaternion) => {
    const b = get(n), up = b.up && get(b.up);
    b.turn.copy(turn);
    const world = turn.clone().multiply(b.rest);
    if (up) {
      b.now.copy(b.at).sub(up.at).applyQuaternion(up.turn).add(up.now);
      b.bone.quaternion.copy(up.turn.clone().multiply(up.rest).invert().multiply(world));
    } else b.bone.quaternion.copy(frameTurn.clone().multiply(world));
  };
  /** Dove finirebbe un osso figlio, prima di girarlo. */
  const reach = (n: string) => { const b = get(n), up = get(b.up!); return b.now.copy(b.at).sub(up.at).applyQuaternion(up.turn).add(up.now); };

  return (bar: number) => {
    const v = poseAt(bar);
    let i = 0;
    const next = () => new THREE.Vector3(v[i++], v[i++], v[i++]);
    const at = next(), tilt = euler(next()), chest = euler(next()), head = euler(next()), legs = [next(), next(), next(), next()], hands = [0, 1].map(() => ({ to: next(), on: v[i++] })), walk = v[i];

    // Passi: una gamba avanti e l'altra indietro, il ginocchio si piega mentre il piede torna avanti.
    const beat = bar * STEPS * Math.PI;
    if (walk > 0) for (const [k, phase] of [[0, 0], [2, Math.PI]] as const) {
      const swing = Math.sin(beat + phase), lift = Math.max(0, Math.cos(beat + phase));
      legs[k].lerp(new THREE.Vector3(k ? -0.02 : 0.02, -1, 0.3 * swing + 0.22 * lift), walk);
      legs[k + 1].lerp(new THREE.Vector3(0, -1, 0.26 * swing - 0.55 * lift), walk);
    }

    set("Hips", tilt);
    hips.now.copy(at);
    set("Spine02", mix(tilt, chest, 0.35));
    set("Spine01", mix(tilt, chest, 0.75));
    set("Spine", chest);
    set("neck", mix(chest, head, 0.5));
    set("Head", head);
    for (const [k, n] of ["Left", "Right"].entries()) {
      const thigh = mix(tilt, between(gap(`${n}UpLeg`, `${n}Leg`).applyQuaternion(tilt), legs[k * 2]).multiply(tilt), 1);
      set(`${n}UpLeg`, thigh);
      const shin = between(gap(`${n}Leg`, `${n}Foot`).applyQuaternion(thigh), legs[k * 2 + 1]).multiply(thigh);
      set(`${n}Leg`, shin);
      // Punte tese; a terra ci si appoggia un po' di più.
      const point = between(gap(`${n}Foot`, `${n}ToeBase`).applyQuaternion(shin), legs[k * 2 + 1]).multiply(shin);
      set(`${n}Foot`, mix(shin, point, 0.92 - 0.3 * walk));
      set(`${n}ToeBase`, get(`${n}Foot`).turn);

      const s = k ? -1 : 1, { to, on } = hands[k], arm = reach(`${n}Shoulder`), out = new THREE.Vector3(s, 0, 0);
      // La spalla segue il braccio quando va in alto.
      const high = THREE.MathUtils.smoothstep(to.clone().sub(arm).normalize().dot(UP.clone().applyQuaternion(chest)), 0.1, 1);
      const collar = chest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), s * rad(20 * high)));
      set(`${n}Shoulder`, collar);
      const from = reach(`${n}Arm`).clone(), a = gap(`${n}Arm`, `${n}ForeArm`).length(), b = gap(`${n}ForeArm`, `${n}Hand`).length();
      // Sul palo: il palmo contro il palo dalla parte del corpo, le dita attorno, il pollice in su.
      const d = new THREE.Vector3(from.x, 0, from.z).normalize(), x = d.clone().cross(UP), grip = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, UP));
      const held = to.clone().addScaledVector(d, pole + 0.022).addScaledVector(x, -s * 0.07);
      const wrist = to.clone().lerp(held, on), line = wrist.clone().sub(from), far = Math.min(line.length(), (a + b) * 0.99);
      line.normalize();
      const cos = THREE.MathUtils.clamp((a * a + far * far - b * b) / (2 * a * far), -1, 1), side = new THREE.Vector3(0.5 * s, -1, -0.5).applyQuaternion(chest).projectOnPlane(line).normalize();
      const elbow = from.clone().addScaledVector(line, a * cos).addScaledVector(side, a * Math.sqrt(1 - cos * cos)), end = from.clone().addScaledVector(line, far);
      const upper = between(out.clone().applyQuaternion(collar), elbow.clone().sub(from)).multiply(collar);
      set(`${n}Arm`, upper);
      const fore = between(out.clone().applyQuaternion(upper), end.clone().sub(elbow)).multiply(upper);
      const palm = mix(fore, grip, on);
      // L'avambraccio divide la torsione tra gomito e polso.
      set(`${n}ForeArm`, mix(fore, between(out.clone().applyQuaternion(palm), end.clone().sub(elbow)).multiply(palm), 0.5 * on));
      set(`${n}Hand`, palm);
    }
    // A terra la punta più bassa tocca la pedana.
    const low = Math.min(get("LeftToeBase").now.y, get("RightToeBase").now.y) - 0.035;
    if (walk > 0) at.y -= low * walk;
    else if (low < 0) at.y -= low;
    hips.bone.position.copy(at).applyMatrix4(toFrame);
    return { fistL: 0.15 + 0.85 * hands[0].on, fistR: 0.15 + 0.85 * hands[1].on };
  };
}
