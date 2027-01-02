/**
 * Il suolo di Camucia, dipinto dall'alto come quello di piazza Château-Chinon. Tutto il paese così fitto non ci starebbe in
 * memoria: c'è un disegno solo, largo, per quello che sta lontano, e sopra dei riquadri fitti che si dipingono attorno a chi gioca.
 */
import * as THREE from "three";
import { place } from "../arena";
import { COVER, driven, ground, HEDGES, HOMES, PARKED, RAILS, ROADS, TREES, type Road } from "../mappe/camucia";
import * as V from "../mappe/camucia-vero";
import { dice, painted, type Own } from "./batch";
import { blots, crack, createDetail, paintYard, SHADE, trace, type P } from "./chinon-suolo";

const { PI, hypot, max, min, floor, round, abs, sin, cos, atan2, ceil } = Math;
type C = CanvasRenderingContext2D;
type Area = readonly [number, number, number, number];
/** Tutto il paese, e quanto è largo un riquadro fitto. */
const TOWN: Area = [-1216, -512, 320, 576], TILE = 64, STEP = 8, DOTS = 512;
const meets = ([a0, b0, a1, b1]: Area, [x0, z0, x1, z1]: Area, more = 0) => a0 - more < x1 && a1 + more > x0 && b0 - more < z1 && b1 + more > z0;

// --- Erba e asfalto ---
const NOISE = (() => { const d = dice(23), n = 64, v = Float32Array.from({ length: n * n }, d); return (x: number, z: number) => { const i = floor(x), j = floor(z), a = x - i, b = z - j, g = (p: number, q: number) => v[(q & 63) * n + (p & 63)]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; }; })();
const INK = [[164, 156, 140], [127, 132, 86], [110, 112, 68], [156, 138, 102]] as const;
function cover([x0, z0, x1, z1]: Area, w: number, h: number) {
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  const c = canvas.getContext("2d")!, img = c.createImageData(w, h), { at, wide, high, step } = COVER, kind = (i: number, j: number) => (i < 0 || j < 0 || i >= wide || j >= high ? 1 : at[j * wide + i]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x0 + ((x + 0.5) / w) * (x1 - x0), pz = z0 + ((y + 0.5) / h) * (z1 - z0), u = (px - COVER.x) / step - 0.5, v = (pz - COVER.z) / step - 0.5, i = floor(u), j = floor(v), a = u - i, b = v - j;
    const q = [kind(i, j), kind(i + 1, j), kind(i, j + 1), kind(i + 1, j + 1)], m = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], soft = NOISE(px * 0.9, pz * 0.9);
    // Il confine tra erba e asfalto passa dove dicono le caselle attorno, un po' mosso.
    let green = 0; for (let k = 0; k < 4; k++) if (q[k]) green += m[k];
    const on = green + (soft - 0.5) * 0.36 > 0.5; let pick = -1, most = -1; for (let k = 0; k < 4; k++) if (!!q[k] === on && m[k] > most) { most = m[k]; pick = q[k]; }
    const wave = (NOISE(px * 0.07, pz * 0.07) - 0.5) * 34 + (NOISE(px * 0.31 + 9, pz * 0.31) - 0.5) * 22, k = (y * w + x) * 4, ink = INK[max(0, pick)];
    img.data[k] = ink[0] + wave * (on ? 1.15 : 0.7); img.data[k + 1] = ink[1] + wave * (on ? 0.85 : 0.7); img.data[k + 2] = ink[2] + wave * 0.7; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return canvas;
}

