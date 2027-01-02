/** Il suolo di piazza Château-Chinon: l'asfalto vecchio e chiaro del piazzale, le strade, i prati e le pinete, dipinti visti dall'alto con le misure vere. */
import * as THREE from "three";
import { place } from "../arena";
import { ground, PINES, RING, SCHOOL, SOLIDS, TILT, TREES } from "../mappe/chinon";
import { REACH, STEP } from "../mappe/chinon-quote";
import { dice, painted, type Own } from "./batch";
import { HOUSES } from "./chinon-dati";

const { PI, sin, cos } = Math;
type C = CanvasRenderingContext2D;
export type P = readonly [number, number];

/** Le strade attorno: mezzeria e larghezza. */
export const ROADS: readonly { wide: number; at: readonly P[] }[] = [
  { wide: 8.5, at: [[-200, -62], [-140, -28], [-100, -3], [-73, 14], [-66, 22], [-55, 30.5], [-40, 37], [-20, 46], [0, 56], [15, 62.5], [30, 67.5], [47, 72]] }, // via Gandhi
  { wide: 8, at: [[140, -215], [101, -92.9], [66, 20.1], [47.5, 76.8], [35.8, 102.3], [-26.5, 201.6]] }, // via dei Mori
  { wide: 7, at: [[-75.2, 10], [-65.5, -24], [-58.7, -45.8], [-48.9, -73.6], [-50, -83.9], [-62, -102], [-95, -165]] }, // via La Pira
  { wide: 6.5, at: [[-1.9, 57.7], [-107, 143], [-190, 210]] }, // via Capitini
];
/** Dove finisce l'asfalto del piazzale e comincia il verde, dentro al giro. */
const EDGE: readonly P[] = [[-62, -18], [-50, -16], [-34, -14], [-33, -3], [-36, 2], [-33, 12], [-29, 19], [-28, 27], [-22, 32], [-8, 37.5], [4, 39], [20, 44], [33, 48], [39, 50], [40, 34], [47, 29], [56, 28], [60, 18], [67.5, -13], [38.6, -21.8], [4, -32.5], [-7, -40.5], [-50.5, -50.5], [-54, -46]];
const LOT: readonly P[] = [[-42, 48.1], [-49.9, 43.5], [-58.6, 38.3], [-74.2, 30.8], [-96.2, 27.4], [-119.9, 29.7], [-139.3, 37], [-150.2, 43.9], [-137.6, 57.7], [-123.5, 50.4], [-99.5, 45.9], [-89.8, 46.2], [-73.9, 49.7], [-55.2, 58.5]];

