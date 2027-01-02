/**
 * Camucia intera, con gli stessi intonaci, tetti, pini e macchine di piazza Château-Chinon. Un paese non si disegna tutto insieme:
 * le case si fanno a zone cominciando da dove sta chi gioca, balconi e insegne solo lì attorno, e alberi e macchine li tengono i branchi.
 */
import * as THREE from "three";
import type { Solid } from "../arena";
import { CAMUCIA, ground, HEDGES, HOMES, isGate, LAMPS, PARKED, RAILS, SHOPS, SOLIDS, SQUARE, TREES, type Home } from "../mappe/camucia";
import type { What as YardWhat } from "../mappe/chinon";
import { at, Batch, box, dice, painted, type Own } from "./batch";
import { Herd, type Level, type One } from "./branco";
import { createCars, PAINTS, type Mat } from "./chinon-auto";
import { houseKit } from "./chinon-case";
import { createDay, createTools, createYard, lying } from "./chinon";
import { Crown, createPlants, crownsOf, trimmer } from "./chinon-verde";
import { createTownGround } from "./camucia-suolo";
import { grain } from "./piazza";

const { PI, sin, cos, atan2, hypot, max, min, round, floor, abs } = Math;
type C = CanvasRenderingContext2D;
/** Lato di una zona di case; fin dove si vedono i particolari, e quanto si prepara prima di cominciare. */
const ZONE = 64, CLOSE = 120, FIRST = 240;
/** Millesimi di secondo a fotogramma per costruire il resto del paese mentre si gioca. */
const SPARE = 4;

/** Le insegne: una riga ciascuna, con i colori di quel che si vende. */
const SIGNS: Record<string, readonly [string, string]> = { caffe: ["#3b2317", "#f3dcae"], gelato: ["#f7d7df", "#8d2f56"], pizza: ["#8f221b", "#fff3dc"], panino: ["#e3b04b", "#3f230f"], cura: ["#f2f5f1", "#16803c"], colpi: ["#1f3f78", "#ffffff"], negozio: ["#eeeae0", "#2b2d33"] };
const COLS = 4, ROWS = Math.ceil(SHOPS.length / COLS), SIGN = [512, 72] as const;
function signs(c: C) {
  SHOPS.forEach(({ name, sells }, i) => {
    const d = dice(i * 31 + 3), plain = sells === "negozio", [W, H] = SIGN, [ground, ink] = plain ? ([["#eeeae0", "#2b2d33"], ["#24303d", "#f1efe8"], ["#5b1f27", "#f4e6cf"], ["#dfe6df", "#24513a"], ["#2b2b2e", "#e6c069"]] as const)[floor(d() * 5)] : SIGNS[sells];
    c.save(); c.translate((i % COLS) * W, floor(i / COLS) * H); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    c.fillStyle = ground; c.fillRect(0, 0, W, H); c.strokeStyle = ink; c.globalAlpha = 0.5; c.lineWidth = 2; c.strokeRect(7, 7, W - 14, H - 14); c.globalAlpha = 1;
    c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle"; c.font = /Gioielleria|Pasticceria|Hotel|Trattoria|Osteria|Hostaria/.test(name) ? "italic bold 42px Georgia, serif" : "bold 38px Arial, sans-serif"; c.fillText(name, W / 2, H / 2 + 2, W - 44);
    c.restore();
  });
}
const stripes = (a: string, b: string) => (c: C) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? a : b; c.fillRect(i * 16, 0, 16, 64); } const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, "rgba(40,30,20,.0)"); g.addColorStop(1, "rgba(40,30,20,.22)"); c.fillStyle = g; c.fillRect(0, 0, 128, 64); };

