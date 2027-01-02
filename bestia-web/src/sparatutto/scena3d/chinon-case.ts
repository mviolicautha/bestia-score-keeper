/** Le case attorno a piazza Château-Chinon: i condomini con i balconi, le villette, le scuole. Piante e altezze sono quelle vere, le facciate no. */
import * as THREE from "three";
import { place } from "../arena";
import { ground, SCHOOL } from "../mappe/chinon";
import { at, type Batch, box, dice, mesh, painted, upward, type Own } from "./batch";
import { HOUSES, type Kind } from "./chinon-dati";
import { grain } from "./piazza";

const { PI, sin, cos, min, max, hypot, atan2, round, floor } = Math;
type C = CanvasRenderingContext2D;
type P = readonly [number, number];
type Rect = readonly [number, number, number, number];
type Std = (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;

/** Gli intonaci, una riga per colore, e i pezzi di facciata, una colonna per pezzo. */
const PLASTER = ["#ddd2b6", "#d8bd94", "#cfa892", "#d8d5cb", "#c4a184", "#b5a892"] as const;
const PIECES = ["muro", "finestra", "chiusa", "balcone", "bagno", "garage", "portone", "aula"] as const;
/** In paese ci sono anche le botteghe, la chiesa di mattoni e la stazione gialla. */
const TOWN_PLASTER = [...PLASTER, "#b98a6a", "#e2c27e"] as const, TOWN_PIECES = [...PIECES, "vetrina", "serranda"] as const;
type Piece = (typeof TOWN_PIECES)[number];
const SIZE = 256;

function piece(c: C, what: Piece, seed: number, wall: string) {
  const d = dice(seed), S = SIZE, trim = "#cfc8ba";
  c.fillStyle = wall; c.fillRect(0, 0, S, S);
  grain(c, S, S, seed + 5, 60, 0.02, 0.025);
  // Il colo dell'acqua sotto ai davanzali e lo zoccolo sporco.
  const stain = (x: number, y: number, w: number) => { const g = c.createLinearGradient(0, y, 0, y + 70); g.addColorStop(0, "rgba(70,60,50,.16)"); g.addColorStop(1, "rgba(70,60,50,0)"); c.fillStyle = g; c.fillRect(x, y, w, 70); };
  const glass = (x: number, y: number, w: number, h: number) => { const g = c.createLinearGradient(x, y, x + w * 0.5, y + h); g.addColorStop(0, "#8fa5b3"); g.addColorStop(0.45, "#4c5b67"); g.addColorStop(1, "#2b343c"); c.fillStyle = g; c.fillRect(x, y, w, h); if (d() < 0.6) { c.fillStyle = "rgba(236,232,222,.34)"; c.fillRect(x + 3, y + 3, w * 0.24, h - 6); c.fillRect(x + w * 0.76 - 3, y + 3, w * 0.24, h - 6); } };
  const shutter = (x: number, y: number, w: number, h: number, ink: string) => { c.fillStyle = ink; c.fillRect(x, y, w, h); c.fillStyle = "rgba(30,24,18,.3)"; for (let k = y + 3; k < y + h; k += 5) c.fillRect(x, k, w, 1.4); };
  const window = (x: number, y: number, w: number, h: number, down: number, sill = true) => {
    c.fillStyle = "rgba(40,34,30,.35)"; c.fillRect(x - 3, y - 4, w + 6, h + 5);
    glass(x, y, w, h);
    c.fillStyle = "#f0ece2"; c.fillRect(x, y, w, 5); c.fillRect(x, y, 5, h); c.fillRect(x + w - 5, y, 5, h); c.fillRect(x + w / 2 - 4, y, 8, h); c.fillRect(x, y + h - 5, w, 5);
    if (down) shutter(x, y, w, h * down, d() < 0.5 ? "#a98f6c" : "#d8d2c2");
    c.fillStyle = "rgba(20,16,14,.28)"; c.fillRect(x, y, w, 7);
    if (sill) { c.fillStyle = trim; c.fillRect(x - 9, y + h, w + 18, 8); stain(x - 6, y + h + 8, w + 12); }
  };
  if (what === "finestra") window(82, 62, 92, 112, d() < 0.5 ? 0.3 : 0);
  if (what === "chiusa") window(82, 62, 92, 112, d() < 0.5 ? 1 : 0.7);
  if (what === "bagno") window(104, 62, 50, 76, d() < 0.4 ? 0.5 : 0);
  if (what === "balcone") window(70, 50, 116, 196, d() < 0.35 ? 0.9 : 0.16, false);
  if (what === "garage") { c.fillStyle = "#8d877b"; c.fillRect(22, 48, 212, 208); c.fillStyle = ["#8c6a48", "#7d8a86", "#a9a497"][floor(d() * 3)]; c.fillRect(30, 56, 196, 200); c.fillStyle = "rgba(20,18,16,.26)"; for (let y = 62; y < 256; y += 9) c.fillRect(30, y, 196, 2); c.fillRect(30, 56, 196, 10); }
  if (what === "portone") { c.fillStyle = trim; c.fillRect(70, 52, 116, 204); glass(80, 62, 96, 194); c.fillStyle = "#6d5a42"; c.fillRect(80, 62, 8, 194); c.fillRect(168, 62, 8, 194); c.fillRect(124, 62, 8, 194); c.fillRect(80, 62, 96, 8); c.fillRect(80, 150, 96, 8); c.fillStyle = "#b9a25a"; c.fillRect(136, 160, 4, 30); c.fillStyle = "#4f4b46"; c.fillRect(200, 120, 20, 34); }
  if (what === "vetrina") {
    c.fillStyle = "#3b3f44"; c.fillRect(10, 54, 236, 202);
    for (const [x, w] of [[18, 138], [162, 76]] as const) {
      const g = c.createLinearGradient(x, 60, x + w, 250); g.addColorStop(0, "#9fb0b8"); g.addColorStop(0.4, "#55636c"); g.addColorStop(1, "#39434a"); c.fillStyle = g; c.fillRect(x, 62, w, 190);
      // La merce, appena accennata dietro al vetro, e la luce accesa in alto.
      c.fillStyle = "rgba(255,236,196,.5)"; c.fillRect(x + 4, 66, w - 8, 9);
      if (w > 100) for (let i = 0; i < 9; i++) { c.fillStyle = ["rgba(214,120,84,.6)", "rgba(230,214,176,.6)", "rgba(116,150,120,.6)", "rgba(92,112,152,.6)"][i % 4]; const h = 18 + d() * 46; c.fillRect(x + 8 + i * 14, 236 - h, 11, h); }
      c.fillStyle = "rgba(255,255,255,.16)"; c.beginPath(); c.moveTo(x + w * 0.1, 252); c.lineTo(x + w * 0.5, 62); c.lineTo(x + w * 0.7, 62); c.lineTo(x + w * 0.3, 252); c.fill();
    }
    c.fillStyle = "#c9ccce"; c.fillRect(228, 150, 4, 34); c.fillStyle = "#8b857a"; c.fillRect(10, 244, 148, 12);
  }
  if (what === "serranda") { c.fillStyle = trim; c.fillRect(16, 50, 224, 206); c.fillStyle = "#a9adae"; c.fillRect(24, 58, 208, 198); for (let y = 58; y < 256; y += 8) { c.fillStyle = "rgba(40,44,48,.28)"; c.fillRect(24, y, 208, 2); c.fillStyle = "rgba(255,255,255,.16)"; c.fillRect(24, y + 3, 208, 2); } c.fillStyle = "#70757a"; c.fillRect(24, 58, 208, 12); c.fillRect(112, 244, 32, 5); }
  if (what === "aula") { window(14, 64, 108, 112, d() < 0.3 ? 0.25 : 0); window(134, 64, 108, 112, d() < 0.3 ? 0.25 : 0); }
}
const atlas = (own: Own, plaster: readonly string[], pieces: readonly Piece[]) => painted(SIZE * pieces.length, SIZE * plaster.length, (c) => plaster.forEach((wall, j) => pieces.forEach((p, i) => { c.save(); c.translate(i * SIZE, j * SIZE); c.beginPath(); c.rect(0, 0, SIZE, SIZE); c.clip(); piece(c, p, 7 + j * 37 + i * 5, wall); c.restore(); })), own);

/** Coppi: un disegno ogni due metri, `v` sale lungo la falda. */
const coppi = (c: C, seed: number) => { const d = dice(seed); c.fillStyle = "#6e3a27"; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) { const a = x * 25.6, g = c.createLinearGradient(a, 0, a + 25, 0), h = 14 + d() * 11, s = 38 + d() * 12, l = 40 + d() * 13; g.addColorStop(0, `hsl(${h} ${s}% ${l * 0.62}%)`); g.addColorStop(0.45, `hsl(${h} ${s}% ${l * 1.14}%)`); g.addColorStop(1, `hsl(${h} ${s}% ${l * 0.6}%)`); c.fillStyle = g; c.beginPath(); c.roundRect(a + 1, y * 32 - 3, 23, 35, [0, 0, 9, 9]); c.fill(); } grain(c, 256, 256, seed + 1, 40, 0.14, 0.1); };
/** Lamiera grecata. */
const ribs = (c: C, ink: string, seed: number) => { c.fillStyle = ink; c.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 32) { c.fillStyle = "rgba(0,0,0,.24)"; c.fillRect(x, 0, 5, 256); c.fillStyle = "rgba(255,255,255,.12)"; c.fillRect(x + 6, 0, 7, 256); } grain(c, 256, 256, seed, 50, 0.1, 0.06); };

