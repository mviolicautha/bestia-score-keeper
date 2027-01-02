/** Un giocatore nella sala: il suo personaggio vestito come nel profilo, che cammina, si china a mirare, tira e reagisce. */
import * as THREE from "three";
import { Character3D, type Assets, type ExprId, type Look } from "@/components/tavolo3d/characters3d";
import { castShadows } from "@/components/tavolo3d/stage";
import type { Point } from "../table";
import { createCue, CUE_LENGTH } from "./bilie";
import { createBody, mix, WRIST_TO_PALM, type Body, type Limb, type Stance, type V3 } from "@/components/tavolo3d/inpiedi";
import { bridgeFrom, edgeFrom, pointOf, shootingSpot, SPREAD, wayTo, type Spot } from "./giro";
import { BED, RAIL_UP, toDir, toRoom } from "./misure";

const { clamp, damp, degToRad, radToDeg, smoothstep } = THREE.MathUtils;
const WALK = 1.75, RUN = 2.25;
const Z = new THREE.Vector3(0, 0, 1);

/** In piedi, con la stecca dritta accanto. */
const STAND: Stance = {
  hips: [0, -0.012, 0], lean: 3, side: 1, twist: 0, pelvis: 0.3, nod: 2, tilt: 0, look: 0,
  left: { at: [0.27, 0.83, 0.05], to: [0.05, -1, 0.14], palm: [-1, 0, -0.15], pole: [0.5, 0, -1] },
  right: { at: [-0.3, 1.1, 0.2], to: [0.1, 0.1, 1], palm: [1, 0, 0], pole: [-0.7, -1, -0.3] },
  footL: { at: [0.1, 0, 0.03], yaw: 14, heel: 0 }, footR: { at: [-0.1, 0, -0.03], yaw: -16, heel: 0 },
  fistL: 0.15, fistR: 0.9,
};
/** La stecca da fermi: il fondo per terra, la punta in alto. */
interface Held { tip: V3; dir: V3 }
const UPRIGHT: Held = { tip: [-0.33, CUE_LENGTH + 0.005, 0.27], dir: [-0.035, 1, -0.012] };

type Act = (t: number, s: Stance, cue: Held) => void;
interface Gesture { seconds: number; face?: ExprId; /** Da quando a quando c'è la faccia. */ act: Act }
const wave = (t: number, hz: number) => Math.sin(t * hz * Math.PI * 2);
const lift = (cue: Held, y: number) => { cue.tip = [cue.tip[0], cue.tip[1] + y, cue.tip[2]]; };
const hand = (at: V3, to: V3, palm: V3, pole: V3 = [1, -0.6, 0]): Limb => ({ at, to, palm, pole });

