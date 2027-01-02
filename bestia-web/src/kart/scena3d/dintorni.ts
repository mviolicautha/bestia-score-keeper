/**
 * Quello che si vede in fondo alle strade: il resto del paese con le case dove sono, i campi della Valdichiana come si vedono
 * dall'alto, e all'orizzonte il profilo vero dei monti, dal Cetona all'Amiata, sfumati dalla foschia. Da Cortona si vede il Trasimeno.
 */
import * as THREE from "three";
import { at, Batch, dice, grain, painted, type Own } from "@/sparatutto/scena3d/batch";

const { PI, sin, cos, min, max, abs, floor, round } = Math;
type Row = readonly number[];
/** Quello che scrive kart-pipeline/dintorni.py per ogni paese. */
export interface Outskirts {
  readonly AROUND: { readonly side: number; readonly step: number; readonly rows: readonly Row[] };
  readonly FIELDS: readonly string[];
  readonly FAR_HOUSES: readonly Row[];
  readonly FAR_ROADS: readonly Row[];
  readonly MOUNTAINS: readonly Row[];
  readonly LAKE?: readonly Row[];
}
/** Quota dei dintorni, in metri. */
function outskirts({ side, step, rows }: Outskirts["AROUND"], x: number, z: number) {
  const n = rows.length - 1.001, u = max(0, min(n, (x + side) / step)), v = max(0, min(n, (z + side) / step)), i = floor(u), j = floor(v), a = u - i, c = v - j;
  return ((rows[j][i] * (1 - a) + rows[j][i + 1] * a) * (1 - c) + (rows[j + 1][i] * (1 - a) + rows[j + 1][i + 1] * a) * c) / 10;
}
/** Dentro a questo rettangolo il terreno lo disegna già la pista: qui sotto si affonda. */
interface Hole { readonly x: number; readonly z: number; readonly w: number; readonly h: number }
/** I monti veri si alzano appena: un po' più alti del vero, se no su un telefono non si vedono. */
const TALLER = 1.7;

