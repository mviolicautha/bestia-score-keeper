/**
 * Piazza Château-Chinon a Camucia in un pomeriggio chiaro: il piazzale d'asfalto con le macchine, i pini, la scuola nuova
 * con le lame color panna, e dietro Cortona sulla collina. Ripari e ringhiere stanno dove li mette mappe/chinon.ts; qui si vestono.
 */
import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { place, type Solid } from "../arena";
import { ground, RING, SCHOOL, SOLIDS, TILT, type What } from "../mappe/chinon";
import { at, Batch, box, dice, lathe, mesh, painted, type Own } from "./batch";
import { createCars } from "./chinon-auto";
import { createHouses, createSchool } from "./chinon-case";
import { createBackdrop } from "./chinon-sfondo";
import { createGround } from "./chinon-suolo";
import { createGreen, type Plants } from "./chinon-verde";
import { grain } from "./piazza";

const { PI, sin, cos, atan2, hypot, max, round } = Math;
type C = CanvasRenderingContext2D;
type P = readonly [number, number];
type Place = (x: number, y: number, z: number, ry?: number, rx?: number, rz?: number, sx?: number, sy?: number, sz?: number) => THREE.Matrix4;

/** I tabelloni di lamiera delle elezioni. Qui si candidano quelli del bar. */
function posters(c: C) {
  const d = dice(19), W = 256, H = 430;
  const faces = [["VOTA GINO", "Il caffè a un euro. Per sempre.", "#1f4e8c", "#f4c430"], ["ZIA PINA", "SINDACO", "#a3262a", "#ffffff"], null, ["BRISCOLA", "IN TUTTE LE SCUOLE", "#2c7a4b", "#f6f0dc"], ["BEPPE", "Meno buche, più bocce", "#e07b1f", "#1c1c20"], null] as const;
  for (let i = 0; i < 6; i++) {
    c.save(); c.translate(i * W, 0); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.fillStyle = "#9aa0a2"; c.fillRect(0, 0, W, H); grain(c, W, H, 20 + i, 90, 0.12, 0.16);
    // Strati di manifesti vecchi, strappati.
    for (let k = 0; k < 9; k++) { c.fillStyle = ["rgba(232,230,222,.75)", "rgba(206,208,206,.7)", "rgba(96,132,172,.5)", "rgba(190,90,80,.4)"][k % 4]; c.beginPath(); let x = d() * 180, y = d() * 330; c.moveTo(x, y); for (let q = 0; q < 7; q++) { x += (d() - 0.35) * 60; y += (d() - 0.4) * 60; c.lineTo(x, y); } c.fill(); }
    const f = faces[i];
    for (const [y, turn] of f ? [[26, -0.015], [222, 0.02]] as const : []) {
      c.save(); c.translate(128, y + 92); c.rotate(turn); c.fillStyle = "#f2f0e8"; c.fillRect(-106, -92, 212, 184); c.fillStyle = f![2]; c.fillRect(-100, -86, 200, 172);
      // Un mezzo busto, e il motto.
      c.fillStyle = "rgba(255,255,255,.2)"; c.beginPath(); c.arc(0, -8, 64, 0, 7); c.fill(); c.fillStyle = "#e0b48e"; c.beginPath(); c.ellipse(0, -30, 23, 29, 0, 0, 7); c.fill(); c.fillStyle = "#3a2c24"; c.beginPath(); c.ellipse(0, -48, 25, 15, 0, PI, 0); c.fill(); c.fillStyle = "#26303c"; c.beginPath(); c.ellipse(0, 30, 50, 34, 0, PI, 0); c.fill();
      c.fillStyle = f![3]; c.textAlign = "center"; c.font = "900 33px Arial, sans-serif"; c.fillText(f![0], 0, 58, 190); c.font = "bold 15px Arial, sans-serif"; c.fillText(f![1], 0, 78, 190); c.restore();
    }
    for (let k = 0; k < 4; k++) { c.fillStyle = `rgba(150,154,154,${0.5 + d() * 0.4})`; const x = d() * 220, y = d() * 400; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 30 + d() * 30, y + 6); c.lineTo(x + 12, y + 40 + d() * 30); c.fill(); }
    c.fillStyle = "#6f7577"; c.fillRect(0, 0, 7, H); c.fillRect(W - 7, 0, 7, H); c.fillRect(0, 0, W, 7); c.fillRect(0, H - 7, W, 7);
    c.restore();
  }
}
/** La targa della piazza, di quelle bianche con il bordo blu. */
function sign(c: C) {
  c.fillStyle = "#f3f4f1"; c.fillRect(0, 0, 512, 160); c.strokeStyle = "#1e3f8a"; c.lineWidth = 10; c.strokeRect(13, 13, 486, 134);
  c.fillStyle = "#1e3f8a"; c.textAlign = "center"; c.font = "bold 40px Arial, sans-serif"; c.fillText("PIAZZA", 256, 66); c.font = "bold 46px Arial, sans-serif"; c.fillText("CHÂTEAU-CHINON", 256, 120, 440);
}

