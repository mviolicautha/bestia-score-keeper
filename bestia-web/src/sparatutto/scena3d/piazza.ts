/**
 * Piazza della Repubblica a Cortona, al tramonto: il Palazzo Comunale con la scalinata, la torre dell'orologio sopra via
 * Roma, la loggetta rialzata. Muri e ripari stanno dove li mette arena.ts; qui si vestono, con lo stesso tratto del resto.
 */
import * as THREE from "three";
import { climbed, floor, FOOT, ground, LOGGIA, RAMP, RING, slope, SOLIDS, STAIR, type Solid } from "../arena";
import { REACH, STEP } from "../quote";
import { Batch, dice, painted, type Own } from "./batch";
import { ATLAS, atlas, CELLS, HOUSES, type Cell, type Wall } from "./case";

const { PI, sin, cos, min } = Math;
type C = CanvasRenderingContext2D;
const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const lathe = (pts: readonly (readonly [number, number])[], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

/** Macchie e grana, perché niente sia di un colore solo. */
export function grain(c: C, w: number, h: number, seed: number, n: number, dark = 0.07, light = 0.05) {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.55 ? `rgba(40,20,10,${r() * dark})` : `rgba(255,240,215,${r() * light})`;
    const s = 2 + r() * r() * 46;
    c.beginPath();
    c.ellipse(r() * w, r() * h, s, s * (0.4 + r() * 0.6), r() * 3, 0, 7);
    c.fill();
  }
}
/** Pietre a corsi irregolari. */
export function stones(c: C, w: number, h: number, seed: number, base: readonly [number, number, number], row: number) {
  const r = dice(seed);
  c.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] - 15}%)`;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h - 1; y += row)
    for (let x = -r() * row; x < w; ) {
      const long = row * (1.1 + r() * 1.6);
      c.fillStyle = `hsl(${base[0] + r() * 8 - 4} ${base[1] + r() * 8 - 4}% ${base[2] + r() * 11 - 5}%)`;
      c.beginPath();
      c.roundRect(x + 1.5, y + 1.5, long - 3, row - 3, 4);
      c.fill();
      x += long;
    }
  grain(c, w, h, seed + 1, 260);
}

/** La facciata del Comune verso la piazza, dal sagrato in su: portale, finestre a croce guelfa e stemmi. */
function townHall(c: C, glow: boolean) {
  const W = 1024, H = 1216, lit = "#ffcf7a", trim = "#b9ab92";
  if (glow) { c.fillStyle = "#000"; c.fillRect(0, 0, W, H); } else stones(c, W, H, 71, [34, 21, 55], 30);
  // Una fascia di pietra divide i piani.
  if (!glow) for (const y of [150, 660]) { c.fillStyle = trim; c.fillRect(0, y, W, 16); c.fillStyle = "rgba(50,35,20,.35)"; c.fillRect(0, y + 16, W, 5); }
  for (const [i, x] of [150, 392, 632, 874].entries()) {
    const on = i !== 1, w = 120, h = 270, y = 300;
    if (!glow) {
      c.fillStyle = trim; c.fillRect(x - w / 2 - 18, y - 20, w + 36, h + 34);
      c.fillStyle = "rgba(50,35,20,.3)"; c.fillRect(x - w / 2 - 26, y + h + 14, w + 52, 14);
    }
    if (!glow || on) { c.fillStyle = on ? lit : "#2b3544"; c.fillRect(x - w / 2, y, w, h); }
    c.fillStyle = glow ? "#000" : trim;
    c.fillRect(x - 9, y, 18, h); c.fillRect(x - w / 2, y + 84, w, 18);
  }
  // Sotto, finestre piccole ai lati del portale.
  for (const x of [150, 874]) {
    if (!glow) { c.fillStyle = trim; c.fillRect(x - 62, 846, 124, 190); }
    c.fillStyle = glow ? "#8a6531" : lit; c.fillRect(x - 46, 862, 92, 158);
    c.fillStyle = glow ? "#000" : "#2a2420"; for (let k = -1; k < 2; k++) c.fillRect(x + k * 24 - 2, 862, 4, 158); for (let k = 1; k < 4; k++) c.fillRect(x - 46, 862 + k * 40, 92, 4);
  }
  if (glow) return;
  const arch = (k: number) => { c.beginPath(); c.moveTo(512 - 118 - k, H); c.lineTo(512 - 118 - k, 890); c.arc(512, 890, 118 + k, PI, 0); c.lineTo(512 + 118 + k, H); c.fill(); };
  c.fillStyle = trim; arch(44);
  c.strokeStyle = "rgba(60,42,25,.45)"; c.lineWidth = 4;
  for (let i = 0; i <= 12; i++) { const a = PI + (i / 12) * PI; c.beginPath(); c.moveTo(512 + cos(a) * 118, 890 + sin(a) * 118); c.lineTo(512 + cos(a) * 162, 890 + sin(a) * 162); c.stroke(); }
  c.fillStyle = "#54301a"; arch(0);
  c.fillStyle = "#3b2010"; c.fillRect(508, 770, 8, H);
  for (const x of [410, 528]) for (const y of [900, 1010, 1120]) { c.strokeStyle = "#3b2010"; c.lineWidth = 6; c.strokeRect(x, y, 86, 84); c.fillStyle = "#d9a53c"; c.beginPath(); c.arc(x + 43, y + 42, 7, 0, 7); c.fill(); }
  // Stemmi murati.
  for (const [x, y, ink] of [[330, 740, "#a8352c"], [694, 740, "#2f5f8d"], [512, 200, "#a8352c"], [272, 210, "#3f6b3b"], [752, 210, "#2f5f8d"]] as const)
    for (const [k, color] of [[1, "#cfc1a6"], [0.78, ink]] as const) { c.fillStyle = color; c.beginPath(); c.moveTo(x - 40 * k, y - 34 * k); c.lineTo(x + 40 * k, y - 34 * k); c.lineTo(x + 40 * k, y + 14 * k); c.quadraticCurveTo(x + 36 * k, y + 50 * k, x, y + 64 * k); c.quadraticCurveTo(x - 36 * k, y + 50 * k, x - 40 * k, y + 14 * k); c.fill(); }
}
/** Il quadrante dell'orologio. */
function dial(c: C) {
  c.translate(256, 256);
  for (const [r, color] of [[250, "#8f8168"], [226, "#f4ead2"], [150, "#efe0bd"]] as const) { c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }
  c.fillStyle = "#2a2420";
  c.font = "bold 46px Georgia, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach((n, i) => { c.save(); c.rotate((i * PI) / 6); c.fillText(n, 0, -188); c.restore(); });
  // Le sette e dieci: l'ora dell'aperitivo.
  for (const [a, long, w] of [[((7 + 1 / 6) * PI) / 6, 110, 15], [PI / 3, 165, 10]]) { c.save(); c.rotate(a); c.beginPath(); c.moveTo(-w, 26); c.lineTo(0, -long); c.lineTo(w, 26); c.fill(); c.restore(); }
  c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
}

export function createSquare(own: Own) {
  const group = new THREE.Group(), b = new Batch(), flat = new Batch();
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }));
  const r = dice(77);

  // --- Terra: lastre di pietra serena, messe di traverso ---
  const paving = painted(1024, 1024, (c) => {
    const d = dice(5);
    c.fillStyle = "#5f554c";
    c.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 12; j++) {
      const y = (j * 1024) / 12, n = 5 + (j % 2), long = 1024 / n, off = d() * long;
      for (let i = -1; i <= n; i++) {
        c.fillStyle = `hsl(${30 + d() * 12} ${8 + d() * 8}% ${48 + d() * 13}%)`;
        c.beginPath();
        c.roundRect(i * long + off + 2.5, y + 2.5, long - 5, 1024 / 12 - 5, 7);
        c.fill();
      }
    }
    grain(c, 1024, 1024, 9, 420, 0.1, 0.06);
  }, own, [15, 15]);
  paving.rotation = 0.62;
  // Fin dove ci sono le quote il suolo le segue, poi prosegue in piano.
  const rim = 76, lines = [-rim, ...Array.from({ length: (REACH * 2) / STEP + 1 }, (_, i) => i * STEP - REACH), rim], land = keep(new THREE.PlaneGeometry(1, 1, lines.length - 1, lines.length - 1)), spot = land.attributes.position, span = land.attributes.uv;
  for (let j = 0, k = 0; j < lines.length; j++) for (let i = 0; i < lines.length; i++, k++) { const x = lines[i], z = lines[j]; spot.setXYZ(k, x, ground(x, z), z); span.setXY(k, x / 130 + 0.5, 0.5 - z / 130); }
  land.computeVertexNormals();
  const slabs = std({ map: paving, roughness: 0.95 }), soil = new THREE.Mesh(land, slabs);
  soil.receiveShadow = true;
  group.add(soil);

  // --- Materiali dei muri ---
  const { day, night } = atlas(own, { grain, stones }), face = std({ map: day, emissive: "#ffffff", emissiveMap: night, emissiveIntensity: 0.9 });
  const tiles = std({ map: painted(256, 256, (c) => {
    const d = dice(14);
    c.fillStyle = "#7e3c26"; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `hsl(${13 + d() * 9} 50% ${36 + d() * 14}%)`; c.beginPath(); c.roundRect(x * 32 + 2, y * 32 - 4, 28, 34, [0, 0, 14, 14]); c.fill(); }
  }, own, [0.5, 0.5]), side: THREE.DoubleSide });
  /** Pietra con le misure in metri: un disegno ogni quattro. */
  const rock = std({ map: painted(512, 512, (c) => stones(c, 512, 512, 21, [34, 20, 57], 42.67), own, [0.25, 0.25]), side: THREE.DoubleSide });
  const stone = std({ map: painted(256, 256, (c) => { c.fillStyle = "#a89b85"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 31, 160, 0.14, 0.14); }, own) });
  const iron = std({ color: "#23211f", metalness: 0.5, roughness: 0.5 }), dark = std({ color: "#3a2c22" });
  const glowing = keep(new THREE.MeshBasicMaterial({ color: "#ffdf9a" }));

  const planks = std({ map: painted(256, 256, (c) => {
    const d = dice(33);
    for (let i = 0; i < 5; i++) { c.fillStyle = `hsl(28 46% ${37 + d() * 10}%)`; c.fillRect(0, i * 51.2, 256, 50); c.fillStyle = "rgba(30,14,5,.55)"; c.fillRect(0, i * 51.2 + 49, 256, 3); for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(50,24,8,${d() * 0.3})`; c.fillRect(d() * 200, i * 51.2 + d() * 46, 30 + d() * 120, 1.5); } }
    c.strokeStyle = "#4b2b14"; c.lineWidth = 26; c.strokeRect(10, 10, 236, 236);
    c.fillStyle = "#2c2622"; for (const x of [12, 244]) for (const y of [12, 244]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
  }, own) });
  const wood = std({ color: "#6b4023" }), straw = std({ roughness: 1, map: painted(256, 256, (c) => {
    const d = dice(41);
    c.fillStyle = "#c79c42"; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { c.strokeStyle = `hsl(${40 + d() * 10} ${50 + d() * 20}% ${36 + d() * 36}%)`; c.lineWidth = 1 + d() * 1.5; const x = d() * 256, y = d() * 256, a = (d() - 0.5) * 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * 26, y + sin(a) * 26); c.stroke(); }
  }, own) });
  const leaves = [std({ color: "#4d7a35" }), std({ color: "#6a9440" })], gold = std({ color: "#c99a3a", metalness: 0.8, roughness: 0.3 });
  const fruit = ["#d8402f", "#f0a830", "#7fb03a", "#8a3b6b", "#f2d15a"].map((color) => std({ color, roughness: 0.5 }));
  const stripes = ["#b8352c", "#2f6b4f", "#31568f", "#c98a2e"].map((color) => std({ side: THREE.DoubleSide, map: painted(256, 32, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#f6ecd4" : color; c.fillRect(i * 32, 0, 32, 32); } }, own) }));
  const canvas = std({ color: "#f1e6cd", side: THREE.DoubleSide }), clay = std({ color: "#b5613d" }), paint = std({ color: "#7fb5ae", roughness: 0.45 }), glass = std({ color: "#26323c", roughness: 0.2 }), rubber = std({ color: "#1d1b1a" });

  // --- Muri tirati su dalla pianta ---
  type P = readonly [number, number];
  const mesh = (pos: number[], uv: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  /** Un rettangolo di muro da `p` a `q` (si guarda da fuori con `p` a sinistra). */
  const quad = ([ax, az]: P, [bx, bz]: P, y0: number, y1: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) =>
    mesh([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
  /** Lo stesso, ma in basso finisce dove comincia il selciato, anche in pendenza. */
  const rooted = (p: P, q: P, y1: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) => {
    const a = min(y1, ground(...p) - 0.04), c = min(y1, ground(...q) - 0.04);
    return mesh([p[0], a, p[1], q[0], c, q[1], q[0], y1, q[1], p[0], a, p[1], q[0], y1, q[1], p[0], y1, p[1]], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
  };
  const cellOf = (w: Wall, c: Cell): readonly [number, number, number, number] => { const i = CELLS.indexOf(c), j = ATLAS.indexOf(w), e = 0.004; return [(i + e) / 8, 1 - (j + 1 - e) / 8, (i + 1 - e) / 8, 1 - (j + e) / 8]; };
  const mixed = (p: P, q: P, k: number): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const away = (p: P, q: P, d: number): P => { const long = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(-(q[1] - p[1]) / long) * d, ((q[0] - p[0]) / long) * d]; };
  const plus = (p: P, d: P): P => [p[0] + d[0], p[1] + d[1]];
  /** Spigolo di pietra: una trave da `p` a `q`, sporgente. */
  const beam = (m: THREE.Material, p: P, q: P, y: number, h: number, d: number, more = 0) => { const long = Math.hypot(q[0] - p[0], q[1] - p[1]) + more, c = mixed(p, q, 0.5); b.add(m, box(long, h, d), at(c[0], y, c[1], Math.atan2(-(q[1] - p[1]), q[0] - p[0]))); };
  const merlons = (p: P, q: P, y: number, size = 0.75) => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(long / (size * 2)));
    beam(stone, p, q, y + 0.1, 0.22, 0.75, 0.3);
    beam(rock, p, q, y + 0.45, 0.5, 0.4);
    for (let i = 0; i < n; i++) { const a = mixed(p, q, (i + 0.25) / n), z = mixed(p, q, (i + 0.75) / n); beam(rock, a, z, y + 1.15, 0.95, 0.4); beam(stone, a, z, y + 1.67, 0.1, 0.5, 0.08); }
  };
  /** Un muro di pietra con archi aperti: `n` archi larghi `w`, alti `high` in tutto. */
  const arched = (p: P, q: P, y0: number, y1: number, n: number, w: number, high: number, deep = 0.5) => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]), low = y0 - 1.5, s = new THREE.Shape([new THREE.Vector2(0, low), new THREE.Vector2(long, low), new THREE.Vector2(long, y1), new THREE.Vector2(0, y1)]), turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (let i = 0; i < n; i++) {
      const c = (long * (i + 0.5)) / n, R = w / 2, hole = new THREE.Path();
      hole.moveTo(c - R, low + 0.001);
      hole.lineTo(c - R, y0 + high - R);
      hole.absarc(c, y0 + high - R, R, PI, 0, true);
      hole.lineTo(c + R, low + 0.001);
      hole.lineTo(c - R, low + 0.001);
      s.holes.push(hole);
      // La ghiera dell'arco.
      const ringed = new THREE.Shape();
      ringed.absarc(0, 0, R + 0.28, 0, PI, false);
      ringed.absarc(0, 0, R, PI, 0, true);
      b.add(stone, new THREE.ExtrudeGeometry(ringed, { depth: 0.1, bevelEnabled: false, curveSegments: 14 }), at(p[0], 0, p[1], turn).multiply(at(c, y0 + high - R, -0.02)));
    }
    b.add(rock, new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 14 }), at(p[0], 0, p[1], turn).multiply(at(0, 0, -deep)));
  };

  const A: P = [-17.1, -8.3], B: P = [-11.7, -18.1];
  /** Da che quota si contano i piani. */
  const rootOf = (h: (typeof HOUSES)[number]) => h.at.reduce((n, p) => n + ground(...p), 0) / h.at.length;
  let seed = 0;
  for (const h of HOUSES) {
    const root = rootOf(h), top = root + h.high;
    // Si gira sempre nello stesso verso: così da fuori ogni lato si legge da sinistra a destra.
    const area = h.at.reduce((n, [x, z], i) => { const [a, c] = h.at[(i + 1) % h.at.length]; return n + x * c - a * z; }, 0), pts = area < 0 ? [...h.at].reverse() : [...h.at];
    const mid: P = [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length], d = dice(++seed * 131);
    const floors = Math.max(2, Math.round((h.high - 0.4) / 3.5)), tall = h.high / floors;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(long / 3.3)), near = Math.min(Math.hypot(...p), Math.hypot(...q)) < 48;
      // La facciata del Comune verso la piazza si fa a parte.
      if (h === HOUSES[0] && [p, q].every(([x]) => x === A[0] || x === B[0])) return;
      if (!near || long < 2) flat.add(face, rooted(q, p, top, cellOf(h.wall, "cieca")));
      else for (let y = 0; y < floors; y++) for (let k = 0; k < n; k++) {
        const roll = d(), [a, c] = [mixed(q, p, k / n), mixed(q, p, (k + 1) / n)], m = mixed(a, c, 0.5), out = away(p, q, 0.5);
        // Dove sale la strada della Pescheria porte e finestre resterebbero mezze sotto terra: lì c'è solo muro.
        const buried = Math.max(...[1, -1].map((e) => floor(m[0] + out[0] * e, m[1] + out[1] * e))) > Math.max(root + y * tall, ground(...m)) + 0.5;
        const what: Cell = buried ? "cieca" : y === 0 ? (h.shops ? (roll < 0.4 ? "bottega" : roll < 0.75 ? "vetrina" : "portone") : roll < 0.3 ? "portone" : roll < 0.45 ? "nicchia" : "cieca") : roll < 0.4 ? "accesa" : roll < 0.72 ? "spenta" : roll < 0.9 ? "chiusa" : h.wall === "pietra" ? "cieca" : "spenta";
        flat.add(face, y ? quad(a, c, root + y * tall, root + (y + 1) * tall, cellOf(h.wall, what)) : rooted(a, c, root + tall, cellOf(h.wall, what)));
      }
      if (!near) return;
      const o = away(q, p, 0.05);
      if (h.shops) beam(stone, plus(p, o), plus(q, o), root + tall, 0.14, 0.2);
      if (h.merlons) merlons(p, q, top);
      else beam(stone, plus(p, o), plus(q, o), top - 0.1, 0.24, 0.4, 0.3);
    });
    if (h.merlons) { const lid = pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return [mid[0], top + 0.3, mid[1], p[0], top + 0.3, p[1], q[0], top + 0.3, q[1]]; }); b.add(tiles, mesh(lid, lid.flatMap((_, i) => (i % 3 === 0 ? [lid[i], lid[i + 2]] : [])))); continue; }
    // Il tetto: falde basse verso il colmo, con la gronda che sporge.
    const eave = pts.map((p): P => { const l = Math.hypot(p[0] - mid[0], p[1] - mid[1]); return [p[0] + ((p[0] - mid[0]) / l) * 0.7, p[1] + ((p[1] - mid[1]) / l) * 0.7]; });
    eave.forEach((p, i) => { const q = eave[(i + 1) % eave.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), up = Math.hypot((p[0] + q[0]) / 2 - mid[0], (p[1] + q[1]) / 2 - mid[1]); b.add(tiles, mesh([p[0], top, p[1], mid[0], top + Math.min(2.2, 1 + h.at.length * 0.15), mid[1], q[0], top, q[1]], [0, 0, long / 2, up, long, 0])); });
    for (let k = 0; k < 2; k++) { const c = mixed(mid, pts[(seed + k * 2) % pts.length], 0.35); b.add(rock, box(0.7, 1.5, 0.7), at(c[0], top + 1.7, c[1], seed)); b.add(tiles, box(0.95, 0.1, 0.95), at(c[0], top + 2.5, c[1], seed)); }
  }

  // --- Il Comune: facciata, merli e scalinata ---
  const hall = std({ map: painted(1024, 1216, (c) => townHall(c, false), own), emissive: "#ffffff", emissiveMap: painted(512, 608, (c) => { c.scale(0.5, 0.5); townHall(c, true); }, own), emissiveIntensity: 0.9 });
  const crown = rootOf(HOUSES[0]) + 17.5;
  flat.add(hall, quad(A, B, FOOT + STAIR.high - 0.1, crown, [0, 0, 1, 1]));
  merlons(A, B, crown, 0.85);
  const step = STAIR.high / STAIR.steps, tread = STAIR.run / STAIR.steps, inStair = (a: number, y: number, z: number) => at(STAIR.x, FOOT, STAIR.z, STAIR.turn).multiply(at(a, y, z));
  for (let i = 0; i < STAIR.steps; i++) {
    // Chi sale cammina su un piano inclinato: i gradini gli stanno mezzo sopra e mezzo sotto.
    const y = (i + 0.5) * step, deep = STAIR.run - i * tread + STAIR.landing;
    b.add(stone, box(STAIR.half * 2, step, deep), inStair(0, y - step / 2, -i * tread - deep / 2));
    b.add(stone, box(STAIR.half * 2, 0.035, 0.05), inStair(0, y - 0.017, -i * tread + 0.02));
  }
  b.add(stone, box(STAIR.half * 2, step / 2, STAIR.landing), inStair(0, STAIR.high - step / 4, -STAIR.run - STAIR.landing / 2));

  // --- La torre dell'orologio, a cavallo di via Roma ---
  const T: P[] = [[-20.1, -2.6], [-17.1, -8.3], [-23, -11.7], [-26, -5.6]], heart: P = [-21.55, -7.05], shrink = (k: number) => T.map((p) => mixed(heart, p, k));
  const STREET = ground(...mixed(T[0], T[1], 0.5)), SHAFT = STREET + 25.5;
  arched(T[0], T[1], STREET, STREET + 9, 1, 3.5, 4.9, 0.9);
  arched(T[2], T[3], STREET, STREET + 9, 1, 3.5, 4.9, 0.9);
  for (const [p, q] of [[T[1], T[2]], [T[3], T[0]]]) b.add(rock, quad(p, q, STREET - 1.5, STREET + 9, [0, 0, Math.hypot(q[0] - p[0], q[1] - p[1]), 10.5]));
  T.forEach((p, i) => { const q = T[(i + 1) % 4], long = Math.hypot(q[0] - p[0], q[1] - p[1]); b.add(rock, quad(p, q, STREET + 9, SHAFT, [0, 9, long, 25.5])); for (const y of [9, 15, 21.2]) beam(stone, p, q, STREET + y, 0.3, 0.4, 0.4); });
  // Dentro l'arco: due muri e la volta.
  const deepIn = Math.hypot(T[3][0] - T[0][0], T[3][1] - T[0][1]), front = mixed(T[0], T[1], 0.5), look = Math.atan2(-(T[1][1] - T[0][1]), T[1][0] - T[0][0]), inArch = (x: number, y: number, z: number, ry = 0) => at(front[0], STREET, front[1], look).multiply(at(x, y, z, ry));
  for (const k of [-1, 1]) b.add(rock, new THREE.PlaneGeometry(deepIn, 4.8), inArch(k * 1.75, 0.8, -deepIn / 2, PI / 2));
  b.add(rock, new THREE.CylinderGeometry(1.75, 1.75, deepIn, 20, 1, true, -PI / 2, PI).rotateX(-PI / 2), inArch(0, 3.15, -deepIn / 2));
  // Quadrante, finestrelle e la cella della campana.
  const hours = painted(512, 512, dial, own), clock = keep(new THREE.MeshStandardMaterial({ map: hours, emissive: "#ffffff", emissiveMap: hours, emissiveIntensity: 0.3, roughness: 0.7 }));
  flat.add(clock, new THREE.CircleGeometry(1.55, 40), inArch(0, 18.2, 0.14));
  b.add(stone, new THREE.TorusGeometry(1.6, 0.15, 10, 44), inArch(0, 18.2, 0.1));
  for (const y of [11.6, 23]) { b.add(stone, box(1.1, 1.9, 0.2), inArch(0, y, 0.03)); b.add(dark, box(0.7, 1.5, 0.22), inArch(0, y, 0.05)); }
  T.forEach((p, i) => merlons(p, T[(i + 1) % 4], SHAFT, 0.7));
  const roof = T.flatMap((p, i) => { const q = T[(i + 1) % 4]; return [heart[0], SHAFT + 0.25, heart[1], p[0], SHAFT + 0.25, p[1], q[0], SHAFT + 0.25, q[1]]; });
  b.add(rock, mesh(roof, roof.flatMap((_, i) => (i % 3 === 0 ? [roof[i], roof[i + 2]] : []))));
  const cell = shrink(0.5);
  cell.forEach((p, i) => { const q = cell[(i + 1) % 4]; arched(p, q, SHAFT + 0.2, SHAFT + 4.9, 1, 1.6, 3.7, 0.4); beam(stone, p, q, SHAFT + 5, 0.25, 0.7, 0.5); merlons(p, q, SHAFT + 5, 0.5); });
  b.add(gold, lathe([[0, 0.95], [0.16, 0.93], [0.3, 0.7], [0.36, 0.3], [0.56, 0], [0.5, 0], [0.3, 0.3]], 24), at(heart[0], SHAFT + 2.1, heart[1]));
  b.add(wood, box(2.6, 0.16, 0.16), at(heart[0], SHAFT + 3.1, heart[1], look));

  // --- La loggetta: arcate con le botteghe, sopra la terrazza coperta ---
  const { shops: SHOPS, deck: DECK, ridge: RIDGE } = LOGGIA, loggia: P[] = [[20.1, -13.8], [19.4, -14.7], [17.7, -15.4], [15.5, -15.3], [12.1, -14.2], [13.4, -10], [15.9, -10.5], [18.2, -1.4], [20, 5.4]], spine = LOGGIA.side.slice(1);
  for (let i = 0; i < loggia.length - 1; i++) {
    const p = loggia[i], q = loggia[i + 1], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = long > 6 ? Math.round(long / 3.1) : long > 3 ? 1 : 0;
    if (n) arched(p, q, SHOPS, DECK, n, Math.min(2.5, long / n - 0.7), 3.9, 0.55);
    else b.add(rock, quad(p, q, SHOPS - 1.5, DECK, [0, 0, long, 6.4]));
    // In fondo alle arcate, le vetrine accese.
    if (n) { const d = away(p, q, -0.9), [a, z] = [plus(p, d), plus(q, d)]; for (let k = 0; k < n; k++) flat.add(face, rooted(mixed(a, z, k / n), mixed(a, z, (k + 1) / n), DECK, cellOf("serena", ["bottega", "vetrina", "bottega"][(i + k) % 3] as Cell))); }
    beam(stone, p, q, DECK, 0.28, 0.7, 0.4);
    // Ringhiera di pietra con i pilastrini.
    beam(stone, p, q, DECK + 0.95, 0.14, 0.34, 0.1);
    for (let k = 0, m = Math.max(1, Math.round(long / 0.5)); k < m; k++) { const c = mixed(p, q, (k + 0.5) / m); b.add(stone, lathe([[0.1, 0], [0.06, 0.12], [0.11, 0.36], [0.05, 0.6], [0.1, 0.78]], 8), at(c[0], DECK + 0.12, c[1])); }
  }
  const deck = new THREE.Shape([...loggia, spine[1], spine[0]].map(([x, z]) => new THREE.Vector2(x, -z)));
  b.add(stone, new THREE.ShapeGeometry(deck).rotateX(-PI / 2), at(0, DECK + 0.1, 0));
  // Colonne e tetto lungo la terrazza; dietro, il muro con le finestre del ristorante.
  const fronts: P[] = [[14.9, -12.9], [17.1, -10.2], [19.3, -1.4], [21, 4.9]], backs: P[] = [[19.6, -14], [21.3, -8.5], [22.6, -2.6], [25.2, 4]], EAVE = DECK + 3.1;
  for (let i = 0; i < 3; i++) {
    const [p, q, s, t] = [fronts[i], fronts[i + 1], backs[i + 1], backs[i]], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(long / 2.7));
    for (let k = 0; k < n + (i === 2 ? 1 : 0); k++) {
      const c = mixed(p, q, k / n);
      b.add(stone, lathe([[0.26, 0], [0.26, 0.14], [0.19, 0.24], [0.17, 2.55], [0.27, 2.72], [0.3, 2.9], [0, 2.9]], 16), at(c[0], DECK + 0.1, c[1]));
      if (k % 2) flat.add(glowing, new THREE.SphereGeometry(0.13, 10, 8), at(c[0] + 0.9, DECK + 2.5, c[1]));
    }
    beam(wood, p, q, EAVE, 0.26, 0.3, 0.3);
    const o = away(p, q, 0.6), [a, z] = [plus(p, o), plus(q, o)], w = Math.hypot(s[0] - q[0], s[1] - q[1]);
    b.add(tiles, mesh([a[0], EAVE + 0.1, a[1], z[0], EAVE + 0.1, z[1], s[0], RIDGE, s[1], a[0], EAVE + 0.1, a[1], s[0], RIDGE, s[1], t[0], RIDGE, t[1]], [0, 0, long, 0, long, w, 0, 0, long, w, 0, w]));
    const m = Math.max(1, Math.round(long / 3.2));
    for (let k = 0; k < m; k++) if (i < 2 || k < m - 1) flat.add(face, quad(mixed(t, s, k / m), mixed(t, s, (k + 1) / m), DECK, RIDGE, cellOf("crema", k % 2 ? "vetrina" : "accesa")));
    // Dietro, verso la Pescheria, altre finestre; in cima alla salita si entra in terrazza da un arco.
    const rear = Math.hypot(s[0] - t[0], s[1] - t[1]), e = Math.round(rear / 3.2);
    for (let k = 0; k < e; k++) {
      const [a, z] = [mixed(s, t, k / e), mixed(s, t, (k + 1) / e)];
      if (i === 2 && !k) arched(a, z, DECK + 0.1, RIDGE, 1, 1.7, 2.9, 0.3);
      else flat.add(face, quad(a, z, DECK, RIDGE, cellOf("crema", (["spenta", "accesa", "chiusa"] as const)[(i * 2 + k) % 3])));
    }
    beam(stone, t, s, RIDGE - 0.06, 0.2, 0.5, 0.2);
  }

  // --- Le strade oltre le transenne ---
  // Via Santucci passa sotto un arco.
  const lane = ground(24.8, -21.4);
  arched([24.6, -23.7], [25, -19.1], lane, lane + 8, 1, 3, 4.2, 0.8);
  // La Pescheria sale lastricata tra la loggetta e palazzo Passerini: una striscia per volta, da un muro all'altro.
  const reach = (line: readonly P[], s: number): P => { const i = Math.max(0, Math.min(line.length - 2, line.findLastIndex((p) => climbed(...p) <= s + 1e-6))), [a, z] = [climbed(...line[i]), climbed(...line[i + 1])]; return mixed(line[i], line[i + 1], (s - a) / (z - a)); };
  const marks = [...Array.from({ length: 27 }, (_, i) => i), RAMP.run, ...[...RAMP.left, ...RAMP.right].map((p) => climbed(...p))].filter((s) => s >= 0 && s <= 26).sort((a, z) => a - z);
  const lay: number[] = [];
  marks.slice(1).forEach((s, i) => { const [p, q, t, u] = [reach(RAMP.left, marks[i]), reach(RAMP.right, marks[i]), reach(RAMP.right, s), reach(RAMP.left, s)]; for (const c of [p, u, t, p, t, q]) lay.push(c[0], slope(...c), c[1]); });
  b.add(slabs, mesh(lay, lay.flatMap((_, i) => (i % 3 ? [] : [lay[i] / 130 + 0.5, 0.5 - lay[i + 2] / 130]))));
  /** Una sbarra che segue la salita, da `p` a `q`, alta `up` da terra. */
  const along = (m: THREE.Material, p: P, q: P, up: number, h: number, d: number) => {
    const [y0, y1] = [slope(...p), slope(...q)], long = Math.hypot(q[0] - p[0], q[1] - p[1]), c = mixed(p, q, 0.5);
    b.add(m, box(Math.hypot(long, y1 - y0), h, d), at(c[0], (y0 + y1) / 2 + up, c[1], Math.atan2(-(q[1] - p[1]), q[0] - p[0])).multiply(at(0, 0, 0, 0, 0, Math.atan2(y1 - y0, long))));
  };
  // Il fianco della loggetta: muro di pietra con lo zoccolo, il corrimano e due finestrelle con le sbarre.
  LOGGIA.side.slice(1).forEach((q, i) => {
    const p = LOGGIA.side[i], long = Math.hypot(q[0] - p[0], q[1] - p[1]), off = away(q, p, 0.1), n = Math.round(long / 2);
    b.add(rock, quad(q, p, SHOPS - 1.5, DECK + 0.12, [0, 0, long, 6.5]));
    beam(stone, p, q, DECK, 0.28, 0.5);
    for (let k = 0; k < n; k++) { const [a, z] = [plus(mixed(p, q, k / n), off), plus(mixed(p, q, (k + 1) / n), off)]; if (climbed(...z) < RAMP.run) { along(iron, a, z, 0.95, 0.05, 0.05); beam(iron, a, mixed(a, z, 0.02), slope(...a) + 0.95, 0.05, 0.2); along(stone, a, z, 0.08, 0.26, 0.2); } }
    if (!i) for (const k of [0.2, 0.46]) {
      const c = mixed(p, q, k), y = slope(...c) + 1.95, turn = Math.atan2(off[0], off[1]);
      b.add(stone, box(0.95, 0.85, 0.16), at(c[0], y, c[1], turn));
      b.add(dark, box(0.65, 0.55, 0.18), at(c[0], y, c[1], turn));
      for (const x of [-0.16, 0, 0.16]) b.add(iron, box(0.03, 0.55, 0.22), at(c[0], y, c[1], turn).multiply(at(x, 0, 0)));
    }
  });
  // Tra i due palazzi di fronte, un muro di cinta.
  const [yard, yardEnd] = [RAMP.right[1], RAMP.right[2]], coping = slope(...yardEnd) + 3.2;
  b.add(rock, quad(yard, yardEnd, ground(...yard) - 1, coping, [0, 0, 1.9, 6.5]));
  beam(stone, yard, yardEnd, coping + 0.06, 0.14, 0.5);
  RING.forEach(({ at: p, h }, i) => {
    if (h) return;
    const q = RING[(i + 1) % RING.length].at, long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(long / 2.1));
    const mid = mixed(p, q, 0.5), lean = Math.atan2(ground(...q) - ground(...p), long), turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (const y of [0.45, 0.9]) b.add(planks, box((long * 0.96) / cos(lean), 0.2, 0.06), at(mid[0], (ground(...p) + ground(...q)) / 2 + y, mid[1], turn).multiply(at(0, 0, 0, 0, 0, lean)));
    for (let k = 0; k <= n; k++) { const c = mixed(p, q, 0.02 + (0.96 * k) / n); b.add(wood, box(0.1, 1.12, 0.1), at(c[0], ground(...c) + 0.56, c[1])); b.add(wood, box(0.08, 0.08, 0.9), at(c[0], ground(...c) + 0.05, c[1], turn)); }
  });
  // Lampioni a muro.
  const lamp = (p: P, q: P, k: number) => {
    const c = mixed(p, q, k), o = away(p, q, 1), turn = Math.atan2(o[0], o[1]), y = floor(c[0] + o[0] * 0.3, c[1] + o[1] * 0.3);
    b.add(iron, box(0.05, 0.05, 0.7), at(c[0], y + 3.9, c[1], turn).multiply(at(0, 0, 0.35)));
    b.add(iron, lathe([[0, 0.24], [0.16, 0.1], [0.16, 0.08], [0, 0.08]], 6), at(c[0], y + 3.66, c[1], turn).multiply(at(0, 0, 0.66)));
    flat.add(glowing, lathe([[0, -0.16], [0.08, -0.14], [0.12, 0.08], [0, 0.08]], 6), at(c[0], y + 3.66, c[1], turn).multiply(at(0, 0, 0.66)));
  };
  for (const [i, k] of [[6, 0.5], [7, 0.45], [23, 0.5], [32, 0.2], [32, 0.75], [37, 0.2], [37, 0.7], [41, 0.9], [26, 0.4]] as const) lamp(RING[i].at, RING[(i + 1) % RING.length].at, k);
  lamp(RAMP.right[0], RAMP.right[1], 0.6);
  lamp(RAMP.right[2], RAMP.right[3], 0.6);

  // --- Ripari ---
  let stall = 0;
  const wear: Record<Solid["what"], (s: Solid, w: number, d: number, L: (x: number, y: number, z: number, ry?: number, rx?: number, rz?: number, sx?: number, sy?: number, sz?: number) => THREE.Matrix4) => void> = {
    spalletta(s, w, d, L) {
      b.add(rock, box(w, s.y1 - 0.1, d + 0.01), L(0, (s.y1 - 0.1) / 2, 0));
      b.add(stone, box(w + 0.12, 0.12, d + 0.02), L(0, s.y1 - 0.05, 0));
    },
    banco(s, w, d, L) {
      const cloth = stripes[stall % 4], along = w > d, long = along ? w : d;
      b.add(wood, box(w, 0.08, d), L(0, s.y1 - 0.04, 0));
      b.add(cloth, box(w - 0.06, s.y1 - 0.1, d - 0.06), L(0, (s.y1 - 0.1) / 2, 0));
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * long * 0.31, [x, z] = along ? [o, 0] : [0, o], paint = fruit[(stall * 2 + k) % fruit.length];
        b.add(planks, box(0.78, 0.16, 0.78), L(x, s.y1 + 0.08, z));
        for (let i = 0; i < 22; i++) b.add(paint, new THREE.SphereGeometry(0.075, 8, 6), L(x + (r() - 0.5) * 0.62, s.y1 + 0.17 + r() * 0.09, z + (r() - 0.5) * 0.62));
      }
    },
    tenda(s, w, d, L) {
      const along = w > d, cloth = stripes[stall++ % 4], long = along ? w : d, wide = along ? d : w, turned = L(0, 0, 0, along ? 0 : PI / 2);
      for (const k of [-1, 1]) {
        b.add(cloth, new THREE.PlaneGeometry(long, wide / 2 / cos(0.5)), turned.clone().multiply(at(0, 2.46, (k * wide) / 4, 0, -PI / 2 + k * 0.5)));
        b.add(cloth, new THREE.PlaneGeometry(long, 0.22), turned.clone().multiply(at(0, 2.12, (k * wide) / 2)));
      }
      for (const a of [-1, 1]) for (const k of [-1, 1]) b.add(wood, box(0.07, 2.25, 0.07), L(a * (w / 2 - 0.3), 1.12, k * (d / 2 - 0.4)));
    },
    cassa(s, w, d, L) { b.add(planks, box(w, s.y1 - s.y0, d), L(0, (s.y0 + s.y1) / 2, 0)); },
    botte(s, w, d, L) {
      b.add(wood, lathe([[0, 0], [0.34, 0], [0.42, 0.35], [0.42, 0.7], [0.34, 1.05], [0.3, 1.05], [0.3, 1], [0, 1]], 20), L(0, 0, 0));
      for (const y of [0.2, 0.52, 0.85]) b.add(iron, new THREE.TorusGeometry(y === 0.52 ? 0.425 : 0.395, 0.016, 6, 24), L(0, y, 0, 0, PI / 2));
    },
    carro(s, w, d, L) {
      b.add(planks, box(w, 0.14, d), L(0, 0.62, 0));
      for (const k of [-1, 1]) {
        b.add(planks, box(0.07, 0.42, d), L(k * (w / 2 - 0.04), 0.88, 0));
        b.add(wood, new THREE.TorusGeometry(0.5, 0.05, 8, 26), L(k * (w / 2 + 0.02), 0.52, 0, PI / 2));
        for (let i = 0; i < 4; i++) b.add(wood, box(0.05, 0.95, 0.05), L(k * (w / 2 + 0.02), 0.52, 0, 0, (i * PI) / 4));
        b.add(wood, box(0.06, 0.06, 1.5), L(k * 0.4, 0.45, d / 2 + 0.6, 0, 0.28));
      }
      for (let i = 0; i < 16; i++) b.add(straw, new THREE.IcosahedronGeometry(0.34, 1), L((r() - 0.5) * (w - 0.6), 0.9 + r() * 0.22, (r() - 0.5) * (d - 0.6), r() * 3, r(), 0, 1, 0.7, 1));
    },
    fieno(s, w, d, L) {
      b.add(straw, box(w, s.y1, d), L(0, s.y1 / 2, 0));
      for (const k of [-0.28, 0.28]) b.add(wood, w > d ? box(0.04, s.y1 + 0.02, d + 0.02) : box(w + 0.02, s.y1 + 0.02, 0.04), L(w > d ? k * w : 0, s.y1 / 2, w > d ? 0 : k * d));
    },
    // I tavolini dei caffè, con l'ombrellone chiaro e le sedie.
    tavolino(s, w, d, L) {
      b.add(wood, new THREE.CylinderGeometry(0.5, 0.5, 0.05, 22), L(0, s.y1 - 0.025, 0));
      b.add(iron, new THREE.CylinderGeometry(0.035, 0.035, 2.5, 8), L(0, 1.25, 0));
      b.add(iron, new THREE.CylinderGeometry(0.26, 0.3, 0.06, 18), L(0, 0.03, 0));
      b.add(canvas, new THREE.ConeGeometry(1.5, 0.55, 8, 1, true), L(0, 2.55, 0, s.x));
      b.add(canvas, new THREE.CylinderGeometry(1.5, 1.5, 0.18, 8, 1, true), L(0, 2.2, 0, s.x));
      b.add(fruit[1], new THREE.CylinderGeometry(0.035, 0.025, 0.16, 8), L(0.2, s.y1 + 0.08, 0.1));
      b.add(fruit[0], new THREE.CylinderGeometry(0.035, 0.025, 0.16, 8), L(-0.18, s.y1 + 0.08, -0.12));
      for (let i = 0; i < 2; i++) {
        const a = s.z + i * 2.6, c = L(sin(a) * 0.8, 0, cos(a) * 0.8, a);
        b.add(wood, box(0.42, 0.05, 0.42), c.clone().multiply(at(0, 0.45, 0)));
        b.add(wood, box(0.42, 0.42, 0.04), c.clone().multiply(at(0, 0.72, 0.2)));
        for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) b.add(iron, box(0.03, 0.45, 0.03), c.clone().multiply(at(x, 0.22, z)));
      }
    },
    fioriera(s, w, d, L) {
      b.add(clay, box(w, 0.5, d), L(0, 0.25, 0));
      b.add(clay, box(w + 0.1, 0.1, d + 0.1), L(0, 0.5, 0));
      for (let i = 0; i < 9; i++) { const k = (i / 8 - 0.5) * 0.84, [x, z] = w > d ? [k * w, (r() - 0.5) * 0.2] : [(r() - 0.5) * 0.2, k * d]; b.add(leaves[i % 2], new THREE.IcosahedronGeometry(0.27, 1), L(x, 0.72 + r() * 0.12, z, r() * 3)); b.add(fruit[i % 2 ? 0 : 3], new THREE.IcosahedronGeometry(0.07, 0), L(x + (r() - 0.5) * 0.3, 0.95 + r() * 0.08, z + (r() - 0.5) * 0.3)); }
    },
    // L'ape del fruttivendolo.
    ape(s, w, d, L) {
      const cab = new THREE.Shape([[-0.62, 0.35], [0.62, 0.35], [0.66, 0.95], [0.5, 1.55], [-0.5, 1.55], [-0.66, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)));
      b.add(paint, new THREE.ExtrudeGeometry(cab, { depth: 0.85, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), L(0, 0, 0.45));
      b.add(glass, box(0.92, 0.42, 0.03), L(0, 1.24, 1.36, 0, -0.06));
      for (const k of [-1, 1]) { b.add(glass, box(0.03, 0.38, 0.5), L(k * 0.63, 1.24, 0.9, 0, 0, k * 0.24)); b.add(rubber, new THREE.CylinderGeometry(0.25, 0.25, 0.14, 20), L(k * 0.6, 0.25, -0.85, 0, 0, PI / 2)); }
      b.add(rubber, new THREE.CylinderGeometry(0.25, 0.25, 0.14, 20), L(0, 0.25, 1.1, 0, 0, PI / 2));
      b.add(paint, box(0.34, 0.3, 0.5), L(0, 0.5, 1.2));
      flat.add(glowing, new THREE.SphereGeometry(0.09, 12, 8), L(0, 0.78, 1.4));
      b.add(paint, box(1.3, 0.1, 1.8), L(0, 0.52, -0.6));
      for (const k of [-1, 1]) b.add(paint, box(0.05, 0.34, 1.8), L(k * 0.64, 0.72, -0.6));
      b.add(paint, box(1.3, 0.34, 0.05), L(0, 0.72, -1.48));
      for (let i = 0; i < 4; i++) { const x = i % 2 ? 0.31 : -0.31, z = i < 2 ? -0.2 : -1; b.add(planks, box(0.56, 0.3, 0.7), L(x, 0.75, z)); for (let k = 0; k < 16; k++) b.add(fruit[i], new THREE.SphereGeometry(0.085, 8, 6), L(x + (r() - 0.5) * 0.42, 0.93 + r() * 0.12, z + (r() - 0.5) * 0.54)); }
    },
  };
  for (const s of SOLIDS) {
    const base = at(s.x, s.base, s.z, s.shape === "box" ? s.turn : 0);
    wear[s.what](s, s.shape === "box" ? s.hx * 2 : s.r * 2, s.shape === "box" ? s.hz * 2 : s.r * 2, (x, y, z, ry, rx, rz, sx, sy, sz) => base.clone().multiply(at(x, y, z, ry, rx, rz, sx, sy, sz)));
  }

  // --- Fili di lampadine e bandierine da una casa all'altra ---
  const flags = TEAMS_INK.map((color) => std({ color, side: THREE.DoubleSide }));
  for (const [x0, z0, x1, z1, flagged] of [[-19, -3.6, 14.6, 9.4, 1], [-12, 12.2, 5, -14.6, 0], [3, 18, 13.6, -10.3, 0], [-21, 0.4, -4, 15.1, 0], [-7, -20.9, 13.4, -12, 1]] as const) {
    const steps = 30, sag = (t: number) => 7.4 - 1.6 * (1 - (2 * t - 1) ** 2), pts = Array.from({ length: steps + 1 }, (_, i) => new THREE.Vector3(x0 + ((x1 - x0) * i) / steps, sag(i / steps), z0 + ((z1 - z0) * i) / steps));
    flat.add(iron, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, 0.012, 4));
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    pts.slice(1, -1).forEach((p, i) => {
      if (flagged) flat.add(flags[i % 2], new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.24, 0), new THREE.Vector2(0.24, 0), new THREE.Vector2(0, -0.48)])), at(p.x, p.y, p.z, turn));
      else flat.add(glowing, new THREE.SphereGeometry(0.06, 8, 6), at(p.x, p.y - 0.08, p.z));
    });
  }
  group.add(b.build(own), flat.build(own, { cast: false }));

  // --- Cielo, colline e luce ---
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(120, 32, 20)), keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: painted(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512), d = dice(2);
    for (const [k, color] of [[0, "#2b3f78"], [0.24, "#5b6bab"], [0.37, "#c98aa0"], [0.45, "#ffb27a"], [0.5, "#ffd9a0"], [1, "#ffd9a0"]] as const) g.addColorStop(k, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 46; i++) {
      const x = d() * 1024, y = 120 + d() * 100, w = 40 + d() * 120;
      const k = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      k.addColorStop(0, `rgba(255,${190 + d() * 40},${170 + d() * 40},.32)`);
      k.addColorStop(1, "rgba(255,200,180,0)");
      for (const o of [0, 1024, -1024]) { c.save(); c.translate(x + o, y); c.scale(w, 7 + d() * 9); c.fillStyle = k; c.fillRect(-1, -1, 2, 2); c.restore(); }
    }
  }, own) })));
  group.add(sky);
  const sun = new THREE.DirectionalLight("#ffc98f", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const cam = sun.shadow.camera;
  Object.assign(cam, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  group.add(sun, sun.target);
  const from = new THREE.Vector3(7, 27, 21);

  return {
    group, sun,
    /** Le ombre si disegnano attorno a chi gioca. */
    update(me: THREE.Vector3) {
      // A passi, se no il bordo delle ombre trema.
      const x = Math.round(me.x), z = Math.round(me.z);
      sun.target.position.set(x, 0, z);
      sun.position.copy(sun.target.position).add(from);
    },
  };
}
const TEAMS_INK = ["#3f86dd", "#d9463f"] as const;
