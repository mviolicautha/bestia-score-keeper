/** Camucia per chi corre: il tumulo etrusco di via Ipogeo, piazza Sergardi con il mercato, i parchi, e Cortona in cima alla collina. */
import * as THREE from "three";
import { at, box, painted } from "@/sparatutto/scena3d/batch";
import { mixed, type P } from "@/sparatutto/scena3d/muri";
import * as far from "../camucia/dintorni";
import * as town from "../camucia/paese";
import type { Kit, Place } from "./citta";

const { PI, sin, cos, hypot, atan2, floor } = Math;
/** Il tumulo etrusco, il Melone di Camucia: centro, raggio, altezza. */
const MOUND = { x: -172, z: -2, r: 27, high: 7 } as const;
const rise = (x: number, z: number) => { const k = hypot(x - MOUND.x, z - MOUND.z) / MOUND.r; return k < 1 ? MOUND.high * (0.5 + 0.5 * cos(k * PI)) : 0; };
/** Piazza Sergardi, oggi pedonale. */
const SQUARE: readonly P[] = [[-36, -113], [5, -138], [37, -98], [-4, -66]], HEART: P = [1, -102];

/** La piazza e i vialetti, nel disegno del terreno. */
function draw(c: CanvasRenderingContext2D) {
  // Piazza Sergardi com'è oggi: grandi lastre chiare tra fasce scure, e in mezzo il quadrato scuro con l'aiuola.
  c.save(); c.beginPath(); SQUARE.forEach(([x, z]) => c.lineTo(x, z)); c.clip();
  c.fillStyle = "#6f665c"; c.fillRect(-60, -160, 120, 120);
  c.translate(HEART[0], HEART[1]); c.rotate(0.896);
  for (let i = -5; i < 6; i++) for (let j = -5; j < 6; j++) { const grey = !i && !j; c.fillStyle = grey ? "#827a70" : (i * 3 + j * 5) % 2 ? "#e0d7c5" : "#d8cdb8"; c.fillRect(i * 9 - 4.2, j * 9 - 4.2, 8.4, 8.4); c.fillStyle = "rgba(90,75,55,.16)"; for (let k = 1; k < 7; k++) { c.fillRect(i * 9 - 4.2, j * 9 - 4.2 + k * 1.2, 8.4, 0.08); c.fillRect(i * 9 - 4.2 + k * 1.2, j * 9 - 4.2, 0.08, 8.4); } }
  c.restore();
  // I vialetti del parco Emanuele Petri.
  c.strokeStyle = "#e2d3ae"; c.lineWidth = 5; c.beginPath(); c.ellipse(195, 92, 25, 17, 0.5, 0, 7); c.stroke(); c.fillStyle = "#e2d3ae"; c.beginPath(); c.ellipse(190, 78, 11, 7, 0.4, 0, 7); c.fill();
  c.fillStyle = "#5f4a7a"; c.beginPath(); c.ellipse(195, 102, 8, 5, 0.1, 0, 7); c.fill();
}
// I tigli attorno a piazza Sergardi: la foto aerea ne mostra le chiome, qui stanno in fila sul bordo.
/** Messi solo dove non c'è già qualcosa. */
const limes = (clear: Kit["clear"]) => [[1, 2], [2, 3], [3, 0]].flatMap(([i, j]) => Array.from({ length: 7 }, (_, k): readonly number[] => { const [x, z] = mixed(SQUARE[i], SQUARE[j], (k + 0.5) / 7), l = hypot(x - HEART[0], z - HEART[1]), o = i === 1 ? 1.2 : 3; return [x + ((HEART[0] - x) / l) * o, z + ((HEART[1] - z) / l) * o, 1.9]; }))
  .filter(([x, z], k) => (k > 6 || k % 3 === 0) && clear(x, z, 2) && town.TREES.every(([a, c]) => hypot(a - x, c - z) > 3.5));