export function createOutskirts(own: Own, { AROUND, FIELDS, FAR_HOUSES, FAR_ROADS, MOUNTAINS, LAKE = [] }: Outskirts, hole: Hole, edge: (x: number, z: number) => number) {
  const group = new THREE.Group(), { side, step, rows } = AROUND, keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const under = (x: number, z: number) => { let y = Infinity; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) y = min(y, edge(x + (i * step) / 2, z + (j * step) / 2)); return y; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 1, ...o }));

  // --- Terreno: campi, prati, arato, e le strade sopra ---
  const size = 2048, k = size / (2 * side), cell = (2 * side) / FIELDS.length, HUE: Record<string, readonly [number, number, number]> = { w: [92, 30, 29], d: [98, 38, 36], g: [82, 38, 45], y: [45, 52, 66], b: [31, 30, 49], u: [36, 17, 66] };
  const map = painted(size, size, (c) => {
    const d = dice(23);
    c.scale(k, k); c.translate(side, side);
    c.fillStyle = "hsl(80 34% 46%)"; c.fillRect(-side, -side, 2 * side, 2 * side);
    // Un punto per lettera, poi si allarga sfumando: i bordi dei campi non restano a scalini.
    const small = document.createElement("canvas"), pen = ((small.width = small.height = FIELDS.length), small.getContext("2d"));
    if (pen) { FIELDS.forEach((row, j) => [...row].forEach((what, i) => { const [h, s, l] = HUE[what]; pen.fillStyle = `hsl(${h + d() * 6 - 3} ${s}% ${l + d() * 4 - 2}%)`; pen.fillRect(i, j, 1, 1); })); c.imageSmoothingQuality = "high"; c.drawImage(small, -side, -side, 2 * side, 2 * side); }
    c.lineJoin = c.lineCap = "round";
    for (const [extra, color] of [[3, "#c4b9a6"], [0, "#77757a"]] as const) for (const r of FAR_ROADS) { c.strokeStyle = color; c.lineWidth = r[0] + extra; c.beginPath(); for (let i = 1; i < r.length; i += 2) c.lineTo(r[i], r[i + 1]); c.stroke(); }
    c.setTransform(1, 0, 0, 1, 0, 0); grain(c, size, size, 31, 2200, 0.06, 0.05);
  }, own);
  const n = rows.length, g = keep(new THREE.PlaneGeometry(1, 1, n - 1, n - 1)), p = g.attributes.position, uv = g.attributes.uv;
  for (let j = 0, i3 = 0; j < n; j++) for (let i = 0; i < n; i++, i3++) {
    const x = -side + i * step, z = -side + j * step, dx = min(x - hole.x, hole.x + hole.w - x), dz = min(z - hole.z, hole.z + hole.h - z), deep = min(dx, dz);
    // Sul bordo combacia con il terreno della pista; dentro sta sotto, anche alle gobbe e alle conche che una maglia così larga salta.
    p.setXYZ(i3, x, deep >= step ? under(x, z) - 8 : deep > 0 ? edge(x, z) - 4 : deep === 0 ? edge(x, z) - 0.25 : rows[j][i] / 10 - 0.2, z); uv.setXY(i3, i / (n - 1), 1 - j / (n - 1));
  }
  g.computeVertexNormals();
  group.add(new THREE.Mesh(g, std({ map })));

  // --- Le case, una per una, a zone ---
  const wall = painted(256, 256, (c) => { const d = dice(4); c.fillStyle = "#f4ecdc"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 6, 50, 0.05, 0.05); for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const lit = d() < 0.3; c.fillStyle = "#6f5b46"; c.fillRect(x * 128 + 26, y * 128 + 34, 76, 62); c.fillStyle = "#4c6b4c"; c.fillRect(x * 128 + 22, y * 128 + 32, 22, 66); c.fillRect(x * 128 + 84, y * 128 + 32, 22, 66); c.fillStyle = lit ? "#ffd88c" : "#3b4856"; c.fillRect(x * 128 + 46, y * 128 + 36, 36, 58); } }, own, [1, 1]);
  const coats = ["#e0b468", "#ead08a", "#efe2c4", "#d99a80", "#d8c7a6"].map((color) => std({ map: wall, color })), shed = std({ color: "#cfcabd" }), roof = std({ color: "#c0603c" });
  const zones = new Map<string, Batch>(), d = dice(9);
  for (const [x, z, long, deep, high, turn] of FAR_HOUSES) {
    const key = `${floor(x / side)},${floor(z / side)}`, b = zones.get(key) ?? zones.set(key, new Batch()).get(key)!, y = outskirts(AROUND, x, z) - 1.5, tall = high + 1.5, m = at(x, y, z, turn), big = long * deep > 700;
    const body = new THREE.BoxGeometry(long, tall, deep), q = body.attributes.uv;
    // I quattro muri hanno una finestra ogni tre metri e mezzo; i capannoni sono lisci.
    for (let i = 0; i < 16; i++) q.setXY(i, (q.getX(i) * round((i < 8 ? deep : long) / 3.5)) / 2, (q.getY(i) * max(1, round(high / 3.1))) / 2);
    b.add(big ? shed : coats[floor(d() * coats.length)], body, m.clone().multiply(at(0, tall / 2)));
    if (big) b.add(shed, new THREE.BoxGeometry(long + 0.6, 0.5, deep + 0.6), m.clone().multiply(at(0, tall + 0.2)));
    else b.add(roof, new THREE.ConeGeometry(0.74, 1, 4, 1, true).rotateY(PI / 4), m.clone().multiply(at(0, tall + min(long, deep) * 0.11, 0, 0, 0, 0, long + 0.9, min(long, deep) * 0.22, deep + 0.9)));
  }
  group.add(...[...zones.values()].map((b) => b.build(own, { cast: false })));

  // --- Alberi dove la foto ne mostra: chiome semplici, tanto sono lontane ---
  const crown = keep(new THREE.IcosahedronGeometry(1, 0)), leaves = std({ color: "#ffffff", flatShading: true }), groves = new Map<string, { m: THREE.Matrix4; c: THREE.Color }[]>();
  FIELDS.forEach((row, j) => [...row].forEach((what, i) => {
    const x = -side + (i + 0.15 + d() * 0.7) * cell, z = -side + (j + 0.15 + d() * 0.7) * cell, off = d(), roomy = x < hole.x - 6 || x > hole.x + hole.w + 6 || z < hole.z - 6 || z > hole.z + hole.h + 6;
    if (what !== "w" || off > 0.36 || !roomy) return;
    const key = `${floor(x / side)},${floor(z / side)}`, s = 2.6 + d() * 2.2, slim = d() < 0.16, list = groves.get(key) ?? groves.set(key, []).get(key)!;
    list.push({ m: at(x, outskirts(AROUND, x, z) + (slim ? 5 : s * 0.75), z, d() * 6, 0, 0, slim ? 1.3 : s, slim ? 6 : s * 0.95, slim ? 1.3 : s), c: new THREE.Color().setHSL((slim ? 112 : 78 + d() * 24) / 360, 0.34, slim ? 0.2 : 0.25 + d() * 0.09) });
  }));
  for (const list of groves.values()) { const m = new THREE.InstancedMesh(crown, leaves, list.length); list.forEach((o, i) => { m.setMatrixAt(i, o.m); m.setColorAt(i, o.c); }); m.computeBoundingSphere(); keep(m); group.add(m); }

  // --- I monti: quattro quinte attorno a chi guarda, dalla più lontana ---
  const ring = new THREE.Group(), haze = new THREE.Color("#f3d2a2"), TONE = ["#a9ad74", "#a3a684", "#a5a294", "#aa9fa6"];
  for (let layer = MOUNTAINS.length - 1; layer >= 0; layer--) {
    const row = MOUNTAINS[layer], pos: number[] = [], col: number[] = [], index: number[] = [], R = 6800, top = new THREE.Color(TONE[layer]), foot = top.clone().lerp(haze, 0.55);
    for (let i = 0; i <= row.length; i++) {
      const a = (i / row.length) * PI * 2, x = sin(a) * R, z = -cos(a) * R, h = (row[i % row.length] / 10000) * (row[i % row.length] > 0 ? TALLER : 1) * R;
      pos.push(x, h, z, x, min(h, 0) - R * 0.012, z, x, -R * 0.16, z); for (const t of [top, foot, foot]) col.push(t.r, t.g, t.b);
      if (i < row.length) for (const o of [0, 1]) { const q = i * 3 + o; index.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); }
    }
    const shape = keep(new THREE.BufferGeometry()); shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); shape.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); shape.setIndex(index);
    const hill = new THREE.Mesh(shape, keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide })));
    hill.renderOrder = -0.5 - layer * 0.1; hill.frustumCulled = false; ring.add(hill);
  }
  // --- Il lago: uno specchio chiaro sotto l'orizzonte, davanti ai suoi monti ---
  if (LAKE.length) {
    const R = 6790, n = MOUNTAINS[0].length, pos: number[] = [], up = (v: number) => (v / 10000) * R, on = (i: number, v: number) => { const a = (i / n) * PI * 2; return [sin(a) * R, up(v), -cos(a) * R]; };
    LAKE.slice(1).forEach(([j, lo1, hi1], k) => { const [i, lo0, hi0] = LAKE[k], [A, B, D, E] = [on(i, lo0), on(j, lo1), on(j, hi1), on(i, hi0)]; pos.push(...A, ...B, ...D, ...A, ...D, ...E); });
    const shape = keep(new THREE.BufferGeometry()); shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const water = new THREE.Mesh(shape, keep(new THREE.MeshBasicMaterial({ color: "#c3d7e2", fog: false, depthWrite: false, side: THREE.DoubleSide })));
    water.renderOrder = -0.45; water.frustumCulled = false; ring.add(water);
  }
  return {
    group, ring, /** Muri con le finestre ripetute: una ogni mezzo giro di disegno. */ coats,
    /** Quanto si affondano le colline lontane dove il terreno vicino c'è già. */
    sunk: (x: number, z: number) => { const e = side - max(abs(x), abs(z)); return e > 0 ? min(60, 3 + e * 0.12) : 0; },
  };
}
