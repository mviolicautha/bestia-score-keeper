/**
 * I monumenti di piazza della Repubblica a Cortona: il Palazzo Comunale con la scalinata, la torre dell'orologio, la loggetta.
 * Metri, nella pianta di mappe/repubblica.ts; le quote le dà chi li mette. Li usano lo sparatutto e Kartmucia.
 */
import * as THREE from "three";
import { at, box, lathe, mesh, painted, stones, type Batch, type Own } from "./batch";
import { cellOf, type Cell } from "./case";
import { away, masonry, mixed, plus, quad, type P, type rootedOn } from "./muri";

const { PI, sin, cos } = Math;
type C = CanvasRenderingContext2D;
type Materials = Record<"face" | "stone" | "rock" | "tiles" | "wood" | "dark" | "gold" | "glowing", THREE.Material>;
interface Tools extends Materials { own: Own; /** Quello che fa ombra e quello che non la fa. */ b: Batch; flat: Batch }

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

interface Stair { x: number; z: number; turn: number; half: number; run: number; landing: number; high: number; steps: number }
/** Il Comune verso la piazza. Quote: `foot` il primo gradino, `crown` dove cominciano i merli, `street` la strada sotto alla torre. */
export function comune({ own, b, flat, stone, rock, wood, dark, gold }: Tools, STAIR: Stair, { foot, crown, street }: { foot: number; crown: number; street: number }) {
  const { beam, merlons, arched } = masonry(b, stone, rock), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const A: P = [-17.1, -8.3], B: P = [-11.7, -18.1];
  // --- Il Comune: facciata, merli e scalinata ---
  const hall = keep(new THREE.MeshStandardMaterial({ roughness: 0.9, map: painted(1024, 1216, (c) => townHall(c, false), own), emissive: "#ffffff", emissiveMap: painted(512, 608, (c) => { c.scale(0.5, 0.5); townHall(c, true); }, own), emissiveIntensity: 0.9 }));
  flat.add(hall, quad(A, B, foot + STAIR.high - 0.1, crown, [0, 0, 1, 1]));
  merlons(A, B, crown, 0.85);
  const step = STAIR.high / STAIR.steps, tread = STAIR.run / STAIR.steps, inStair = (a: number, y: number, z: number) => at(STAIR.x, foot, STAIR.z, STAIR.turn).multiply(at(a, y, z));
  for (let i = 0; i < STAIR.steps; i++) {
    // Chi sale cammina su un piano inclinato: i gradini gli stanno mezzo sopra e mezzo sotto.
    const y = (i + 0.5) * step, deep = STAIR.run - i * tread + STAIR.landing;
    b.add(stone, box(STAIR.half * 2, step, deep), inStair(0, y - step / 2, -i * tread - deep / 2));
    b.add(stone, box(STAIR.half * 2, 0.035, 0.05), inStair(0, y - 0.017, -i * tread + 0.02));
  }
  b.add(stone, box(STAIR.half * 2, step / 2, STAIR.landing), inStair(0, STAIR.high - step / 4, -STAIR.run - STAIR.landing / 2));

  // --- La torre dell'orologio, a cavallo di via Roma ---
  const T: P[] = [[-20.1, -2.6], [-17.1, -8.3], [-23, -11.7], [-26, -5.6]], heart: P = [-21.55, -7.05], shrink = (k: number) => T.map((p) => mixed(heart, p, k));
  const SHAFT = street + 25.5;
  arched(T[0], T[1], street, street + 9, 1, 3.5, 4.9, 0.9);
  arched(T[2], T[3], street, street + 9, 1, 3.5, 4.9, 0.9);
  for (const [p, q] of [[T[1], T[2]], [T[3], T[0]]]) b.add(rock, quad(p, q, street - 1.5, street + 9, [0, 0, Math.hypot(q[0] - p[0], q[1] - p[1]), 10.5]));
  T.forEach((p, i) => { const q = T[(i + 1) % 4], long = Math.hypot(q[0] - p[0], q[1] - p[1]); b.add(rock, quad(p, q, street + 9, SHAFT, [0, 9, long, 25.5])); for (const y of [9, 15, 21.2]) beam(stone, p, q, street + y, 0.3, 0.4, 0.4); });
  // Dentro l'arco: due muri e la volta.
  const deepIn = Math.hypot(T[3][0] - T[0][0], T[3][1] - T[0][1]), front = mixed(T[0], T[1], 0.5), look = Math.atan2(-(T[1][1] - T[0][1]), T[1][0] - T[0][0]), inArch = (x: number, y: number, z: number, ry = 0) => at(front[0], street, front[1], look).multiply(at(x, y, z, ry));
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
}

/** La loggetta: `shops` è la soglia delle botteghe, `deck` la terrazza, `ridge` il colmo del tetto, `side` il lato verso la Pescheria.
 *  `rooted` tira su le vetrine da dove comincia il selciato. */
