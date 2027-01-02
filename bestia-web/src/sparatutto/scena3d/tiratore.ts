/** Uno che gioca: il suo personaggio vestito come nel profilo, che corre, mira, fa la capriola e cade. */
import type { Arena } from "../arena";
import * as THREE from "three";
import { Character3D, type Assets, type ExprId, type Look } from "@/components/tavolo3d/characters3d";
import { createBody, mix, WRIST_TO_PALM, type Body, type Stance, type V3 } from "@/components/tavolo3d/inpiedi";
import { castShadows } from "@/components/tavolo3d/stage";
import { ARSENAL, WEAPONS, type WeaponId } from "../armi";
import { RESPAWN, ROLL, type Fighter } from "../mondo";
import { HOLD, type Arms } from "./armi3d";

const { damp, smoothstep, radToDeg, lerp } = THREE.MathUtils;
const { sin, cos, max, min, PI, hypot } = Math;
const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
/** Attorno a che altezza si rotola. */
const PIVOT = 0.52;
/** Per quanto si vede chi è caduto. */
const LYING = 1.7;

/** Raggomitolato, per la capriola. */
const TUCK: Stance = {
  hips: [0, -0.42, -0.1], lean: 62, side: 0, twist: 0, pelvis: 0.5, nod: 80, tilt: 0, look: 0,
  left: { at: [0.2, 0.42, 0.34], to: [-0.4, -0.5, 0.5], palm: [-0.6, 0, -0.6], pole: [1, -0.1, 0] },
  right: { at: [-0.2, 0.42, 0.34], to: [0.4, -0.5, 0.5], palm: [0.6, 0, -0.6], pole: [-1, -0.1, 0] },
  footL: { at: [0.11, 0.1, 0.12], yaw: 6, heel: 20 }, footR: { at: [-0.11, 0.1, 0.12], yaw: -6, heel: 20 },
  fistL: 0.6, fistR: 1,
};
/** A terra: braccia larghe. */
const FLAT: Stance = {
  hips: [0, -0.03, 0], lean: -4, side: 0, twist: 0, pelvis: 0.4, nod: -8, tilt: 6, look: 14,
  left: { at: [0.62, 1.3, -0.04], to: [1, 0.2, 0], palm: [0, 0, 1], pole: [0, -1, -0.4] },
  right: { at: [-0.6, 1.22, -0.04], to: [-1, 0.1, 0], palm: [0, 0, 1], pole: [0, -1, -0.4] },
  footL: { at: [0.2, 0.05, 0.1], yaw: 24, heel: 0 }, footR: { at: [-0.16, 0.02, 0.02], yaw: -28, heel: 0 },
  fistL: 0.2, fistR: 0.3,
};

export class Shooter {
  readonly group = new THREE.Group();
  char: Character3D | null = null;
  /** Com'è finita per lui: cambia come si mette alla fine. */
  ending: "vinto" | "perso" | null = null;
  private readonly tumble = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly guns: Record<WeaponId, THREE.Group>;
  private readonly tip = new THREE.Object3D();
  private body: Body | null = null;
  private hands: THREE.SkinnedMesh[] = [];
  private stride = Math.random() * 6;
  private time = Math.random() * 20;
  private held: WeaponId = "pistola";
  private kick = 0;
  /** Quanto è a due mani (arma lunga), e quanto sta correndo: sfumano. */
  private long = 0;
  private go = [0, 0];
  private aim = 0;
  private flinch = 0;
  private shaded = true;
  /** Quanto è tranquillo: 1, mani libere. */
  private calm = 0;

  constructor(arms: Arms, private readonly floor: Arena["floor"], /** Se non si spara, l'arma si mette via e si passeggia. */ private readonly stroll = false) {
    this.guns = Object.fromEntries(ARSENAL.map((id) => [id, arms.gun(id)])) as Record<WeaponId, THREE.Group>;
    this.gun.add(...Object.values(this.guns), this.tip);
    this.tumble.add(this.gun);
    this.group.add(this.tumble);
  }

