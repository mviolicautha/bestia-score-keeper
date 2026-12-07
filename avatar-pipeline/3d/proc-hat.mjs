/**
 * Texture per un cappello costruito nel codice (bestia-web/src/app/prova-3d/proceduralHats.ts), dal livello 2D.
 *
 *   node proc-hat.mjs hat_cap_camo 746 347 559 412
 *   node proc-hat.mjs hat_jiad 704 470 640 965 --alpha
 *
 * Ritaglia il livello (x, y, larghezza, altezza su 2048), toglie la fronte in ombra sotto la visiera
 * e riempie i pixel vuoti col colore vicino: dietro e ai lati il cappello pesca anche lì.
 * Con --alpha (gusci che avvolgono la testa) resta trasparente solo il buco del viso (le zone vuote chiuse
 * dal disegno, anche con piccole fessure); fuori dal contorno è pieno. Non toglie la pelle ed esce a 1024 px.
 * Altre opzioni: --size 1024 (pezzi grandi), --no-skin (colori simili alla pelle che fanno parte del cappello),
 * --vents (fori del casco: la pelle vista attraverso, ovunque, e i vuoti chiusi dal disegno diventano grigio scuro).
 */
import { join } from "node:path";
import sharp from "sharp";

const args = process.argv.slice(2);
const keepAlpha = args.includes("--alpha");
const noSkin = keepAlpha || args.includes("--no-skin");
const vents = args.includes("--vents");
const sizeAt = args.indexOf("--size");
const size = sizeAt >= 0 ? Number(args[sizeAt + 1]) : keepAlpha ? 1024 : 512;
const [id, ...box] = args.filter((a, i) => !a.startsWith("--") && (sizeAt < 0 || i !== sizeAt + 1));
const [left, top, width, height] = box.map(Number);
if (!id || !height) throw new Error("Uso: node proc-hat.mjs <id> <x> <y> <larghezza> <altezza>");

const file = join(import.meta.dirname, "..", "output", "layers", id.split("_")[0], `${id}.png`); // anche capelli (hair_…)
const { data, info } = await sharp(file).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const w = info.width, h = info.height;
const valid = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) {
  const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  // Pelle nella metà bassa: è la fronte vista sotto la visiera, non il cappello.
  const skin = !noSkin && (vents || i / w > h * 0.5) && r > 140 && r > g * 1.15 && b > g * 0.7 && g > r * 0.5; // il rosso pieno non è pelle
  // Nei fori la pelle è in ombra: basta che sia più rossa che verde e blu.
  const shadowSkin = vents && r > 80 && r > g * 1.2 && r > b * 1.3;
  valid[i] = a > 128 && !skin && !shadowSkin ? 1 : 0;
}
// Gusci: il bordo del disegno (sfumato sulla pelle, più chiaro) non si propaga nei vuoti; si riempie dall'interno.
if (keepAlpha) {
  const EDGE = 6, src = valid.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!src[y * w + x]) continue;
      search: for (let dy = -EDGE; dy <= EDGE; dy++)
        for (let dx = -EDGE; dx <= EDGE; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && !src[yy * w + xx]) { valid[y * w + x] = 0; break search; }
        }
    }
}
const from = new Int32Array(w * h).fill(-1);
let front = [];
for (let i = 0; i < w * h; i++) if (valid[i]) { from[i] = i; front.push(i); }
while (front.length) {
  const next = [];
  for (const i of front)
    for (const n of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w])
      if (n >= 0 && n < w * h && from[n] < 0) { from[n] = from[i]; next.push(n); }
  front = next;
}
// Buchi: vuoti che non si raggiungono dal bordo passando tra pixel lontani almeno GAP dal disegno.
const hole = new Uint8Array(w * h);
if (keepAlpha) {
  const GAP = 12;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = data[i * 4 + 3] > 128 ? 1 : 0;
  // Disegno ingrossato (righe poi colonne): chiude le fessure strette.
  const grow = (src, step, len, lines, lineStep) => {
    const dst = new Uint8Array(w * h);
    for (let l = 0; l < lines; l++)
      for (let k = 0; k < len; k++) {
        let on = 0;
        for (let d = -GAP; d <= GAP && !on; d++) { const kk = k + d; if (kk >= 0 && kk < len && src[l * lineStep + kk * step]) on = 1; }
        dst[l * lineStep + k * step] = on;
      }
    return dst;
  };
  const thick = grow(grow(solid, 1, w, h, w), w, h, w, 1);
  const outside = new Uint8Array(w * h);
  let queue = [];
  for (let x = 0; x < w; x++) queue.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) queue.push(y * w, y * w + w - 1);
  queue = queue.filter((i) => !thick[i]);
  for (const i of queue) outside[i] = 1;
  while (queue.length) {
    const next = [];
    for (const i of queue)
      for (const n of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w])
        if (n >= 0 && n < w * h && !outside[n] && !thick[n]) { outside[n] = 1; next.push(n); }
    queue = next;
  }
  // Il vuoto tra il disegno ingrossato e quello vero, attorno a un buco, è buco anche lui.
  const reach = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) reach[i] = !solid[i] && !thick[i] && !outside[i] ? 1 : 0;
  const near = grow(grow(reach, 1, w, h, w), w, h, w, 1);
  // Anche il vuoto dentro l'ovale del viso è buco, pure se il disegno lo lascia aperto in basso (carta del Bauli).
  for (let i = 0; i < w * h; i++) {
    const fx = (left + (i % w) - 1024) / 250, fy = (top + Math.floor(i / w) - 950) / 330;
    hole[i] = !solid[i] && (near[i] || fx * fx + fy * fy < 1) ? 1 : 0;
  }
}
// Fori: i pixel non validi che non toccano il bordo passando per altri non validi (la pelle dentro i fori).
const vent = new Uint8Array(w * h);
if (vents) {
  const open = new Uint8Array(w * h);
  let queue = [];
  for (let x = 0; x < w; x++) queue.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) queue.push(y * w, y * w + w - 1);
  queue = queue.filter((i) => !valid[i]);
  for (const i of queue) open[i] = 1;
  while (queue.length) {
    const next = [];
    for (const i of queue)
      for (const n of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w])
        if (n >= 0 && n < w * h && !open[n] && !valid[n]) { open[n] = 1; next.push(n); }
    queue = next;
  }
  for (let i = 0; i < w * h; i++) vent[i] = !valid[i] && !open[i] ? 1 : 0;
}
const channels = keepAlpha ? 4 : 3;
const out = Buffer.alloc(w * h * channels);
for (let i = 0; i < w * h; i++) {
  for (let k = 0; k < 3; k++) out[i * channels + k] = vent[i] ? [38, 38, 44][k] : data[Math.max(0, from[i]) * 4 + k];
  if (keepAlpha) out[i * 4 + 3] = hole[i] ? 0 : 255;
}
const dest = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d", `proc_${id}.webp`);
await sharp(out, { raw: { width: w, height: h, channels } }).resize(size, Math.round((size * h) / w)).webp({ quality: 88 }).toFile(dest);
console.log(dest);
