// Scontorna i disegni delle bustine (fatti con Nano Banana su fondo magenta) e li mette in
// public/bustine/ come WebP trasparenti.
//
//   node scripts/bustine-art.mjs [cartella degli originali]   (default: ../assets/bustine)
//
// Il magenta diventa trasparente; dove il bordo sfuma nel magenta il colore viene "ripulito"
// (si toglie la parte di magenta mescolata), così non restano aloni rosa.
// Per le cornici stampa anche dove sta la finestra trasparente al centro: serve ad allinearle.
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const src = resolve(process.argv[2] ?? "../assets/bustine");
const out = resolve("public/bustine");
mkdirSync(out, { recursive: true });

const CUT = ["bustina-benvenuto", "bustina-giornaliera", "bustina-classica", "bustina-oro", "dorso"];
const FRAMES = ["cornice-comune", "cornice-rara", "cornice-epica", "cornice-leggendaria"];

/** Quanto è "magenta" un pixel: rosso e blu alti, verde basso. */
const magentaness = (r, g, b) => Math.min(r, b) - g;
const LO = 95; // sotto: pieno
const HI = 205; // sopra: trasparente

async function key(name) {
  const { data, info } = await sharp(join(src, `${name}.jpg`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const m = magentaness(r, g, b);
    const a = m <= LO ? 1 : m >= HI ? 0 : 1 - (m - LO) / (HI - LO);
    if (a > 0 && a < 1) {
      // il pixel è colore*a + magenta*(1-a): si toglie il magenta
      data[i] = Math.max(0, Math.min(255, (r - 255 * (1 - a)) / a));
      data[i + 1] = Math.max(0, Math.min(255, g / a));
      data[i + 2] = Math.max(0, Math.min(255, (b - 255 * (1 - a)) / a));
    }
    data[i + 3] = Math.round(a * 255);
  }
  return { data, w, h };
}

/** Il rettangolo dei pixel visibili. */
function bbox(data, w, h) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] > 40) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return { x0, y0, x1, y1 };
}

/** La finestra trasparente della cornice: riempimento dal centro della parte alta. */
function windowOf(data, w, h, sx, sy) {
  const seen = new Uint8Array(w * h);
  const stack = [sy * w + sx];
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  while (stack.length) {
    const p = stack.pop();
    if (seen[p]) continue;
    seen[p] = 1;
    if (data[p * 4 + 3] > 128) continue;
    const x = p % w, y = (p / w) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (x > 0) stack.push(p - 1);
    if (x < w - 1) stack.push(p + 1);
    if (y > 0) stack.push(p - w);
    if (y < h - 1) stack.push(p + w);
  }
  return { x0, y0, x1, y1 };
}

const png = (data, w, h) => sharp(data, { raw: { width: w, height: h, channels: 4 } });

for (const name of CUT) {
  const { data, w, h } = await key(name);
  const b = bbox(data, w, h);
  const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
  await png(data, w, h).extract({ left: b.x0, top: b.y0, width: bw, height: bh }).webp({ quality: 88, alphaQuality: 95 }).toFile(join(out, `${name}.webp`));
  console.log(`${name}: ${bw}×${bh} (rapporto ${(bw / bh).toFixed(3)})`);
}

for (const name of FRAMES) {
  const { data, w, h } = await key(name);
  const b = bbox(data, w, h);
  const win = windowOf(data, w, h, w >> 1, Math.round(h * 0.35));
  // si tiene la tela intera (1024×1024): le cornici restano allineate tra loro
  await png(data, w, h).webp({ quality: 88, alphaQuality: 95 }).toFile(join(out, `${name}.webp`));
  console.log(`${name}: visibile ${JSON.stringify(b)} finestra ${JSON.stringify(win)}`);
}

await sharp(join(src, "sfondo.jpg")).resize(900).webp({ quality: 78 }).toFile(join(out, "sfondo.webp"));
console.log("sfondo: ok");
