/** Chi guida: il personaggio del profilo seduto nel kart, con le mani che girano il volante e la faccia di come va la gara. */
import * as THREE from "three";
import { Character3D, type Assets, type ExprId, type Look } from "@/components/tavolo3d/characters3d";
import { createBody, mix, WRIST_TO_PALM, type Body, type Stance, type V3 } from "@/components/tavolo3d/inpiedi";
import { castShadows } from "@/components/tavolo3d/stage";
import type { Kart } from "../mondo";
import { WHEEL } from "./garage";

const { damp } = THREE.MathUtils;
const { sin, cos } = Math;
/** Di quanto scende il bacino per stare seduto. */
const SEAT: V3 = [0, -0.57, -0.24];

export class Driver {
  readonly group = new THREE.Group();
  char: Character3D | null = null;
  ending: "vinto" | "perso" | null = null;
  private body: Body | null = null;
  private hands: THREE.SkinnedMesh[] = [];
  private bones: THREE.Skeleton | null = null;
  private time = Math.random() * 20;
  private lean = 0;
  private arms = 0;
  private joy = 0;
  dress(assets: Assets, look: Look) {
    const char = new Character3D(assets, look);
    this.char?.dispose();
    this.char = char;
    this.body = createBody(char.root);
    this.hands = [];
    // Tutte le parti hanno lo stesso scheletro.
    char.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { this.bones = o.skeleton; if (o.morphTargetInfluences) this.hands.push(o); } });
    this.group.add(castShadows(char.root));
  }
  /** Ha fatto un bel colpo: braccio in aria. */
  cheer() { this.joy = 1.1; }
  face(to = new THREE.Vector3()) { return this.body ? this.group.localToWorld(to.copy(this.body.at("Head")).setY(this.body.at("Head").y + 0.13)) : this.group.getWorldPosition(to).setY(to.y + 1.1); }

  update(k: Kart, dt: number) {
    this.time += dt;
    this.joy = Math.max(0, this.joy - dt);
    if (!this.char || !this.body) return;
    const t = this.time, w = k.wheel;
    this.lean = damp(this.lean, k.drift ? k.drift * 0.9 + w * 0.3 : w * 0.6, 7, dt);
    const up = this.ending === "vinto" || k.trick || (k.spin > 0 && !this.ending) ? 1 : this.joy > 0 ? 0.6 : 0;
    this.arms = damp(this.arms, up, 11, dt);
    this.char.expression = this.mood(k);
    this.char.update(dt);
    let pose = this.sit(w, t, k.v);
    if (this.arms > 0.01) pose = mix(pose, this.wave(pose, t, this.ending === null && k.spin > 0, this.ending === null && !k.trick && k.spin <= 0), this.arms);
    this.body.pose(pose);
    for (const m of this.hands) [pose.fistL, pose.fistL, -0.35 * pose.fistL, pose.fistR, pose.fistR, -0.35 * pose.fistR].forEach((v, i) => { m.morphTargetInfluences![i] = v; });
  }
  private mood(k: Kart): ExprId | null {
    if (this.ending) return this.ending === "vinto" ? "expr_urlo" : "expr_triste";
    return k.spin > 0 || k.fined > 0 ? "expr_triste" : k.trick || k.boost > 0.2 ? "expr_urlo" : k.star > 0 || this.joy > 0 ? "expr_felice" : k.drift ? "expr_urlo_rabbia" : "expr_serio";
  }
  private sit(w: number, t: number, v: number): Stance {
    const a = -w * 0.95, buzz = sin(t * 47) * 0.0025 * Math.min(1, v / 8), L = this.lean;
    // Le mani a tre quarti sul volante, che ha la cima un po' più avanti.
    const grip = (k: 1 | -1): V3 => { const c = k * cos(a) * WHEEL.r, h = k * sin(a) * WHEEL.r; return [c + k * 0.02, WHEEL.y + h * 0.86 - 0.02, WHEEL.z + h * 0.5 - WRIST_TO_PALM * 0.9]; };
    return {
      hips: [SEAT[0], SEAT[1] + buzz, SEAT[2]], lean: -7 - 1.5 * sin(t * 1.3), side: 11 * L, twist: -8 * L, pelvis: 0.8, nod: 4, tilt: 9 * L, look: -16 * L,
      left: { at: grip(1), to: [-0.25, 0.25, 1], palm: [-0.9, -0.2, 0.2], pole: [1, -0.75, -0.2] }, right: { at: grip(-1), to: [0.25, 0.25, 1], palm: [0.9, -0.2, 0.2], pole: [-1, -0.75, -0.2] },
      footL: { at: [0.13, 0.2, 0.6], yaw: 8, heel: -38 }, footR: { at: [-0.13, 0.2, 0.6 + 0.02 * sin(t * 2)], yaw: -8, heel: -34 }, fistL: 0.9, fistR: 0.9,
    };
  }
  /** A braccia alte; girandosi su sé stesso le sventola, e per un bel colpo basta un pugno. */
  private wave(s: Stance, t: number, lost: boolean, one: boolean): Stance {
    const k = sin(t * (lost ? 19 : 8)) * 0.09, y = 1.34;
    return {
      ...s, lean: lost ? 4 : -12, nod: lost ? 10 : -10, side: lost ? 12 * sin(t * 15) : 3 * sin(t * 6), twist: 0, tilt: 0, look: 0,
      left: one ? s.left : { at: [0.36, y + k, -0.1], to: [0.15, 1, 0], palm: [-0.3, 0, 1], pole: [1, -0.4, 0] },
      right: { at: [-0.36, y - k, -0.1], to: [-0.15, 1, 0], palm: [0.3, 0, 1], pole: [-1, -0.4, 0] }, fistL: lost ? 0.1 : 1, fistR: lost ? 0.1 : 1,
    };
  }
  /** Porta la pelle dove sono le ossa adesso: three lo fa con un fotogramma di ritardo, e a ottanta all'ora il pilota resterebbe mezzo metro dietro al kart. */
  settle() {
    if (!this.char) return;
    this.char.root.updateWorldMatrix(true, true);
    this.bones?.update();
  }
  dispose() { this.char?.dispose(); this.group.removeFromParent(); }
}
