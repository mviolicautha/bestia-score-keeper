/**
 * Cortona per chi corre: via Nazionale lastricata, piazza della Repubblica con il Comune e la loggetta, porta Sant'Agostino in
 * fondo a via Guelfa, le mura sopra via Gioco del Pallone, il monumento a Garibaldi sul belvedere, e laggiù il Trasimeno.
 */
import * as THREE from "three";
import { at, Batch, box, dice, grain, lathe, mesh, painted } from "@/sparatutto/scena3d/batch";
import { comune, loggetta } from "@/sparatutto/scena3d/monumenti";
import { masonry, mixed, quad, rootedOn, type P } from "@/sparatutto/scena3d/muri";
import * as far from "../cortona/dintorni";
import * as town from "../cortona/paese";
import type { Kit, Place } from "./citta";

const { PI, sin, cos, min, max, hypot, atan2, round } = Math;
/** La piazza dello sparatutto nelle misure di qui. */
const SQUARE = { x: -37.6, z: -120.7 } as const;
const STAIR = { x: -4, z: -7.9, turn: 1.068, half: 5.25, run: 9.2, landing: 2.5, high: 4.2, steps: 24 } as const;
/** Il monumento a Garibaldi, in mezzo al suo giardino; e a che metro del giro si passa sotto alla porta. */
const HERO = { x: 158.5, z: 4 } as const, GATE = 378;

/** Il lastricato della piazza e il giardino del monumento, nel disegno del terreno. */
function draw(c: CanvasRenderingContext2D) {
  const d = dice(12);
  c.save(); c.beginPath(); c.arc(-38, -121, 27, 0, 7); c.clip();
  c.fillStyle = "#6a6157"; c.fillRect(-70, -150, 64, 58); c.translate(-38, -121); c.rotate(0.45);
  for (let j = -30; j < 30; j++) for (let i = -20; i < 20; i++) { c.fillStyle = `hsl(${32 + d() * 12} ${8 + d() * 8}% ${50 + d() * 11}%)`; c.fillRect(i * 1.5 + (j % 2) * 0.7, j + 0.06, 1.4, 0.88); }
  c.restore();
  c.fillStyle = "#cdbb94"; c.beginPath(); c.ellipse(HERO.x, HERO.z - 2, 6.4, 13, 0, 0, 7); c.fill();
  c.fillStyle = "#7d9a4a"; c.beginPath(); c.arc(HERO.x, HERO.z, 5.4, 0, 7); c.fill();
}