export const trace = (c: C, pts: readonly P[], shut = true) => { c.beginPath(); pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); if (shut) c.closePath(); };
/** Una linea dolce che passa vicino ai punti. */
const flow = (c: C, pts: readonly P[]) => {
  c.beginPath(); c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  c.lineTo(...pts[pts.length - 1]);
};
/** Macchie morbide sparse in un rettangolo: `tint` riceve un numero a caso e dà il colore senza opacità. */
export function blots(c: C, seed: number, n: number, [x0, z0, x1, z1]: readonly [number, number, number, number], [small, big]: readonly [number, number], alpha: number, tint: (k: number) => string) {
  const d = dice(seed);
  for (let i = 0; i < n; i++) {
    const s = small + d() ** 2 * (big - small), g = c.createRadialGradient(0, 0, 0, 0, 0, 1), rgb = tint(d()), a = alpha * (0.3 + d() * 0.7);
    for (const [k, o] of [[0, 1], [0.5, 0.7], [1, 0]]) g.addColorStop(k, `rgba(${rgb},${a * o})`);
    c.save(); c.translate(x0 + d() * (x1 - x0), z0 + d() * (z1 - z0)); c.rotate(d() * PI); c.scale(s, s * (0.35 + d() * 0.65)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
  }
}
/** Una crepa: va a zonzo, e ogni tanto si divide. */
export function crack(c: C, d: () => number, x: number, z: number, way: number, n: number, wide: number) {
  c.lineWidth = wide; c.beginPath(); c.moveTo(x, z);
  const more: [number, number, number][] = [];
  for (let i = 0; i < n; i++) { way += (d() - 0.5) * 0.9; x += cos(way) * 0.8; z += sin(way) * 0.8; c.lineTo(x, z); if (d() < 0.12 && n > 8) more.push([x, z, way + (d() < 0.5 ? 1 : -1) * 1.1]); }
  c.stroke();
  for (const [a, b, w] of more) crack(c, d, a, b, w, Math.floor(n / 2), wide * 0.8);
}
export const SHADE: P = [0.9, -0.63];

/** Tutto visto dall'alto, in metri. `fine`: da vicino, con crepe e strisce; se no è quello che sta lontano. */
function paint(c: C, far: number, fine: boolean) {
  const all = [-far, -far, far, far] as const;
  c.lineJoin = c.lineCap = "round";
  // Prati e orti.
  c.fillStyle = "#7f8456"; c.fillRect(-far, -far, 2 * far, 2 * far);
  blots(c, 3, fine ? 700 : 500, all, [2, fine ? 14 : 50], 0.35, (k) => (k < 0.4 ? "98,108,62" : k < 0.75 ? "142,138,82" : "88,98,58"));
  // I campi a levante e a mezzogiorno, rigati dal trattore.
  const fields: [readonly P[], string, number][] = [
    [[[71.5, 22], [108, 32], [420, 60], [420, 420], [70, 420], [-10, 240], [42, 106]], "#66814a", -0.3], [[[104, 32], [420, -40], [420, 60], [200, 120]], "#9a9a58", 0.1],
    [[[-420, 180], [-200, 190], [-110, 250], [-60, 420], [-420, 420]], "#a89c62", 0.6], [[[130, -60], [420, -90], [420, -420], [180, -420], [115, -110]], "#768654", -0.5], [[[-420, -60], [-230, -60], [-220, 60], [-420, 120]], "#8f9855", 0.25],
  ];
  for (const [pts, ink, turn] of fields) {
    c.save(); trace(c, pts); c.fillStyle = ink; c.fill(); c.clip();
    c.rotate(turn); c.lineWidth = 0.5;
    for (let i = -600; i < 600; i += 2.4) { c.strokeStyle = i % 4.8 ? "rgba(40,60,20,.10)" : "rgba(220,220,150,.09)"; c.beginPath(); c.moveTo(-600, i); c.lineTo(600, i); c.stroke(); }
    c.restore();
  }
  // L'ombra delle case, che lontano nessuno disegna al momento.
  c.fillStyle = "rgba(30,34,40,.42)";
  for (const h of HOUSES) { const k = h.high * 1.15; h.at.forEach((p, i) => { const q = h.at[(i + 1) % h.at.length]; trace(c, [p, q, [q[0] + SHADE[0] * k, q[1] + SHADE[1] * k], [p[0] + SHADE[0] * k, p[1] + SHADE[1] * k]]); c.fill(); }); }
  // Cortili attorno alle case, marciapiedi e strade.
  c.strokeStyle = c.fillStyle = "#a49c8c"; c.lineWidth = 7;
  for (const h of HOUSES) if (h.kind !== "villa") { trace(c, h.at); c.stroke(); }
  for (const r of ROADS) { flow(c, r.at); c.strokeStyle = "#b3aea3"; c.lineWidth = r.wide + 3.4; c.stroke(); }
  c.fillStyle = "#9c968c"; trace(c, LOT); c.fill();
  for (const r of ROADS) { flow(c, r.at); c.strokeStyle = "#8f8b85"; c.lineWidth = r.wide; c.stroke(); c.strokeStyle = "rgba(60,58,58,.13)"; c.lineWidth = r.wide * 0.55; c.stroke(); }
  if (fine) paintYard(c);
}
/** La piazza: il piazzale, il giardino dei pini e quello della scuola. `alone`: anche le righe delle strade attorno. */
export function paintYard(c: C, alone = true) {
  c.lineJoin = c.lineCap = "round";
  // --- Il piazzale ---
  const yard = RING.map(({ at }) => at);
  trace(c, yard); c.fillStyle = "#797f4d"; c.fill();
  c.save(); trace(c, yard); c.clip(); blots(c, 11, 260, [-70, -20, 60, 64], [1, 6], 0.5, (k) => (k < 0.5 ? "122,122,74" : k < 0.8 ? "158,148,106" : "86,96,54")); c.restore();
  trace(c, EDGE); c.fillStyle = "#aca596"; c.fill();
  c.save(); c.clip();
  // Più chiaro e consumato in mezzo, più scuro dove l'asfalto è stato rifatto: a levante e sotto la scuola media.
  blots(c, 21, 60, [-5, -22, 32, 32], [6, 18], 0.3, () => "196,190,178");
  blots(c, 22, 46, [36, -24, 70, 46], [5, 14], 0.42, () => "112,110,110");
  blots(c, 23, 46, [-56, -52, -24, -16], [5, 13], 0.34, () => "122,119,116");
  blots(c, 24, 420, [-62, -52, 68, 52], [0.6, 7], 0.2, (k) => (k < 0.55 ? "92,86,80" : "204,199,188"));
  const d = dice(31);
  // Toppe, con il bordo di bitume.
  for (let i = 0; i < 26; i++) {
    const w = 1 + d() * 5, h = 0.8 + d() * 2.2;
    c.save(); c.translate(-50 + d() * 108, -40 + d() * 82); c.rotate(TILT + (d() < 0.5 ? PI / 2 : 0)); c.fillStyle = d() < 0.7 ? "rgba(86,84,84,.38)" : "rgba(196,186,168,.35)"; c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = "rgba(50,48,48,.4)"; c.lineWidth = 0.12; c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
  }
  // Le tracce lunghe dello scavo delle fogne, e quelle delle giostre che ogni anno stanno in mezzo.
  c.strokeStyle = "rgba(98,94,92,.34)"; c.lineWidth = 0.9; trace(c, [[-46, -46], [-38, -18], [-10, -2], [34, 12], [58, 22]], false); c.stroke();
  for (const [x, z, r] of [[4, 20, 8.5], [18, -2, 6], [-14, 4, 5]]) { c.strokeStyle = "rgba(222,212,194,.3)"; c.lineWidth = 0.7; c.beginPath(); c.arc(x, z, r, 0, 7); c.stroke(); }
  c.strokeStyle = "rgba(58,54,52,.3)";
  for (let i = 0; i < 16; i++) crack(c, d, -44 + d() * 96, -36 + d() * 72, d() * 6.3, 10 + Math.floor(d() * 14), 0.07);
  // Gomme e gocce d'olio.
  c.strokeStyle = "rgba(50,48,48,.11)"; c.lineWidth = 0.24;
  for (let i = 0; i < 30; i++) { const x = -30 + d() * 84, z = -30 + d() * 66, r = 5 + d() * 16, a = d() * 6.3; for (const o of [0, 1.5]) { c.beginPath(); c.arc(x, z, r + o, a, a + 0.5 + d() * 1.6); c.stroke(); } }
  blots(c, 41, 130, [-50, -46, 62, 44], [0.15, 0.7], 0.5, () => "44,42,42");
  // Gli stalli, mezzi cancellati.
  c.strokeStyle = "rgba(240,238,230,.62)"; c.lineWidth = 0.13;
  const bays = (x: number, z: number, turn: number, n: number, long = 5) => { for (let i = 0; i <= n; i++) { trace(c, [place({ x, z, turn }, i * 2.5, 0), place({ x, z, turn }, i * 2.5, long)], false); c.globalAlpha = 0.55 + d() * 0.45; c.stroke(); } trace(c, [place({ x, z, turn }, 0, 0), place({ x, z, turn }, n * 2.5, 0)], false); c.stroke(); c.globalAlpha = 1; };
  bays(-33.2, -45.2, TILT, 9); bays(-47.6, -47.6, TILT - PI / 2, 5); bays(-39.6, -35.5, TILT - PI / 2, 7); bays(41.2, 24, TILT - PI / 2, 4); bays(36, 6.5, TILT, 5); bays(48, 0.2, TILT, 5);
  c.restore();
  // Erba che mangia il bordo dell'asfalto.
  const line = EDGE.slice(0, 18);
  for (let i = 1; i < line.length; i++) for (let k = 0; k < 26; k++) { const t = d(), s = 0.15 + d() * 0.55; c.fillStyle = d() < 0.5 ? "rgba(112,118,58,.85)" : "rgba(132,122,82,.7)"; c.beginPath(); c.ellipse(line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t, s, s * 0.6, d() * 3, 0, 7); c.fill(); }

  // --- Il giardino dei pini: aghi per terra e vialetti ---
  blots(c, 51, 190, [-66, -14, -32, 24], [0.8, 4], 0.42, (k) => (k < 0.6 ? "122,92,58" : "96,74,46"));
  for (const [x, z] of PINES) blots(c, 52 + Math.round(x), 22, [x - 3.5, z - 3.5, x + 3.5, z + 3.5], [0.8, 2.6], 0.5, () => "118,86,54");
  const walk = (wide: number, ...pts: P[]) => { for (const [w, ink] of [[wide + 0.35, "#8f887b"], [wide, "#b7ab99"]] as const) { flow(c, pts); c.strokeStyle = ink; c.lineWidth = w; c.stroke(); } };
  walk(2.4, [-54, -5], [-52, 3], [-52, 9], [-46, 14], [-36, 15]);
  walk(2.4, [-52, 9], [-58, 12], [-62, 10]);
  walk(1.8, [-49, 21], [-40, 24], [-30, 30]);
  c.fillStyle = "#b7ab99"; c.beginPath(); c.arc(-52, 9.5, 3.6, 0, 7); c.fill();

  // --- Il giardino della scuola nuova: prato giovane, aiuole e il camminamento di mattoni ---
  const S = { x: SCHOOL.blocks[0][0], z: SCHOOL.blocks[0][1], turn: TILT }, rect = (a0: number, b0: number, a1: number, b1: number) => trace(c, [place(S, a0, b0), place(S, a1, b0), place(S, a1, b1), place(S, a0, b1)]);
  trace(c, [[4, -32.5], [38.6, -21.8], [67.5, -13], [76, -38], [66, -62], [2, -62], [-4, -46]]); c.fillStyle = "#718049"; c.fill();
  c.save(); c.clip(); blots(c, 61, 260, [-4, -62, 76, -12], [0.8, 5], 0.35, (k) => (k < 0.5 ? "92,110,58" : k < 0.85 ? "138,140,90" : "150,130,92")); c.restore();
  for (const [a0, b0, a1, b1] of [[-2, 0, 65, 4.4], [6, 4.4, 9.6, 18], [50, 4.4, 53.6, 17]]) {
    rect(a0, b0, a1, b1); c.fillStyle = "#9c5f4e"; c.fill();
    c.save(); c.clip(); blots(c, 62, 220, [-4, -62, 76, -8], [0.4, 2.4], 0.3, (k) => (k < 0.5 ? "120,62,50" : "186,128,106"));
    // A spina di pesce, per quel che si vede a questa misura.
    c.lineWidth = 0.06;
    for (let a = a0; a < a1; a += 0.42) for (let b = b0; b < b1; b += 0.42) { const [x, z] = place(S, a, b), w = place(S, a + 0.3, b + 0.3), v = place(S, a + 0.3, b - 0.3); c.strokeStyle = "rgba(66,34,28,.34)"; c.beginPath(); c.moveTo(...w); c.lineTo(x, z); c.lineTo(...v); c.stroke(); }
    c.restore(); rect(a0, b0, a1, b1); c.strokeStyle = "#b5ada0"; c.lineWidth = 0.22; c.stroke();
  }
  for (let i = 0; i < 8; i++) { const a = 1 + i * 8.2; rect(a, 5, a + 4.6, 6.6); c.fillStyle = "#6d533b"; c.fill(); c.strokeStyle = "#a79f92"; c.lineWidth = 0.14; c.stroke(); }

  // Strisce pedonali e righe di strada.
  c.fillStyle = "rgba(240,238,232,.75)";
  for (const [x, z, turn, w] of [[-58, 28.5, -0.72, 8], [63.5, 24, TILT, 7.4], [-2, 53, -0.42, 8], [-59, -43, TILT + PI, 6.4]]) { c.save(); c.translate(x, z); c.rotate(-turn); for (let i = 0; i < w; i++) c.fillRect(-1.6, i - w / 2, 3.2, 0.5); c.restore(); }
  c.strokeStyle = "rgba(240,238,232,.55)"; c.lineWidth = 0.13; c.setLineDash([3, 4.5]);
  if (alone) for (const r of ROADS.slice(0, 2)) { flow(c, r.at); c.stroke(); }
  c.setLineDash([]);
  // Il buio sotto macchine, tronchi e cassonetti: ci vuole anche quando l'ombra vera non arriva.
  for (const s of SOLIDS) {
    if (s.what === "tenda" || s.what === "cabina" || s.what === "palo") continue;
    const [hx, hz] = s.shape === "box" ? [s.hx, s.hz] : [0.5, 0.5];
    c.save(); c.translate(s.x, s.z); c.rotate(s.shape === "box" ? -s.turn : 0);
    for (const k of [0.34, 0.22, 0.1]) { c.fillStyle = "rgba(20,20,24,.24)"; c.beginPath(); c.roundRect(-hx - k, -hz - k, 2 * (hx + k), 2 * (hz + k), 0.5); c.fill(); }
    c.restore();
  }
  for (const [x, z, h] of [...PINES, ...TREES]) { const g = c.createRadialGradient(x, z, 0, x, z, h * 0.42); g.addColorStop(0, "rgba(24,26,20,.4)"); g.addColorStop(1, "rgba(24,26,20,0)"); c.fillStyle = g; c.fillRect(x - h, z - h, 2 * h, 2 * h); }
}

/** La grana da vicino: nel rosso quella dell'asfalto, nel verde quella dell'erba, nel blu le macchie larghe. */
function fine(own: Own) {
  const n = 512, t = painted(n, n, (c) => {
    const img = c.createImageData(n, n), d = dice(7), grid = (size: number) => { const v = Array.from({ length: size * size }, d), s = (k: number) => k * k * (3 - 2 * k); return (x: number, y: number) => { const a = (x / n) * size, b = (y / n) * size, i = Math.floor(a), j = Math.floor(b), u = s(a - i), w = s(b - j), g = (p: number, q: number) => v[(q % size) * size + (p % size)]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w; }; };
    const [n8, n16, n32, n64, n128] = [8, 16, 32, 64, 128].map(grid);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4, grit = d(), low = n8(x, y) * 0.5 + n16(x, y) * 0.3 + n32(x, y) * 0.2;
      img.data[k] = 128 + (grit - 0.5) * 120 + (n128(x, y) - 0.5) * 60 + (grit > 0.97 ? 60 : grit < 0.03 ? -60 : 0);
      img.data[k + 1] = 110 + (n64(x, y) - 0.5) * 130 + (n128(x, y) - 0.5) * 120 + (grit - 0.5) * 50;
      img.data[k + 2] = 128 + (low - 0.5) * 300;
      img.data[k + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    // Fili d'erba, solo nel canale verde.
    c.globalCompositeOperation = "lighter"; c.lineWidth = 1.4;
    for (let i = 0; i < 2600; i++) { const x = d() * n, y = d() * n, a = d() * 6.3, l = 4 + d() * 10; c.strokeStyle = `rgba(0,${60 + d() * 90},0,.55)`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * l, y + sin(a) * l); c.stroke(); }
  }, own, [1, 1]);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** La ragnatela di crepe sottili dell'asfalto vecchio, con i sassolini chiari che affiorano. Un disegno ogni undici metri. */
function web(own: Own) {
  const n = 1024, t = painted(n, n, (c) => {
    c.fillStyle = "#808080"; c.fillRect(0, 0, n, n); c.lineJoin = c.lineCap = "round";
    const d = dice(13), line = (x: number, y: number, way: number, steps: number, w: number) => {
      const pts: [number, number][] = [[x, y]], turns: [number, number, number][] = [];
      for (let i = 0; i < steps; i++) { way += (d() - 0.5) * 1.1; x += cos(way) * 13; y += sin(way) * 13; pts.push([x, y]); if (d() < 0.13 && steps > 10) turns.push([x, y, way + (d() < 0.5 ? 1 : -1) * (0.8 + d() * 0.7)]); }
      // Si ripete ai bordi, se no si vede la giuntura.
      for (const [ink, more, off] of [["rgba(190,186,178,.35)", 1.6, 1.2], ["rgba(26,24,24,.85)", 0, 0]] as const) { c.strokeStyle = ink; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { c.beginPath(); pts.forEach(([a, b], i) => { c.lineWidth = w + more; if (i) c.lineTo(a + ox + off, b + oy + off); else c.moveTo(a + ox + off, b + oy + off); }); c.stroke(); } }
      for (const [a, b, q] of turns) line(a, b, q, Math.floor(steps * 0.55), w * 0.75);
    };
    for (let i = 0; i < 8; i++) line(d() * n, d() * n, d() * 6.3, 26 + Math.floor(d() * 40), 1.4 + d() * 1.6);
    for (let i = 0; i < 900; i++) { c.fillStyle = d() < 0.5 ? "rgba(214,210,200,.6)" : "rgba(50,48,48,.5)"; c.beginPath(); c.arc(d() * n, d() * n, 0.7 + d() * 1.3, 0, 7); c.fill(); }
  }, own, [1, 1]);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Veste un suolo dipinto con la grana che si vede da vicino. `metres`: quanto è largo il disegno; senza, la grana segue il posto nel mondo e non si vede dove finisce un pezzo e ne comincia un altro. */
export function createDetail(own: Own) {
  const detail = fine(own), cracks = web(own);
  return (map: THREE.Texture, metres?: number, more: THREE.MeshStandardMaterialParameters = {}, /** In GLSL: quanto si vedono le crepe in un posto (`metre`). */ worn = "1.05") => {
    const m = new THREE.MeshStandardMaterial({ map, roughness: 0.96, ...more });
    own.push(m);
    m.onBeforeCompile = (s) => {
      s.uniforms.fine = { value: detail }; s.uniforms.web = { value: cracks };
      if (!metres) s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vPlace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = vec2(position.x, -position.z);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform sampler2D fine, web;${metres ? "" : "\nvarying vec2 vPlace;"}`).replace("#include <map_fragment>", `#include <map_fragment>
        vec2 metre = ${metres ? `vMapUv * ${metres.toFixed(1)}` : "vPlace"};
        vec3 near1 = texture2D(fine, metre / 2.3).rgb, near2 = texture2D(fine, metre.yx / 7.1).rgb, wide = texture2D(fine, metre / 31.0).rgb;
        float green = smoothstep(-0.004, 0.03, diffuseColor.g - diffuseColor.r);
        float grit = mix(0.62 + 0.76 * near1.r, 0.34 + 1.5 * near1.g, green) * mix(0.8 + 0.4 * near2.r, 0.5 + 1.1 * near2.g, green);
        float crack = (texture2D(web, mat2(0.958, 0.286, -0.286, 0.958) * metre / 11.0).r - 0.5) * smoothstep(0.38, 0.62, texture2D(fine, metre / 67.0).b) * (1.0 - green);
        diffuseColor.rgb *= grit * (0.8 + 0.4 * wide.b) * (1.0 + ${worn} * crack);`);
    };
    return m;
  };
}

export function createGround(own: Own) {
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; }, dressed = createDetail(own);
  const canvas = (size: number, far: number, near: boolean) => painted(size, size, (c) => { const k = size / (2 * far); c.setTransform(k, 0, 0, k, size / 2, size / 2); paint(c, far, near); }, own);
  const sheet = (lines: number[], far: number, skip: (x: number, z: number) => boolean) => {
    const g = keep(new THREE.BufferGeometry()), pos: number[] = [], uv: number[] = [], idx: number[] = [], n = lines.length;
    for (const z of lines) for (const x of lines) { pos.push(x, ground(x, z), z); uv.push(0.5 + x / (2 * far), 0.5 - z / (2 * far)); }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { if (skip((lines[i] + lines[i + 1]) / 2, (lines[j] + lines[j + 1]) / 2)) continue; const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const inner = Array.from({ length: (REACH * 2) / STEP + 1 }, (_, i) => i * STEP - REACH), FAR = 420;
  const near = new THREE.Mesh(sheet(inner, REACH, () => false), dressed(canvas(2048, REACH, true), REACH * 2)), out = new THREE.Mesh(sheet([-FAR, -260, -180, ...inner, 180, 260, FAR], FAR, (x, z) => Math.max(Math.abs(x), Math.abs(z)) < REACH), dressed(canvas(1024, FAR, false), FAR * 2));
  near.receiveShadow = true;
  group.add(near, out);
  return group;
}