/** Di cosa sono fatti gli arredi, e come si veste ogni riparo: serve alla piazza e al resto del paese. `flat`: quello che non fa ombra. */
export function createTools(own: Own, std: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial, cars: ReturnType<typeof createCars>, hedge: ReturnType<typeof createGreen>["hedge"], flat: Batch) {
  const r = dice(77), { nero } = cars.mats;
  const concrete = std({ map: painted(256, 256, (c) => { c.fillStyle = "#b9b4a8"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 31, 190, 0.12, 0.12); }, own) });
  const zinc = std({ color: "#a4aaad", metalness: 0.6, roughness: 0.45 }), fence = std({ color: "#2e5b40", roughness: 0.6 }), white = std({ color: "#e9e7e0", roughness: 0.6 }), red = std({ color: "#bf3027", roughness: 0.5 }), wood = std({ color: "#7c5233" }), iron = std({ color: "#3a3d3f", metalness: 0.5, roughness: 0.5 });
  const plaster = std({ map: painted(256, 256, (c) => { c.fillStyle = "#cbbd9e"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 33, 130, 0.035, 0.035); const g = c.createLinearGradient(0, 180, 0, 256); g.addColorStop(0, "rgba(70,62,48,0)"); g.addColorStop(1, "rgba(70,62,48,.4)"); c.fillStyle = g; c.fillRect(0, 180, 256, 76); }, own) });
  const light = std({ color: "#f2f0e6", emissive: "#fff3d0", emissiveIntensity: 0.15 });
  /** Un lampione di strada. */
  const street = (b: Batch, flat: Batch, place: THREE.Matrix4) => { const L = (a: number, h: number, c: number, rx = 0) => place.clone().multiply(at(a, h, c, 0, rx)); b.add(zinc, new THREE.CylinderGeometry(0.06, 0.1, 7.6, 10), L(0, 3.8, 0)); b.add(zinc, box(0.06, 0.06, 1.6), L(0, 7.6, 0.75, -0.12)); b.add(iron, box(0.26, 0.12, 0.62), L(0, 7.72, 1.6, -0.06)); flat.add(light, box(0.2, 0.02, 0.46), L(0, 7.65, 1.6, -0.06)); };
  const board = std({ map: painted(1536, 430, posters, own), roughness: 0.6 }), lids = ["#d9b02c", "#2f6cab", "#7a5230", "#4f8a43"].map((color) => std({ color, roughness: 0.5 })), bin = std({ color: "#5d6a5f", roughness: 0.6 });
  const cloths = ["#eceae2", "#b8352c", "#2f6b4f", "#31568f"].map((color) => std({ color, side: THREE.DoubleSide, roughness: 0.85 })), crate = std({ color: "#b98d57" }), fruit = ["#d8402f", "#f0a830", "#7fb03a", "#8a3b6b", "#f2d15a", "#e7dcc2"].map((color) => std({ color, roughness: 0.5 }));
  const warning = std({ map: painted(64, 64, (c) => { c.fillStyle = "#e8c321"; c.fillRect(0, 0, 64, 64); c.fillStyle = "#1c1c1c"; c.beginPath(); c.moveTo(32, 8); c.lineTo(58, 54); c.lineTo(6, 54); c.fill(); c.fillStyle = "#e8c321"; c.beginPath(); c.moveTo(36, 18); c.lineTo(24, 38); c.lineTo(33, 38); c.lineTo(28, 50); c.lineTo(42, 32); c.lineTo(33, 32); c.fill(); }, own) });
  let jersey = 0;
  const nothing = () => {}, lie = lying(ground);
  const wear: Record<What, (b: Batch, s: Solid<What>, w: number, d: number, L: Place) => void> = {
    // Alberi e abitacoli li disegna chi fa il verde e chi fa le macchine.
    pino: nothing, albero: nothing, cabina: nothing,
    auto(b, s) { if (s.shape === "box") cars.car(b, s.look ?? 0, lie(s.x, s.z, s.turn, 1.3)); },
    furgone(b, s) { if (s.shape === "box") cars.van(b, s.look ?? 0, lie(s.x, s.z, s.turn, 1.8)); },
    camion(b, s, w, d, L) { cars.cab(b, s.y1 - 0.05, L(0, 0, 0)); },
    cassone(b, s, w, d, L) { cars.bed(b, s.y1, d, L(0, 0, 0)); },
    palo(b, s, w, d, L) {
      b.add(concrete, box(0.9, 0.3, 0.9), L(0, 0.05, 0)); b.add(zinc, new THREE.CylinderGeometry(0.08, 0.16, s.y1, 14), L(0, s.y1 / 2, 0)); b.add(iron, box(0.2, 0.34, 0.12), L(0, 1.1, 0.14));
      b.add(zinc, box(1.9, 0.08, 0.08), L(0, s.y1 - 0.1, 0));
      for (const k of [-0.75, -0.25, 0.25, 0.75]) { const q = k > 0 ? 0 : PI; b.add(iron, box(0.4, 0.34, 0.12), L(k, s.y1 - 0.02, 0, q).multiply(at(0, 0, 0.16, 0, 0.7))); flat.add(light, box(0.34, 0.28, 0.01), L(k, s.y1 - 0.02, 0, q).multiply(at(0, 0, 0.16, 0, 0.7)).multiply(at(0, 0, 0.066))); }
    },
    elettrica(b, s, w, d, L) {
      b.add(plaster, box(w, s.y1 - 0.1, d), L(0, (s.y1 - 0.1) / 2, 0)); b.add(concrete, box(w + 0.5, 0.16, d + 0.5), L(0, s.y1 - 0.06, 0)); b.add(concrete, box(w + 0.1, 0.3, d + 0.1), L(0, 0.08, 0));
      b.add(zinc, box(1.3, 2.05, 0.06), L(-0.55, 1.12, d / 2 + 0.02)); b.add(nero, box(0.02, 2, 0.07), L(-0.55, 1.12, d / 2 + 0.022)); b.add(warning, box(0.3, 0.3, 0.02), L(-0.85, 1.55, d / 2 + 0.06));
      for (const [x, z, ry] of [[0.95, d / 2 + 0.02, 0], [0, -d / 2 - 0.02, 0], [w / 2 + 0.02, 0, PI / 2], [-w / 2 - 0.02, 0, PI / 2]] as const) { b.add(iron, box(0.8, 0.5, 0.04), L(x, 2.05, z, ry)); for (let k = 0; k < 5; k++) b.add(zinc, box(0.76, 0.035, 0.07), L(x, 1.87 + k * 0.09, z, ry)); }
    },
    quadro(b, s, w, d, L) {
      for (const k of [1, -1]) b.add(board, new THREE.PlaneGeometry(w, s.y1 - 0.35), L(0, (s.y1 + 0.35) / 2, k * 0.025, k > 0 ? 0 : PI));
      for (let i = 0; i <= 6; i++) { b.add(zinc, box(0.06, s.y1 + 0.05, 0.06), L((i / 6 - 0.5) * w, s.y1 / 2, 0)); for (const k of [-1, 1]) b.add(zinc, box(0.035, 1.5, 0.035), L((i / 6 - 0.5) * w, 0.66, k * 0.28, 0, -k * 0.42)); }
      b.add(zinc, box(w, 0.05, 0.06), L(0, s.y1, 0)); b.add(zinc, box(w, 0.05, 0.06), L(0, 0.35, 0));
    },
    cassonetto(b, s, w, d, L) {
      const k = (s.look ?? 0) % 4, body = new THREE.Shape(([[-0.42, 0.24], [0.42, 0.24], [0.54, 1.12], [-0.54, 1.12]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
      b.add(bin, toCreasedNormals(new THREE.ExtrudeGeometry(body, { depth: d - 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), 0.5), L(0, 0, -(d - 0.16) / 2));
      b.add(lids[k], new THREE.CylinderGeometry(0.58, 0.58, d, 18, 1, false, 0, PI).rotateZ(PI / 2).rotateY(PI / 2).scale(1, 0.5, 1), L(0, 1.15, 0)); b.add(lids[k], box(1.16, 0.07, d), L(0, 1.15, 0));
      for (const z of [-1, 1]) { b.add(nero, box(0.14, 0.1, 0.14), L(0, 1.02, z * (d / 2 + 0.02))); for (const x of [-0.36, 0.36]) b.add(nero, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 12).rotateX(PI / 2), L(x, 0.1, z * (d / 2 - 0.22))); }
      b.add(white, box(0.01, 0.26, 0.5), L(-0.52, 0.8, 0, 0, 0, 0.13));
    },
    panchina(b, s, w, d, L) {
      const long = max(w, d), T = L(0, 0, 0, w > d ? 0 : PI / 2), M = (x: number, y: number, z: number, rx = 0) => T.clone().multiply(at(x, y, z, 0, rx));
      for (const k of [0, 1, 2, 3]) b.add(wood, box(long, 0.035, 0.1), M(0, 0.45, -0.16 + k * 0.125)); for (const k of [0, 1, 2]) b.add(wood, box(long, 0.1, 0.035), M(0, 0.58 + k * 0.125, -0.24 - k * 0.028, -0.2));
      for (const x of [-0.72, 0.72]) { b.add(iron, box(0.05, 0.44, 0.05), M(x, 0.22, 0.2)); b.add(iron, box(0.05, 0.9, 0.05), M(x, 0.44, -0.25, -0.14)); b.add(iron, box(0.05, 0.05, 0.5), M(x, 0.42, -0.02)); }
    },
    siepe(b, s, w, d, L) { const wide = w > d; hedge(b, wide ? (x, y, z) => L(x, y, z) : (x, y, z) => L(z, y, x), max(w, d), s.y1, wide ? d : w, round(s.x * 7 + 500)); },
    banco(b, s, w, d, L) {
      const k = s.look ?? 0;
      b.add(crate, box(w, 0.05, d), L(0, s.y1 - 0.03, 0)); b.add(cloths[(k + 1) % 4], box(w - 0.04, s.y1 - 0.12, d - 0.04), L(0, (s.y1 + 0.06) / 2, 0));
      for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.6, paint = fruit[(k + i) % 6]; for (const z of [-0.27, 0.27]) { b.add(crate, box(0.52, 0.16, 0.48), L(x, s.y1 + 0.07, z, 0, 0.12)); for (let j = 0; j < 12; j++) b.add(paint, new THREE.SphereGeometry(0.062 + r() * 0.015, 7, 5), L(x + (r() - 0.5) * 0.4, s.y1 + 0.17 + r() * 0.05, z + (r() - 0.5) * 0.36)); } }
    },
    tenda(b, s, w, d, L) {
      // Il gazebo: quattro gambe, le mantovane, e il telo a punta.
      const cloth = cloths[(s.look ?? 0) % 4], y = s.y0, t = s.y1 + 0.5, [x, z] = [w / 2, d / 2], v: P[] = [[-x, z], [x, z], [x, -z], [-x, -z]];
      for (const [a, c] of v) b.add(white, box(0.05, y + 0.1, 0.05), L(a * 0.96, y / 2, c * 0.96));
      v.forEach((p, i) => { const q = v[(i + 1) % 4]; b.add(cloth, mesh([p[0], y + 0.15, p[1], q[0], y + 0.15, q[1], 0, t, 0], [0, 0, 1, 0, 0.5, 1]), L(0, 0, 0)); b.add(cloth, mesh([p[0], y - 0.1, p[1], q[0], y - 0.1, q[1], q[0], y + 0.15, q[1], p[0], y - 0.1, p[1], q[0], y + 0.15, q[1], p[0], y + 0.15, p[1]], [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), L(0, 0, 0)); });
      for (const c of [-z, z]) b.add(white, box(w * 0.96, 0.035, 0.035), L(0, y, c * 0.96));
    },
    jersey(b, s, w, d, L) {
      const long = max(w, d), T = L(0, 0, 0, w > d ? 0 : PI / 2), half: P[] = [[0.3, 0], [0.3, 0.1], [0.15, 0.36], [0.09, s.y1]], prof = new THREE.Shape([...half, ...[...half].reverse().map(([x, y]): P => [-x, y])].map(([x, y]) => new THREE.Vector2(x, y)));
      for (const k of [-1, 1]) b.add(jersey++ % 2 ? red : white, new THREE.ExtrudeGeometry(prof, { depth: long / 2 - 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }).translate(0, 0, -(long / 2 - 0.1) / 2).rotateY(PI / 2), T.clone().multiply(at((k * long) / 4, 0, 0)));
    },
  };
  return {
    concrete, zinc, fence, white, red, iron, wood, light, cloths, street,
    put(b: Batch, s: Solid<What>) {
      const base = at(s.x, s.base, s.z, s.shape === "box" ? s.turn : 0);
      wear[s.what](b, s, s.shape === "box" ? s.hx * 2 : s.r * 2, s.shape === "box" ? s.hz * 2 : s.r * 2, (x, y, z, ry, rx, rz, sx, sy, sz) => base.clone().multiply(at(x, y, z, ry, rx, rz, sx, sy, sz)));
    },
  };
}
/** Come si appoggia al suolo una cosa lunga due volte `half`. */
export const lying = (ground: (x: number, z: number) => number) => (x: number, z: number, turn: number, half: number) => { const [s, c] = [sin(turn), cos(turn)], dz = ground(x + s * half, z + c * half) - ground(x - s * half, z - c * half), dx = ground(x + c, z - s) - ground(x - c, z + s); return at(x, ground(x, z), z, turn, -atan2(dz, 2 * half), atan2(dx, 2)); };

/** La piazza dentro al paese: le case, le strade e le macchine attorno le mette il paese, e da questi lati (`open`) ci si entra. */
interface Town { std: Std; kit: { red: THREE.Material }; plants: Plants; cars: ReturnType<typeof createCars>; open: (side: number) => boolean }
type Std = (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
/** La piazza con tutto quello che ci sta dentro, senza cielo né sole. */
export function createYard(own: Own, town?: Town) {
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std: Std = town?.std ?? ((o) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }))), r = dice(77);
  // Quello che si tocca si divide a zone, così si disegna solo il pezzo di piazza che si guarda.
  const zones = new Map<string, Batch>(), zone = (x: number, z: number) => { const k = `${round(x / 46)},${round(z / 46)}`; if (!zones.has(k)) zones.set(k, new Batch()); return zones.get(k)!; };
  const still = new Batch(), trims = new Batch(), school = new Batch(), flat = new Batch();
  if (!town) group.add(createGround(own));
  const shared = town?.kit ?? createHouses(own, std, still, trims);
  createSchool(own, std, school, shared);
  const green = createGreen(own, std, zone, town?.plants, !town), cars = town?.cars ?? createCars(own, std), tools = createTools(own, std, cars, green.hedge, flat), { concrete, zinc, fence, white, red, iron } = tools, lie = lying(ground);
  group.add(green.group);

  const mixed = (p: P, q: P, k: number): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  /** Un'asta tonda o una tavola tra due punti in aria. */
  const bar = (m: THREE.Material, p: P, q: P, y0: number, y1: number, h: number, d: number) => { const long = hypot(q[0] - p[0], q[1] - p[1]), c = mixed(p, q, 0.5); zone(...c).add(m, box(hypot(long, y1 - y0), h, d), at(c[0], (y0 + y1) / 2, c[1], atan2(-(q[1] - p[1]), q[0] - p[0])).multiply(at(0, 0, 0, 0, 0, atan2(y1 - y0, long)))); };

  // --- Il giro: ringhiera verde bassa e cordolo; all'ingresso le transenne ---
  RING.forEach((side, i) => {
    if (town?.open(i)) return;
    const p: P = side.at, q: P = RING[(i + 1) % RING.length].at, long = hypot(q[0] - p[0], q[1] - p[1]), gate = "name" in side && side.name === "ingresso", n = max(1, round(long / (gate ? 2.2 : 2)));
    for (let k = 0; k < n; k++) {
      const a = mixed(p, q, k / n), b = mixed(p, q, (k + 1) / n), [ya, yb] = [ground(...a), ground(...b)];
      if (gate) {
        const [s, e] = [mixed(a, b, 0.05), mixed(a, b, 0.95)], turn = atan2(-(q[1] - p[1]), q[0] - p[0]);
        for (const y of [0.25, 1.08]) bar(zinc, s, e, ya + y, yb + y, 0.045, 0.045);
        bar(white, s, e, ya + 0.84, yb + 0.84, 0.22, 0.03);
        for (let j = 0; j < 3; j++) bar(red, mixed(s, e, 0.08 + j * 0.34), mixed(s, e, 0.24 + j * 0.34), ya + 0.84, yb + 0.84, 0.224, 0.036);
        for (let j = 0; j <= 9; j++) { const c = mixed(s, e, j / 9); zone(...c).add(zinc, box(0.018, 0.84, 0.018), at(c[0], ground(...c) + 0.66, c[1])); }
        for (const c of [s, e]) { zone(...c).add(zinc, box(0.045, 1.08, 0.045), at(c[0], ground(...c) + 0.54, c[1])); zone(...c).add(zinc, box(0.05, 0.03, 0.6), at(c[0], ground(...c) + 0.03, c[1], turn)); }
        continue;
      }
      zone(...a).add(fence, box(0.08, 1.16, 0.08), at(a[0], ya + 0.56, a[1], atan2(-(q[1] - p[1]), q[0] - p[0])));
      for (const y of [0.34, 0.68, 1.04]) bar(fence, a, b, ya + y, yb + y, 0.085, 0.035);
      // Il cordolo di cemento, appena fuori.
      const o: P = [((q[1] - p[1]) / long) * 0.3, (-(q[0] - p[0]) / long) * 0.3];
      bar(concrete, [a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]], ya + 0.03, yb + 0.03, 0.2, 0.18);
    }
  });

  // --- Lampioni delle strade, cartelli, macchine lungo via La Pira e via dei Mori ---
  if (!town) for (const [x, z, t] of [[-69, 12, 2.2], [-46.5, 38.9, 2.7], [-17, 52.5, 2.7], [13, 66.8, 2.75], [40, 74, 2.8], [72, 6, -1.85], [81, -28, -1.85], [60, 46, -1.85], [-69.5, -22, 1.85], [-63.5, -46, 1.85], [90, -58, -1.85]] as const) tools.street(zone(x, z), flat, at(x, ground(x, z), z, t));
  const plate = std({ map: painted(512, 160, sign, own), roughness: 0.4 });
  for (const [x, z, turn] of [[-60.5, 13.5, 2.2], [56.2, 25, -1.85], [3, 48.4, -0.38 + PI]] as const) { const y = ground(x, z), b = zone(x, z); for (const k of [-0.5, 0.5]) b.add(zinc, new THREE.CylinderGeometry(0.03, 0.03, 2.9, 8), at(x, y + 1.45, z, turn).multiply(at(k, 0, 0))); for (const k of [0, PI]) b.add(plate, new THREE.PlaneGeometry(1.25, 0.39), at(x, y + 2.62, z, turn + k).multiply(at(0, 0, 0.036))); b.add(white, box(1.27, 0.41, 0.03), at(x, y + 2.62, z, turn)); }
  if (!town) for (const [x, z, turn, look] of [[-66.5, -35, TILT, 5], [-71, -20, TILT, 2], [72.5, -12, TILT, 8], [75.5, -22, TILT, 3], [77.2, -28, TILT + PI, 14], [70.5, -4.5, TILT, 9], [-62, 52, 1.1, 1], [-66, 49, 1.1, 6], [-82, 41, 1.5, 11], [-90, 35, 1.5, 4], [-52, 53, 1, 13], [-104, 39, 1.6, 0], [22, 69.5, 1.25, 7], [-28.5, 69, -2.2, 10], [-25, 72, -2.2, 3]] as const) cars.car(zone(x, z), look, lie(x, z, turn, 1.3));

  for (const s of SOLIDS) if (!town || !["auto", "furgone"].includes(s.what)) tools.put(zone(s.x, s.z), s);
  // Le piante giovani nelle aiuole davanti alla scuola.
  for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) { const [x, z] = SCHOOL.blocks[0], [px, pz] = place({ x, z, turn: SCHOOL.turn }, 1.4 + i * 8.2 + k * 0.76, 5.8 + (r() - 0.5) * 0.7); green.bush(px, ground(px, pz), pz, 0.2 + r() * 0.18, i * 7 + k); }
  green.close();
  // Tombini sul piazzale.
  for (const [x, z] of [[-9, -12], [12, 18], [30, 2], [-30, 9], [46, 6], [-22, -28]] as const) zone(x, z).add(iron, lathe([[0, 0.012], [0.3, 0.012], [0.34, 0]], 20), at(x, ground(x, z) + 0.012, z));

  for (const b of zones.values()) group.add(b.build(own));
  group.add(still.build(own, { cast: false }), trims.build(own, { cast: false }), school.build(own), flat.build(own, { cast: false }));

  return { group, cars };
}