function scenery({ own, track: { ground, spotAt }, group, b, flat, std, clear, paint }: Kit) {
  const { rock, iron, wood, red, pale, green, dark } = paint, r = dice(91);
  const stone = std({ map: painted(256, 256, (c) => { c.fillStyle = "#a89b85"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 31, 160, 0.14, 0.14); }, own) }), gold = std({ color: "#c99a3a", metalness: 0.8, roughness: 0.3 });
  const { merlons, arched } = masonry(b, stone, rock);

  // --- Piazza della Repubblica: la stessa dello sparatutto, spostata qui ---
  {
    const solid = new Batch(), thin = new Batch(), tools = { own, b: solid, flat: thin, stone, gold, face: paint.face, rock, tiles: paint.tiles, wood, dark, glowing: paint.glowing }, walls = masonry(solid, stone, rock);
    const here = (x: number, z: number) => ground(x + SQUARE.x, z + SQUARE.z), foot = min(...[-1, -0.5, 0, 0.5, 1].map((k) => here(STAIR.x + cos(STAIR.turn) * STAIR.half * k, STAIR.z - sin(STAIR.turn) * STAIR.half * k))), crown = foot + STAIR.high + 14.4, shops = here(17, -6);
    comune(tools, STAIR, { foot, crown, street: here(-18.6, -5.45) });
    // Gli altri tre muri del Comune, e il tetto dietro ai merli.
    const body: P[] = [[-17.1, -8.3], [-11.7, -18.1], [-15.4, -20.4], [-20.7, -10.4]];
    body.slice(1).forEach((p, i) => { const q = body[(i + 2) % 4], long = hypot(q[0] - p[0], q[1] - p[1]); solid.add(rock, quad(p, q, foot - 1, crown, [0, 0, long, crown - foot + 1])); walls.merlons(p, q, crown, 0.85); });
    solid.add(rock, new THREE.ShapeGeometry(new THREE.Shape(body.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-PI / 2), at(0, crown + 0.2, 0));
    // I parapetti della scalinata.
    for (const k of [-1, 1]) { const long = hypot(STAIR.run, STAIR.high), m = at(STAIR.x, foot, STAIR.z, STAIR.turn).multiply(at(k * (STAIR.half + 0.25), STAIR.high / 2 + 0.3, -STAIR.run / 2, 0, atan2(STAIR.high, STAIR.run))); solid.add(rock, box(0.5, 1.3, long), m); solid.add(stone, box(0.64, 0.14, long + 0.1), m.clone().multiply(at(0, 0.7, 0))); }
    loggetta(tools, { shops, deck: shops + 4.9, ridge: shops + 9, side: [[20.1, -13.8], [22.7, -2.7], [25.4, 4.1]] }, rootedOn(here));
    const square = new THREE.Group(); square.add(solid.build(own), thin.build(own, { cast: false })); square.position.set(SQUARE.x, 0, SQUARE.z); group.add(square);
  }
  // I tavolini dei caffè, tra la scalinata e la loggetta.
  const cloths = ["#b8352c", "#f1e6cd", "#2f6b4f"].map((color) => std({ color, side: THREE.DoubleSide }));
  const table = (x: number, z: number, i: number) => {
    const y = ground(x, z), turn = r() * 3;
    b.add(iron, new THREE.CylinderGeometry(0.04, 0.04, 2.6, 8), at(x, y + 1.3, z)); b.add(cloths[i % 3], new THREE.ConeGeometry(1.55, 0.55, 8, 1, true), at(x, y + 2.65, z, turn)); b.add(pale, new THREE.CylinderGeometry(0.45, 0.45, 0.06, 18), at(x, y + 0.76, z));
    for (const k of [0, 2.1, 4.2]) { const [a, c] = [x + sin(k + turn) * 0.9, z + cos(k + turn) * 0.9]; b.add(wood, box(0.4, 0.06, 0.4), at(a, y + 0.45, c, k + turn)); b.add(wood, box(0.4, 0.5, 0.05), at(a, y + 0.72, c, k + turn).multiply(at(0, 0, 0.2))); b.add(wood, box(0.05, 0.45, 0.05), at(a, y + 0.22, c)); }
  };
  [[-34.5, -122.5], [-31, -120.5], [-35.5, -126.5], [-31.5, -125], [-27.5, -121.5]].forEach(([x, z], i) => table(x, z, i));

  // --- Porta Sant'Agostino: un arco nelle mura, e la pista ci passa sotto ---
  {
    const g = spotAt(GATE), y = ground(g.x, g.z), wide = g.left + g.right + 0.7, p = spotAt(GATE, g.right + 2.6), q = spotAt(GATE, -g.left - 2.6), long = hypot(q.x - p.x, q.z - p.z), a: P = [p.x, p.z], z: P = [q.x, q.z], top = y + 9.4, deep = 2.4;
    // Chi scende la vede dalla parte della città, chi si gira da fuori.
    arched(a, z, y, top, 1, min(wide, long - 2), wide / 2 + 3.1, deep); merlons(a, z, top, 0.9);
    const turn = atan2(-(z[1] - a[1]), z[0] - a[0]), m = at(a[0], 0, a[1], turn), R = min(wide, long - 2) / 2, ring = new THREE.Shape();
    ring.absarc(0, 0, R + 0.32, 0, PI, false); ring.absarc(0, 0, R, PI, 0, true);
    b.add(stone, new THREE.ExtrudeGeometry(ring, { depth: 0.12, bevelEnabled: false, curveSegments: 16 }), m.clone().multiply(at(long / 2, y + wide / 2 + 3.1 - R, -deep - 0.1)));
    b.add(stone, box(1.1, 1.3, 0.14), m.clone().multiply(at(long / 2, top - 0.75, 0.05)));
    const sign = std({ map: painted(512, 96, (c) => { c.fillStyle = "#f1ede2"; c.fillRect(0, 0, 512, 96); c.strokeStyle = "#2b3d5c"; c.lineWidth = 5; c.strokeRect(7, 7, 498, 82); c.fillStyle = "#1f2f4d"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 46px Georgia, serif"; c.fillText("PORTA SANT'AGOSTINO", 256, 51, 470); }, own) });
    for (const [k, o] of [[0, 0.03], [PI, -deep - 0.03]]) flat.add(sign, new THREE.PlaneGeometry(2.6, 0.5), m.clone().multiply(at(1.5, y + 3, o, k)));
  }

  // --- Le mura: fuori alte, dentro fanno da parapetto ---
  for (const row of town.RAMPART) {
    const pts: P[] = [];
    for (let i = 0; i < row.length; i += 2) if (Math.abs(row[i]) < 238 && Math.abs(row[i + 1]) < 198) pts.push([row[i], row[i + 1]]);
    if (pts.length < 2) continue;
    const side = pts.map((p, i): P => { const a = pts[max(0, i - 1)], z = pts[min(pts.length - 1, i + 1)], l = hypot(z[0] - a[0], z[1] - a[1]) || 1; return [-(z[1] - a[1]) / l, (z[0] - a[0]) / l]; });
    const ends = pts.map((p, i) => [-4, 4].map((k) => ground(p[0] + side[i][0] * k, p[1] + side[i][1] * k))), raw = ends.map(([a, c]) => max(max(a, c) + 1.3, min(a, c) + 4.8)), tops = raw.map((_, i) => { const near = raw.slice(max(0, i - 4), i + 5); return near.reduce((m, v) => m + v, 0) / near.length; });
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]], long = hypot(q[0] - p[0], q[1] - p[1]), low = min(...ends[i], ...ends[i + 1]) - 1.2, face = (k: number): [P, P] => [[p[0] + side[i][0] * k, p[1] + side[i][1] * k], [q[0] + side[i + 1][0] * k, q[1] + side[i + 1][1] * k]];
      for (const k of [-0.5, 0.5]) { const [a, z] = face(k); b.add(rock, mesh([a[0], low, a[1], z[0], low, z[1], z[0], tops[i + 1], z[1], a[0], low, a[1], z[0], tops[i + 1], z[1], a[0], tops[i], a[1]], [run, low, run + long, low, run + long, tops[i + 1], run, low, run + long, tops[i + 1], run, tops[i]])); }
      const c = mixed(p, q, 0.5); b.add(stone, box(1.16, 0.22, long + 0.12), at(c[0], (tops[i] + tops[i + 1]) / 2 + 0.06, c[1], atan2(q[0] - p[0], q[1] - p[1]), -atan2(tops[i + 1] - tops[i], long)));
      run += long;
    }
    // In cima a ogni pezzo un pilastro.
    for (const i of [0, pts.length - 1]) { const [x, z] = pts[i], low = min(...ends[i]) - 1.2; b.add(rock, box(1.5, tops[i] + 0.5 - low, 1.5), at(x, (tops[i] + 0.5 + low) / 2, z)); b.add(stone, box(1.8, 0.24, 1.8), at(x, tops[i] + 0.55, z)); }
  }

  // --- Piazza Garibaldi: l'obelisco nell'aiuola, le panchine, la balaustra sul belvedere ---
  {
    const { x, z } = HERO, y = ground(x, z), turn = atan2(1, 0.3), m = at(x, y, z, turn), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v)), marble = std({ color: "#ded6c6", roughness: 0.6 });
    for (const [w, h, o] of [[4.4, 0.3, 0.1], [3.5, 0.3, 0.38], [2.3, 1.9, 1.45], [2.6, 0.22, 2.5]]) b.add(w > 3 ? stone : marble, box(w, h, w), on(0, o, 0));
    b.add(marble, new THREE.CylinderGeometry(0.62, 1.12, 6.6, 4).rotateY(PI / 4), on(0, 5.9, 0)); b.add(marble, new THREE.ConeGeometry(0.62, 0.8, 4).rotateY(PI / 4), on(0, 9.6, 0));
    for (const k of [0, PI]) { b.add(gold, new THREE.CylinderGeometry(0.55, 0.55, 0.1, 24).rotateX(PI / 2), on(0, 4, 0, k).multiply(at(0, 0, 0.92, 0, -0.07))); const plate = std({ map: painted(512, 256, (c) => { c.fillStyle = "#ded6c6"; c.fillRect(0, 0, 512, 256); grain(c, 512, 256, 4, 60, 0.06, 0.05); c.fillStyle = "#5b4a35"; c.textAlign = "center"; c.font = "700 76px Georgia, serif"; c.fillText("A GIUSEPPE", 256, 112, 440); c.fillText("GARIBALDI", 256, 198, 440); }, own) }); flat.add(plate, new THREE.PlaneGeometry(1.9, 0.95), on(0, 1.5, 0, k).multiply(at(0, 0, 1.17))); }
    for (let i = 0; i < 46; i++) { const a = (i / 46) * PI * 2; b.add([red, pale, green][i % 3], new THREE.IcosahedronGeometry(i % 3 === 2 ? 0.24 : 0.16, 0), at(x + sin(a) * 3.9, ground(x + sin(a) * 3.9, z + cos(a) * 3.9) + 0.16, z + cos(a) * 3.9, i)); }
    for (const [dx, dz, a] of [[0, -9, 0], [0, -12.5, PI]]) { const q = at(x + dx, ground(x + dx, z + dz), z + dz, a); b.add(wood, box(1.9, 0.08, 0.5), q.clone().multiply(at(0, 0.46, 0))); b.add(wood, box(1.9, 0.5, 0.06), q.clone().multiply(at(0, 0.82, -0.26, 0, -0.15))); for (const k of [-0.75, 0.75]) b.add(iron, box(0.07, 0.46, 0.44), q.clone().multiply(at(k, 0.23, 0))); }
    const post = lathe([[0.1, 0], [0.06, 0.12], [0.11, 0.36], [0.05, 0.6], [0.1, 0.78]], 8), spot = (s: number): P => { const e = spotAt(s), p = spotAt(s, e.right + 1.3); return [p.x, p.z]; };
    for (let s = 758; s < 806; s += 3) { const [p, q] = [spot(s), spot(s + 3)]; if (!clear(...p, 0.6) || !clear(...q, 0.6)) continue; const [a, c] = [ground(...p), ground(...q)], long = hypot(q[0] - p[0], q[1] - p[1]), lean = -atan2(c - a, long), o = mixed(p, q, 0.5), way = atan2(q[0] - p[0], q[1] - p[1]);
      b.add(stone, box(0.4, 0.9, long + 0.1), at(o[0], (a + c) / 2 - 0.3, o[1], way, lean)); b.add(stone, box(0.36, 0.14, long + 0.1), at(o[0], (a + c) / 2 + 1.02, o[1], way, lean)); b.add(stone, box(0.42, 1.1, 0.42), at(p[0], a + 0.6, p[1], way));
      for (let k = 0, n = round(long / 0.42); k < n; k++) { const u = mixed(p, q, (k + 0.5) / n); b.add(stone, post.clone(), at(u[0], a + ((c - a) * (k + 0.5)) / n + 0.15, u[1])); } }
    post.dispose();
  }
}

export const CORTONA: Place = {
  town, far, name: "Cortona", draw, scenery,
  map: { x: -240, z: -200, w: 480, h: 400, px: 4.2, cells: 140 }, walk: { wide: 0.5, high: 0.03 }, lane: "#8b8377",
  // Botteghe in via Nazionale e in piazza, qualcuna in cima a via Guelfa.
  old: { trade: (s) => s < 200 || s > 838 },
  paved: [[0, 394], [838, 920]],
  zebra: [], flags: [20, 46, 72, 100, 186, 214, 244, 300, 330, 850],
  lamp: (s) => (s > 394 && s < 735 ? "strada" : "lanterna"),
  // Si parcheggia solo fuori dalle mura.
  cars: (s) => s > 400 && s < 735,
  tree: (x, z, i) => (hypot(x - HERO.x, z - HERO.z) < 9 ? "cipresso" : i % 4 === 0 ? "cipresso" : i % 9 === 0 ? "pino" : "frondoso"),
  // In basso la piana, a mezza costa gli olivi, sopra il paese il bosco.
  bands: [-190, 60],
};
