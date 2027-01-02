/**
 * La vita di Camucia, disegnata: macchine che si muovono, paesani, piccioni, treno, carte e segnali delle consegne. Le cose uguali
 * sono un disegno solo ripetuto tante volte, così un paese pieno costa poco più di uno vuoto.
 */
import * as THREE from "three";
import type { Arms } from "@/sparatutto/scena3d/armi3d";
import type { Effects } from "@/sparatutto/scena3d/effetti";
import { at, Batch, box, painted, type Own } from "@/sparatutto/scena3d/batch";
import type { Garage } from "@/sparatutto/scena3d/camucia";
import { isVan, type Car } from "./auto";
import { CARDS, cardOf } from "./carte";
import { DESKS } from "./lavori";
import type { Paese } from "./paese";
import { createFolk } from "./paesani";
import { WAGON, WAGONS } from "./treno";

const { sin, cos, hypot, max, PI, floor, abs, atan2 } = Math;
const { damp, clamp } = THREE.MathUtils;

/** Un disegno ripetuto: ogni fotogramma si dice dove, da capo. */
class Many {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly most: number, tinted: boolean, cast = true) {
    this.mesh = new THREE.InstancedMesh(geometry, material, most);
    if (tinted) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = cast; this.mesh.receiveShadow = true; this.mesh.matrixAutoUpdate = false;
  }
  start() { this.n = 0; }
  put(m: THREE.Matrix4, tint?: THREE.Color) {
    if (this.n >= this.most) return;
    m.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    if (tint && this.mesh.instanceColor) tint.toArray(this.mesh.instanceColor.array, this.n * 3);
    this.n++;
  }
  done() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Un cartellino: le nuvolette di chi parla. */
const bubble = () => { const s = document.createElement("span"); s.className = "absolute left-0 top-0 max-w-[13rem] rounded-2xl rounded-bl-sm bg-white px-2.5 py-1 text-center text-xs font-bold leading-snug text-night-950 opacity-0 shadow-lg transition-opacity duration-150"; return s; };

export interface Lively { group: THREE.Group; update: (dt: number, camera: THREE.PerspectiveCamera, effects: Effects) => void; label: (camera: THREE.PerspectiveCamera, wide: number, high: number) => void; dispose: () => void }

