/**
 * Un corpo in piedi che si muove come gli si dice: bacino, busto, piedi e mani in un punto, e le ossa si calcolano da sole
 * a ogni fotogramma (due ossa per arto: spalla e gomito, anca e ginocchio). Le pose da seduti di tavolo3d/poses.ts sono
 * animazioni già pronte; qui la mano deve seguire la stecca ovunque si miri.
 *
 * Tutto è in metri nello spazio dell'omino: +z davanti, +x alla sua sinistra, y in alto.
 */
import * as THREE from "three";

export type V3 = [number, number, number];
export interface Limb { at: V3; /** Dove puntano le dita, e dove guarda il palmo. */ to: V3; palm: V3; /** Da che parte va il gomito. */ pole: V3 }
export interface Foot { at: V3; /** Gradi: in fuori, e tallone su. */ yaw: number; heel: number }
export interface Stance {
  /** Spostamento del bacino da fermo in piedi. */
  hips: V3;
  /** Gradi: quanto si china, di lato, girato. Il bacino ne prende `pelvis` (0-1). */
  lean: number; side: number; twist: number; pelvis: number;
  /** Testa, in assoluto: giù, inclinata, girata. */
  nod: number; tilt: number; look: number;
  left: Limb; right: Limb;
  footL: Foot; footR: Foot;
  /** Mani chiuse, 0-1. */
  fistL: number; fistR: number;
}

const { degToRad: rad, clamp, lerp } = THREE.MathUtils;
const euler = new THREE.Euler();
const turn = (x: number, y: number, z: number, to = new THREE.Quaternion()) => to.setFromEuler(euler.set(rad(x), rad(y), rad(z), "YXZ"));
const CHAIN = [
  ["Hips", null], ["Spine02", "Hips"], ["Spine01", "Spine02"], ["Spine", "Spine01"], ["neck", "Spine"], ["Head", "neck"],
  ["LeftShoulder", "Spine"], ["LeftArm", "LeftShoulder"], ["LeftForeArm", "LeftArm"], ["LeftHand", "LeftForeArm"],
  ["RightShoulder", "Spine"], ["RightArm", "RightShoulder"], ["RightForeArm", "RightArm"], ["RightHand", "RightForeArm"],
  ["LeftUpLeg", "Hips"], ["LeftLeg", "LeftUpLeg"], ["LeftFoot", "LeftLeg"], ["LeftToeBase", "LeftFoot"],
  ["RightUpLeg", "Hips"], ["RightLeg", "RightUpLeg"], ["RightFoot", "RightLeg"], ["RightToeBase", "RightFoot"],
] as const;

interface Joint { bone: THREE.Object3D; parent: Joint | null; /** A riposo, nello spazio dell'omino. */ rest: THREE.Quaternion; restAt: THREE.Vector3; offset: THREE.Vector3; q: THREE.Quaternion; at: THREE.Vector3 }

export const WRIST_TO_PALM = 0.085;