// --- Le strade ---
const CARS = ROADS.filter(driven), BIG = new Set(["primary", "secondary", "tertiary"]), walked = (r: Road) => r.kind !== "service";
/** Gli incroci dove passa una strada grossa: lì ci sono le strisce. */
const ZEBRAS = (() => {
  const ends = new Map<string, { r: Road; i: number; way: 1 | -1 }[]>(), key = ([x, z]: P) => `${round(x * 5)},${round(z * 5)}`;
  for (const r of CARS) if (walked(r)) r.at.forEach((p, i) => { for (const way of [1, -1] as const) if (r.at[i + way]) { const k = key(p); ends.set(k, [...(ends.get(k) ?? []), { r, i, way }]); } });
  const out: { x: number; z: number; turn: number; wide: number }[] = [];
  for (const arms of ends.values()) {
    if (arms.length < 3 || !arms.some(({ r }) => BIG.has(r.kind))) continue;
    for (const { r, i, way } of arms) {
      // Si cammina lungo il braccio fin dopo l'incrocio.
      let go = max(...arms.map((a) => a.r.wide)) / 2 + 4, j = i;
      for (; r.at[j + way]; j += way) { const [p, q] = [r.at[j], r.at[j + way]], l = hypot(q[0] - p[0], q[1] - p[1]); if (l >= go) { const t = go / l, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; if (!out.some((o) => hypot(o.x - x, o.z - z) < 9)) out.push({ x, z, turn: atan2(-(q[1] - p[1]), q[0] - p[0]), wide: r.wide }); break; } go -= l; }
    }
  }
  return out;
})();
/** Gli stalli: attorno alle macchine che non stanno in strada. */
const BAYS = PARKED.filter(({ x, z }) => { if (V.handmade(x, z)) return false; const i = floor((x - COVER.x) / COVER.step), j = floor((z - COVER.z) / COVER.step); return COVER.at[j * COVER.wide + i] === 0; });
const RINGS = HOMES.map((h) => { const a = h.at.reduce((n, [x, z], i) => { const [p, q] = h.at[(i + 1) % h.at.length]; return n + x * q - p * z; }, 0); return { h, at: a < 0 ? h.at : [...h.at].reverse() }; });
const line = (c: C, r: { at: readonly P[] }, ink: string, wide: number) => { trace(c, r.at, false); c.strokeStyle = ink; c.lineWidth = wide; c.stroke(); };

/** L'anello della rotatoria si dipinge a parte, tondo e al suo posto. */
const CIRCLE = CARS.find((r) => r.at.length > 9 && hypot(r.at[0][0] - r.at[r.at.length - 1][0], r.at[0][1] - r.at[r.at.length - 1][1]) < 0.3 && hypot(r.at[0][0] - V.ISLAND.x, r.at[0][1] - V.ISLAND.z) < 14);