/** Una casa da costruire: `base` se non poggia nel suo punto più basso, `sides` una lettera per lato (x attaccato a un'altra, m cieco, n finestre, b bottega). */
export interface Spec { kind: Kind | "industria" | "chiesa" | "stazione"; high: number; at: readonly P[]; base?: number; sides?: string; /** Dove comincia il piano terra, e quanto è alto: con le botteghe sta a livello della strada, e sotto resta lo zoccolo. */ zero?: number; first?: number }

/** Il necessario per fare le case. `town`: anche le botteghe e gli edifici che attorno alla piazza non ci sono. */
export function houseKit(own: Own, std: Std, town = false) {
  const plaster = town ? TOWN_PLASTER : PLASTER, pieces: readonly Piece[] = town ? TOWN_PIECES : PIECES;
  const face = std({ map: atlas(own, plaster, pieces) }), tiles = std({ map: painted(256, 256, (c) => coppi(c, 14), own, [0.5, 0.5]), side: THREE.DoubleSide });
  const red = std({ map: painted(256, 256, (c) => ribs(c, "#8e2f2b", 3), own, [0.5, 0.5]), side: THREE.DoubleSide, roughness: 0.6 }), grey = std({ map: painted(256, 256, (c) => ribs(c, "#a7acae", 4), own, [0.5, 0.5]), side: THREE.DoubleSide, roughness: 0.6 });
  const stucco = std({ color: "#d9d2c2" }), rail = std({ color: "#6b6a66", metalness: 0.4, roughness: 0.55 }), brick = std({ color: "#a2684c" }), under = std({ color: "#b7aa94", side: THREE.DoubleSide });
  const cell = (row: number, p: Piece): Rect => { const i = pieces.indexOf(p), e = 0.006, n = plaster.length, w = pieces.length; return [(i + e) / w, 1 - (row + 1 - e) / n, (i + 1 - e) / w, 1 - (row + e) / n]; };
  const mixed = (p: P, q: P, k: number): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const quad = ([ax, az]: P, [bx, bz]: P, y0: number, y1: number, [u0, v0, u1, v1]: Rect) => mesh([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);

  /** Il tetto: una falda da ogni lato fino al colmo, che corre lungo il verso più lungo della casa. */
  const roof = (pts: readonly P[], top: number, m: THREE.Material, pitch: number, over: number, walls: Batch | null, soffit: Batch | null) => {
    const long = pts.reduce<[number, number]>((best, p, i) => { const q = pts[(i + 1) % pts.length], l = hypot(q[0] - p[0], q[1] - p[1]); return l > best[0] ? [l, atan2(q[1] - p[1], q[0] - p[0])] : best; }, [0, 0])[1], c = cos(long), s = sin(long);
    const uv = pts.map(([x, z]): P => [x * c + z * s, -x * s + z * c]), us = uv.map((p) => p[0]), vs = uv.map((p) => p[1]), [u0, u1, v0, v1] = [min(...us), max(...us), min(...vs), max(...vs)], half = min(u1 - u0, v1 - v0) / 2, flip = v1 - v0 > u1 - u0;
    const peak = ([u, v]: P): P => (flip ? [(u0 + u1) / 2, min(v1 - half, max(v0 + half, v))] : [min(u1 - half, max(u0 + half, u)), (v0 + v1) / 2]), back = ([u, v]: P): P => [u * c - v * s, u * s + v * c];
    const rise = min(2.6, half * pitch), mid: P = [(u0 + u1) / 2, (v0 + v1) / 2], eave = uv.map((p): P => { const l = hypot(p[0] - mid[0], p[1] - mid[1]) || 1; return [p[0] + ((p[0] - mid[0]) / l) * over * 1.3, p[1] + ((p[1] - mid[1]) / l) * over * 1.3]; }), low = top - 0.1;
    eave.forEach((p, i) => {
      const q = eave[(i + 1) % eave.length], [a, b] = [peak(p), peak(q)], [P0, Q0, A0, B0] = [back(p), back(q), back(a), back(b)], l = hypot(q[0] - p[0], q[1] - p[1]), dir: P = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], along = (t: P) => (t[0] - p[0]) * dir[0] + (t[1] - p[1]) * dir[1], up = (t: P) => hypot(Math.abs((t[0] - p[0]) * dir[1] - (t[1] - p[1]) * dir[0]), rise);
      if (walls) walls.add(m, upward(mesh([P0[0], low, P0[1], A0[0], top + rise, A0[1], B0[0], top + rise, B0[1], P0[0], low, P0[1], B0[0], top + rise, B0[1], Q0[0], low, Q0[1]], [0, 0, along(a), up(a), along(b), up(b), 0, 0, along(b), up(b), l, 0])));
      if (!soffit) return;
      // Sotto la gronda, e il suo bordo.
      const w0 = back(uv[i]), w1 = back(uv[(i + 1) % uv.length]);
      soffit.add(under, mesh([P0[0], low, P0[1], Q0[0], low, Q0[1], w1[0], low, w1[1], P0[0], low, P0[1], w1[0], low, w1[1], w0[0], low, w0[1]], Array(12).fill(0) as number[]));
      if (l > 0.4) soffit.add(under, quad(P0, Q0, low - 0.16, low + 0.02, [0, 0, 1, 1]));
    });
    return { at: back(mid), y: top + rise };
  };

  const MIX: Record<Spec["kind"], { ground: readonly [number, Piece][]; upper: readonly [number, Piece][]; bay: number; floor: number }> = {
    palazzo: { ground: [[0.45, "garage"], [0.62, "portone"], [0.85, "finestra"], [1, "muro"]], upper: [[0.34, "balcone"], [0.62, "finestra"], [0.8, "chiusa"], [0.92, "bagno"], [1, "muro"]], bay: 3.4, floor: 3.05 },
    villa: { ground: [[0.2, "portone"], [0.55, "finestra"], [0.75, "chiusa"], [1, "muro"]], upper: [[0.2, "balcone"], [0.6, "finestra"], [0.8, "chiusa"], [1, "muro"]], bay: 3.6, floor: 3.1 },
    garage: { ground: [[0.8, "garage"], [1, "muro"]], upper: [[1, "muro"]], bay: 3, floor: 4 },
    scuola: { ground: [[0.8, "aula"], [0.9, "portone"], [1, "muro"]], upper: [[0.9, "aula"], [1, "muro"]], bay: 4, floor: 3.4 },
    palestra: { ground: [[1, "muro"]], upper: [[1, "aula"]], bay: 4.5, floor: 4.6 }, piscina: { ground: [[0.6, "aula"], [1, "muro"]], upper: [[1, "muro"]], bay: 4.5, floor: 4 },
    industria: { ground: [[0.25, "garage"], [0.35, "portone"], [1, "muro"]], upper: [[0.35, "aula"], [1, "muro"]], bay: 5, floor: 4.4 }, chiesa: { ground: [[1, "muro"]], upper: [[0.3, "finestra"], [1, "muro"]], bay: 5, floor: 6 },
    stazione: { ground: [[0.6, "portone"], [1, "finestra"]], upper: [[1, "finestra"]], bay: 3.6, floor: 4 },
  };
  /** Una casa. Muri e tetto in `walls`, gronde in `soffit`, balconi e comignoli in `near`: dove non serve si passa niente. */
  const house = (h: Spec, seed: number, walls: Batch | null, near: Batch | null, soffit: Batch | null, ledges = true) => {
    const d = dice(seed * 977 + 13), area = h.at.reduce((n, [x, z], i) => { const [a, c] = h.at[(i + 1) % h.at.length]; return n + x * c - a * z; }, 0), pts = area < 0 ? h.at : [...h.at].reverse();
    const base = h.base ?? min(...pts.map((p) => ground(...p))) - 0.1, top = base + h.high, old = h.kind === "scuola" && !h.sides && pts.every(([x]) => x < 0), m = MIX[h.kind];
    const row = h.kind === "chiesa" ? 6 : h.kind === "stazione" ? 7 : h.kind === "scuola" ? (old ? 0 : 3) : h.kind === "palestra" || h.kind === "piscina" || h.kind === "industria" ? 3 : h.kind === "garage" ? 5 : floor(d() * 5), zero = h.zero ?? base, floors = max(1, round((top - zero) / m.floor)), first = h.first ?? (top - zero) / floors, tall = floors > 1 ? (top - zero - first) / (floors - 1) : first, sill = (y: number) => zero + (y ? first + (y - 1) * tall : 0);
    pts.forEach((p, i) => {
      // Si guarda da fuori: da sinistra a destra.
      const q = pts[(i + 1) % pts.length], [a, b] = [p, q], long = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, round(long / m.bay)), turn = atan2(-(b[1] - a[1]), b[0] - a[0]), side = h.sides?.[i] ?? "n";
      if (long < 2 || side === "m" || side === "x") { walls?.add(face, quad(a, b, base - 0.6, top, cell(row, "muro"))); return; }
      if (h.zero !== undefined) walls?.add(face, quad(a, b, base - 0.6, zero, cell(row, "muro")));
      // Le finestre stanno incolonnate: il pezzo si sceglie per colonna.
      for (let k = 0; k < n; k++) {
        const pick = d(), low = d(), s = mixed(a, b, k / n), e = mixed(a, b, (k + 1) / n), what = (list: readonly [number, Piece][], v: number) => list.find(([t]) => v <= t)![1];
        for (let y = 0; y < floors; y++) {
          let w = y ? what(m.upper, pick) : side === "b" ? (low < 0.82 ? "vetrina" : "serranda") : what(m.ground, low);
          if (y && (w === "finestra" || w === "chiusa")) w = d() < 0.65 ? "finestra" : "chiusa";
          walls?.add(face, quad(s, e, y || h.zero !== undefined ? sill(y) : base - 0.5, y === floors - 1 ? top : sill(y + 1), cell(row, w)));
          if (w !== "balcone" || !near || !ledges) continue;
          const c = mixed(s, e, 0.5), L = (x: number, v: number, z: number) => at(c[0], sill(y), c[1], turn).multiply(at(x, v, z)), wide = (long / n) * 0.94;
          near.add(stucco, box(wide, 0.16, 1.2), L(0, 0, 0.6));
          if (seed % 2) { near.add(stucco, box(wide, 0.9, 0.07), L(0, 0.52, 1.17)); for (const z of [-1, 1]) near.add(stucco, box(0.07, 0.9, 1.15), L((z * wide) / 2, 0.52, 0.6)); } else {
            near.add(rail, box(wide, 0.05, 0.05), L(0, 1.02, 1.16));
            for (const z of [-1, 1]) near.add(rail, box(0.04, 0.05, 1.15), L((z * wide) / 2, 1.02, 0.6));
            for (let x = -wide / 2; x <= wide / 2 + 0.01; x += wide / 18) near.add(rail, box(0.02, 0.95, 0.02), L(x, 0.54, 1.16));
          }
        }
      }
    });
    const r = h.kind === "garage" ? roof(pts, top, tiles, 0.16, 0.25, walls, soffit) : h.kind === "palestra" || (h.kind === "scuola" && !old) ? roof(pts, top, red, 0.14, 0.5, walls, soffit) : h.kind === "piscina" || h.kind === "industria" ? roof(pts, top, grey, h.kind === "piscina" ? 0.12 : 0.06, h.kind === "piscina" ? 0.6 : 0.3, walls, soffit) : roof(pts, top, tiles, 0.34, 0.75, walls, soffit);
    if (near && (h.kind === "palazzo" || h.kind === "villa")) for (let k = 0; k < 2; k++) { const [x, z] = mixed(r.at, pts[(seed + k * 2) % pts.length], 0.35); near.add(brick, box(0.6, 1.5, 0.6), at(x, r.y - 0.3, z, seed)); near.add(tiles, box(0.85, 0.1, 0.85), at(x, r.y + 0.52, z, seed)); }
  };
  return { red, under, face, cell, tiles, house };
}
/** Le case attorno alla piazza: balconi solo dove si vedono. */
export function createHouses(own: Own, std: Std, walls: Batch, near: Batch) {
  const kit = houseKit(own, std);
  HOUSES.forEach((h, i) => kit.house(h, i + 1, walls, near, walls, min(...h.at.map((p) => hypot(...p))) <= 125));
  return kit;
}