function scenery({ own, track: { ground, locate, ROUNDS, spotAt }, b, flat, std, plant, paint: { rock, iron, plaster, wood, red, pale, green, dark, tiles } }: Kit) {
  // --- Il tumulo etrusco: un tamburo di pietra e l'ingresso, sotto il bosco ---
  for (let k = 0; k < 40; k++) { const a = (k / 40) * PI * 2, x = MOUND.x + sin(a) * 15, z = MOUND.z + cos(a) * 15; b.add(rock, box(2.5, 1.7, 0.7), at(x, ground(x, z) + rise(x, z) + 0.1, z, a)); }
  { const e = spotAt(706), a = atan2(e.x - MOUND.x, e.z - MOUND.z), x = MOUND.x + sin(a) * 17, z = MOUND.z + cos(a) * 17, y = ground(x, z) + rise(x, z) - 0.5, m = at(x, y, z, a);
    for (const k of [-1, 1]) b.add(rock, box(0.9, 2.8, 2.6), m.clone().multiply(at(k * 1.2, 1.2, 0)));
    b.add(rock, box(3.8, 0.7, 2.8), m.clone().multiply(at(0, 2.9, 0))); b.add(dark, box(1.5, 2.6, 0.2), m.clone().multiply(at(0, 1.2, -0.3)));
    const label = std({ map: painted(512, 160, (c) => { c.fillStyle = "#6b4226"; c.fillRect(0, 0, 512, 160); c.strokeStyle = "#fff3da"; c.lineWidth = 6; c.strokeRect(8, 8, 496, 144); c.fillStyle = "#fff3da"; c.textAlign = "center"; c.font = "800 52px Georgia, serif"; c.fillText("Tumulo etrusco", 256, 72); c.font = "600 34px Georgia, serif"; c.fillText("Melone di Camucia · VI sec. a.C.", 256, 122, 470); }, own) });
    const q = spotAt(700, -e.left - 2.3), s = at(q.x, ground(q.x, q.z), q.z, q.yaw + PI + 0.5); b.add(wood, box(0.1, 2.2, 0.1), s.clone().multiply(at(-1, 1.1, -0.06))); b.add(wood, box(0.1, 2.2, 0.1), s.clone().multiply(at(1, 1.1, -0.06))); flat.add(label, new THREE.PlaneGeometry(2.7, 0.85), s.clone().multiply(at(0, 1.95, 0))); }

  // --- Piazza Sergardi: ombrelloni e panchine; il parco con lo scivolo e l'altalena ---
  const shade = ["#b8352c", "#f1e6cd", "#2f6b4f"].map((color) => std({ color, side: THREE.DoubleSide }));
  // L'aiuola in mezzo, bassa, con l'ulivo.
  { const [x, z] = HEART, y = ground(x, z); b.add(rock, new THREE.CylinderGeometry(2.3, 2.4, 0.5, 24), at(x, y + 0.2, z)); b.add(green, new THREE.SphereGeometry(2.2, 20, 8, 0, PI * 2, 0, PI / 2), at(x, y + 0.42, z, 0, 0, 0, 1, 0.24, 1)); for (let k = 0; k < 16; k++) b.add(k % 2 ? red : pale, new THREE.IcosahedronGeometry(0.15, 0), at(x + sin(k * 0.393) * 1.75, y + 0.75, z + cos(k * 0.393) * 1.75)); }
  // I banchi gialli del mercato e il monumento ai Carabinieri sull'angolo nord.
  { const inner = (k: number, o: number): P => [5 + 32 * k - 0.78 * o, -138 + 40 * k + 0.62 * o], turn = atan2(0.78, -0.62), sunny = std({ color: "#f5c518", side: THREE.DoubleSide, roughness: 0.7 }), crates = std({ color: "#2f8a4a" }), fruit = ["#cf3a2e", "#e0792a", "#7c9a3c", "#f2d06a", "#6d3a63"].map((color) => std({ color, roughness: 0.6 }));
    const label = std({ side: THREE.DoubleSide, map: painted(512, 64, (c) => { c.fillStyle = "#f5c518"; c.fillRect(0, 0, 512, 64); c.fillStyle = "#1f5a34"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 44px system-ui, sans-serif"; c.fillText("FRUTTA E VERDURA", 256, 35, 490); }, own) });
    for (const [k, o] of [[0.36, 6], [0.5, 6], [0.64, 6], [0.78, 6], [0.43, 12], [0.6, 12]]) {
      const [x, z] = inner(k, o), m = at(x, ground(x, z), z, turn), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
      for (const i of [-1.6, 1.6]) for (const j of [-1.3, 1.3]) b.add(pale, box(0.06, 2.3, 0.06), on(i, 1.15, j));
      b.add(sunny, new THREE.ConeGeometry(2.5, 1.1, 4, 1, true).rotateY(PI / 4), on(0, 2.85, 0, 0, 0, 0, 1, 1, 0.84)); for (const j of [-1.5, 1.5]) b.add(sunny, box(3.5, 0.3, 0.03), on(0, 2.2, j)); flat.add(label, new THREE.PlaneGeometry(3, 0.36), on(0, 2.2, 1.53));
      b.add(wood, box(3.2, 0.8, 0.9), on(0, 0.4, 0.7)); b.add(crates, box(3.2, 0.16, 1), on(0, 0.88, 0.7, 0, 0.2));
      for (let i = 0; i < 36; i++) b.add(fruit[floor((i % 12) / 2.4)], new THREE.IcosahedronGeometry(0.11, 0), on(-1.45 + (i % 12) * 0.264, 1.02 - floor(i / 12) * 0.05, 0.42 + floor(i / 12) * 0.27, i));
    }
    const [x, z] = inner(0.14, 4), y = ground(x, z), m = at(x, y, z, turn), stone = std({ color: "#e4ded2", roughness: 0.6 }), flame = std({ color: "#2b2b30", roughness: 0.5 });
    b.add(green, new THREE.CylinderGeometry(2.1, 2.2, 0.24, 20), at(x, y + 0.06, z)); b.add(stone, box(1.9, 0.3, 1), m.clone().multiply(at(0, 0.3, 0))); b.add(stone, box(1.5, 1.9, 0.5), m.clone().multiply(at(0, 1.35, 0)));
    for (let i = 0; i < 7; i++) b.add(flame, new THREE.ConeGeometry(0.09, 0.55 + 0.3 * sin(i * 0.52), 5), m.clone().multiply(at(-0.33 + i * 0.11, 1.55, 0.27, 0, 0, (3 - i) * 0.17))); b.add(flame, new THREE.SphereGeometry(0.19, 12, 10), m.clone().multiply(at(0, 1.2, 0.25))); }
  for (let i = 0; i < 9; i++) { const k = 0.2 + floor(i / 2) * 0.16, o = 5 + (i % 2) * 4.4, x = 5 - 41 * k + 0.52 * o, z = -138 + 25 * k + 0.85 * o, y = ground(x, z); b.add(iron, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), at(x, y + 1.3, z)); b.add(shade[i % 3], new THREE.ConeGeometry(1.7, 0.6, 8, 1, true), at(x, y + 2.7, z, i)); b.add(pale, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 18), at(x, y + 0.76, z)); for (const k of [0, 2.1, 4.2]) b.add(wood, box(0.42, 0.06, 0.42), at(x + sin(k) * 0.95, y + 0.45, z + cos(k) * 0.95, k)); }
  { const x = 188, z = 101, y = ground(x, z), sky = std({ color: "#3f86dd", roughness: 0.5 }), sun = std({ color: "#f2c13a", roughness: 0.5 });
    for (const [a, c] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) b.add(red, box(0.14, 3.2, 0.14), at(x + a, y + 1.6, z + c));
    b.add(sun, box(2, 0.12, 2), at(x, y + 1.7, z)); b.add(sky, new THREE.ConeGeometry(1.7, 1.1, 4), at(x, y + 3.6, z, PI / 4)); b.add(sun, box(0.8, 0.1, 3.8), at(x, y + 0.85, z + 2.6, 0, 0.46));
    for (const k of [-2.4, 2.4]) for (const o of [-0.8, 0.8]) b.add(sky, box(0.1, 2.9, 0.1), at(x + 9 + k, y + 1.35, z + o, 0, -o * 0.3)); b.add(sky, box(5, 0.1, 0.1), at(x + 9, y + 2.7, z));
    for (const k of [-1, 1]) { b.add(red, box(0.6, 0.06, 0.3), at(x + 9 + k, y + 0.6, z)); for (const o of [-0.25, 0.25]) b.add(iron, box(0.02, 2.1, 0.02), at(x + 9 + k + o, y + 1.65, z)); } }
  // La casa dell'acqua, accanto alla rotatoria.
  { const x = 180.3, z = 56.6, e = spotAt(locate(x, z).s), m = at(x, ground(x, z), z, atan2(e.x - x, e.z - z)), blue = std({ color: "#2f86c4", roughness: 0.5 }), water = std({ map: painted(512, 128, (c) => { c.fillStyle = "#1f6fae"; c.fillRect(0, 0, 512, 128); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "800 62px system-ui, sans-serif"; c.fillText("CASA DELL'ACQUA", 256, 68, 480); }, own) });
    b.add(pale, box(2.4, 2.3, 1.5), m.clone().multiply(at(0, 1.15, 0))); b.add(blue, box(3, 0.16, 2.4), m.clone().multiply(at(0, 2.75, 0.2))); b.add(blue, box(1.5, 1, 0.06), m.clone().multiply(at(0, 1.2, 0.76))); b.add(dark, box(0.9, 0.5, 0.08), m.clone().multiply(at(0, 1.1, 0.78))); flat.add(water, new THREE.PlaneGeometry(2.3, 0.56), m.clone().multiply(at(0, 2.25, 0.78))); }
  // Il campanile della chiesa di Cristo Re, che si vede dalla statale.
  { const x = 59, z = -183, y = ground(x, z) + 22; b.add(plaster, box(4.4, 5, 4.4), at(x, y, z, 0.1)); for (const a of [0, PI / 2]) b.add(dark, box(1.4, 2.6, 4.5), at(x, y + 0.3, z, 0.1 + a)); b.add(tiles, new THREE.ConeGeometry(3.7, 3.4, 4), at(x, y + 4.2, z, PI / 4 + 0.1)); b.add(iron, box(0.12, 1.6, 0.12), at(x, y + 6.6, z)); b.add(iron, box(0.9, 0.12, 0.12), at(x, y + 6.8, z)); }

  // --- Un olivo in mezzo alla rotatoria grande, e cipressi attorno ---
  { const o = ROUNDS[0], y = ground(o.x, o.z) + 1.2; plant("frondoso", at(o.x, y, o.z, 0, 0, 0, 1.5)); for (let k = 0; k < 6; k++) plant("cipresso", at(o.x + sin(k * 1.047) * 5, y - 0.4, o.z + cos(k * 1.047) * 5, 0, 0, 0, 0.6)); }
}

export const CAMUCIA: Place = {
  town, far, name: "Camucia", draw, rise, scenery, trees: limes,
  map: { x: -280, z: -240, w: 560, h: 440, px: 3.65, cells: 110 }, walk: { wide: 1.7, high: 0.13 }, lane: "#68676b",
  zebra: [172, 300, 428, 548, 800, 962, 1142], flags: [262, 290, 322, 446, 492, 836, 868, 908, 940],
  lamp: (s) => (s > 290 && s < 560 ? "globi" : "strada"),
  // Lungo il tumulo c'è il fosso.
  cars: (s, side) => !(s > 655 && s < 780 && side < 0),
  tree(x, z, i) {
    const pinetina = x > 0 && x < 60 && z > 105, villa = x > 5 && x < 105 && z > -80 && z < 30;
    return hypot(x - HEART[0], z - HEART[1]) < 40 ? "frondoso" : pinetina ? "pino" : villa && i % 3 === 0 ? "cipresso" : i % 9 === 0 ? "cipresso" : i % 7 === 0 ? "pino" : "frondoso";
  },
  // In basso campi, a mezza costa olivi, in alto bosco; in cima la fortezza del Girifalco.
  bands: [14, 300], fort: [900, 1900, -2700, -1700],
};