/** Un pezzo di paese, in metri. `near`: fitto, con crepe, toppe e righe. */
function paint(c: C, area: Area, near: boolean, yard: HTMLCanvasElement | null) {
  const [x0, z0, x1, z1] = area, roads = ROADS.filter((r) => r !== CIRCLE && meets(r.box, area, r.wide + 3)), cars = roads.filter(driven), homes = RINGS.filter(({ h }) => meets([h.x - h.r, h.z - h.r, h.x + h.r, h.z + h.r], area, h.high * 1.2 + 2));
  c.drawImage(cover(area, near ? 256 : 1536, near ? 256 : round((1536 * (z1 - z0)) / (x1 - x0))), x0, z0, x1 - x0, z1 - z0);
  c.lineJoin = c.lineCap = "round";
  const seed = abs(round(x0 * 7 + z0 * 13)) + 5;
  if (near) blots(c, seed, 60, area, [0.6, 7], 0.13, (k) => (k < 0.55 ? "84,80,70" : "206,200,182"));
  // Un marciapiede stretto attorno a ogni casa.
  for (const { h, at } of homes) if (h.kind !== "garage") { trace(c, at); c.strokeStyle = h.kind === "villa" ? "#aba391" : "#b0a999"; c.lineWidth = 2.2; c.stroke(); }
  for (const p of V.PAVED) { trace(c, p); c.fillStyle = "#b9ad9b"; c.fill(); }
  for (const r of roads) if (!driven(r)) line(c, r, r.kind === "track" || r.kind === "path" ? "#a08e6e" : "#b7ab99", r.wide);
  for (const r of cars) if (walked(r)) { line(c, r, "#8b857b", r.wide + 3.9); line(c, r, "#b6b0a4", r.wide + 3.5); }
  for (const r of cars) if (walked(r)) line(c, r, "#cbc6ba", r.wide + 0.5);
  for (const r of cars) if (!walked(r)) line(c, r, "#9c968c", r.wide);
  for (const r of cars) if (walked(r)) line(c, r, "#8f8b85", r.wide);
  for (const r of cars) if (walked(r)) line(c, r, "rgba(60,58,58,.10)", r.wide * 0.55);
  if (near) for (const r of cars) {
    // Toppe, tombini e crepe stanno sempre nello stesso posto, da qualunque riquadro si guardi.
    const d = dice(ROADS.indexOf(r) * 31 + 7);
    for (let i = 1; i < r.at.length; i++) {
      const [p, q] = [r.at[i - 1], r.at[i]], l = hypot(q[0] - p[0], q[1] - p[1]), turn = atan2(q[1] - p[1], q[0] - p[0]);
      for (let s = d() * 8; s < l; s += 5 + d() * 9) {
        const k = s / l, off = (d() - 0.5) * r.wide * 0.8, what = d(), a = d(), b = d(), x = p[0] + (q[0] - p[0]) * k - sin(turn) * off, z = p[1] + (q[1] - p[1]) * k + cos(turn) * off;
        if (x < x0 - 12 || x > x1 + 12 || z < z0 - 12 || z > z1 + 12) continue;
        c.save(); c.translate(x, z); c.rotate(turn);
        if (what < 0.5) { const w = 1.2 + a * 7, h = 0.7 + b * 1.5; c.fillStyle = a < 0.7 ? "rgba(78,76,76,.3)" : "rgba(190,184,170,.25)"; c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = "rgba(48,46,46,.35)"; c.lineWidth = 0.1; c.strokeRect(-w / 2, -h / 2, w, h); }
        else if (what < 0.66) { c.fillStyle = "#6a665f"; c.beginPath(); c.arc(0, 0, 0.36, 0, 7); c.fill(); c.fillStyle = "#4b4845"; c.beginPath(); c.arc(0, 0, 0.29, 0, 7); c.fill(); }
        else if (what < 0.85) { c.strokeStyle = "rgba(54,50,48,.34)"; crack(c, dice(round(a * 9999) + 1), 0, 0, b * 6.3, 7 + floor(a * 9), 0.06); }
        else { c.fillStyle = "rgba(44,42,42,.22)"; c.beginPath(); c.ellipse(0, 0, 0.3 + a * 0.8, 0.2 + b * 0.4, 0, 0, 7); c.fill(); }
        c.restore();
      }
    }
  }
  // La ferrovia: il pietrisco, le traversine e le rotaie.
  for (const at of RAILS) { const r = { at }; line(c, r, "#8a7f72", 5.4); line(c, r, "#9b9083", 4); if (near) { c.lineCap = "butt"; c.setLineDash([0.26, 0.38]); line(c, r, "#62584e", 2.5); c.setLineDash([]); c.lineCap = "round"; } else line(c, r, "rgba(80,70,62,.5)", 2.4); }
  if (yard && meets([-76, -66, 80, 68], area)) c.drawImage(yard, -80, -80, 160, 160);
  if (meets([-925, -30, -560, 32], area)) avenue(c, near, area);
  if (meets([-610, 8, -536, 76], area)) square(c, near);

  // --- Righe ---
  c.lineCap = "butt"; c.fillStyle = "rgba(240,238,232,.78)";
  for (const r of cars) if (BIG.has(r.kind) && r.wide > 6) { c.setLineDash([3, 4.5]); line(c, r, "rgba(240,238,232,.6)", near ? 0.14 : 0.3); c.setLineDash([]); }
  for (const s of ZEBRAS) if (s.x > x0 - 9 && s.x < x1 + 9 && s.z > z0 - 9 && s.z < z1 + 9) { c.save(); c.translate(s.x, s.z); c.rotate(-s.turn); for (let i = 0.25 - s.wide / 2; i < s.wide / 2 - 0.3; i += 1) c.fillRect(-1.5, i, 3, 0.5); c.restore(); }
  if (near) { c.strokeStyle = "rgba(240,238,230,.5)"; c.lineWidth = 0.12; for (const b of BAYS) if (b.x > x0 - 5 && b.x < x1 + 5 && b.z > z0 - 5 && b.z < z1 + 5) for (const k of [-1.28, 1.28]) { trace(c, [place(b, k, -2.5), place(b, k, 2.5)], false); c.stroke(); } }

  // --- Ombre: delle case, degli alberi, e il buio sotto alle macchine e alle siepi ---
  c.fillStyle = "rgba(30,34,40,.4)"; c.beginPath();
  for (const { h, at } of homes) { const k = h.high * 1.15, a = SHADE[0] * k, b = SHADE[1] * k; at.forEach((p, i) => { const q = at[(i + 1) % at.length], quad: P[] = [p, q, [q[0] + a, q[1] + b], [p[0] + a, p[1] + b]], turned = (q[0] - p[0]) * b - (q[1] - p[1]) * a > 0 ? quad : quad.reverse(); turned.forEach(([x, z], n) => (n ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); }); }
  c.fill();
  for (const t of TREES) {
    const r = t.high * (t.kind === "p" ? 0.44 : t.kind === "c" ? 0.16 : 0.32), x = t.x + SHADE[0] * t.high * 0.42, z = t.z + SHADE[1] * t.high * 0.42;
    if (x < x0 - r || x > x1 + r || z < z0 - r || z > z1 + r) continue;
    if (!near) { c.fillStyle = "rgba(30,34,26,.3)"; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); continue; }
    const g = c.createRadialGradient(x, z, 0, x, z, r * 1.25); g.addColorStop(0, "rgba(26,30,26,.42)"); g.addColorStop(0.6, "rgba(26,30,26,.3)"); g.addColorStop(1, "rgba(26,30,26,0)"); c.fillStyle = g; c.fillRect(x - r * 1.3, z - r * 1.3, r * 2.6, r * 2.6);
  }
  if (!near) return;
  const dark = (x: number, z: number, turn: number, hx: number, hz: number) => { if (x < x0 - 4 || x > x1 + 4 || z < z0 - 4 || z > z1 + 4) return; c.save(); c.translate(x, z); c.rotate(-turn); for (const k of [0.34, 0.22, 0.1]) { c.fillStyle = "rgba(20,20,24,.22)"; c.beginPath(); c.roundRect(-hx - k, -hz - k, 2 * (hx + k), 2 * (hz + k), 0.5); c.fill(); } c.restore(); };
  for (const p of PARKED) dark(p.x, p.z, p.turn, 0.9, p.look >= 100 ? 2.6 : 2.1);
  for (const h of HEDGES) dark(h.x, h.z, h.turn, 2, h.green ? 0.4 : 0.12);
}

