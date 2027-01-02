/**
 * I paesani disegnati: l'omino di tutti gli altri giochi con i vestiti di `vestiti.ts`, in una copia leggera (da vicino e da lontano).
 * Lo scheletro è lo stesso, e quindi anche il modo di metterlo in posa (`tavolo3d/inpiedi.ts`).
 */
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createBody, mix, WRIST_TO_PALM, type Body, type Stance, type V3 } from "@/components/tavolo3d/inpiedi";
import { HOLD, type Arms } from "@/sparatutto/scena3d/armi3d";
import type { Own } from "@/sparatutto/scena3d/batch";
import type { Walker } from "./gente";
import { FOLK_FILE, folkId, WARDROBE } from "./vestiti";

const { sin, cos, hypot, max, PI } = Math;
const { damp, clamp, smoothstep, lerp } = THREE.MathUtils;
/** Fin dove si vede la versione fine, fin dove fanno ombra, e da dove si muovono a fotogrammi alterni (metri). */
const FINE = 13, SHADE = 15, LAZY = 40;
/** Il bacino in piedi, e seduto in panchina. */
const HIPS = 0.95, SEAT = 0.5;

/** Un braccio lungo il fianco che dondola di `swing`; correndo si piega. */
const arm = (side: 1 | -1, swing: number, run: number, low: number): Stance["left"] => ({ at: [side * (0.27 - 0.03 * run), 0.84 + low + 0.26 * run + max(0, swing) * 0.1, 0.04 + swing * 0.26 + 0.12 * run], to: [0, -1 + 1.15 * run, 0.15 + 0.75 * run], palm: [-side, 0, 0], pole: [side * 0.35, -0.15, -1] });
const foot = (x: number, y: number, z: number, heel = 0): Stance["footL"] => ({ at: [x, y, z], yaw: x > 0 ? 8 : -8, heel });
/** A terra: braccia larghe. */
const FLAT: Stance = {
  hips: [0, -0.03, 0], lean: -4, side: 0, twist: 0, pelvis: 0.4, nod: -8, tilt: 6, look: 14,
  left: { at: [0.62, 1.3, -0.04], to: [1, 0.2, 0], palm: [0, 0, 1], pole: [0, -1, -0.4] }, right: { at: [-0.6, 1.22, -0.04], to: [-1, 0.1, 0], palm: [0, 0, 1], pole: [0, -1, -0.4] },
  footL: { at: [0.2, 0.05, 0.1], yaw: 24, heel: 0 }, footR: { at: [-0.16, 0.02, 0.02], yaw: -28, heel: 0 }, fistL: 0, fistR: 0,
};
/** In tuffo: steso in avanti, braccia davanti alla testa. */
const DIVE: Stance = {
  hips: [0, 0, 0], lean: 2, side: 0, twist: 0, pelvis: 0.4, nod: -38, tilt: 0, look: 0,
  left: { at: [0.24, 1.88, 0.14], to: [0, 1, 0.1], palm: [0, 0, 1], pole: [1, 0, 0.2] }, right: { at: [-0.24, 1.84, 0.14], to: [0, 1, 0.1], palm: [0, 0, 1], pole: [-1, 0, 0.2] },
  footL: { at: [0.1, 0.02, -0.06], yaw: 6, heel: 40 }, footR: { at: [-0.1, 0.12, -0.16], yaw: -6, heel: 40 }, fistL: 0, fistR: 0,
};

/** Dove sta l'impugnatura mentre si mira, nello spazio dell'omino: la canna va dritta in avanti. */
const gripOf = (w: Walker): V3 => { const long = w.gun === "doppietta", back = Math.exp(-w.fired * 12); return [long ? -0.155 : -0.07, long ? 1.325 : 1.42, (long ? 0.3 : 0.52) - 0.08 * back]; };
/** Punta l'arma: le gambe restano quelle di `s`. */
function aiming(w: Walker, s: Stance): Stance {
  const [x, y, z] = gripOf(w), long = w.gun === "doppietta", [fx, fy, fz] = HOLD[w.gun ?? "pistola"].fore, back = Math.exp(-w.fired * 12);
  return {
    ...s, lean: 7 - 6 * back, twist: long ? -18 : -8, nod: 2, tilt: long ? -4 : 0, look: 0, fistL: 0.8, fistR: 1,
    left: long ? { at: [x + fx + 0.045, y + fy - 0.055, z + fz - 0.05], to: [-0.45, 0.35, 0.8], palm: [-0.55, 0.85, 0], pole: [0.45, -1, 0.1] } : { at: [x + 0.075, y - 0.065, z - 0.05], to: [-0.55, 0.25, 0.8], palm: [-0.8, 0.3, -0.2], pole: [0.7, -1, 0] },
    right: { at: [x - 0.022, y - 0.05, z - WRIST_TO_PALM * 0.95], to: [0.12, -0.12, 1], palm: [1, 0.05, 0], pole: long ? [-0.9, -0.75, -0.3] : [-0.6, -1, -0.1] },
  };
}

