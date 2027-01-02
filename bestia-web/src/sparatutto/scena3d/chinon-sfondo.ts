/**
 * Lo sfondo di Camucia: il cielo, la val di Chiana e, a settentrione, Cortona sulla sua collina con il Calcinaio sotto.
 * Profili e case sono quelli veri visti dal centro della piazza; lo sfondo segue chi gioca, perché sta lontano un chilometro.
 */
import * as THREE from "three";
import { dice, painted, type Own } from "./batch";
import { BELLS, CALCINAIO, MARGHERITA, RIDGES, TOWN } from "./chinon-dati";

const { PI, sin, cos, min, max, floor } = Math;
type C = CanvasRenderingContext2D;
const LOW = -2.5, HIGH = 13.5;

/** Le colline da `a0` a `a1` gradi (da nord verso est), disegnate con `k` pixel per grado. */
function hills(c: C, a0: number, a1: number, k: number) {
  const X = (a: number) => (a - a0) * k, Y = (e: number) => (HIGH - e) * k, W = X(a1), d = dice(91), h = Y(LOW);
  const crest = (row: readonly number[], a: number) => { const u = ((a / 1.5) % 240 + 240) % 240, i = floor(u), t = u - i; return (row[i] * (1 - t) + row[(i + 1) % 240] * t) / 100; };
  const outline = (row: readonly number[], rough: number, seed: number) => { const q = dice(seed); c.beginPath(); c.moveTo(0, h); let j = 0; for (let x = 0; x <= W; x += 2) { j = j * 0.7 + (q() - 0.5) * rough; c.lineTo(x, Y(crest(row, a0 + x / k)) + j); } c.lineTo(W, h); c.closePath(); };
  // Dalla più lontana: l'aria le schiarisce e le fa azzurre.
  const LAYERS = [
    { ink: ["#a9bccb", "#b4c3cc"], rough: 0.5, seed: 1 }, { ink: ["#8ba3ac", "#9db0b0"], rough: 0.8, seed: 2 }, { ink: ["#7f8f78", "#8f9a7c"], rough: 1.6, seed: 3 }, { ink: ["#77876a", "#8b946d"], rough: 1.8, seed: 4 }, { ink: ["#687a55", "#7d875c"], rough: 2.4, seed: 5 },
  ] as const, ROWS = [4, 3, 2, 1, 0];
  const tree = (x: number, y: number, s: number, ink: string) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, s, s * 0.8, 0, 0, 7); c.fill(); c.fillStyle = "rgba(20,32,20,.28)"; c.beginPath(); c.ellipse(x + s * 0.3, y + s * 0.3, s * 0.75, s * 0.5, 0, 0, 7); c.fill(); };
  const cypress = (x: number, y: number, s: number) => { c.fillStyle = "#3f4f40"; c.beginPath(); c.ellipse(x, y - s, s * 0.22, s, 0, 0, 7); c.fill(); };
  const house = ([dist, az, foot, wide, high]: (typeof TOWN)[number]) => {
    const a = ((az / 100 - a0) % 360 + 360) % 360 + a0; if (a > a1) return;
    const w = (wide / 100) * k, t = max((high / 100) * k, 5), x = X(a), y = Y(foot / 100) + 1, warm = d(), haze = min(0.3, dist / 9000), roof = max(1.6, t * 0.24), lit = `hsl(${34 + warm * 10} ${22 + warm * 16}% ${67 + d() * 13}%)`;
    c.fillStyle = lit; c.fillRect(x - w / 2, y - t, w, t);
    // Il fianco in ombra, le finestre, il tetto.
    c.fillStyle = "rgba(72,62,66,.34)"; c.fillRect(x + w * 0.22, y - t, w * 0.28, t);
    if (w > 9) { c.fillStyle = "rgba(62,56,58,.55)"; for (let i = 0, n = floor(w / 5); i < n; i++) for (let j = 0, m = max(1, floor(t / 6)); j < m; j++) if (d() < 0.75) c.fillRect(x - w / 2 + (i + 0.4) * (w / n), y - t + roof * 0.6 + (j + 0.3) * ((t - roof) / m), 1.3, 2.2); }
    c.fillStyle = `hsl(${15 + d() * 8} ${34 + d() * 10}% ${46 + d() * 9}%)`; c.beginPath(); c.moveTo(x - w / 2 - 1, y - t); c.lineTo(x - w / 2 + 1, y - t - roof); c.lineTo(x + w / 2 - 1, y - t - roof); c.lineTo(x + w / 2 + 1, y - t); c.fill();
    c.fillStyle = `rgba(190,205,216,${haze})`; c.fillRect(x - w / 2 - 1, y - t - roof, w + 2, t + roof);
    if (d() < 0.35) tree(x + (d() - 0.5) * w * 1.3, y, 2 + d() * 2, "#64774a");
  };
  ROWS.forEach((n, i) => {
    const row = RIDGES[n], { ink, rough, seed } = LAYERS[i], g = c.createLinearGradient(0, Y(11), 0, Y(0));
    g.addColorStop(0, ink[0]); g.addColorStop(1, ink[1]);
    c.save(); outline(row, rough, seed); c.fillStyle = g; c.fill(); c.clip();
    if (n <= 2) {
      const top = (a: number) => crest(row, a), base = (a: number) => (n ? max(-0.5, crest(RIDGES[n - 1], a) - 0.4) : -0.5), area = (a1 - a0) * k;
      // Campi e oliveti a terrazze, poi macchie di bosco, e i cipressi in fila.
      for (let j = 0; j < area / 16; j++) { const a = a0 + d() * (a1 - a0), t = top(a), e = base(a) + d() * (t - base(a)), w = (1 + d() * 3) * k * 0.5, hi = (0.12 + d() * 0.3) * k; c.fillStyle = ["rgba(172,166,126,.5)", "rgba(126,138,98,.5)", "rgba(158,154,128,.45)", "rgba(100,114,80,.5)"][floor(d() * 4)]; c.beginPath(); c.moveTo(X(a), Y(e)); c.lineTo(X(a) + w, Y(e) - hi * 0.3); c.lineTo(X(a) + w * 1.1, Y(e) + hi * 0.8); c.lineTo(X(a) + w * 0.1, Y(e) + hi); c.fill(); }
      for (let j = 0; j < area / 30; j++) { const a = a0 + d() * (a1 - a0), t = top(a), e = base(a) + d() * (t - base(a)) * 0.95; for (let r = 0; r < 3; r++) for (let q = 0, m = 6 + floor(d() * 9); q < m; q++) tree(X(a) + q * 5 + d() * 2, Y(e) + r * 4.4 + q * 0.3, 1.5 + d() * 0.5, "#8a957e"); }
      for (let j = 0; j < area / (n === 0 ? 9 : 20); j++) { const a = a0 + d() * (a1 - a0), t = top(a), e = t - d() ** 1.6 * (t - base(a)); for (let q = 0, m = 8 + floor(d() * 22); q < m; q++) tree(X(a) + (d() + d() - 1) * 26, Y(e) + (d() - 0.3) * 9, 2 + d() * 2.6, ["#506148", "#5b6c4f", "#687a58", "#4a5b45"][floor(d() * 4)]); }
      for (let j = 0; j < area / 55; j++) { const a = a0 + d() * (a1 - a0), e = base(a) + d() * (top(a) - base(a)); for (let q = 0, m = 1 + floor(d() * 6); q < m; q++) cypress(X(a) + q * 4.5, Y(e) + q * 0.6, 3.4 + d() * 2.2); }
    }
    c.restore();
    const [near, far] = n === 2 ? [1500, 9999] : n === 1 ? [900, 1500] : n === 0 ? [0, 900] : [1e9, 0];
    for (const t of TOWN) if (t[0] >= near && t[0] < far) house(t);
    if (n === 2) {
      // I campanili e la basilica in cima.
      for (const [az, foot, wide, high] of BELLS) { const x = X(az / 100) + (wide / 200) * k * 0.7, y = Y(foot / 100), t = (high / 100 + 0.34) * k, w = 0.1 * k; if (x < 0 || x > W) continue; c.fillStyle = "#cdbb9b"; c.fillRect(x - w / 2, y - t, w, t); c.fillStyle = "rgba(70,60,62,.38)"; c.fillRect(x + w * 0.1, y - t, w * 0.4, t); c.fillStyle = "#5c4f48"; c.fillRect(x - w * 0.2, y - t + 2.5, w * 0.3, 3.4); c.fillStyle = "#a2674b"; c.beginPath(); c.moveTo(x - w * 0.6, y - t); c.lineTo(x, y - t - w * 0.8); c.lineTo(x + w * 0.6, y - t); c.fill(); }
      const { at, foot, wide, high } = MARGHERITA, x = X(at / 100), y = Y(foot / 100) + 2, w = (wide / 100) * k, t = (high / 100) * k * 1.3;
      if (x > 0 && x < W) { c.fillStyle = "#dacdb4"; c.fillRect(x - w / 2, y - t, w, t); c.fillStyle = "rgba(80,68,70,.3)"; c.fillRect(x + w * 0.2, y - t, w * 0.3, t); c.fillStyle = "#a2674b"; c.beginPath(); c.moveTo(x - w * 0.54, y - t); c.lineTo(x - w * 0.3, y - t * 1.5); c.lineTo(x + w * 0.3, y - t * 1.5); c.lineTo(x + w * 0.54, y - t); c.fill(); c.fillStyle = "#d3c4a8"; c.fillRect(x + w * 0.3, y - t * 2.4, w * 0.12, t * 2.4); c.fillStyle = "#8f5a44"; c.beginPath(); c.moveTo(x + w * 0.28, y - t * 2.4); c.lineTo(x + w * 0.36, y - t * 2.8); c.lineTo(x + w * 0.44, y - t * 2.4); c.fill(); }
    }
    if (n === 1) church(c, X(CALCINAIO.at / 100), Y(CALCINAIO.foot / 100) + 2, (CALCINAIO.wide / 100) * k, (CALCINAIO.high / 100) * k);
    // Un velo d'aria tra una quinta e l'altra.
    const v = c.createLinearGradient(0, Y(8), 0, Y(-1)); v.addColorStop(0, "rgba(198,212,222,0)"); v.addColorStop(1, `rgba(206,216,220,${[0.34, 0.36, 0.34, 0.3, 0.22][i]})`); c.save(); outline(row, rough, seed); c.fillStyle = v; c.fill(); c.restore();
  });
  // In fondo, ai piedi: case basse, siepi e alberi del paese.
  for (let x = 0; x < W; x += 2.4) { const s = 2.5 + d() * 5; tree(x, Y(0.15) + d() * 7, s, ["#4f6142", "#5b6c4a", "#6b7a55"][floor(d() * 3)]); }
  for (let j = 0; j < W / 70; j++) house([500, (a0 + d() * (a1 - a0)) * 100, 10 + d() * 40, 60 + d() * 110, 26 + d() * 26]);
  for (let x = 0; x < W; x += 3) tree(x, Y(-0.35) + d() * 6, 3 + d() * 5, ["#4a5b3d", "#566847", "#637350"][floor(d() * 3)]);
  c.fillStyle = "#737c52"; c.fillRect(0, Y(-0.7), W, h);
}
/** Il Calcinaio: croce di pietra grigia con i timpani, e la cupola ottagonale sul tamburo. */
function church(c: C, x: number, y: number, w: number, h: number) {
  const body = h * 0.52, wall = "#b9b0a0", dark = "rgba(62,58,66,.38)", tile = "#a0624a";
  c.fillStyle = wall; c.fillRect(x - w / 2, y - body, w, body); c.fillStyle = dark; c.fillRect(x + w * 0.16, y - body, w * 0.34, body);
  for (const [cx, half] of [[x - w * 0.02, w * 0.2]]) { c.fillStyle = "#c9c0ae"; c.fillRect(cx - half, y - body * 1.04, half * 2, body * 1.04); c.fillStyle = "#cfc6b4"; c.beginPath(); c.moveTo(cx - half * 1.1, y - body * 1.04); c.lineTo(cx, y - body * 1.34); c.lineTo(cx + half * 1.1, y - body * 1.04); c.fill(); c.fillStyle = "#4a4648"; c.beginPath(); c.arc(cx, y - body * 0.72, w * 0.035, 0, 7); c.fill(); c.fillRect(cx - w * 0.03, y - body * 0.34, w * 0.06, body * 0.34); }
  c.fillStyle = tile; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(x + s * w * 0.2, y - body); c.lineTo(x + s * w * 0.24, y - body * 1.22); c.lineTo(x + s * w * 0.47, y - body * 1.22); c.lineTo(x + s * w * 0.52, y - body); c.fill(); }
  c.fillStyle = "#c2b9a8"; c.fillRect(x - w * 0.15, y - h * 0.78, w * 0.3, h * 0.2); c.fillStyle = dark; c.fillRect(x + w * 0.05, y - h * 0.78, w * 0.1, h * 0.2);
  c.fillStyle = "#4d474a"; for (const k of [-0.09, 0, 0.09]) c.fillRect(x + k * w - 1, y - h * 0.73, 2.2, h * 0.09);
  c.fillStyle = tile; c.beginPath(); c.moveTo(x - w * 0.17, y - h * 0.78); c.quadraticCurveTo(x - w * 0.12, y - h * 0.97, x, y - h); c.quadraticCurveTo(x + w * 0.12, y - h * 0.97, x + w * 0.17, y - h * 0.78); c.fill();
  c.fillStyle = "rgba(60,34,34,.3)"; c.beginPath(); c.moveTo(x + w * 0.04, y - h * 0.78); c.quadraticCurveTo(x + w * 0.05, y - h * 0.95, x, y - h); c.quadraticCurveTo(x + w * 0.12, y - h * 0.97, x + w * 0.17, y - h * 0.78); c.fill();
  c.fillStyle = "#c9c0ae"; c.fillRect(x - w * 0.02, y - h * 1.07, w * 0.04, h * 0.08);
}

