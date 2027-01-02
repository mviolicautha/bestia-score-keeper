/** Le macchine parcheggiate in piazza: la fiancata si disegna di profilo, si tira per la larghezza e poi si stringe verso il tetto, il muso e la coda. */
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CARS } from "../mappe/chinon";
import { at, type Batch, box, painted, upward, type Own } from "./batch";

const { PI, abs, min, max } = Math;
type Std = (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
export type Mat = "vernice" | "vetro" | "gomma" | "cerchio" | "nero" | "faro" | "stop" | "targa" | "cromo";
type Part = readonly [Mat, THREE.BufferGeometry];
type P = readonly [number, number];

/** La carrozzeria tra `back` e `front`, larga `wide`: di quanto si stringe a una certa altezza e vicino ai paraurti. */
interface Body { long: number; wide: number; hood: number; roof: number; wheel: number; axles: P; lower: readonly P[]; upper: readonly P[]; /** Quali lati del profilo di sopra sono parabrezza e lunotto. */ panes: readonly number[]; windows: readonly (readonly P[])[]; posts: readonly number[]; doors: readonly number[] }

const warp = (g: THREE.BufferGeometry, b: Body, out = 0) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = max(0, (y - b.hood) / (b.roof - b.hood)), low = max(0, (0.5 - y) / 0.5), end = abs(z) / (b.long / 2);
    p.setX(i, x * (1 - 0.17 * t ** 1.25 - 0.05 * low - 0.13 * end ** 7) + Math.sign(x) * out);
    // Visto dall'alto, muso e coda sono un po' tondi.
    p.setZ(i, z - Math.sign(z) * 0.16 * (x / (b.wide / 2)) ** 2 * end ** 5);
  }
  return g;
};
const slab = (pts: readonly P[] | THREE.Shape, wide: number, bevel: number) => {
  const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  // Il profilo è nel piano z-y: si tira lungo x.
  return new THREE.ExtrudeGeometry(s, { depth: wide - 2 * bevel, steps: 4, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -(wide - 2 * bevel) / 2).rotateY(-PI / 2);
};
/** Il giro di sotto, con i passaruota. */
const hull = (b: Body) => {
  const s = new THREE.Shape(), [rear, front] = b.axles, R = b.wheel + 0.05, y = 0.24;
  b.lower.forEach(([z, h], i) => (i ? s.lineTo(z, h) : s.moveTo(z, h)));
  for (const c of [front, rear]) { const dz = Math.sqrt(R * R - (b.wheel - y) ** 2), a = Math.asin((b.wheel - y) / R); s.lineTo(c + dz, y); s.absarc(c, b.wheel, R, -a, PI + a, false); }
  s.closePath();
  return s;
};
function make(b: Body): Part[] {
  const out: Part[] = [], add = (m: Mat, g: THREE.BufferGeometry, bend = false, o = 0) => out.push([m, toCreasedNormals(bend ? warp(g, b, o) : g, 0.55)]), W = b.wide;
  add("vernice", slab(hull(b), W, 0.05), true);
  add("vernice", slab(b.upper, W - 0.08, 0.05), true);
  for (const k of [-1, 1]) {
    for (const w of b.windows) add("vetro", slab(w, 0.012, 0).translate(k * (W / 2 - 0.046), 0, 0), true, 0.002);
    for (const z of b.posts) add("nero", box(0.014, b.roof - b.hood - 0.16, 0.06).translate(k * (W / 2 - 0.043), (b.roof + b.hood) / 2 - 0.02, z), true, 0.004);
    for (const z of b.doors) add("nero", box(0.01, b.hood - 0.42, 0.012).translate(k * (W / 2 - 0.004), (b.hood + 0.4) / 2, z), true, 0.002);
    for (const z of b.doors.slice(0, 2)) add("cromo", box(0.03, 0.03, 0.16).translate(k * (W / 2), b.hood - 0.13, z + 0.14), true);
    add("nero", box(0.03, 0.12, b.axles[1] - b.axles[0] - 2 * b.wheel - 0.14).translate(k * (W / 2 - 0.02), 0.28, (b.axles[0] + b.axles[1]) / 2), true);
    // Specchietti, fari e luci di coda.
    add("vernice", new THREE.SphereGeometry(1, 10, 8).scale(0.1, 0.075, 0.06).translate(k * (W / 2 + 0.06), b.hood + 0.08, b.windows[0][1][0] - 0.02));
    add("nero", new THREE.SphereGeometry(1, 16, 10).scale(0.25, 0.085, 0.11).rotateZ(-k * 0.16).rotateY(k * 0.36).translate(k * (W / 2 - 0.27), min(b.hood - 0.25, 0.73), b.long / 2 - 0.2));
    add("faro", new THREE.SphereGeometry(1, 16, 10).scale(0.225, 0.07, 0.113).rotateZ(-k * 0.16).rotateY(k * 0.36).translate(k * (W / 2 - 0.27), min(b.hood - 0.25, 0.73), b.long / 2 - 0.19));
    add("stop", box(0.13, 0.3, 0.1).translate(k * (W / 2 - 0.13), b.hood - 0.13, -b.long / 2 + 0.085), true);
    for (const z of b.axles) {
      add("gomma", new THREE.CylinderGeometry(b.wheel, b.wheel, 0.21, 24).rotateZ(PI / 2).translate(k * (W / 2 - 0.14), b.wheel, z));
      add("nero", new THREE.CylinderGeometry(b.wheel + 0.05, b.wheel + 0.05, 0.3, 20).rotateZ(PI / 2).translate(k * (W / 2 - 0.25), b.wheel + 0.01, z));
      add("cerchio", new THREE.CircleGeometry(b.wheel * 0.7, 24).rotateY((k * PI) / 2).translate(k * (W / 2 - 0.032), b.wheel, z));
    }
  }
  // Parabrezza e lunotto: appoggiati sul loro lato del profilo, appena fuori.
  for (const i of b.panes) {
    const [p, q] = [b.upper[i], b.upper[(i + 1) % b.upper.length]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n: P = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], s = n[1] < 0 ? -1 : 1, e = 0.08, g = new THREE.PlaneGeometry(W - 0.26, l - 2 * e, 6, 3), v = g.attributes.position;
    for (let j = 0; j < v.count; j++) { const t = 0.5 + v.getY(j) / l; v.setXYZ(j, v.getX(j), p[1] + (q[1] - p[1]) * t + n[1] * s * 0.012, p[0] + (q[0] - p[0]) * t + n[0] * s * 0.012); }
    out.push(["vetro", upward(warp(g.toNonIndexed(), b))]);
  }
  add("nero", box(W - 0.3, 0.16, b.long - 0.5).translate(0, 0.28, 0));
  add("nero", box(W - 0.5, 0.13, 0.05).translate(0, 0.42, b.long / 2 - 0.012), true); add("nero", box(W - 0.9, 0.07, 0.04).translate(0, 0.62, b.long / 2 - 0.01), true);
  add("nero", box(W - 0.3, 0.14, 0.05).translate(0, 0.36, -b.long / 2 + 0.03), true);
  add("targa", box(0.5, 0.11, 0.02).translate(0, 0.44, b.long / 2 + 0.02)); add("targa", box(0.5, 0.11, 0.02).translate(0, 0.6, -b.long / 2 - 0.022));
  add("cromo", new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14).rotateX(PI / 2).translate(0, 0.66, b.long / 2 + 0.015));
  return out;
}
const shape = (m: (typeof CARS)[number], i: number): Body => {
  const { long, wide, hood, roof, back, front } = m, h = long / 2, r = i === 3 ? 0.35 : 0.31, tail = i === 1 ? 0.62 : i === 2 ? 0.4 : 0.34, w0 = front + 0.32, w1 = front - 0.52;
  const upper: P[] = [[back - 0.06, hood - 0.1], [w0 + 0.1, hood - 0.12], [w0, hood - 0.01], [w1, roof - 0.07], [w1 - 0.32, roof - 0.015], [(w1 + back) / 2 - 0.1, roof], [back + tail + 0.1, roof - 0.05], [back + tail - 0.04, roof - 0.1], [back - 0.02, hood + 0.02]];
  const sill = hood + 0.03, top = roof - 0.13, mid = (w1 + back) / 2 + 0.16;
  return {
    long, wide, hood, roof, wheel: r, axles: [-h + 0.74, h - 0.8], upper, panes: [2, 7],
    lower: [[h - 0.1, 0.24], [h - 0.02, 0.4], [h, 0.58], [h - 0.07, hood - 0.27], [h - 0.28, hood - 0.16], [w0 + 0.05, hood - 0.02], [front - 0.3, hood], [back + 0.1, hood + 0.01], [-h + 0.05, hood - 0.02], [-h, hood - 0.3], [-h + 0.02, 0.5], [-h + 0.1, 0.24]].reverse() as unknown as P[],
    windows: [[[mid + 0.05, sill], [w0 - 0.24, sill], [w1 - 0.06, top], [mid + 0.05, top + 0.03]], [[back + 0.34, sill], [mid - 0.03, sill], [mid - 0.03, top + 0.03], [back + tail + 0.1, top]]],
    posts: [mid + 0.01], doors: [mid + 0.01, back + 0.62, front + 0.18],
  };
};
const VAN: Body = {
  long: 5.4, wide: 2.05, hood: 1.18, roof: 2.45, wheel: 0.35, axles: [-1.75, 1.85], panes: [2], posts: [], doors: [1.55, 0.55, -0.9],
  lower: [[2.6, 0.24], [2.68, 0.45], [2.7, 0.7], [2.62, 0.98], [2.2, 1.16], [1.9, 1.2], [-2.64, 1.2], [-2.68, 0.5], [-2.62, 0.24]].reverse() as unknown as P[],
  upper: [[-2.66, 1.1], [2.16, 1.08], [2.1, 1.2], [1.38, 2.2], [1.1, 2.38], [0.5, 2.44], [-2.4, 2.45], [-2.6, 2.36]],
  windows: [[[0.66, 1.3], [1.78, 1.3], [1.24, 2.06], [0.66, 2.1]]],
};