/** La scuola nuova com'è nella foto dell'inaugurazione: intonaco grigio, porte finestre d'alluminio, e davanti le lame curve color panna sui puntoni inclinati. */
function schoolWall(c: C, W: number, H: number, metres: P) {
  const kx = W / metres[0], ky = H / metres[1], Y = (y: number) => H - y * ky, d = dice(81);
  c.fillStyle = "#85888b"; c.fillRect(0, 0, W, H); grain(c, W, H, 82, 320, 0.03, 0.03);
  const pane = (x: number, y: number, w: number, h: number) => { const g = c.createLinearGradient(x * kx, Y(y + h), (x + w) * kx, Y(y)); for (const [k, ink] of [[0, "#9fb3c2"], [0.35, "#62727f"], [0.6, "#3d4851"], [1, "#2c343b"]] as const) g.addColorStop(k, ink); c.fillStyle = g; c.fillRect(x * kx, Y(y + h), w * kx, h * ky); if (d() < 0.5) { c.fillStyle = "rgba(226,232,236,.14)"; c.beginPath(); c.moveTo((x + w * 0.2) * kx, Y(y)); c.lineTo((x + w * 0.55) * kx, Y(y + h)); c.lineTo((x + w * 0.8) * kx, Y(y + h)); c.lineTo((x + w * 0.45) * kx, Y(y)); c.fill(); } };
  const frame = (x: number, y: number, w: number, h: number, cols: readonly number[], rows: readonly number[]) => {
    c.fillStyle = "rgba(30,32,36,.4)"; c.fillRect(x * kx - 3, Y(y + h) - 3, w * kx + 6, h * ky + 3);
    pane(x, y, w, h); c.fillStyle = "#c3c9cd";
    const t = 0.055; for (const k of cols) c.fillRect((x + w * k - t / 2) * kx, Y(y + h), t * kx, h * ky); for (const k of rows) c.fillRect(x * kx, Y(y + h * k + t / 2), w * kx, t * ky);
    c.fillStyle = "rgba(20,22,26,.3)"; c.fillRect(x * kx, Y(y + h), w * kx, 0.09 * ky);
  };
  const bay = metres[0] / 4;
  for (let i = 0; i < 4; i++) {
    const m = (i + 0.5) * bay;
    frame(m - 1.15, 0.05, 2.3, 2.7, [0.01, 0.33, 0.66, 0.99], [0.01, 0.36, 0.8, 0.99]);
    frame(m - 1.05, 3.9, 2.1, 2.5, [0.01, 0.5, 0.99], [0.01, 0.3, 0.72, 0.99]);
  }
  // Uno zoccolo, il marcapiano e l'ombra a righe delle lame, che da lontano è quello che si legge.
  c.fillStyle = "rgba(70,72,76,.5)"; c.fillRect(0, Y(0.18), W, 0.18 * ky);
  for (let y = 2.5; y < 7.4; y += 0.62) { const g = c.createLinearGradient(0, Y(y + 0.4), 0, Y(y)); g.addColorStop(0, "rgba(26,30,40,0)"); g.addColorStop(0.5, "rgba(26,30,40,.3)"); g.addColorStop(1, "rgba(26,30,40,0)"); c.fillStyle = g; c.fillRect(0, Y(y + 0.4), W, 0.4 * ky); }
}
export function createSchool(own: Own, std: Std, b: Batch, { red }: { red: THREE.Material }) {
  const { wide, deep, high, turn, blocks } = SCHOOL;
  const front = std({ map: painted(2048, 1024, (c) => schoolWall(c, 2048, 1024, [wide, high]), own), roughness: 0.7 }), plaster = std({ map: painted(256, 256, (c) => { c.fillStyle = "#85888b"; c.fillRect(0, 0, 256, 256); grain(c, 256, 256, 83, 60, 0.03, 0.03); }, own) });
  const cream = std({ color: "#ece5d3", roughness: 0.5, side: THREE.DoubleSide, map: painted(128, 128, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 128); c.fillStyle = "rgba(90,84,70,.34)"; for (let y = 4; y < 128; y += 8) for (let x = y % 16 ? 4 : 8; x < 128; x += 8) { c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill(); } }, own, [3, 3]) }), steel = std({ color: "#e6dfcd", roughness: 0.45 }), glass = std({ color: "#46555f", roughness: 0.12, metalness: 0.35 }), alu = std({ color: "#c3c9cd", metalness: 0.5, roughness: 0.4 }), box1 = std({ color: "#b3231f", roughness: 0.4 }), gutter = std({ color: "#6f2522", roughness: 0.5 });
  const blade = (() => { const s = new THREE.Shape(), R = 0.62, a0 = 0.32, a1 = 1.32, t = 0.025; s.absarc(0, 0, R, a0, a1, false); s.absarc(0, 0, R - t, a1, a0, true); return (long: number) => new THREE.ExtrudeGeometry(s, { depth: long, bevelEnabled: false, curveSegments: 7 }).translate(-0.34, -0.5, -long / 2).rotateY(-PI / 2); })();
  for (const [i, [x, z]] of blocks.entries()) {
    const o = { x, z, turn }, base = min(ground(...place(o, 0, 0)), ground(...place(o, wide, 0))) + 0.02, L = (a: number, y: number, c: number, ry = 0, rx = 0, rz = 0) => at(x, base, z, turn).multiply(at(a, y, c, ry, rx, rz));
    b.add(front, new THREE.PlaneGeometry(wide, high), L(wide / 2, high / 2, 0));
    for (const [w, c, a, ry] of [[deep, -deep / 2, 0, -PI / 2], [deep, -deep / 2, wide, PI / 2], [wide, -deep, wide / 2, PI]] as const) b.add(plaster, new THREE.PlaneGeometry(w, high + 1), L(a, high / 2 - 0.5, c, ry));
    b.add(plaster, box(wide, 1, 0.1), L(wide / 2, -0.5, -0.06));
    // Il tetto rosso, basso, che sporge sopra le lame.
    const [l, r, f, k, e, t] = [-0.7, wide + 0.7, 2, -deep - 0.7, high + 0.05, high + 1.15], c0 = (f + k) / 2, A = 6.5;
    const pts = { a: [l, e, f], b: [r, e, f], c: [r, e, k], d: [l, e, k], m: [l + A, t, c0], n: [r - A, t, c0] } as const, tri = (...p: (readonly number[])[]) => mesh(p.flat(), p.flatMap((q) => [q[0], q[2]]));
    for (const g of [tri(pts.a, pts.b, pts.n), tri(pts.a, pts.n, pts.m), tri(pts.b, pts.c, pts.n), tri(pts.c, pts.d, pts.m), tri(pts.c, pts.m, pts.n), tri(pts.d, pts.a, pts.m)]) b.add(red, upward(g), L(0, 0, 0));
    b.add(steel, box(wide + 1.4, 0.06, deep + 2.7), L(wide / 2, high, c0));
    for (const c of [f, k]) b.add(gutter, box(wide + 1.5, 0.2, 0.14), L(wide / 2, high + 0.06, c));
    for (const a of [l, r]) b.add(gutter, box(0.14, 0.2, deep + 2.8), L(a, high + 0.06, c0));
    // Puntoni ogni campata, e nove lame appoggiate sopra.
    const bay = wide / 4, lean = (y: number) => 1.9 - (y / high) * 0.35;
    for (let n = 0; n <= 4; n++) { const a = min(wide - 0.1, max(0.1, n * bay)); b.add(steel, box(0.11, hypot(high, 0.35), 0.2), L(a, high / 2, 1.9 - 0.175, 0, -atan2(0.35, high))); b.add(alu, box(0.3, 0.04, 0.4), L(a, 0.03, 1.9)); for (const y of [3.3, 7.9]) b.add(steel, box(0.06, 0.06, lean(y)), L(a, y, lean(y) / 2)); }
    for (let j = 0; j < 9; j++) for (let n = 0; n < 4; n++) { const y = 2.95 + j * 0.62; b.add(cream, blade(bay - 0.14), L((n + 0.5) * bay, y, lean(y) + 0.1)); }
    // La cassetta rossa dell'antincendio e il suo cartello.
    b.add(box1, box(0.62, 0.9, 0.24), L(bay + 0.1, 1, 0.12)); b.add(box1, box(0.34, 0.34, 0.02), L(bay + 0.1, 2.15, 0.02)); b.add(steel, box(0.16, 0.16, 0.024), L(bay + 0.1, 2.15, 0.021));
    b.add(box1, box(0.16, 0.16, 0.08), L(3 * bay, 1.3, 0.05));
    if (i === 2) continue;
    // Tra un corpo e l'altro, il passaggio a vetri.
    const gap = hypot(blocks[i + 1][0] - x, blocks[i + 1][1] - z) - wide, m = wide + gap / 2;
    b.add(glass, box(gap, 3.3, 0.12), L(m, 1.65, -3)); b.add(steel, box(gap + 0.2, 0.3, 4), L(m, 3.4, -4.6));
    for (let n = 0; n <= 3; n++) b.add(alu, box(0.07, 3.3, 0.16), L(wide + (n * gap) / 3, 1.65, -2.98)); for (const y of [0.06, 2.2, 3.2]) b.add(alu, box(gap, 0.07, 0.16), L(m, y, -2.98));
  }
}