export function loggetta({ b, flat, face, stone, rock, tiles, wood, glowing }: Tools, { shops, deck, ridge, side }: { shops: number; deck: number; ridge: number; side: readonly P[] }, rooted: ReturnType<typeof rootedOn>) {
  const { beam, arched } = masonry(b, stone, rock);
  // --- La loggetta: arcate con le botteghe, sopra la terrazza coperta ---
  const loggia: P[] = [[20.1, -13.8], [19.4, -14.7], [17.7, -15.4], [15.5, -15.3], [12.1, -14.2], [13.4, -10], [15.9, -10.5], [18.2, -1.4], [20, 5.4]], spine = side.slice(1);
  for (let i = 0; i < loggia.length - 1; i++) {
    const p = loggia[i], q = loggia[i + 1], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = long > 6 ? Math.round(long / 3.1) : long > 3 ? 1 : 0;
    if (n) arched(p, q, shops, deck, n, Math.min(2.5, long / n - 0.7), 3.9, 0.55);
    else b.add(rock, quad(p, q, shops - 1.5, deck, [0, 0, long, 6.4]));
    // In fondo alle arcate, le vetrine accese.
    if (n) { const d = away(p, q, -0.9), [a, z] = [plus(p, d), plus(q, d)]; for (let k = 0; k < n; k++) flat.add(face, rooted(mixed(a, z, k / n), mixed(a, z, (k + 1) / n), deck, cellOf("serena", ["bottega", "vetrina", "bottega"][(i + k) % 3] as Cell))); }
    beam(stone, p, q, deck, 0.28, 0.7, 0.4);
    // Ringhiera di pietra con i pilastrini.
    beam(stone, p, q, deck + 0.95, 0.14, 0.34, 0.1);
    for (let k = 0, m = Math.max(1, Math.round(long / 0.5)); k < m; k++) { const c = mixed(p, q, (k + 0.5) / m); b.add(stone, lathe([[0.1, 0], [0.06, 0.12], [0.11, 0.36], [0.05, 0.6], [0.1, 0.78]], 8), at(c[0], deck + 0.12, c[1])); }
  }
  const top = new THREE.Shape([...loggia, spine[1], spine[0]].map(([x, z]) => new THREE.Vector2(x, -z)));
  b.add(stone, new THREE.ShapeGeometry(top).rotateX(-PI / 2), at(0, deck + 0.1, 0));
  // Colonne e tetto lungo la terrazza; dietro, il muro con le finestre del ristorante.
  const fronts: P[] = [[14.9, -12.9], [17.1, -10.2], [19.3, -1.4], [21, 4.9]], backs: P[] = [[19.6, -14], [21.3, -8.5], [22.6, -2.6], [25.2, 4]], EAVE = deck + 3.1;
  for (let i = 0; i < 3; i++) {
    const [p, q, s, t] = [fronts[i], fronts[i + 1], backs[i + 1], backs[i]], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(long / 2.7));
    for (let k = 0; k < n + (i === 2 ? 1 : 0); k++) {
      const c = mixed(p, q, k / n);
      b.add(stone, lathe([[0.26, 0], [0.26, 0.14], [0.19, 0.24], [0.17, 2.55], [0.27, 2.72], [0.3, 2.9], [0, 2.9]], 16), at(c[0], deck + 0.1, c[1]));
      if (k % 2) flat.add(glowing, new THREE.SphereGeometry(0.13, 10, 8), at(c[0] + 0.9, deck + 2.5, c[1]));
    }
    beam(wood, p, q, EAVE, 0.26, 0.3, 0.3);
    const o = away(p, q, 0.6), [a, z] = [plus(p, o), plus(q, o)], w = Math.hypot(s[0] - q[0], s[1] - q[1]);
    b.add(tiles, mesh([a[0], EAVE + 0.1, a[1], z[0], EAVE + 0.1, z[1], s[0], ridge, s[1], a[0], EAVE + 0.1, a[1], s[0], ridge, s[1], t[0], ridge, t[1]], [0, 0, long, 0, long, w, 0, 0, long, w, 0, w]));
    const m = Math.max(1, Math.round(long / 3.2));
    for (let k = 0; k < m; k++) if (i < 2 || k < m - 1) flat.add(face, quad(mixed(t, s, k / m), mixed(t, s, (k + 1) / m), deck, ridge, cellOf("crema", k % 2 ? "vetrina" : "accesa")));
    // Dietro, verso la Pescheria, altre finestre; in cima alla salita si entra in terrazza da un arco.
    const rear = Math.hypot(s[0] - t[0], s[1] - t[1]), e = Math.round(rear / 3.2);
    for (let k = 0; k < e; k++) {
      const [a, z] = [mixed(s, t, k / e), mixed(s, t, (k + 1) / e)];
      if (i === 2 && !k) arched(a, z, deck + 0.1, ridge, 1, 1.7, 2.9, 0.3);
      else flat.add(face, quad(a, z, deck, ridge, cellOf("crema", (["spenta", "accesa", "chiusa"] as const)[(i * 2 + k) % 3])));
    }
    beam(stone, t, s, ridge - 0.06, 0.2, 0.5, 0.2);
  }
}