/** I colori che si vedono nei parcheggi qui: quasi tutti grigi, bianchi e neri, e qualche rossa. */
export const PAINTS = ["#e9e9e6", "#aab0b4", "#2b2e33", "#8c1d1b", "#6d747a", "#f1f0ec", "#22395c", "#c9ccce", "#4b4f54", "#b9a98a", "#15171a", "#7d1f24"] as const;

/** La stessa macchina fatta con poco, per vederla da lontano: un pezzo solo, con i colori dentro. La vernice è bianca, il suo colore lo mette chi la usa. */
function sketch(b: Body): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [], W = b.wide, tint = (g: THREE.BufferGeometry, color: string) => { const f = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = f.attributes.position.count; f.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); f.deleteAttribute("uv"); f.computeVertexNormals(); list.push(f); };
  const flat = (pts: readonly P[], wide: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: wide, steps: 1, bevelEnabled: false }).translate(0, 0, -wide / 2).rotateY(-PI / 2);
  tint(warp(flat(b.lower, W), b), "#ffffff"); tint(warp(flat(b.upper, W - 0.08), b), "#ffffff");
  for (const k of [-1, 1]) {
    for (const w of b.windows) tint(warp(flat(w, 0.012).translate(k * (W / 2 - 0.046), 0, 0), b, 0.012), "#1b2329");
    for (const z of b.axles) tint(new THREE.CylinderGeometry(b.wheel, b.wheel, 0.22, 10).rotateZ(PI / 2).translate(k * (W / 2 - 0.1), b.wheel, z), "#1a1a1b");
    for (const z of b.axles) tint(new THREE.CircleGeometry(b.wheel * 0.6, 8).rotateY((k * PI) / 2).translate(k * (W / 2 + 0.014), b.wheel, z), "#8f9396");
    tint(box(0.3, 0.14, 0.04).translate(k * (W / 2 - 0.3), b.hood - 0.24, b.long / 2 - 0.03), "#dfe7ec"); tint(box(0.14, 0.26, 0.04).translate(k * (W / 2 - 0.16), b.hood - 0.13, -b.long / 2 + 0.01), "#8a120f");
  }
  for (const i of b.panes) { const [p, q] = [b.upper[i], b.upper[(i + 1) % b.upper.length]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n: P = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], s = n[1] < 0 ? -1 : 1, x = W / 2 - 0.16, at = (t: number): P => [p[0] + (q[0] - p[0]) * t + n[0] * s * 0.02, p[1] + (q[1] - p[1]) * t + n[1] * s * 0.02], [a, c] = [at(0.08), at(0.92)]; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-x, a[1], a[0], x, a[1], a[0], x, c[1], c[0], -x, a[1], a[0], x, c[1], c[0], -x, c[1], c[0]], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(Array(12).fill(0) as number[], 2)); g.computeVertexNormals(); tint(upward(warp(g, b)), "#222b32"); }
  const all = mergeGeometries(list)!;
  list.forEach((g) => g.dispose());
  return all;
}