/** Come sta uno in questo momento. `walk`, `run`: quanto cammina e quanto corre. */
export function stanceOf(w: Walker, step: number, time: number, walk: number, run: number): Stance {
  const old = w.type === "nonno" || w.type === "nonna", talks = w.saying > 0, a = step, breath = sin(time * 1.6) * 0.008 * (1 - walk), t = time;
  if (w.mood === "siede") {
    const lap = (side: 1 | -1): Stance["left"] => ({ at: [side * 0.12, 0.6, 0.22 + breath], to: [-side * 0.3, -0.3, 1], palm: [0, -1, 0], pole: [side, -0.5, -0.5] });
    const s: Stance = { hips: [0, SEAT - HIPS, 0], lean: old ? 9 : 2, side: 0, twist: 0, pelvis: 0.3, nod: old ? 4 : 0, tilt: 2 * sin(t * 0.37), look: 22 * sin(t * 0.43) * sin(t * 0.19), left: lap(1), right: lap(-1), footL: foot(0.12, 0, 0.43), footR: foot(-0.12, 0, 0.39), fistL: 0.3, fistR: 0.3 };
    return talks ? { ...s, nod: s.nod + 4 * sin(t * 7), right: speaking(t, 0.02) } : s;
  }
  const bob = (0.035 * cos(a * 2) - 0.045) * walk, k = walk * (old ? 0.75 : 1), stoop = old ? 7 : 0;
  const leg = (phase: number, x: number) => foot(x, max(0, cos(a + phase)) * (0.13 + 0.1 * run) * k, sin(a + phase) * (0.3 + 0.16 * run) * k - 0.03 * k, max(0, -sin(a + phase)) * 42 * k);
  const s: Stance = {
    hips: [0.012 * sin(a) * k, bob - 0.02 + breath, 0], lean: 2 + stoop + (3 + 9 * run) * walk, side: 1.5 * cos(a) * k, twist: 5 * sin(a) * k, pelvis: 0.35, nod: -stoop * 0.4 + 8 * run * walk, tilt: 0, look: (1 - walk) * 16 * sin(t * 0.5) * sin(t * 0.23),
    left: arm(1, sin(a + PI) * k, run, bob + breath), right: arm(-1, sin(a) * k, run, bob + breath), footL: leg(0, 0.09), footR: leg(PI, -0.09), fistL: 0.3, fistR: 0.3,
  };
  if (w.mood === "mira") return aiming(w, s);
  if (w.mood === "sta" && !talks && w.look % 3 === 0) {
    // Mani dietro la schiena, come si guarda un cantiere.
    const behind = (side: 1 | -1): Stance["left"] => ({ at: [side * 0.07, 0.95, -0.19], to: [-side, -0.35, -0.1], palm: [0, 0, -1], pole: [side, -0.1, -0.7] });
    return { ...s, left: behind(1), right: behind(-1) };
  }
  return talks && run < 0.3 ? { ...s, nod: s.nod + 4 * sin(t * 7), right: speaking(t, 0), ...(w.look % 2 ? { left: speaking(t + 1.3, 0, 1) } : {}) } : s;
}
/** La mano che gesticola, all'italiana. */
const speaking = (t: number, lift: number, side: 1 | -1 = -1): Stance["left"] => ({ at: [side * (0.24 + 0.05 * sin(t * 4.3)), 1.16 + lift + 0.06 * sin(t * 8.6), 0.3 + 0.03 * cos(t * 5)], to: [-side * 0.25, 0.75, 0.6], palm: [-side * 0.5, 0.55, -0.6], pole: [side * 0.6, -1, -0.2] as V3 });