  dress(assets: Assets, look: Look) {
    const char = new Character3D(assets, look);
    this.char?.dispose();
    this.char = char;
    this.body = createBody(char.root);
    this.hands = [];
    char.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh && o.morphTargetInfluences) this.hands.push(o); });
    this.tumble.add(castShadows(char.root));
  }
  /** Da lontano l'ombra non si nota, e costa quanto disegnarlo un'altra volta. */
  shade(on: boolean) {
    if (on === this.shaded) return;
    this.shaded = on;
    this.tumble.traverse((o) => { o.castShadow = on; });
  }
  /** Ha sparato: l'arma dà il colpo indietro. */
  shot(id: WeaponId) { this.kick = min(1, this.kick + 0.35 + WEAPONS[id].kick * 14); }
  /** Lo hanno preso. */
  ouch() { this.flinch = 1; }
  /** Bocca dell'arma, nella piazza. */
  muzzle(to = new THREE.Vector3()) { return this.tip.getWorldPosition(to); }
  face(to = new THREE.Vector3()) {
    return this.body ? this.tumble.localToWorld(to.copy(this.body.at("Head")).setY(this.body.at("Head").y + 0.13 - PIVOT)) : to.copy(this.group.position).setY(this.group.position.y + 1.65);
  }

  /** `seen`: false se è fuori dall'inquadratura, e allora ci si risparmia di muoverlo e disegnarlo. */
  update(f: Fighter, dt: number, seen = true) {
    this.time += dt;
    const over = this.ending !== null, down = over ? 0 : f.out > 0 ? RESPAWN - f.out : 0, lying = !over && f.out > 0;
    this.group.visible = f.out !== Infinity && !f.inside && (!lying || down < LYING);
    if (!this.group.visible) return;
    this.group.position.set(f.x, this.floor(f.x, f.z), f.z);
    this.tumble.visible = seen;
    if (!seen) return;
    this.group.rotation.y = f.yaw;
    this.kick = damp(this.kick, 0, 13, dt);
    this.flinch = damp(this.flinch, 0, 8, dt);

    const fall = smoothstep(down, 0, 0.42), roll = !over && f.rolling > 0 ? 1 - f.rolling / ROLL : 0, rolling = roll > 0 && roll < 1;
    // Capriola: gira attorno al bacino verso dove va. Caduta: all'indietro.
    const mx = -cos(f.yaw) * f.rollX + sin(f.yaw) * f.rollZ, mz = sin(f.yaw) * f.rollX + cos(f.yaw) * f.rollZ;
    const axis = this.axis, turn = rolling ? smoothstep(roll, 0, 1) * PI * 2 : 0;
    this.tumble.position.y = PIVOT - 0.36 * fall + 0.25 * sin(fall * PI);
    this.tumble.position.z = -0.25 * fall;
    if (rolling) this.tumble.quaternion.setFromAxisAngle(axis.set(mz, 0, mx), turn);
    else this.tumble.quaternion.setFromAxisAngle(X, -1.5 * fall);
    // Chi è a terra dopo un po' sparisce (in uno sbuffo di gettoni).
    this.group.scale.setScalar(lying ? 1 - smoothstep(down, LYING - 0.25, LYING) : 1);

    let s = this.ending ? this.finale() : this.stance(f, dt);
    this.calm = damp(this.calm, this.stroll && f.fired > 3.5 && f.reloading <= 0 ? 1 : 0, f.fired < 0.2 ? 40 : 7, dt);
    if (this.calm > 0.01 && !this.ending) s = mix(s, this.walk(), this.calm);
    let pose = s;
    if (rolling) pose = mix(s, TUCK, smoothstep(roll, 0, 0.18) * (1 - smoothstep(roll, 0.78, 1)));
    else if (fall > 0) pose = mix(s, FLAT, fall);
    this.gun.visible = !rolling && fall < 0.3 && !over && this.calm < 0.5;
    if (!this.char || !this.body) return;
    this.char.root.position.y = -PIVOT;
    this.char.expression = this.mood(f, lying);
    this.char.update(dt);
    this.body.pose(pose);
    for (const m of this.hands) [pose.fistL, pose.fistL, -0.35 * pose.fistL, pose.fistR, pose.fistR, -0.35 * pose.fistR].forEach((v, i) => { m.morphTargetInfluences![i] = v; });
  }
  private readonly axis = new THREE.Vector3();

  private mood(f: Fighter, lying: boolean): ExprId | null {
    if (this.ending) return this.ending === "vinto" ? "expr_urlo" : "expr_triste";
    if (lying) return "expr_occhi_chiusi";
    return f.hurt < 0.5 ? "expr_urlo" : f.fired < 0.5 ? "expr_urlo_rabbia" : this.calm > 0.5 ? null : "expr_serio";
  }

  /** In piedi con l'arma puntata; le gambe vanno dove va lui, anche di lato e all'indietro. */
  private stance(f: Fighter, dt: number): Stance {
    const w = HOLD[f.weapon];
    if (this.held !== f.weapon) this.held = f.weapon;
    for (const id of ARSENAL) this.guns[id].visible = id === this.held;
    this.long = damp(this.long, w.long ? 1 : 0, 14, dt);
    // Velocità nel suo spazio: +x è la sua sinistra.
    const vx = cos(f.yaw) * f.vx - sin(f.yaw) * f.vz, vz = sin(f.yaw) * f.vx + cos(f.yaw) * f.vz;
    this.go = [damp(this.go[0], vx, 12, dt), damp(this.go[1], vz, 12, dt)];
    const speed = hypot(...this.go), k = smoothstep(speed, 0.2, 2.5), dx = speed > 0.05 ? this.go[0] / speed : 0, dz = speed > 0.05 ? this.go[1] / speed : 1;
    this.stride += speed * dt * 2.35;
    this.aim = damp(this.aim, f.pitch, 26, dt);
    const a = this.stride, breath = sin(this.time * 1.8) * 0.006 * (1 - k), bob = (0.035 * cos(a * 2) - 0.045) * k;
    const load = f.reloading > 0 ? 1 - f.reloading / WEAPONS[f.weapon].reload : 0, busy = load > 0 ? smoothstep(load, 0, 0.15) * (1 - smoothstep(load, 0.82, 1)) : 0;
    const pitch = this.aim - busy * 0.55 + this.kick * 0.09;

    // L'arma: impugnatura attorno alla spalla, canna lungo la mira.
    const fwd = this.fwd.set(0, sin(pitch), cos(pitch)), up = this.up.set(0, cos(pitch), -sin(pitch));
    const l = this.long, off = [lerp(-0.07, -0.155, l), lerp(0.02, -0.075, l) - busy * 0.06, lerp(0.47, 0.25, l) - this.kick * 0.07 - busy * 0.08];
    const grip = this.grip.set(off[0], 1.4 + bob + breath, 0.05).addScaledVector(up, off[1]).addScaledVector(fwd, off[2]);
    this.gun.position.copy(grip).y -= PIVOT;
    this.gun.quaternion.setFromUnitVectors(Z, fwd);
    if (busy) this.gun.quaternion.multiply(this.tilt.setFromAxisAngle(Z, -busy * 0.5));
    this.tip.position.set(0, 0.05, w.muzzle);
    const on = (x: number, y: number, z: number): V3 => [grip.x + x, grip.y + up.y * y + fwd.y * z, grip.z + up.z * y + fwd.z * z];
    const blend = (p: V3, q: V3): V3 => [lerp(p[0], q[0], l), lerp(p[1], q[1], l), lerp(p[2], q[2], l)];
    const flat = (x: number, y: number, z: number): V3 => [x, up.y * y + fwd.y * z, up.z * y + fwd.z * z];
    // La sinistra tiene l'arma; quando si ricarica scende a prendere i colpi e torna.
    const fetch = busy * (0.5 - 0.5 * cos(load * PI * 4)), fore = w.fore, left = blend(on(0.075, -0.065, -0.05), on(fore[0] + 0.045, fore[1] - 0.055, fore[2] - 0.05));
    const pocket: V3 = [0.2, 0.98, 0.16];

    const leg = (phase: number, x: number): Stance["footL"] => {
      const swing = sin(a + phase) * 0.34 * k, high = max(0, cos(a + phase)) * 0.16 * k;
      return { at: [x + dx * swing * 0.85 + (1 - k) * (x > 0 ? 0.05 : -0.05), high, dz * swing + (1 - k) * (x > 0 ? 0.14 : -0.12) - 0.03 * k], yaw: (x > 0 ? 8 : -12) + radToDeg(Math.atan2(dx, Math.abs(dz) + 0.6)) * 0.35 * k * (dz < -0.2 ? -1 : 1), heel: max(0, -sin(a + phase) * (dz >= 0 ? 1 : -0.4)) * 42 * k };
    };
    return {
      hips: [0.012 * sin(a) * k, bob - 0.04 + breath, -0.02],
      lean: 6 + 7 * k * dz - radToDeg(pitch) * 0.22 - 5 * this.kick - 9 * this.flinch, side: -6 * dx * k + 1.5 * cos(a) * k, twist: -8 - 10 * l + 3 * sin(a) * k, pelvis: 0.35,
      nod: 2 - radToDeg(this.aim) * 0.8 + 12 * busy - 10 * this.flinch, tilt: -4 * l, look: 2 * l,
      left: { at: mix(left, pocket, fetch), to: mix(blend(flat(-0.55, 0.25, 0.8), flat(-0.45, 0.35, 0.8)), [0, -1, 0.2] as V3, fetch), palm: mix(blend([-0.8, 0.3, -0.2], flat(-0.55, 0.85, 0)), [-1, 0, 0] as V3, fetch), pole: blend([0.7, -1, 0], [0.45, -1, 0.1]) },
      right: { at: on(-0.022, -0.05, -WRIST_TO_PALM * 0.95), to: flat(0.12, -0.12, 1), palm: [1, 0.05, 0], pole: blend([-0.6, -1, -0.1], [-0.9, -0.75, -0.3]) },
      footL: leg(0, 0.09), footR: leg(PI, -0.09),
      fistL: lerp(0.85, 0.6, l) * (1 - 0.5 * fetch), fistR: 1,
    };
  }
  /** A spasso: le stesse gambe, e le braccia che dondolano. */
  private walk(): Stance {
    const speed = hypot(...this.go), k = smoothstep(speed, 0.2, 2.5), run = smoothstep(speed, 4.6, 6.6), a = this.stride, breath = sin(this.time * 1.6) * 0.008 * (1 - k), bob = (0.035 * cos(a * 2) - 0.045) * k, dz = speed > 0.05 ? this.go[1] / speed : 1;
    const leg = (phase: number, x: number): Stance["footL"] => { const swing = sin(a + phase) * 0.36 * k, dx = speed > 0.05 ? this.go[0] / speed : 0; return { at: [x + dx * swing * 0.85, max(0, cos(a + phase)) * (0.14 + 0.08 * run) * k, dz * swing - 0.03 * k], yaw: x > 0 ? 8 : -8, heel: max(0, -sin(a + phase) * (dz >= 0 ? 1 : -0.4)) * 44 * k }; };
    const arm = (side: 1 | -1) => { const swing = sin(a + (side > 0 ? PI : 0)) * k * dz; return { at: [side * (0.27 - 0.03 * run), 0.84 + bob + breath + 0.26 * run + max(0, swing) * 0.1, 0.04 + swing * 0.26 + 0.12 * run] as V3, to: [0, -1 + 1.15 * run, 0.15 + 0.75 * run] as V3, palm: [-side, 0, 0] as V3, pole: [side * 0.35, -0.15, -1] as V3 }; };
    return { hips: [0.012 * sin(a) * k, bob - 0.02 + breath, 0], lean: 2 + (3 + 8 * run) * k * dz, side: 1.5 * cos(a) * k, twist: 5 * sin(a) * k, pelvis: 0.35, nod: -radToDeg(this.aim) * 0.5, tilt: 0, look: 6 * sin(this.time * 0.6) * (1 - k), left: arm(1), right: arm(-1), footL: leg(0, 0.09), footR: leg(PI, -0.09), fistL: 0.3 + 0.5 * run, fistR: 0.3 + 0.5 * run };
  }
  private readonly fwd = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly grip = new THREE.Vector3();
  private readonly tilt = new THREE.Quaternion();

  /** Partita finita: chi ha vinto salta a braccia alte, gli altri a testa bassa. */
  private finale(): Stance {
    const t = this.time;
    if (this.ending === "perso")
      return {
        hips: [0, -0.03, 0], lean: 14, side: sin(t * 0.8), twist: 0, pelvis: 0.35, nod: 26 + 2 * sin(t * 2), tilt: 0, look: 7 * sin(t * 1.6),
        left: { at: [0.25, 0.8, 0.1], to: [0, -1, 0.1], palm: [-1, 0, 0], pole: [0.5, 0, -1] }, right: { at: [-0.25, 0.8, 0.1], to: [0, -1, 0.1], palm: [1, 0, 0], pole: [-0.5, 0, -1] },
        footL: { at: [0.1, 0, 0.03], yaw: 12, heel: 0 }, footR: { at: [-0.1, 0, -0.03], yaw: -14, heel: 0 }, fistL: 0.3, fistR: 0.3,
      };
    const hop = max(0, sin(t * 7.5)), y = hop * 0.13, wave = 0.06 * sin(t * 7.5);
    return {
      hips: [0, y - 0.04, 0], lean: -5, side: 4 * sin(t * 3.7), twist: 0, pelvis: 0.35, nod: -10, tilt: 0, look: 0,
      left: { at: [0.32, 1.74 + y + wave, 0.06], to: [0.1, 1, 0], palm: [-0.3, 0, 1], pole: [1, -0.4, 0] }, right: { at: [-0.32, 1.74 + y - wave, 0.06], to: [-0.1, 1, 0], palm: [0.3, 0, 1], pole: [-1, -0.4, 0] },
      footL: { at: [0.14, y * 0.95, 0], yaw: 14, heel: 24 * hop }, footR: { at: [-0.14, y * 0.95, 0], yaw: -14, heel: 24 * hop }, fistL: 1, fistR: 1,
    };
  }

  dispose() {
    this.char?.dispose();
    this.group.removeFromParent();
  }
}