/** Il cielo di un pomeriggio chiaro: in alto azzurro pieno, verso terra lattiginoso, con poche nuvole lunghe. `sun`: da che parte sta il sole. */
function sky(c: C, W: number, H: number, sun: THREE.Vector3) {
  const d = dice(17), N = 64, v = Array.from({ length: N * N }, d), s = (k: number) => k * k * (3 - 2 * k);
  // Rumore che si richiude su se stesso girando.
  const noise = (x: number, y: number, n: number) => { const i = floor(x), j = floor(y), a = s(x - i), b = s(y - j), g = (p: number, q: number) => v[(((q % N) + N) % N) * N + (((p % n) + n) % n)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
  const img = c.createImageData(W, H), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  for (let y = 0; y < H; y++) {
    const e = (1 - y / H) * (PI / 2), up = sin(e), t = min(1, up * 1.5) ** 0.55;
    for (let x = 0; x < W; x++) {
      const a = (x / W) * 2 * PI, near = max(0, sin(a) * cos(e) * sun.x - cos(a) * cos(e) * sun.z + up * sun.y), glow = near ** 6 * 0.35 + near ** 60 * 0.5 + (near > 0.9993 ? 1 : 0);
      // Le nuvole si schiacciano verso l'orizzonte.
      const u = x / W, w = 1.25 / (up + 0.16); let n = 0, amp = 0.5; for (let o = 0, f = 8; o < 4; o++, f *= 2, amp *= 0.5) n += noise(u * f, w * f * 0.22 + o * 7, f) * amp;
      const cloud = min(1, max(0, (n - 0.53) * 5.2)) * min(1, up * 6) * 0.8, shade = 0.9 + 0.1 * min(1, (n - 0.5) * 4), k = (y * W + x) * 4;
      [[208, 84], [221, 132], [229, 186]].forEach(([low, top], i) => { img.data[k + i] = min(255, mix(mix(low, top, t) + glow * [120, 100, 60][i], [255, 250, 243][i] * shade, cloud)); });
      img.data[k + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
}

export function createBackdrop(own: Own, sun: THREE.Vector3) {
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  // Mescola ma resta tra le cose opache: deve venire prima di tutte le altre, e queste gli passano sopra.
  const add = (g: THREE.BufferGeometry, map: THREE.Texture, order: number, mixed: boolean) => { const m = new THREE.Mesh(keep(g), keep(new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false, depthWrite: false, depthTest: false, ...(mixed && { blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }) }))); m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  /** Una fascia di sfera vista da dentro: `a` è la direzione in gradi da nord verso est. */
  const band = (a0: number, a1: number, e0: number, e1: number, n: number, rows: number) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], rad = PI / 180;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const a = (a0 + ((a1 - a0) * i) / n) * rad, e = (e0 + ((e1 - e0) * j) / rows) * rad; pos.push(sin(a) * cos(e) * 100, sin(e) * 100, -cos(a) * cos(e) * 100); uv.push(i / n, j / rows); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  add(band(0, 360, 0, 90, 64, 24), painted(1536, 384, (c) => sky(c, 1536, 384, sun), own), -10, false);
  // Dalla parte di Cortona il disegno è fitto, dalla parte della pianura basta meno.
  for (const [a0, a1, W] of [[-25, 95, 4096], [95, 335, 3072]] as const) { const k = W / (a1 - a0), H = Math.round((HIGH - LOW) * k); add(band(a0, a1, LOW, HIGH, 80, 6), painted(W, H, (c) => hills(c, a0, a1, k), own, undefined, true), -9, true); }
  return group;
}