export function createCars(own: Own, std: Std) {
  const paints = PAINTS.map((color, i) => std({ color, roughness: 0.24, metalness: i === 0 || i === 5 ? 0.05 : 0.35, envMapIntensity: 1.5 }));
  const mats: Record<Exclude<Mat, "vernice">, THREE.Material> = {
    vetro: std({ color: "#1b2329", roughness: 0.06, metalness: 0.5, envMapIntensity: 1.9, side: THREE.DoubleSide }), gomma: std({ color: "#1c1c1d" }), nero: std({ color: "#17181a", roughness: 0.7 }), faro: std({ color: "#dfe7ec", roughness: 0.08, metalness: 0.6, envMapIntensity: 1.8 }),
    stop: std({ color: "#a3120f", roughness: 0.2, emissive: "#3a0403" }), cromo: std({ color: "#b9bec2", metalness: 0.9, roughness: 0.25 }), targa: std({ map: painted(128, 32, (c) => { c.fillStyle = "#f2f2ee"; c.fillRect(0, 0, 128, 32); c.fillStyle = "#1e4aa0"; c.fillRect(0, 0, 11, 32); c.fillRect(117, 0, 11, 32); c.fillStyle = "#1c1c20"; c.font = "bold 25px Arial, sans-serif"; c.textAlign = "center"; c.fillText("BE 567 AR", 64, 25, 98); }, own) }),
    cerchio: std({ metalness: 0.6, roughness: 0.35, map: painted(128, 128, (c) => { c.fillStyle = "#26282a"; c.fillRect(0, 0, 128, 128); c.translate(64, 64); c.fillStyle = "#c4c8cb"; for (let i = 0; i < 5; i++) { c.rotate((2 * PI) / 5); c.beginPath(); c.moveTo(-11, 0); c.lineTo(-7, -56); c.lineTo(7, -56); c.lineTo(11, 0); c.fill(); } c.strokeStyle = "#d4d8da"; c.lineWidth = 7; c.beginPath(); c.arc(0, 0, 59, 0, 7); c.stroke(); c.fillStyle = "#9ea3a7"; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fill(); }, own) }),
  };
  const models = CARS.map((m, i) => make(shape(m, i))), van = make(VAN), stripe = ["#2f6b4f", "#b8352c", "#31568f"].map((color) => std({ color, roughness: 0.4 }));
  own.push({ dispose: () => [...models.flat(), ...van].forEach(([, g]) => g.dispose()) });
  const hue = (look: number) => (look * 5 + (look >> 2)) % paints.length;
  const put = (b: Batch, parts: readonly Part[], paint: THREE.Material, place: THREE.Matrix4) => { for (const [m, g] of parts) b.add(m === "vernice" ? paint : mats[m], g.clone(), place); };
  return {
    mats, hue,
    /** Per chi ne mette tante: i pezzi di ogni modello (il furgone è l'ultimo), e com'è da lontano. */
    models: [...models, van], sketches: () => [...CARS.map((m, i) => sketch(shape(m, i))), sketch(VAN)],
    /** Vernice e vetri riflettono più del resto. */
    shiny: [...paints, mats.vetro, mats.faro, mats.cromo] as THREE.MeshStandardMaterial[],
    car: (b: Batch, look: number, place: THREE.Matrix4) => put(b, models[look % models.length], paints[hue(look)], place),
    van(b: Batch, look: number, place: THREE.Matrix4) {
      put(b, van, paints[look === 2 ? 1 : 0], place);
      for (const k of [-1, 1]) b.add(stripe[look % 3], box(0.012, 0.16, 3.4), place.clone().multiply(at(k * 1.024, 1.02, -0.85)));
    },
    /** La motrice del camion: qui il muso guarda verso -z, il cassone sta dietro. */
    cab(b: Batch, h: number, place: THREE.Matrix4) {
      const s = new THREE.Shape(([[-1.12, 0.5], [-1.15, 1.2], [-1.06, 1.5], [-0.86, 2.5], [-0.6, h], [0.95, h], [1, 0.5]] as const).map(([z, y]) => new THREE.Vector2(z, y))), body = new THREE.ExtrudeGeometry(s, { depth: 2.28, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelOffset: -0.05, bevelSegments: 2 }).translate(0, 0, -1.14).rotateY(-PI / 2);
      b.add(paints[0], toCreasedNormals(body, 0.5), place);
      const L = (x: number, y: number, z: number, rx = 0) => place.clone().multiply(at(x, y, z, 0, rx));
      b.add(mats.vetro, box(2.04, 0.86, 0.03), L(0, 1.98, -0.995, 0.197));
      for (const k of [-1, 1]) { b.add(mats.vetro, box(0.03, 0.72, 0.9), L(k * 1.19, 1.95, -0.3)); b.add(mats.nero, box(0.16, 0.5, 0.1), L(k * 1.34, 2, -0.95)); b.add(mats.faro, box(0.36, 0.2, 0.06), L(k * 0.85, 0.82, -1.15)); b.add(mats.nero, box(0.012, 1.5, 0.02), L(k * 1.192, 1.5, 0.3)); wheel(b, place, k * 1.02, -0.1); }
      b.add(mats.nero, box(2.1, 0.34, 0.08), L(0, 1.22, -1.14)); b.add(mats.nero, box(2.3, 0.3, 0.2), L(0, 0.5, -1.08)); b.add(mats.targa, box(0.5, 0.11, 0.02), L(0, 0.52, -1.2));
    },
    /** Il pianale lungo, con sopra il telo nero legato. */
    bed(b: Batch, h: number, long: number, place: THREE.Matrix4) {
      const L = (x: number, y: number, z: number, rz = 0) => place.clone().multiply(at(x, y, z, 0, 0, rz));
      b.add(mats.nero, box(0.9, 0.3, long - 0.2), L(0, 0.75, 0)); b.add(paints[4], box(2.5, 0.16, long), L(0, 0.98, 0));
      for (let i = 0; i < 5; i++) b.add(mats.nero, toCreasedNormals(new THREE.SphereGeometry(1, 12, 8), 0.8), L((i % 2) * 0.1, h - 0.16, -long * 0.38 + i * long * 0.19).multiply(at(0, 0, 0, i, 0, 0, 1.14, 0.17 + (i % 3) * 0.02, 1.3)));
      for (const k of [-1, 1]) { b.add(paints[4], box(0.05, 0.22, long), L(k * 1.23, 1.14, 0)); for (const z of [-long * 0.12, long * 0.24, long * 0.36]) wheel(b, place, k * 1.0, z); b.add(mats.stop, box(0.3, 0.12, 0.05), L(k * 1, 0.82, long / 2)); }
      b.add(paints[3], box(2.3, 0.12, 0.06), L(0, 0.66, long / 2));
    },
  };
  function wheel(b: Batch, place: THREE.Matrix4, x: number, z: number) {
    b.add(mats.gomma, new THREE.CylinderGeometry(0.48, 0.48, 0.32, 24), place.clone().multiply(at(x, 0.48, z, 0, 0, PI / 2)));
    b.add(mats.cerchio, new THREE.CircleGeometry(0.3, 20), place.clone().multiply(at(x + Math.sign(x) * 0.165, 0.48, z, (Math.sign(x) * PI) / 2)));
  }
}