export const GESTURES = {
  /** Imbucata: pugno che pompa. */
  pugno: { seconds: 1.7, face: "expr_felice", act: (t, s) => {
    const k = Math.max(0, wave(t, 1.4));
    Object.assign(s, { left: hand([0.26, 1.18 - 0.17 * k, 0.26], [-0.1, 1, 0.3], [-0.7, 0, -0.7], [0.6, -1, -0.3]), fistL: 1, lean: 3 + 7 * k, nod: -2 + 5 * k });
    s.hips = [0, -0.02 - 0.03 * k, 0];
  } },
  /** Bella giocata, o partita vinta: salta con la stecca in aria. */
  esulta: { seconds: 3.2, face: "expr_urlo", act: (t, s, cue) => {
    const hop = Math.max(0, wave(t, 1.25)), y = hop * 0.11;
    s.hips = [0, y - 0.03, 0];
    for (const f of [s.footL, s.footR]) { f.at = [f.at[0] * 1.3, y * 0.95, f.at[2]]; f.heel = 24 * hop; }
    Object.assign(s, { lean: -5, nod: -12, side: 3 * wave(t, 0.62), fistL: 1, fistR: 1 });
    s.left = hand([0.3, 1.62 + y, 0.1], [0, 1, 0.1], [-0.4, 0, 1], [1, -0.3, 0]);
    s.right = { ...s.right, at: [-0.4, 1.5 + y, 0.18], pole: [-1, -0.6, 0] };
    cue.tip = [cue.tip[0] - 0.1, cue.tip[1] + 0.4 + y, cue.tip[2] - 0.02];
  } },
  /** Sbagliata: mano sulla fronte, e scuote la testa. */
  mannaggia: { seconds: 2.5, face: "expr_triste", act: (t, s) => {
    Object.assign(s, { lean: 9, nod: 20, look: 11 * wave(t, 0.9), fistL: 0.1 });
    s.left = hand([0.15, 1.44, 0.2], [-0.95, 0.35, -0.1], [0, -0.15, -1], [1, -0.5, 0.2]);
  } },
  /** Fallo: batte il piede e alza il braccio. */
  rabbia: { seconds: 2.3, face: "expr_urlo_rabbia", act: (t, s) => {
    const k = Math.max(0, wave(t, 1.7));
    s.footL = { at: [0.13, 0.13 * k, 0.1], yaw: 14, heel: -6 * k };
    Object.assign(s, { lean: 6, nod: 4, look: 8 * wave(t, 1.3), fistL: 0.1 });
    s.left = hand([0.36, 1.3 + 0.08 * k, 0.2], [0.5, 0.7, 0.5], [-0.3, 1, 0.2], [0.7, -1, 0]);
  } },
  /** Bel tiro dell'altro: si batte il fondo della stecca per terra. */
  applauso: { seconds: 1.9, face: "expr_sorpreso", act: (t, s, cue) => {
    const k = Math.abs(wave(t, 1.3)) * 0.09;
    lift(cue, k);
    s.right = { ...s.right, at: [s.right.at[0], s.right.at[1] + k, s.right.at[2]] };
    s.nod = 2 + 6 * Math.abs(wave(t, 1.3));
  } },
  /** Gesso sulla punta, aspettando. */
  gesso: { seconds: 3.6, act: (t, s, cue) => {
    cue.tip = [-0.02, 1.33, 0.36];
    cue.dir = [0.2, 1, 0.12];
    s.right = hand([-0.19, 0.98, 0.19], [0.5, 0.15, 0.85], [0.85, 0, -0.5], [-0.8, -1, -0.2]);
    s.left = hand([0.09 + 0.012 * wave(t, 2.2), 1.31, 0.32 + 0.012 * Math.cos(t * 13.8)], [-0.9, 0.4, 0.3], [-0.1, -0.9, 0], [1, -0.7, 0]);
    Object.assign(s, { nod: 10, look: -3, fistL: 0.7 });
  } },
  /** Ha perso: stecca giù e testa bassa. */
  sconfitto: { seconds: 3.4, face: "expr_triste", act: (t, s) => {
    Object.assign(s, { lean: 15, nod: 27 + 2 * wave(t, 0.5), look: 6 * wave(t, 0.45) });
    s.hips = [0, -0.03, 0];
    s.left = hand([0.24, 0.8, 0.12], [0, -1, 0.1], [-1, 0, 0], [0.5, 0, -1]);
  } },
} satisfies Record<string, Gesture>;
export type GestureId = keyof typeof GESTURES;

/** Dove e come si mira: bianca, verso, stecca tirata indietro, effetto. */
export interface Target { cue: Point; dir: Point; draw: number; spin: Point }

export class Omino {
  readonly group = new THREE.Group();
  char: Character3D | null = null;
  /** Chi guarda, in metri nella sala. */
  lookAt: THREE.Vector3 | null = null;
  /** È arrivato e si è chinato. */
  settled = false;
  /** Si cammina; con false si è già lì (il proprio turno, visto dai propri occhi). */
  walks = true;
  private body: Body | null = null;
  private hands: THREE.SkinnedMesh[] = [];
  private readonly cue;
  private readonly owned: { dispose: () => void }[] = [];
  private spot: Spot;
  private goal: Spot;
  private facing: number;
  private target: Target | null = null;
  /** L'ultimo tiro: serve a rialzarsi da lì. */
  private bent: Target | null = null;
  /** Da in piedi (0) a chinato (1). */
  private down = 0;
  private stride = 0;
  private pace = 0;
  private gesture: { id: GestureId; t: number } | null = null;
  private time = Math.random() * 20;
  private chalkIn = 5 + Math.random() * 12;

  constructor(seat: number, at: Spot) {
    this.cue = createCue(this.owned, seat);
    this.spot = { ...at };
    this.goal = { ...at };
    this.group.add(this.cue.group);
    this.facing = this.toTable();
    this.place();
  }