/** Uno dei corpi in giro: quando il suo paesano se ne va serve al prossimo vestito uguale. */
class Puppet {
  readonly root = new THREE.Group();
  private readonly mesh: THREE.SkinnedMesh;
  private readonly body: Body;
  private step = Math.random() * 6; private time = Math.random() * 20;
  private run = 0; private down = 0; private walk = 0; private owed = 0;
  private held: Stance | null = null;
  /** L'arma in mano: si fa la prima volta che serve. */
  private gun: THREE.Group | null = null; private kind: Walker["gun"] = null; private ready = 0;
  constructor(readonly id: string, private readonly fine: THREE.SkinnedMesh, private readonly rough: THREE.SkinnedMesh, bones: THREE.Object3D) {
    const own = bones.clone(true), find = (b: THREE.Object3D) => own.getObjectByName(b.name) as THREE.Bone;
    const skeleton = new THREE.Skeleton(fine.skeleton.bones.map(find), fine.skeleton.boneInverses);
    this.mesh = new THREE.SkinnedMesh(rough.geometry, rough.material);
    this.mesh.bind(skeleton, new THREE.Matrix4());
    // Chi si muove resta sempre in questo giro: così chi è fuori campo non si disegna.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    this.mesh.receiveShadow = true;
    this.root.add(this.mesh, own);
    this.body = createBody(this.root);
  }
  /** Un altro paesano, da capo. */
  reset() { this.held = null; this.run = this.down = this.walk = this.ready = 0; if (this.gun) this.gun.visible = false; }
  private arm(w: Walker, arms: Arms, dt: number) {
    const on = w.mood === "mira";
    this.ready = on ? this.ready + dt : 0;
    if (on && w.gun && this.kind !== w.gun) { this.gun?.removeFromParent(); this.kind = w.gun; this.root.add((this.gun = arms.gun(w.gun))); }
    if (!this.gun) return;
    // Compare quando le mani sono arrivate al suo posto.
    this.gun.visible = on && this.ready > 0.16;
    if (on) this.gun.position.fromArray(gripOf(w));
  }
  update(w: Walker, y: number, far: number, dt: number, arms: Arms) {
    this.arm(w, arms, dt);
    const fine = far < FINE;
    this.mesh.geometry = (fine ? this.fine : this.rough).geometry;
    this.mesh.castShadow = far < SHADE;
    const v = hypot(w.vx, w.vz) / w.size, goes = w.mood === "va" || w.mood === "scappa" || w.mood === "mira", flat = w.mood === "steso", dive = w.mood === "tuffo";
    this.run = damp(this.run, w.mood === "scappa" ? 1 : 0, 8, dt);
    this.walk = damp(this.walk, goes ? smoothstep(v, 0.1, 1.1) : 0, 10, dt);
    this.step += v * dt * lerp(3.1, 2.5, this.run);
    this.down = damp(this.down, flat ? (w.left < 0.5 ? 0.3 : 1) : dive ? 1 : 0, goes ? 5 : 13, dt);
    // A terra gira attorno ai piedi: a pancia in giù nel tuffo, di schiena se l'ha preso una macchina.
    const k = this.down, face = dive || (!flat && this.root.userData.face) ? 1 : -1;
    this.root.userData.face = face > 0 && k > 0.02;
    this.root.position.set(w.x, y + 0.13 * k + (dive ? sin(clamp(1 - w.left / 0.95, 0, 1) * PI) * 0.5 : 0), w.z);
    this.root.rotation.set(face * 1.5 * k, w.yaw, 0, "YXZ");
    this.root.scale.setScalar(w.size);
    this.owed += dt;
    if (far > LAZY && this.owed < 0.06) return;
    this.time += this.owed;
    const s = stanceOf(w, this.step, this.time, this.walk, this.run), want = k > 0.01 ? mix(s, face > 0 ? DIVE : FLAT, k) : s;
    // Da un gesto all'altro si passa sfumando.
    this.held = this.held ? mix(this.held, want, 1 - Math.exp(-(goes ? 22 : 9) * this.owed)) : want;
    this.owed = 0;
    this.body.pose(this.held);
  }
  dispose() { this.mesh.skeleton.dispose(); }
}

export interface Folk { readonly group: THREE.Group; update: (list: readonly Walker[], camera: THREE.Camera, floor: (x: number, z: number) => number, dt: number) => void }

export function createFolk(own: Own, arms: Arms): Folk {
  const group = new THREE.Group(), busy = new Map<Walker, Puppet>(), spare: Puppet[] = [], all: Puppet[] = [];
  let looks: Map<string, THREE.SkinnedMesh> | null = null, bones: THREE.Object3D | null = null, closed = false;
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(FOLK_FILE).then(({ scene }) => {
    const found = new Map<string, THREE.SkinnedMesh>();
    scene.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { found.set(o.name, o); own.push(o.geometry); } });
    const one = [...found.values()][0], m = one.material as THREE.MeshStandardMaterial;
    own.push(m, ...(m.map ? [m.map] : []));
    if (m.map) m.map.anisotropy = 4;
    if (closed) { m.dispose(); m.map?.dispose(); return; }
    bones = scene.getObjectByName("omino")!;
    looks = found;
  }).catch((e) => console.warn("I paesani non si sono caricati", e));
  own.push({ dispose: () => { closed = true; all.forEach((p) => p.dispose()); } });
  return {
    group,
    update(list, camera, floor, dt) {
      if (!looks) return;
      const here = new Set(list), eye = camera.matrixWorld.elements;
      for (const [w, p] of busy) if (!here.has(w)) { busy.delete(w); p.root.removeFromParent(); spare.push(p); }
      for (const w of list) {
        const dx = w.x - eye[12], dz = w.z - eye[14], d = hypot(dx, dz), p = busy.get(w);
        // Alle spalle di chi guarda non si disegna (le ombre dei vicini sì).
        if (d > 130 || (d > 9 && dx * -eye[8] + dz * -eye[10] < 0)) { p?.root.removeFromParent(); continue; }
        let it = p;
        if (!it) {
          const id = folkId(w.type, w.look % WARDROBE[w.type].length), i = spare.findIndex((s) => s.id === id);
          if (i >= 0) { it = spare.splice(i, 1)[0]; it.reset(); } else all.push((it = new Puppet(id, looks.get(id)!, looks.get(`${id}_lontano`)!, bones!)));
          busy.set(w, it);
        }
        if (!it.root.parent) group.add(it.root);
        it.update(w, floor(w.x, w.z) + 0.02, d, dt, arms);
      }
    },
  };
}