/** Cubetti di porfido posati a ventaglio: qualche arco più scuro basta a farli leggere. */
function cobbles(c: C, at: readonly P[], ink: string, near: boolean, [x0, z0, x1, z1]: Area) {
  trace(c, at); c.fillStyle = ink; c.fill();
  if (!near) return;
  const xs = at.map((p) => p[0]), zs = at.map((p) => p[1]), a0 = max(x0, min(...xs)), a1 = min(x1, max(...xs)), b0 = max(z0, min(...zs)), b1 = min(z1, max(...zs)), R = 0.8;
  if (a0 >= a1 || b0 >= b1) return;
  c.save(); trace(c, at); c.clip(); c.lineWidth = 0.035;
  for (let j = floor(b0 / 0.55); j <= b1 / 0.55 + 1; j++) for (let i = floor(a0 / (2 * R)); i <= a1 / (2 * R) + 1; i++) { const x = (i + (j & 1) / 2) * 2 * R, z = j * 0.55, k = NOISE(x * 2.3, z * 2.3); for (const q of [0.3, 0.55, 0.8]) { c.strokeStyle = k < 0.5 ? "rgba(52,42,42,.32)" : "rgba(206,190,180,.3)"; c.beginPath(); c.arc(x, z, R * q * 1.1, PI * 1.08, PI * 1.92); c.stroke(); } }
  for (let j = floor(b0 / 0.4); j <= b1 / 0.4; j++) for (let i = floor(a0 / 0.4); i <= a1 / 0.4; i++) { const k = NOISE(i * 1.7, j * 1.9); if (k > 0.66) { c.fillStyle = k > 0.8 ? "rgba(112,78,70,.3)" : "rgba(64,58,62,.22)"; c.fillRect(i * 0.4 + k * 0.1, j * 0.4, 0.12, 0.11); } }
  c.restore();
}
/** Viale Regina Elena: i marciapiedi di porfido con il cordolo chiaro, gli stalli, e in fondo la rotatoria. */
function avenue(c: C, near: boolean, area: Area) {
  const PORPHYRY = "#8b7d77", { x, z, r, road } = V.ISLAND;
  for (const { side, from, to } of V.WALKS) {
    const south = side === "s", garden = !south && from < 50 && to > 100;
    cobbles(c, V.strip(from, to, south ? V.HALF : -V.HALF, south ? V.SOUTH : garden ? -6.7 : -V.NORTH), PORPHYRY, near, area);
    if (south) continue;
    // Gli stalli: in fila, e a spina davanti alle case tra via Zampagni e la piazza.
    const [s0, s1] = V.SLANT, bay = (a: number, b: number, deep: number) => { if (b <= a) return; trace(c, V.strip(a, b, -V.HALF + 0.05, -deep)); c.fillStyle = "#96928a"; c.fill(); c.strokeStyle = "#cbc6ba"; c.lineWidth = 0.24; trace(c, V.strip(a, b, -deep, -deep).slice(0, -1), false); c.stroke(); };
    bay(from + 1, min(to - 1, s0 - 2), 5.15); if (to > s0) { bay(max(from + 1, s0), min(to - 1, s1), 7.3); bay(max(from + 1, s1 + 2), to - 12, 5.15); }
    if (near) { c.strokeStyle = "rgba(240,238,230,.6)"; c.lineWidth = 0.11; for (let s = from + 2; s < to - 2; s += s > s0 && s < s1 ? 3.4 : 6) { const slant = s > s0 && s < s1, a = V.along(s + 1.7 - (slant ? 1.9 : 1.7), -V.HALF), b = V.along(s + 1.7 + (slant ? 1.9 : -1.7), slant ? -7.3 : -5.15); if (s > s1 && s > to - 14) break; trace(c, [[a.x, a.z], [b.x, b.z]], false); c.stroke(); } }
  }
  for (const { side, from, to } of V.WALKS) { const off = side === "s" ? V.HALF + 0.12 : -V.HALF - 0.05; if (side === "s") { trace(c, V.strip(from, to, off, off).slice(0, round((to - from) / 8) + 2), false); c.strokeStyle = "#cdc8bd"; c.lineWidth = 0.26; c.stroke(); } }
  // Lo slargo dell'edicola, anche lui di porfido.
  const plot: P[] = [[-600.4, -8.2], [-590, -10.6], [-584.6, -12], [-582.4, -13.6], [-578, -11], [-573, -9.8], [-567.6, -9.6], [-564.6, -5], [-564.4, 2], [-566.4, -2.2], [-570, -1.8], [-594.2, 10.8], [-598, 9], [-598.4, 1.6]]; cobbles(c, plot, PORPHYRY, near, area); trace(c, plot); c.strokeStyle = "#cdc8bd"; c.lineWidth = 0.22; c.stroke();
  const disc = (q: number, ink: string) => { c.fillStyle = ink; c.beginPath(); c.arc(x, z, q, 0, 7); c.fill(); };
  disc(road + 0.25, "#cbc6ba"); disc(road, "#8f8b85"); disc(r + 1.35, "#d8d3c6"); disc(r + 1.15, "#b3a596");
  for (const [a, b] of [[-584, -16.6], [-578.6, -34.6], [-566.4, -33.4], [-563, -12.6], [-561.6, -23]] as const) { c.strokeStyle = "#8f8b85"; c.lineCap = "round"; c.lineWidth = 6.4; trace(c, [[a, b], [x + (a - x) * 0.55, z + (b - z) * 0.55]], false); c.stroke(); }
  if (near) { c.lineCap = "butt"; c.strokeStyle = "rgba(240,238,232,.75)"; c.lineWidth = 0.3; c.setLineDash([0.5, 0.5]); c.beginPath(); c.arc(x, z, road - 0.3, 0, 7); c.stroke(); c.setLineDash([]); }
}
/** Piazza Sergardi com'è dal 2023: travertino a lastre, fasce di pietra scura, il quadrato scuro con l'aiuola e i prati attorno. */
function square(c: C, near: boolean) {
  const fill = (at: readonly P[], ink: string) => { trace(c, at); c.fillStyle = ink; c.fill(); };
  fill(V.SQUARE_EDGE, "#b9aa94"); trace(c, V.SQUARE_EDGE); c.strokeStyle = "#a29785"; c.lineWidth = 0.3; c.stroke();
  for (const l of V.LAWNS) { fill(l, "#77884a"); trace(c, l); c.strokeStyle = "#a8a296"; c.lineWidth = 0.22; c.stroke(); }
  if (near) { const d = dice(61); c.save(); c.beginPath(); for (const l of V.LAWNS) { l.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); } c.clip(); for (let i = 0; i < 1500; i++) { c.fillStyle = d() < 0.5 ? "rgba(70,92,40,.3)" : "rgba(156,164,92,.28)"; c.fillRect(-597 + d() * 52, 15 + d() * 52, 0.1, 0.3); } c.restore(); }
  c.save(); fill(V.SLABS, "#d9cfba"); trace(c, V.SLABS); c.clip();
  c.translate(-573, 40.5); c.rotate(-V.BANDS.turn);
  if (near) { const d = dice(47); for (let j = -38; j < 40; j++) for (let x = -24 + (j % 3) * 0.4; x < 26; ) { const w = 0.8 + d() * 0.8, k = d(); c.fillStyle = `rgba(${k < 0.4 ? "176,152,118" : k < 0.75 ? "246,240,226" : "202,186,160"},${0.14 + d() * 0.22})`; c.fillRect(x, j * 0.6, w - 0.03, 0.57); x += w; } }
  c.fillStyle = "#77736d"; for (const x of V.BANDS.x) c.fillRect(x + 573 - 0.25, -26, 0.5, 52); for (const z of V.BANDS.z) c.fillRect(-26, z - 40.5 - 0.25, 52, 0.5);
  c.restore();
  fill(V.DARK, "#6b6863");
  if (near) { const d = dice(48); c.save(); trace(c, V.DARK); c.clip(); for (let z = 33; z < 48; z += 0.6) for (let x = -581; x < -565; x += 1.2) { c.fillStyle = `rgba(${d() < 0.5 ? "40,38,38" : "150,146,140"},${0.05 + d() * 0.14})`; c.fillRect(x + (round(z / 0.6) % 2) * 0.6, z, 1.17, 0.57); } c.restore(); }
  for (const [x, z] of V.SQUARE_TREES) { c.fillStyle = "#6d5a44"; c.beginPath(); c.arc(x, z, 0.6, 0, 7); c.fill(); }
}