  /** Veste l'omino (o lo riveste). */
  dress(assets: Assets, look: Look) {
    const char = new Character3D(assets, look);
    this.char?.dispose();
    this.char = char;
    this.body = createBody(char.root);
    this.hands = [];
    char.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh && o.morphTargetInfluences) this.hands.push(o); });
    this.group.add(castShadows(char.root));
  }

  /** Va ad aspettare. */
  wait(at: Spot) {
    this.target = null;
    this.goal = at;
  }
  /** Va a tirare, o segue la mira. */
  aim(t: Target) {
    this.target = this.bent = t;
    this.goal = shootingSpot(t.cue, t.dir);
  }
  play(id: GestureId) {
    this.gesture = { id, t: 0 };
  }
  /** Dopo il tiro: si rialza lì dov'è e guarda le bilie. */
  rise() {
    if (!this.target) return;
    this.target = null;
    this.goal = { u: this.spot.u, off: 0.3 };
  }
  /** È già al suo posto, chinato. */
  snap() {
    Object.assign(this.spot, this.goal);
    this.down = 1;
    this.facing = this.aimed();
  }
  get u() { return this.spot.u; }
  get shooting() { return !!this.target; }
  /** Centro del viso, nella sala. */
  face(to = new THREE.Vector3()) {
    return this.body ? this.group.localToWorld(to.copy(this.body.at("Head")).add(new THREE.Vector3(0, 0.13, 0))) : to.copy(this.group.position).setY(1.6);
  }

  private toTable() {
    const [x, y] = pointOf(this.spot), v = toDir([-x * 0.45, -y]);
    return Math.atan2(v.x, v.z);
  }
  /** Verso il tiro: in mezzo tra la bilia e dove va. */
  private aimed() {
    const { cue, dir } = this.target!, [x, y] = pointOf(this.spot), v = toDir([cue[0] - dir[0] * 0.28 - x, cue[1] - dir[1] * 0.28 - y]).normalize().multiplyScalar(0.8).addScaledVector(toDir(dir), 0.45);
    return Math.atan2(v.x, v.z);
  }
  private place() {
    this.group.position.copy(toRoom(pointOf(this.spot), -BED));
    this.group.rotation.y = this.facing;
    this.group.updateMatrixWorld();
  }

  update(dt: number) {
    this.time += dt;
    // Strada: si gira attorno al tavolo, larghi se è lunga.
    const way = wayTo(this.spot.u, this.goal.u), far = Math.abs(way);
    let moving = 0;
    if (!this.walks) Object.assign(this.spot, this.goal);
    else if (far > 0.004 || Math.abs(this.spot.off - this.goal.off) > 0.01) {
      // Prima ci si rialza, se c'è da spostarsi davvero.
      const ready = this.down < 0.35 || far < 0.22, top = far > 2.4 ? RUN : WALK;
      this.pace = damp(this.pace, ready ? clamp(far * 3.2, 0.12, top) : 0, 7, dt);
      const step = Math.min(far, this.pace * dt);
      this.spot.u += Math.sign(way) * step;
      const wide = far > 0.5 ? Math.max(0.3, this.goal.off) : this.goal.off, was = this.spot.off;
      this.spot.off = damp(this.spot.off, wide, 5, dt);
      moving = dt > 0 ? (step + Math.abs(this.spot.off - was) * 0.6) / dt : 0;
    } else this.pace = 0;
    this.stride += moving * dt * 4.6;
    const walk = this.walks ? smoothstep(moving, 0.05, 0.7) : 0;

    const [x, y] = pointOf(this.spot), arrived = !this.walks || (far < 0.12 && Math.abs(this.spot.off - this.goal.off) < 0.06);
    // Verso: si guarda dove si va, poi il tiro o il tavolo.
    let want = this.toTable();
    if (this.target && (arrived || far < 0.5)) want = this.aimed();
    else if (walk > 0.4 && far > 0.3) {
      const ahead = pointOf({ u: this.spot.u + Math.sign(way) * 0.12, off: this.spot.off }), v = toDir([ahead[0] - x, ahead[1] - y]);
      want = Math.atan2(v.x, v.z);
    }
    const gap = Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing));
    this.facing += this.walks ? gap * (1 - Math.exp(-dt * 8)) : gap;
    this.place();

    const bend = this.target && arrived && Math.abs(gap) < 0.5 ? 1 : 0;
    this.down = this.walks ? clamp(this.down + Math.sign(bend - this.down) * Math.min(Math.abs(bend - this.down), dt * 2.1), 0, 1) : bend;
    this.settled = !!this.target && this.down > 0.97;

    // In piedi: respiro, peso da una gamba all'altra, sguardo.
    let s = structuredClone(STAND), cue: Held = structuredClone(UPRIGHT);
    const sway = Math.sin(this.time * 0.8);
    s.hips = [0.018 * sway, STAND.hips[1], 0];
    s.side += 1.2 * sway;
    s.lean += 0.7 * Math.sin(this.time * 1.7);
    this.glance(s);
    if (walk > 0) this.step(s, cue, walk);
    this.gestures(s, cue, dt, walk);
    const k = smoothstep(this.down, 0, 1);
    if (this.bent && k > 0 && this.body) {
      const shot = this.crouch(this.bent);
      s = mix(s, shot.stance, k);
      cue = mix(cue, shot.cue, k);
    }
    this.hold(cue);
    if (!this.char || !this.body) return;
    this.char.update(dt);
    this.body.pose(s);
    for (const m of this.hands) [s.fistL, s.fistL, -0.35 * s.fistL, s.fistR, s.fistR, -0.35 * s.fistR].forEach((v, i) => { m.morphTargetInfluences![i] = v; });
  }

  /** Gira testa e un po' il busto verso quello che succede. */
  private glance(s: Stance) {
    if (!this.lookAt) return;
    const v = this.group.worldToLocal(this.lookAt.clone()), yaw = clamp(radToDeg(Math.atan2(v.x, v.z)), -75, 75), eye = (this.body?.faceY ?? 1.66) - v.y;
    s.look += yaw;
    s.twist += yaw * 0.25;
    s.nod += clamp(radToDeg(Math.atan2(eye, Math.hypot(v.x, v.z))), -20, 34) * 0.8;
  }

  private step(s: Stance, cue: Held, k: number) {
    const a = this.stride, swing = (phase: number) => ({ z: Math.sin(a + phase) * 0.23, y: Math.max(0, Math.cos(a + phase)) * 0.085, heel: Math.max(0, -Math.sin(a + phase)) * 32 });
    const [l, r] = [swing(0), swing(Math.PI)];
    const go: Stance = { ...s, hips: [0.012 * Math.sin(a), -0.035 + 0.018 * Math.cos(a * 2), 0], lean: 6, side: 2 * Math.cos(a), twist: -7 * Math.sin(a), pelvis: 0.4,
      left: { at: [0.28, 0.85 + 0.02 * Math.abs(Math.sin(a)), -0.2 * Math.sin(a) + 0.03], to: [0.05, -1, -0.5 * Math.sin(a) + 0.15], palm: [-1, 0, 0], pole: [0.4, 0, -1] },
      footL: { at: [0.085, l.y, l.z], yaw: 5, heel: l.heel }, footR: { at: [-0.085, r.y, r.z], yaw: -5, heel: r.heel } };
    Object.assign(s, mix(s, go, k));
    // La stecca si porta alzata da terra, un po' inclinata in avanti.
    const up = 0.07 * k + 0.012 * Math.cos(a * 2) * k;
    lift(cue, up);
    s.right = { ...s.right, at: [s.right.at[0], s.right.at[1] + up, s.right.at[2]] };
  }

  private gestures(s: Stance, cue: Held, dt: number, walk: number) {
    this.chalkIn -= dt;
    if (!this.gesture && this.chalkIn < 0 && walk === 0 && this.down === 0) {
      this.chalkIn = 14 + Math.random() * 16;
      this.play("gesso");
    }
    const g = this.gesture, spec: Gesture | null = g && GESTURES[g.id];
    if (this.char) this.char.expression = g && spec?.face && g.t > 0.15 && g.t < spec.seconds - 0.2 ? spec.face : this.down > 0.5 ? "expr_serio" : null;
    if (!g || !spec) return;
    g.t += dt;
    const k = smoothstep(g.t, 0, 0.32) * (1 - smoothstep(g.t, spec.seconds - 0.4, spec.seconds)) * (1 - walk);
    const full = structuredClone(s), held = structuredClone(cue);
    spec.act(g.t, full, held);
    Object.assign(s, mix(s, full, k));
    Object.assign(cue, mix(cue, held, k));
    if (g.t > spec.seconds) this.gesture = null;
  }

  /** Chinato sul tavolo: la sinistra fa il ponte, la destra impugna, il mento sopra la stecca. */
  private crouch({ cue, dir, draw, spin }: Target): { stance: Stance; cue: Held } {
    const back: Point = [-dir[0], -dir[1]], edge = edgeFrom(cue, back);
    // Sopra la sponda la stecca deve passare: vicino al bordo si alza.
    const rise = clamp(Math.atan2(RAIL_UP + 0.016 - 0.0286, Math.max(0.02, edge)), degToRad(3.5), degToRad(17)), slope = Math.tan(rise);
    const line = (t: number) => toRoom([cue[0] + back[0] * t, cue[1] + back[1] * t], 0.0286 + spin[1] * 0.012 + slope * t);
    const local = (p: THREE.Vector3) => this.group.worldToLocal(p);
    const bridge = bridgeFrom(pointOf(this.spot), cue, dir);
    const b = local(line(bridge)), far = Math.hypot(b.x, b.z), on: Point = [cue[0] + back[0] * bridge, cue[1] + back[1] * bridge];
    const surface = BED + (edgeFrom(on, back) <= 0 || bridge > edge ? RAIL_UP : 0);
    // La destra impugna più avanti se in fondo non arriva.
    let gripAt = bridge + SPREAD + draw, g = local(line(gripAt));
    while (gripAt > bridge + 0.24 && Math.hypot(g.x + 0.1, g.z) > 0.5) g = local(line(gripAt -= 0.03));
    const d = local(line(0)).sub(local(line(1))).normalize(), yaw = radToDeg(Math.atan2(d.x, d.z));
    const stretch = clamp((far - 0.34) / 0.34, 0, 1), lean = 55 + stretch * 27, flat = Math.hypot(d.x, d.z);
    const tipAt = draw + 0.029, tip = local(line(tipAt));
    this.cue.reach = Math.max(0, gripAt + 0.2 - CUE_LENGTH);
    return {
      cue: { tip: [tip.x, tip.y, tip.z], dir: [d.x, d.y, d.z] },
      stance: {
        hips: [0.02, -0.07, -0.13 + 0.18 * stretch], lean, side: clamp(-b.x * 30, -12, 12), twist: clamp(radToDeg(Math.atan2(b.x, b.z)) * 0.5 - 12 - 12 * stretch, -50, 30), pelvis: 0.55,
        nod: 5, tilt: 0, look: clamp(yaw, -70, 70),
        left: { at: [b.x + 0.02 - (d.x / flat) * 0.06, Math.max(surface + 0.022, b.y - 0.028), b.z - (d.z / flat) * 0.06], to: [d.x - 0.12, -0.16, d.z], palm: [0, -1, -0.1], pole: [1, -0.25, -0.2] },
        right: { at: [g.x - 0.012, g.y + WRIST_TO_PALM * 0.85, g.z], to: [0.12, -1, 0.05], palm: [1, 0, -d.x], pole: [-0.55, 0.7, -0.75] },
        footL: { at: [0.15, 0, 0.06], yaw: 20, heel: 0 }, footR: { at: [-0.15, 0.1 * stretch * stretch, -0.3 - 0.08 * stretch], yaw: -28, heel: 12 + 30 * stretch },
        fistL: 0.22, fistR: 1,
      },
    };
  }

  private readonly q = new THREE.Quaternion();
  private hold({ tip, dir }: Held) {
    if (this.down === 0) this.cue.reach = 0;
    this.cue.group.position.fromArray(tip);
    this.cue.group.quaternion.copy(this.q.setFromUnitVectors(Z, new THREE.Vector3().fromArray(dir).normalize()));
  }

  /** Per guardare dai suoi occhi: la testa non si disegna. */
  set headless(on: boolean) {
    if (this.char) this.char.headless = on;
  }
  /** Dagli occhi si vedono braccia e stecca, ma se le spalle finiscono davanti alla camera resta solo la stecca. */
  clear(eye: THREE.Vector3, ahead: THREE.Vector3) {
    if (!this.char || !this.body) return;
    const front = Math.max(...(["LeftArm", "RightArm"] as const).map((n) => this.group.localToWorld(this.shoulder.copy(this.body!.at(n))).sub(eye).dot(ahead)));
    this.char.root.visible = front < (this.char.root.visible ? 0.1 : 0.05);
  }
  private readonly shoulder = new THREE.Vector3();
  whole() {
    if (this.char) this.char.root.visible = true;
  }

  dispose() {
    this.char?.dispose();
    this.owned.forEach((o) => o.dispose());
    this.group.removeFromParent();
  }
}