export function createCamucia(own: Own) {
  const { group, cars } = createYard(own);
  return { group, ...createDay(own, group, ground, cars.shiny) };
}
/** Il cielo, il sole e lo sfondo di un pomeriggio chiaro; `shiny` riflette di più. */
export function createDay(own: Own, group: THREE.Group, ground: (x: number, z: number) => number, shiny: readonly THREE.MeshStandardMaterial[]) {
  // --- Cielo e sole ---
  const from = new THREE.Vector3(-0.66, 0.6, 0.46).normalize(), backdrop = createBackdrop(own, from), sun = new THREE.DirectionalLight("#fff0d8", 3.1);
  group.add(backdrop);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 150 });
  group.add(sun, sun.target);
  return {
    sun,
    air: { fog: ["#cdd9df", 90, 620], far: 620, env: 0.62 } as const,
    /** I riflessi: il cielo vero sopra, l'asfalto sotto. */
    mirror(renderer: THREE.WebGLRenderer) {
      const room = new THREE.Scene(), soil = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-PI / 2).translate(0, -2, 0), new THREE.MeshBasicMaterial({ color: "#8d887c" })), home = backdrop.parent, pmrem = new THREE.PMREMGenerator(renderer);
      soil.renderOrder = 1;
      room.add(backdrop, soil);
      const t = pmrem.fromScene(room, 0.02, 0.1, 200);
      home?.add(backdrop);
      soil.geometry.dispose(); soil.material.dispose(); pmrem.dispose(); own.push(t);
      for (const m of shiny) m.envMap = t.texture;
      return t.texture;
    },
    /** Le ombre si disegnano davanti a chi guarda, e lo sfondo gli sta sempre intorno. */
    update(me: THREE.Vector3, camera: THREE.Camera) {
      const e = camera.matrixWorld.elements, l = hypot(e[8], e[10]) || 1, x = round((me.x - (e[8] / l) * 22) / 2) * 2, z = round((me.z - (e[10] / l) * 22) / 2) * 2;
      sun.target.position.set(x, ground(x, z), z);
      sun.position.copy(from).multiplyScalar(75).add(sun.target.position);
      backdrop.position.setFromMatrixPosition(camera.matrixWorld);
    },
  };
}