export function createTown(own: Own) {
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }));
  const soil = createTownGround(own), kit = houseKit(own, std, true), cars = createCars(own, std), plants = createPlants(own, std), dark = std({ color: "#1f2a17" }), lie = lying(ground);
  group.add(soil.group);

  // --- Piazza Château-Chinon, com'è ---
  const yard = createYard(own, { std, kit, plants, cars, open: isGate });
  group.add(yard.group);

  // --- Le case ---
  interface Zone { x: number; z: number; homes: { h: Home; seed: number }[]; shops: number[]; near: THREE.Group | null }
  const zones = new Map<string, Zone>(), zoneAt = (x: number, z: number) => { const i = floor(x / ZONE), j = floor(z / ZONE), k = `${i},${j}`; let q = zones.get(k); if (!q) zones.set(k, (q = { x: (i + 0.5) * ZONE, z: (j + 0.5) * ZONE, homes: [], shops: [], near: null })); return q; };
  HOMES.forEach((h, i) => zoneAt(h.x, h.z).homes.push({ h, seed: i + 1 }));
  SHOPS.forEach((s, i) => zoneAt(s.x, s.z).shops.push(i));
  const list = [...zones.values()], rough = new Set(list), fancy = new Set(list);
  const walls = (q: Zone) => { rough.delete(q); const b = new Batch(), soffit = new Batch(); for (const { h, seed } of q.homes) kit.house(h, seed, b, null, soffit); group.add(b.build(own, { cast: false })); const g = soffit.build(own, { cast: false }); group.add(g); };

  // --- Botteghe: insegna, tenda e la croce delle farmacie ---
  const board = std({ map: painted(SIGN[0] * COLS, SIGN[1] * ROWS, signs, own), roughness: 0.5 }), iron = std({ color: "#3a3d3f", metalness: 0.5, roughness: 0.5 }), cross = std({ color: "#1fae5a", emissive: "#12b455", emissiveIntensity: 0.9 });
  const awnings = ([["#b8352c", "#f1ece0"], ["#2f6b4f", "#f1ece0"], ["#31568f", "#f1ece0"], ["#c98b2f", "#f4ead2"]] as const).map(([a, b]) => std({ map: painted(128, 64, stripes(a, b), own), side: THREE.DoubleSide, roughness: 0.85 }));
  /** La casa che ha la bottega qui: le insegne stanno tra la soglia e il primo piano. */
  const floorOf = (x: number, z: number) => {
    let best = 4, pick: Home | null = null;
    for (const h of HOMES) { if (h.zero === undefined || hypot(h.x - x, h.z - z) > h.r + 4) continue; h.at.forEach(([a, b], i) => { const [c, e] = h.at[(i + 1) % h.at.length], l = hypot(c - a, e - b) || 1, k = min(1, max(0, ((x - a) * (c - a) + (z - b) * (e - b)) / (l * l))), d = hypot(x - a - (c - a) * k, z - b - (e - b) * k); if (d < best) { best = d; pick = h; } }); }
    return { zero: (pick as Home | null)?.zero ?? ground(x, z), first: (pick as Home | null)?.first ?? 3.5 };
  };
  const shop = (b: Batch, i: number) => {
    const s = SHOPS[i], { zero, first } = floorOf(s.x, s.z), y = zero, wide = min(s.wide - 0.3, 5.6), L = (a: number, h: number, c: number, ry = 0, rx = 0) => at(s.x, y, s.z, s.turn).multiply(at(a, h, c, ry, rx)), top = min(first, 3.6) - 0.42, tall = (wide * SIGN[1]) / SIGN[0];
    const face = new THREE.PlaneGeometry(wide, tall), uv = face.attributes.uv, u = i % COLS, v = floor(i / COLS);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (u + 0.004 + uv.getX(k) * 0.992) / COLS, 1 - (v + 1 - uv.getY(k)) / ROWS);
    b.add(iron, box(wide + 0.08, tall + 0.08, 0.1), L(0, top, 0.06)); b.add(board, face, L(0, top, 0.118));
    if (s.sells === "cura") for (const k of [0, PI]) { const M = (x: number, h: number) => L(wide / 2 + 0.1, top + 0.75, 0.62, PI / 2 + k).multiply(at(x, h, 0.03)); b.add(cross, box(0.72, 0.24, 0.03), M(0, 0)); b.add(cross, box(0.24, 0.72, 0.03), M(0, 0)); }
    if (["caffe", "gelato", "pizza", "panino"].includes(s.sells)) {
      // La tenda a braccio: esce in giù dal muro, sotto all'insegna.
      const out = 1.5, drop = 0.42, h = top - tall / 2 - 0.1, cloth = awnings[i % 4], run = hypot(out, drop);
      b.add(cloth, new THREE.PlaneGeometry(wide, run), L(0, h - drop / 2, 0.06 + out / 2).multiply(at(0, 0, 0, 0, atan2(drop, out) - PI / 2)));
      b.add(cloth, new THREE.PlaneGeometry(wide, 0.2), L(0, h - drop - 0.1, 0.06 + out));
      for (const k of [-1, 1]) b.add(iron, box(0.035, 0.035, run), L((k * wide) / 2, h - drop / 2 - 0.03, 0.06 + out / 2, 0, atan2(drop, out)));
    }
  };

  // --- La stazione, la chiesa e il suo campanile ---
  const zinc = std({ color: "#a4aaad", metalness: 0.6, roughness: 0.45 }), stone = std({ color: "#cdbfa4" }), blue = std({ map: painted(512, 80, (c) => { c.fillStyle = "#123f8c"; c.fillRect(0, 0, 512, 80); c.fillStyle = "#fff"; c.font = "bold 46px Arial, sans-serif"; c.textAlign = "center"; c.fillText("CAMUCIA - CORTONA", 256, 56, 480); }, own), roughness: 0.4 }), hole = std({ color: "#3b332c" }), gravel = std({ color: "#b9b4a8", map: painted(128, 128, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128); grain(c, 128, 128, 9, 90, 0.12, 0.12); }, own) });
  const mark = new Batch();
  const sideOf = (h: Home, i: number) => { const [x, z] = h.at[i], [a, b] = h.at[(i + 1) % h.at.length]; return { x: (x + a) / 2, z: (z + b) / 2, long: hypot(a - x, b - z), turn: atan2(-(b - z), a - x) }; };
  for (const h of HOMES) if (h.kind === "stazione") h.at.forEach((_, i) => {
    const s = sideOf(h, i), L = (a: number, y: number, c: number, ry = 0) => at(s.x, h.base, s.z, s.turn).multiply(at(a, y, c, ry));
    mark.add(blue, new THREE.PlaneGeometry(4.6, 0.72), L(0, s.long > 20 ? 5.1 : 4.6, 0.05));
    mark.add(stone, box(s.long + 0.3, 0.22, 0.24), L(0, 4.3, 0.06)); mark.add(stone, box(s.long + 0.3, 0.5, 0.16), L(0, 0.25, 0.04));
    if (s.long < 20) return;
    // Da una parte e dall'altra la pensilina, appesa al muro.
    mark.add(zinc, box(s.long - 2, 0.1, 2.4), L(0, 3.7, 1.25)); mark.add(iron, box(s.long - 2, 0.24, 0.08), L(0, 3.68, 2.45)); for (let a = -s.long / 2 + 2; a < s.long / 2 - 1; a += 3.4) mark.add(iron, box(0.06, 0.06, 2.6), L(a, 4.05, 1.2).multiply(at(0, 0, 0, 0, 0.28)));
  });
  for (const h of HOMES) if (h.kind === "chiesa") {
    const tower = h.high > 15, sides = h.at.map((_, i) => sideOf(h, i)).filter((s) => s.long > 4).sort((a, b) => a.long - b.long);
    if (tower) for (const s of sides) { const L = (a: number, y: number, c: number) => at(s.x, h.base, s.z, s.turn).multiply(at(a, y, c)); for (const a of [-0.9, 0.9]) { mark.add(hole, box(1, 2.6, 0.06), L(a, h.high - 3.2, 0.02)); mark.add(hole, new THREE.CylinderGeometry(0.5, 0.5, 0.06, 16).rotateX(PI / 2), L(a, h.high - 1.9, 0.02)); } for (const y of [h.high - 5.2, h.high - 0.5, 7]) mark.add(stone, box(s.long + 0.3, 0.24, 0.2), L(0, y, 0.06)); mark.add(hole, new THREE.CircleGeometry(0.7, 24), L(0, h.high - 7, 0.03)); }
    const [x, z] = [h.x, h.z], y = h.base + h.high + (tower ? 1 : 2);
    for (const [w, t, up] of [[0.12, 1.7, 0.85], [0.9, 0.12, 1.15]] as const) mark.add(iron, box(w, t, 0.12), at(x, y + up, z, 0.3));
  }
  // Binari, marciapiedi della stazione e la linea elettrica.
  const rail = std({ color: "#7a6456", metalness: 0.5, roughness: 0.5 });
  for (const line of RAILS) for (let i = 1; i < line.length; i++) {
    const [[x, z], [a, b]] = [line[i - 1], line[i]], all = hypot(a - x, b - z), turn = atan2(a - x, b - z), n = Math.ceil(all / 24);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n, px = x + (a - x) * u, pz = z + (b - z) * u;
      if (hypot(px + 900, pz - 60) > 620 || px < -1216) continue;
      const p = lie(px, pz, turn, all / n / 2);
      for (const o of [-0.72, 0.72]) mark.add(rail, box(0.08, 0.16, all / n + 0.1), p.clone().multiply(at(o, 0.09, 0)));
      if (k % 2 || CAMUCIA.inside(px + cos(turn) * 3, pz - sin(turn) * 3)) continue;
      const q = at(px, ground(px, pz), pz, turn), M = (x: number, y: number, z: number, rz = 0) => q.clone().multiply(at(x, y, z, 0, 0, rz));
      mark.add(zinc, new THREE.CylinderGeometry(0.1, 0.15, 7.4, 8), M(3, 3.7, 0)); mark.add(zinc, box(3.4, 0.07, 0.07), M(1.5, 6.4, 0, 0.16)); mark.add(zinc, box(3.2, 0.05, 0.05), M(1.6, 5.7, 0));
      if (k + 2 < n) for (const y of [5.6, 6.5]) mark.add(iron, box(0.02, 0.02, (all / n) * 2), M(0, y, all / n));
    }
  }
  const track = { x: -974.5, z: 31, turn: atan2(-955.4 + 942, 7.7 - 33.6) + PI };
  mark.add(gravel, box(4.6, 0.5, 130), at(track.x + 4.6, ground(track.x, track.z) + 0.05, track.z, track.turn));
  group.add(mark.build(own, { cast: false }));

  // --- Piazza Sergardi ---
  const plaza = new Batch(), flat = new Batch(), leaves = new Crown(), clip = trimmer(leaves, dark), tools = createTools(own, std, cars, clip, flat), terracotta = std({ color: "#a86a4b" });
  for (const s of SOLIDS) {
    if (hypot(s.x - SQUARE.x, s.z - SQUARE.z) > 60 || !["panchina", "banco", "tenda", "fioriera"].includes(s.what)) continue;
    if (s.what !== "fioriera") { tools.put(plaza, s as Solid<YardWhat>); continue; }
    if (s.shape !== "box") continue;
    const L = (x: number, y: number, z: number) => at(s.x, s.base, s.z, s.turn).multiply(at(x, y, z));
    plaza.add(stone, box(1.5, 0.62, 1.5), L(0, 0.31, 0)); plaza.add(terracotta, box(1.56, 0.1, 1.56), L(0, 0.66, 0));
    leaves.ball(dice(abs(round(s.x * 9 + s.z * 5)) + 1), [s.x, s.base + 0.95, s.z], [0.62, 0.42, 0.62], 34, 0.42);
  }
  group.add(plaza.build(own), flat.build(own, { cast: false }), leaves.build(own, plants.mats.oak, true));

  // --- Branchi: alberi, macchine, lampioni, siepi e muretti ---
  const herds: Herd[] = [], herd = (ones: readonly One[], levels: readonly Level[], most?: number) => { if (!ones.length) return; const h = new Herd(ones, levels, own, most); herds.push(h); group.add(h.group); };
  const baked = (b: Batch, cast = true): Level["parts"][number][] => b.build(own).children.map((o) => ({ geometry: (o as THREE.Mesh).geometry, material: (o as THREE.Mesh).material as THREE.Material, cast }));
  const grown = (set: ReturnType<typeof crownsOf>, kinds: readonly ("pine" | "oak" | "lime")[]) => kinds.map((k) => ({ geometry: set[k].build(own, plants.mats[k], true).geometry, material: plants.mats[k] }));
  const SIZE = 10;
  const species = { p: "pine", c: "oak", s: "oak", f: "lime" } as const;
  for (const kind of ["p", "c", "s", "f"] as const) for (const v of [0, 1]) {
    const all = TREES.filter((t, i) => t.kind === kind && i % 2 === v), leaf = species[kind];
    const plant = (n: number) => {
      const b = new Batch(), set = crownsOf(), d = dice(v * 7 + 11);
      if (kind === "p") plants.umbrella(b, 0, 0, 0, SIZE, v + 3, set, n);
      else if (kind === "c") { b.add(dark, new THREE.CylinderGeometry(0.1, 0.16, 2, 6), at(0, 0.8, 0)); set.oak.ball(d, [0, SIZE * 0.52, 0], [SIZE * 0.085, SIZE * 0.47, SIZE * 0.085], n * 7, SIZE * 0.1); }
      else plants.tree(b, 0, 0, 0, SIZE, kind === "s", v + 5, set, n);
      return [...baked(b), ...grown(set, [leaf])];
    };
    const puff = (n: number, size: number) => {
      const b = new Batch(), set = crownsOf(), d = dice(v * 5 + 3), ball = set[leaf];
      b.add(dark, new THREE.CylinderGeometry(0.16, 0.24, SIZE * 0.5, 5, 1, true), at(0, SIZE * 0.24, 0));
      if (kind === "p") ball.ball(d, [0, SIZE * 0.83, 0], [SIZE * 0.36, SIZE * 0.13, SIZE * 0.36], n, SIZE * size); else if (kind === "c") ball.ball(d, [0, SIZE * 0.52, 0], [SIZE * 0.07, SIZE * 0.45, SIZE * 0.07], n, SIZE * size * 0.62); else ball.ball(d, [0, SIZE * 0.64, 0], [SIZE * 0.24, SIZE * 0.28, SIZE * 0.24], n, SIZE * size);
      return [...baked(b, false), ...grown(set, [leaf])];
    };
    herd(all.map((t, i) => ({ x: t.x, z: t.z, r: t.high * 0.45, place: at(t.x, ground(t.x, t.z), t.z, i * 2.4, 0, 0, t.high / SIZE) })), [{ to: 34, cast: true, parts: plant(kind === "p" ? 22 : 15) }, { to: 120, cast: false, parts: puff(42, 0.2) }, { to: 430, cast: false, parts: puff(13, 0.34) }], 900);
  }

  const tints = PAINTS.map((c) => new THREE.Color(c)), gloss = { roughness: 0.24, metalness: 0.25, envMapIntensity: 1.5 }, paint = std({ color: "#ffffff", ...gloss }), sketch = std({ color: "#ffffff", vertexColors: true, roughness: 0.35, metalness: 0.15, envMapIntensity: 1.2 }), sketches = cars.sketches();
  own.push(...sketches);
  // Dentro piazza Château-Chinon le macchine sono quelle che ci sono sempre state.
  const parked = [...PARKED, ...SOLIDS.filter((s) => (s.what === "auto" || s.what === "furgone") && hypot(s.x, s.z) < 90).map((s) => ({ x: s.x, z: s.z, turn: s.shape === "box" ? s.turn : 0, look: s.what === "furgone" ? 100 + (s.look ?? 0) : s.look ?? 0 }))].filter((p, i, a) => a.findIndex((q) => abs(q.x - p.x) < 0.01 && abs(q.z - p.z) < 0.01) === i);
  cars.models.forEach((parts, m) => {
    const van = m === cars.models.length - 1, mine = parked.filter((p) => (p.look >= 100 ? van : !van && p.look % (cars.models.length - 1) === m)), sorted = new Map<Mat, Batch>();
    for (const [mat, g] of parts) { if (!sorted.has(mat)) sorted.set(mat, new Batch()); sorted.get(mat)!.add(mat === "vernice" ? paint : cars.mats[mat], g.clone()); }
    const close = [...sorted].flatMap(([mat, b]) => baked(b, mat === "vernice" || mat === "gomma").map((p) => ({ ...p, tinted: mat === "vernice" })));
    herd(mine.map((p) => ({ x: p.x, z: p.z, r: 2.8, place: lie(p.x, p.z, p.turn, van ? 1.8 : 1.3), tint: van ? tints[p.look % 3 === 2 ? 1 : 0] : tints[cars.hue(p.look)] })), [{ to: 32, cast: true, parts: close }, { to: 260, cast: false, parts: [{ geometry: sketches[m], material: sketch, tinted: true }] }], 260);
  });

  const lamp = new Batch(), bulb = new Batch();
  tools.street(lamp, bulb, at());
  herd(LAMPS.map((l) => ({ x: l.x, z: l.z, r: 4, place: at(l.x, ground(l.x, l.z), l.z, l.turn) })), [{ to: 90, cast: true, parts: [...baked(lamp), ...baked(bulb, false)] }, { to: 260, cast: false, parts: baked((() => { const b = new Batch(); b.add(zinc, box(0.12, 7.6, 0.12), at(0, 3.8, 0)); b.add(zinc, box(0.2, 0.12, 1.9), at(0, 7.66, 0.9)); return b; })()) }]);
  const hedge = (lush: number) => { const b = new Batch(), crown = new Crown(); trimmer(crown, dark)(b, (x, y, z) => at(x, y, z), 4.05, 1.25, lush ? 0.9 : 1, 5); const set = lush ? [{ geometry: crown.build(own, plants.mats.oak, true).geometry, material: plants.mats.oak }] : []; if (!lush) own.push(crown.build([], plants.mats.oak, false).geometry); return [...baked(b), ...set]; };
  const green = HEDGES.filter((h) => h.green), low = HEDGES.filter((h) => !h.green), stand = (h: (typeof HEDGES)[number], i: number): One => { const [s, c] = [sin(h.turn), cos(h.turn)], dy = ground(h.x + c * 2, h.z - s * 2) - ground(h.x - c * 2, h.z + s * 2); return { x: h.x, z: h.z, r: 2.1, place: at(h.x, ground(h.x, h.z), h.z, h.turn + (i % 2) * PI, 0, atan2(dy, 4) * (i % 2 ? -1 : 1)) }; };
  herd(green.map(stand), [{ to: 60, cast: true, parts: hedge(1) }, { to: 220, cast: false, parts: hedge(0) }]);
  const fence = new Batch(), plain = new Batch();
  for (const b of [fence, plain]) { b.add(tools.concrete, box(4.06, 0.8, 0.2), at(0, 0.15, 0)); b.add(stone, box(4.06, 0.06, 0.28), at(0, 0.57, 0)); }
  for (const y of [0.68, 0.98]) fence.add(tools.fence, box(4.05, 0.035, 0.035), at(0, y, 0)); for (let i = 0; i < 27; i++) fence.add(tools.fence, box(0.016, 0.4, 0.016), at(-1.95 + i * 0.15, 0.8, 0));
  herd(low.map(stand), [{ to: 55, cast: true, parts: baked(fence) }, { to: 200, cast: false, parts: baked(plain) }]);

  const details = (q: Zone) => { fancy.delete(q); const b = new Batch(); for (const { h, seed } of q.homes) kit.house(h, seed, null, b, null); for (const i of q.shops) shop(b, i); q.near = b.build(own, { cast: false }); group.add(q.near); };
  const day = createDay(own, group, ground, [...cars.shiny, paint]);
  const from = (q: Zone, x: number, z: number) => hypot(q.x - x, q.z - z), nearest = (set: Set<Zone>, x: number, z: number, reach: number) => { let best = reach, pick: Zone | null = null; for (const q of set) { const d = from(q, x, z); if (d < best) { best = d; pick = q; } } return pick; };
  /** Fa una cosa di quelle che mancano, la più vicina; dice se ce n'era una. */
  const work = (x: number, z: number, dx: number, dz: number, walk: number, sight: number) => {
    if (soil.step(x, z, dx, dz, walk)) return true;
    const d = nearest(fancy, x, z, min(CLOSE, sight)); if (d) { details(d); return true; }
    const w = nearest(rough, x, z, sight); if (w) { walls(w); return true; }
    return false;
  };
  const gaze = { x: NaN, z: NaN, dx: 0, dz: 1, wide: 1 };
  return {
    group, ...day,
    /** Quello che serve per cominciare da qui. */
    begin(x: number, z: number) { while (work(x, z, 0, 0, 104, FIRST)); },
    update(me: THREE.Vector3, camera: THREE.PerspectiveCamera) {
      day.update(me, camera);
      const e = camera.matrixWorld.elements, x = e[12], z = e[14], l = hypot(e[8], e[10]) || 1, dx = -e[8] / l, dz = -e[10] / l, wide = min(1.5, Math.atan(Math.tan((camera.fov * PI) / 360) * max(1, camera.aspect) * 1.15) + 0.14);
      if (!(hypot(x - gaze.x, z - gaze.z) < 1.5 && dx * gaze.dx + dz * gaze.dz > 0.9985 && abs(wide - gaze.wide) < 0.01)) { Object.assign(gaze, { x, z, dx, dz, wide }); for (const h of herds) h.look(gaze); }
      const stop = performance.now() + SPARE;
      while (work(me.x, me.z, dx, dz, 116, 2000) && performance.now() < stop);
      for (const q of list) if (q.near) q.near.visible = from(q, me.x, me.z) < CLOSE + 25;
      yard.group.visible = hypot(me.x, me.z) < 420;
    },
  };
}