export function createLife(own: Own, names: HTMLElement, paese: Paese, garage: Garage, arms: Arms): Lively {
  const group = new THREE.Group(), { floor: ground } = paese.world.arena, keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }));
  const add = (m: Many) => { own.push({ dispose: () => m.mesh.dispose() }); group.add(m.mesh); return m; };
  const m = new THREE.Matrix4(), n = new THREE.Matrix4(), root = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  const pose = (to: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, k = 1) => to.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, "YXZ")), s.setScalar(k));

  // --- Macchine ---
  const fleet = garage.models.map(({ close, far }) => ({ close: close.map((x) => ({ many: add(new Many(x.geometry, x.material, 12, !!x.tinted, x.cast)), tinted: !!x.tinted })), far: add(new Many(far.geometry, far.material, 40, true, false)) }));
  const lean = new WeakMap<Car, { roll: number; dip: number; v: number }>();
  const cars = (camera: THREE.Camera, dt: number) => {
    for (const f of fleet) { f.close.forEach((c) => c.many.start()); f.far.start(); }
    const e = camera.matrixWorld.elements;
    for (const c of [...paese.traffic.cars, ...paese.free.values(), ...paese.riders.values(), ...(paese.mine ? [paese.mine] : [])]) {
      const d = hypot(c.x - e[12], c.z - e[14]);
      if (d > 250) continue;
      const model = fleet[garage.modelOf(c.look)], tint = garage.tintOf(c.look), half = isVan(c.look) ? 1.8 : 1.3, fx = sin(c.yaw), fz = cos(c.yaw), v = c.vx * fx + c.vz * fz;
      // La carrozzeria si corica in curva e si siede quando accelera.
      let l = lean.get(c);
      if (!l) lean.set(c, (l = { roll: 0, dip: 0, v }));
      if (dt > 0) { l.roll = damp(l.roll, clamp(c.steer * v * 0.011, -0.07, 0.07), 7, dt); l.dip = damp(l.dip, clamp(((l.v - v) / dt) * 0.0045, -0.04, 0.05), 6, dt); l.v = v; }
      const front = ground(c.x + fx * half, c.z + fz * half), rear = ground(c.x - fx * half, c.z - fz * half), left = ground(c.x + fz * 0.7, c.z - fx * 0.7), right = ground(c.x - fz * 0.7, c.z + fx * 0.7);
      pose(root, c.x, (front + rear) / 2, c.z, -atan2(front - rear, half * 2) + l.dip, c.yaw, atan2(left - right, 1.4) + l.roll);
      if (d < 38) for (const { many, tinted } of model.close) many.put(root, tinted ? tint : undefined); else model.far.put(root, tint);
    }
    for (const f of fleet) { f.close.forEach((c) => c.many.done()); f.far.done(); }
  };

  // --- Paesani ---
  const folk = createFolk(own, arms);
  group.add(folk.group);

  // --- Piccioni ---
  const plume = std({ color: "#ffffff", roughness: 0.75 }), bodyOf = () => { const b = new Batch(); b.add(plume, new THREE.SphereGeometry(0.075, 10, 8), at(0, 0.11, 0, 0, 0.25, 0, 0.85, 0.85, 1.5)); b.add(plume, new THREE.SphereGeometry(0.034, 8, 6), at(0, 0.215, 0.115)); b.add(plume, new THREE.CylinderGeometry(0.026, 0.05, 0.11, 8), at(0, 0.165, 0.085, 0, 0.35)); for (const k of [-0.025, 0.025]) b.add(plume, box(0.008, 0.06, 0.008), at(k, 0.03, 0.01)); b.add(plume, box(0.07, 0.012, 0.11), at(0, 0.11, -0.14, 0, -0.1)); b.add(plume, new THREE.ConeGeometry(0.011, 0.035, 5), at(0, 0.21, 0.158, 0, PI / 2)); return (b.build(own).children[0] as THREE.Mesh).geometry; };
  const flock = add(new Many(bodyOf(), plume, 60, true)), wing = add(new Many(keep(new THREE.BoxGeometry(0.2, 0.01, 0.12).translate(0.1, 0, 0)), plume, 120, true, false)), greys = ["#8b929b", "#6f7781", "#a9adb2", "#d9d8d4"].map((c) => new THREE.Color(c));
  const birds = (camera: THREE.Camera) => {
    flock.start(); wing.start();
    const e = camera.matrixWorld.elements;
    paese.birds.list.forEach((b, i) => {
      if (hypot(b.x - e[12], b.z - e[14]) > 90) return;
      const c = b.flying ? 0 : b.peck % 3.4, nod = !b.flying && c > 1.1 && c < 2.3 ? max(0, sin((c - 1.1) * 15)) * 0.7 : 0, tint = greys[i % 4];
      pose(root, b.x, ground(b.x, b.z) + b.y, b.z, nod, b.yaw);
      flock.put(root, tint);
      if (b.flying) for (const k of [0, 1]) { m.multiplyMatrices(root, pose(n, k ? -0.04 : 0.04, 0.14, 0, 0, k ? PI : 0, sin(b.flap) * 0.95)); wing.put(m, tint); }
    });
    flock.done(); wing.done();
  };

  // --- Treno ---
  const white = std({ color: "#e9ebe8", roughness: 0.4, metalness: 0.2 }), green = std({ color: "#1f7a4d", roughness: 0.45 }), glass = std({ color: "#1a2228", roughness: 0.1, metalness: 0.5 }), iron = std({ color: "#3c3d40", roughness: 0.7 }), lamp = std({ color: "#fff6dc", emissive: "#fff1c4", emissiveIntensity: 1.4 });
  const wagon = (head: 0 | 1 | -1) => {
    const b = new Batch(), W = 2.85, L = WAGON - 0.5, side = new THREE.Shape([[-W / 2, 1], [W / 2, 1], [W / 2, 3.2], [W / 2 - 0.35, 3.85], [-W / 2 + 0.35, 3.85], [-W / 2, 3.2]].map(([x, y]) => new THREE.Vector2(x, y)));
    b.add(white, new THREE.ExtrudeGeometry(side, { depth: L, bevelEnabled: false }).translate(0, 0, -L / 2));
    b.add(green, box(W + 0.02, 0.42, L + 0.02), at(0, 1.22, 0)); b.add(iron, box(W - 0.3, 0.5, L - 1), at(0, 0.78, 0)); b.add(iron, box(1.5, 0.28, L * 0.6), at(0, 3.98, 0));
    for (let i = 0; i < 9; i++) { const z = (i - 4) * 2; for (const k of [-1, 1]) b.add(i % 4 === 2 ? green : glass, box(0.03, i % 4 === 2 ? 2 : 0.95, i % 4 === 2 ? 1.25 : 1.5), at(k * (W / 2 + 0.005), i % 4 === 2 ? 2.05 : 2.35, z)); }
    for (const z of [-L * 0.34, L * 0.34]) for (const o of [-0.95, 0.95]) for (const k of [-0.72, 0.72]) b.add(iron, new THREE.CylinderGeometry(0.43, 0.43, 0.12, 18), at(k, 0.6, z + o, 0, 0, PI / 2));
    if (head) { b.add(glass, box(W - 0.5, 1.1, 0.06), at(0, 2.7, (head * L) / 2 + 0.02)); b.add(green, box(W, 0.9, 0.3), at(0, 1.5, (head * L) / 2 + 0.05)); for (const k of [-0.95, 0.95]) b.add(lamp, new THREE.SphereGeometry(0.13, 10, 8), at(k, 1.75, (head * L) / 2 + 0.2)); }
    return b.build(own);
  };
  const train = Array.from({ length: WAGONS }, (_, i) => { const g = wagon(i === 0 ? 1 : i === WAGONS - 1 ? -1 : 0); g.visible = false; group.add(g); return g; });

  // --- Consegne e carte ---
  const beam = keep(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0)), fade = painted(4, 64, (c) => { const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.55, "rgba(255,255,255,.1)"); g.addColorStop(0.86, "rgba(255,255,255,.34)"); g.addColorStop(1, "rgba(255,255,255,.95)"); c.fillStyle = g; c.fillRect(0, 0, 4, 64); }, own);
  const light = (color: string, most: number) => add(new Many(beam, keep(new THREE.MeshBasicMaterial({ color, map: fade, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6 })), most, false, false));
  const work = light("#ffcf3f", DESKS.length), goal = light("#45f08a", 1);
  // Per terra un anello: si vede anche quando ci si è dentro, e non copre la strada.
  const hoop = keep(new THREE.RingGeometry(0.82, 1, 40).rotateX(-PI / 2).translate(0, 0.07, 0)), ring = (color: string, most: number) => add(new Many(hoop, keep(new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0.9 })), most, false, false)), workRing = ring("#ffcf3f", DESKS.length), goalRing = ring("#45f08a", 1);
  const [CW, CH] = [96, 150], sheet = painted(CW * 10, CH * 5, (c) => {
    const inks = { denari: "#c8871a", coppe: "#b3282d", spade: "#274f9a", bastoni: "#2c7a3d" };
    for (let i = 0; i <= CARDS.length; i++) {
      c.save(); c.translate((i % 10) * CW, floor(i / 10) * CH);
      c.fillStyle = "#fbf4e2"; c.fillRect(0, 0, CW, CH); c.strokeStyle = "#3b2c1c"; c.lineWidth = 3; c.strokeRect(5, 5, CW - 10, CH - 10);
      if (i === CARDS.length) { c.fillStyle = "#8c2430"; c.fillRect(10, 10, CW - 20, CH - 20); c.strokeStyle = "#f0d48a"; c.lineWidth = 2; for (let k = -CH; k < CW + CH; k += 13) { c.beginPath(); c.save(); c.rect(10, 10, CW - 20, CH - 20); c.clip(); c.beginPath(); c.moveTo(k, 0); c.lineTo(k + CH, CH); c.moveTo(k + CH, 0); c.lineTo(k, CH); c.stroke(); c.restore(); } c.restore(); continue; }
      const { suit, rank } = cardOf(i), ink = inks[suit];
      c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 5; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "bold 46px Georgia, serif";
      c.fillText(rank > 7 ? "FCR"[rank - 8] : String(rank), CW / 2, 46);
      c.translate(CW / 2, 102);
      if (suit === "denari") { c.beginPath(); c.arc(0, 0, 22, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); }
      else if (suit === "coppe") { c.beginPath(); c.arc(0, -10, 20, 0, PI); c.fill(); c.fillRect(-4, 8, 8, 14); c.fillRect(-14, 20, 28, 5); }
      else if (suit === "spade") { c.rotate(0.5); c.fillRect(-4, -28, 8, 46); c.fillRect(-13, 10, 26, 5); c.fillRect(-3, 14, 6, 14); }
      else { c.rotate(0.5); c.beginPath(); c.ellipse(0, 0, 9, 28, 0, 0, 7); c.fill(); }
      c.restore();
    }
  }, own);
  const face = keep(new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.5, emissive: "#ffffff", emissiveMap: sheet, emissiveIntensity: 0.35 }));
  const slice = (i: number, back: boolean) => { const g = keep(new THREE.PlaneGeometry(0.46, 0.72)), uv = g.attributes.uv, j = back ? CARDS.length : i; for (let k = 0; k < 4; k++) uv.setXY(k, ((j % 10) + uv.getX(k)) / 10, 1 - (floor(j / 10) + 1 - uv.getY(k)) / 5); return back ? g.rotateY(PI) : g; };
  const spread = CARDS.map(([x, z], i) => { const g = new THREE.Group(); g.add(new THREE.Mesh(slice(i, false), face), new THREE.Mesh(slice(i, true), face)); g.position.set(x, ground(x, z) + 1.05, z); g.visible = false; group.add(g); return g; });

  // --- Nuvolette ---
  const talk = Array.from({ length: 8 }, () => { const b = bubble(); names.append(b); return b; }), v = new THREE.Vector3();
  let clock = 0;
  return {
    group,
    update(dt, camera, effects) {
      clock += dt;
      for (const b of paese.defence.bangs) {
        v.fromArray(b.from);
        if (b.first) effects.shot(v, b.weapon === "doppietta", false);
        effects.trace(v, p.fromArray(b.at));
        if (b.wall) effects.spark(p);
      }
      for (const b of paese.defence.blows) { v.fromArray(b.at); if (b.down) effects.out(v, "#ff6b5f"); else effects.hit(v, b.head); }
      for (const i of paese.swapped) garage.hide(i, paese.isAway(i));
      paese.swapped.clear();
      cars(camera, dt); folk.update(paese.people.list, camera, ground, dt); birds(camera);
      const { train: t, job } = paese, { me } = paese.world;
      train.forEach((g, i) => { g.visible = !!t; if (!t) return; const w = t.wagons[i]; g.position.set(w.x, ground(w.x, w.z) + 0.1, w.z); g.rotation.y = w.yaw; });
      for (const k of [work, goal, workRing, goalRing]) k.start();
      const pulse = 1 + 0.06 * sin(clock * 3);
      if (!job) { for (const d of DESKS) { const far = hypot(d.x - me.x, d.z - me.z); if (far > 160) continue; workRing.put(m.compose(p.set(d.x, ground(d.x, d.z), d.z), q.identity(), s.set(0.8 * pulse, 1, 0.8 * pulse))); if (far > 4) work.put(m.compose(p, q, s.set(0.8 * pulse, 2.6, 0.8 * pulse))); } }
      else {
        goalRing.put(m.compose(p.set(job.to[0], ground(...job.to), job.to[1]), q.identity(), s.set(1.9 * pulse, 1, 1.9 * pulse)));
        if (hypot(job.to[0] - me.x, job.to[1] - me.z) > 5) goal.put(m.compose(p, q, s.set(1.1 * pulse, 16, 1.1 * pulse)));
      }
      for (const k of [work, goal, workRing, goalRing]) k.done();
      spread.forEach((g, i) => { const [x, z] = CARDS[i]; g.visible = hypot(x - me.x, z - me.z) < 90 && !paese.purse.cards.includes(i); if (g.visible) { g.rotation.y = clock * 1.8 + i; g.position.y = ground(x, z) + 1.05 + sin(clock * 2 + i) * 0.08; } });
    },
    label(camera, wide, high) {
      const { fighters } = paese.world, say: { text: string; x: number; y: number; z: number; d: number }[] = [], c = camera.position;
      const hear = (text: string, x: number, z: number, up: number, reach: number) => { const d = hypot(x - c.x, z - c.z); if (d < reach) say.push({ text, x, y: ground(x, z) + up, z, d }); };
      for (const w of paese.people.list) if (w.saying > 0) hear(w.says, w.x, w.z, (w.mood === "siede" ? 1.5 : 1.95) * w.size, 26);
      for (const [seat, w] of paese.words) { const f = fighters[seat]; if (f.out <= 0) hear(w.text, f.x, f.z, f.inside ? 2.2 : 2.3, 90); }
      say.sort((a, b) => a.d - b.d);
      talk.forEach((b, i) => {
        const w = say[i], on = w && (v.set(w.x, w.y, w.z).project(camera), v.z < 1 && abs(v.x) < 1 && abs(v.y) < 1);
        b.style.opacity = on ? "1" : "0";
        if (!on) return;
        if (b.textContent !== w.text) b.textContent = w.text;
        b.style.transform = `translate(${((v.x + 1) / 2) * wide}px, ${((1 - v.y) / 2) * high}px) translate(-50%, -100%) scale(${clamp(1.15 - w.d / 40, 0.6, 1)})`;
      });
    },
    dispose() { talk.forEach((b) => b.remove()); },
  };
}
