/**
 * Texture per un cappello costruito nel codice (bestia-web/src/app/prova-3d/proceduralHats.ts), dal livello 2D.
 *
 *   node proc-hat.mjs hat_cap_camo 746 347 559 412
 *
 * Ritaglia il livello (x, y, larghezza, altezza su 2048), toglie la fronte in ombra sotto la visiera
 * e riempie i pixel vuoti col colore vicino: dietro e ai lati il cappello pesca anche lì.
 */
import { join } from "node:path";
import sharp from "sharp";

const [id, ...box] = process.argv.slice(2);
const [left, top, width, height] = box.map(Number);
if (!id || !height) throw new Error("Uso: node proc-hat.mjs <id> <x> <y> <larghezza> <altezza>");

const file = join(import.meta.dirname, "..", "output", "layers", id.split("_")[0], `${id}.png`); // anche capelli (hair_…)
const { data, info } = await sharp(file).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const w = info.width, h = info.height;
const valid = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) {
  const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  // Pelle nella metà bassa: è la fronte vista sotto la visiera, non il cappello.
  const skin = i / w > h * 0.5 && r > 140 && r > g * 1.15 && b > g * 0.7;
  valid[i] = a > 128 && !skin ? 1 : 0;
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
const out = Buffer.alloc(w * h * 3);
for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = data[Math.max(0, from[i]) * 4 + k];
const dest = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d", `proc_${id}.webp`);
await sharp(out, { raw: { width: w, height: h, channels: 3 } }).resize(512, Math.round((512 * h) / w)).webp({ quality: 88 }).toFile(dest);
console.log(dest);