/** Strade meno rovinate del vecchio piazzale, e sulle lastre di piazza Sergardi niente crepe. */
const WORN = `(0.45 * smoothstep(25.0, 33.0, length(metre - vec2(${V.SQUARE.x.toFixed(1)}, ${(-V.SQUARE.z).toFixed(1)}))))`;

interface Tile { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; map: THREE.CanvasTexture; c: C; key: string; x: number; z: number }
export function createTownGround(own: Own) {
  const group = new THREE.Group(), dressed = createDetail(own), key = (i: number, j: number) => `${i},${j}`;
  const sheet = (xs: readonly number[], zs: readonly number[], uv: (x: number, z: number) => readonly [number, number], skip: (x: number, z: number) => boolean = () => false) => {
    const g = new THREE.BufferGeometry(), pos: number[] = [], t: number[] = [], idx: number[] = [], n = xs.length;
    for (const z of zs) for (const x of xs) { pos.push(x, ground(x, z), z); t.push(...uv(x, z)); }
    for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < n - 1; i++) { if (skip((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) continue; const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }, steps = (a: number, b: number, s: number) => Array.from({ length: round((b - a) / s) + 1 }, (_, i) => a + i * s);
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.receiveShadow = true; group.add(o); return o; };

  // --- Lontano: il paese in un foglio solo, e i campi attorno ---
  const [x0, z0, x1, z1] = TOWN, W = x1 - x0, H = z1 - z0, size = 2048, tall = round((size * H) / W);
  const back = { polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4 }, wide = dressed(painted(size, tall, (c) => { const k = size / W; c.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); paint(c, TOWN, false, null); }, own, undefined, true), undefined, back, WORN);
  const inTown = (x: number, z: number) => [(x - x0) / W, 1 - (z - z0) / H] as const;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) { const g = sheet(steps(x0 + i * 512, x0 + (i + 1) * 512, STEP), steps(z0 + j * 544, z0 + (j + 1) * 544, STEP), inTown); own.push(g); add(g, wide); }
  const fields = dressed(painted(512, 512, (c) => { c.fillStyle = "#7f8456"; c.fillRect(0, 0, 512, 512); blots(c, 3, 260, [0, 0, 512, 512], [10, 90], 0.4, (k) => (k < 0.4 ? "98,108,62" : k < 0.75 ? "142,138,82" : "88,98,58")); }, own, [1, 1]));
  const rim = (a: number, b: number) => [a - 700, a - 320, a - 120, ...steps(a, b, 64), b + 120, b + 320, b + 700], out = sheet(rim(x0, x1), rim(z0, z1), (x, z) => [x / 700, z / 700], (x, z) => x > x0 && x < x1 && z > z0 && z < z1);
  own.push(out); add(out, fields);

  // --- Vicino: i riquadri fitti ---
  const yard = document.createElement("canvas"); yard.width = yard.height = 1440;
  { const c = yard.getContext("2d")!; c.setTransform(9, 0, 0, 9, 720, 720); paintYard(c, false); }
  const tiles: Tile[] = [], REACH = 150, MOST = 26;
  own.push({ dispose: () => { for (const t of tiles) { t.mesh.geometry.dispose(); t.map.dispose(); } } });
  const fill = (i: number, j: number, px: number, pz: number) => {
    const X = x0 + i * TILE, Z = z0 + j * TILE, area = [X, Z, X + TILE, Z + TILE] as const;
    // Quando i fogli sono finiti si cancella il più lontano.
    let t = tiles.length < MOST ? undefined : tiles.reduce((a, b) => (hypot(b.x - px, b.z - pz) > hypot(a.x - px, a.z - pz) ? b : a));
    if (!t) {
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = DOTS;
      const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      t = { mesh: add(new THREE.BufferGeometry(), dressed(map, undefined, {}, WORN)) as Tile["mesh"], map, c: canvas.getContext("2d")!, key: "", x: 0, z: 0 };
      tiles.push(t);
    }
    const k = DOTS / TILE, { c } = t;
    c.setTransform(k, 0, 0, k, -X * k, -Z * k); c.globalAlpha = 1;
    paint(c, area, true, yard);
    t.map.needsUpdate = true; t.mesh.geometry.dispose();
    t.mesh.geometry = sheet(steps(X, X + TILE, STEP), steps(Z, Z + TILE, STEP), (x, z) => [(x - X) / TILE, 1 - (z - Z) / TILE]);
    Object.assign(t, { key: key(i, j), x: X + TILE / 2, z: Z + TILE / 2 });
  };
  /** Il riquadro che manca più vicino, con chi guarda avanti che conta di più. */
  const next = (x: number, z: number, dx: number, dz: number, reach: number) => {
    let best = reach, pick: [number, number] | null = null;
    const i0 = floor((x - x0) / TILE), j0 = floor((z - z0) / TILE), n = ceil(reach / TILE), have = new Set(tiles.map((t) => t.key));
    for (let j = max(0, j0 - n); j <= min(H / TILE - 1, j0 + n); j++) for (let i = max(0, i0 - n); i <= min(W / TILE - 1, i0 + n); i++) {
      if (have.has(key(i, j))) continue;
      const a = x0 + (i + 0.5) * TILE - x, b = z0 + (j + 0.5) * TILE - z, d = hypot(a, b), v = d - 34 * ((a * dx + b * dz) / (d || 1));
      if (d < 46 ? v - 100 < best : v < best) { best = d < 46 ? v - 100 : v; pick = [i, j]; }
    }
    return pick;
  };
  return {
    group,
    /** Dipinge un riquadro, se ne manca uno attorno. */
    step(x: number, z: number, dx: number, dz: number, reach = REACH - 34) { const p = next(x, z, dx, dz, reach); if (p) fill(...p, x, z); return !!p; },
  };
}