export function createBody(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const home = root.matrixWorld.clone().invert(), base = new THREE.Quaternion(), scale = new THREE.Vector3(), joints = new Map<string, Joint>();
  const m = new THREE.Matrix4();
  for (const [name, up] of CHAIN) {
    const bone = root.getObjectByName(name)!, parent = up ? joints.get(up)! : null;
    const rest = new THREE.Quaternion(), restAt = new THREE.Vector3();
    m.multiplyMatrices(home, bone.matrixWorld).decompose(restAt, rest, scale);
    const offset = parent ? restAt.clone().sub(parent.restAt).applyQuaternion(parent.rest.clone().invert()) : restAt.clone();
    joints.set(name, { bone, parent, rest, restAt, offset, q: rest.clone(), at: restAt.clone() });
  }
  const hips = joints.get("Hips")!;
  /** Lo spazio in cui vivono le ossa (scala dei file compresa). */
  const frame = new THREE.Matrix4().multiplyMatrices(home, hips.bone.parent!.matrixWorld).invert();
  base.setFromRotationMatrix(new THREE.Matrix4().extractRotation(frame));
  const J = (n: string) => joints.get(n)!;
  const lengths = (a: string, b: string, c: string) => [J(a).restAt.distanceTo(J(b).restAt), J(b).restAt.distanceTo(J(c).restAt)] as const;
  const ARM = { Left: lengths("LeftArm", "LeftForeArm", "LeftHand"), Right: lengths("RightArm", "RightForeArm", "RightHand") };
  const LEG = { Left: lengths("LeftUpLeg", "LeftLeg", "LeftFoot"), Right: lengths("RightUpLeg", "RightLeg", "RightFoot") };
  const ankle = J("LeftFoot").restAt.y;

  const inv = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3(), pole = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  /** Mette un osso all'orientamento dato (spazio dell'omino) e calcola dove finisce. */
  const put = (j: Joint, to: THREE.Quaternion) => {
    j.q.copy(to);
    if (j.parent) {
      j.bone.quaternion.copy(inv.copy(j.parent.q).invert()).multiply(to);
      j.at.copy(j.offset).applyQuaternion(j.parent.q).add(j.parent.at);
    } else j.bone.quaternion.copy(base).multiply(to);
  };
  /** Ruota un osso rispetto a com'è a riposo. */
  const set = (name: string, by: THREE.Quaternion) => { const j = J(name); put(j, q2.copy(by).multiply(j.rest)); };
  /** Fa puntare un osso da `a` a `b`, girando il meno possibile rispetto a `by`. */
  const point = (name: string, tip: string, dir: THREE.Vector3, by: THREE.Quaternion) => {
    const j = J(name);
    w.subVectors(J(tip).restAt, j.restAt).normalize().applyQuaternion(by);
    q.setFromUnitVectors(w, v.copy(dir).normalize()).multiply(by);
    put(j, q2.copy(q).multiply(j.rest));
    return q;
  };
  const limb = (from: THREE.Vector3, to: THREE.Vector3, [a, b]: readonly [number, number], bend: THREE.Vector3) => {
    const line = v.subVectors(to, from), d = clamp(line.length(), Math.abs(a - b) + 0.02, (a + b) * 0.992);
    line.normalize();
    to.copy(from).addScaledVector(line, d);
    const cos = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    bend.addScaledVector(line, -bend.dot(line)).normalize();
    return mid.copy(from).addScaledVector(line, a * cos).addScaledVector(bend, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  };
  const trunk = new THREE.Quaternion(), pelvis = new THREE.Quaternion(), dir = new THREE.Vector3(), goal = new THREE.Vector3(), basis = new THREE.Matrix4(), [bx, by, bz] = [0, 1, 2].map(() => new THREE.Vector3()), palm = new THREE.Quaternion(), upper = new THREE.Quaternion();

  const arm = (n: "Left" | "Right", s: 1 | -1, l: Limb) => {
    // Con il braccio alto la spalla sale con lui.
    const from = J(`${n}Shoulder`);
    q.copy(trunk);
    put(from, q2.copy(q).multiply(from.rest));
    const shoulder = J(`${n}Arm`);
    shoulder.at.copy(shoulder.offset).applyQuaternion(from.q).add(from.at);
    goal.fromArray(l.at);
    const high = clamp((goal.y - shoulder.at.y) / 0.4, -1, 1), lift = high > 0 ? high * 16 : 7 * -high;
    put(from, q2.copy(trunk).multiply(turn(0, 0, s * lift, q)).multiply(from.rest));
    shoulder.at.copy(shoulder.offset).applyQuaternion(from.q).add(from.at);
    const elbow = limb(shoulder.at, goal, ARM[n], pole.fromArray(l.pole)).clone();
    upper.copy(point(`${n}Arm`, `${n}ForeArm`, dir.subVectors(elbow, shoulder.at), trunk));
    const fore = J(`${n}ForeArm`);
    // Orientamento della mano: l'asse x del corpo a T va verso le dita.
    bx.fromArray(l.to).normalize().multiplyScalar(s);
    by.fromArray(l.palm).negate();
    by.addScaledVector(bx, -by.dot(bx)).normalize();
    palm.setFromRotationMatrix(basis.makeBasis(bx, by, bz.crossVectors(bx, by)));
    dir.subVectors(goal, elbow).normalize();
    // Il polso non si piega oltre il suo limite: di più, la mano segue l'avambraccio.
    const fingers = w.copy(bx).multiplyScalar(s), over = fingers.angleTo(dir) - rad(62);
    if (over > 0) palm.premultiply(q.setFromAxisAngle(fingers.cross(dir).normalize(), over));
    // La torsione si divide tra gomito e polso.
    const straight = point(`${n}ForeArm`, `${n}Hand`, dir, upper).clone(), twisted = point(`${n}ForeArm`, `${n}Hand`, dir, palm).clone();
    put(fore, q2.copy(straight.slerp(twisted, 0.5)).multiply(fore.rest));
    set(`${n}Hand`, palm);
  };
  const knee = new THREE.Vector3();
  const leg = (n: "Left" | "Right", f: Foot) => {
    const hip = J(`${n}UpLeg`);
    hip.at.copy(hip.offset).applyQuaternion(hips.q).add(hips.at);
    const heel = rad(f.heel);
    goal.set(f.at[0], f.at[1] + ankle + Math.sin(heel) * 0.13, f.at[2]);
    knee.copy(limb(hip.at, goal, LEG[n], pole.set(Math.sin(rad(f.yaw)) * 0.9, 0.1, 1)));
    turn(0, f.yaw * 0.7, 0, palm);
    upper.copy(point(`${n}UpLeg`, `${n}Leg`, dir.subVectors(knee, hip.at), palm));
    point(`${n}Leg`, `${n}Foot`, dir.subVectors(goal, knee), upper);
    set(`${n}Foot`, turn(f.heel, f.yaw, 0, q).clone());
    set(`${n}ToeBase`, turn(f.heel * 0.35, f.yaw, 0, q).clone());
  };

  return {
    /** Altezza del centro del viso in piedi. */
    faceY: J("Head").restAt.y + 0.12,
    /** Dove sono arrivati testa e mani, nello spazio dell'omino. */
    at: (name: "Head" | "LeftHand" | "RightHand" | "LeftArm" | "RightArm") => J(name).at,
    armReach: ARM.Left[0] + ARM.Left[1],
    pose(s: Stance) {
      hips.at.copy(hips.restAt).add(v.fromArray(s.hips));
      hips.bone.position.copy(hips.at).applyMatrix4(frame);
      put(hips, turn(s.lean * s.pelvis, s.twist * 0.35, -s.side * 0.3, pelvis).clone().multiply(hips.rest));
      turn(s.lean, s.twist, -s.side, trunk);
      for (const [name, k] of [["Spine02", 0.34], ["Spine01", 0.7], ["Spine", 1]] as const) set(name, q.slerpQuaternions(pelvis, trunk, k).clone());
      const head = turn(s.nod, s.look, -s.tilt, new THREE.Quaternion());
      set("neck", q.slerpQuaternions(trunk, head, 0.5).clone());
      set("Head", head);
      arm("Left", 1, s.left);
      arm("Right", -1, s.right);
      leg("Left", s.footL);
      leg("Right", s.footR);
    },
  };
}
export type Body = ReturnType<typeof createBody>;

/** In mezzo tra due pose, numero per numero. */
export function mix<T>(a: T, b: T, k: number): T {
  if (typeof a === "number") return lerp(a, b as number, k) as T;
  if (Array.isArray(a)) return a.map((x, i) => mix(x, (b as unknown[])[i], k)) as T;
  return Object.fromEntries(Object.entries(a as object).map(([key, x]) => [key, mix(x, (b as Record<string, unknown>)[key], k)])) as T;
}
