/**
 * Decalcomanie per la testa 3D, gratis: barba, baffi, sigaretta, mascherina… dai livelli 2D che ci sono già.
 *
 *   node decal.mjs facial_beard_short mouth_cigarette …
 *
 * La testa 3D è stata generata dal ritaglio di `base.png`, quindi ogni livello 2D (allineato alla base)
 * si proietta di fronte sulla sua texture. Esce una texture trasparente per pezzo
 * (bestia-web/public/prova3d/decal_<id>.webp) che l'app stende su una copia della testa.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const HEAD = join(homedir(), "Downloads", "Assets", "3d", "head.glb");
const LAYERS = join(import.meta.dirname, "..", "output", "layers");
const OUT = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d");
/** Dalla testa (unità del modello, alta ±0,476) al pixel di `base.png` (2048): vedi README. */
const PX_PER_UNIT = 813;
/** Pixel della cima della testa, al centro. */
const TOP = [1024, 476];
const SIZE = 1024;

const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(HEAD);
const prim = doc.getRoot().listMeshes()[0].listPrimitives()[0];
const read = (sem) => {
  const a = prim.getAttribute(sem);
  return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, []));
};
const pos = read("POSITION");
const uv = read("TEXCOORD_0");
const idx = Array.from(prim.getIndices().getArray());

// Normali dei triangoli: si dipinge solo ciò che guarda in avanti.
const facing = [];
for (let i = 0; i < idx.length; i += 3) {
  const [a, b, c] = [pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]];
  const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  // Nel viso alcuni triangoli (pupille) hanno il verso invertito: davanti conta solo quanto guardano avanti o indietro.
  const nz = n[2] / (Math.hypot(...n) || 1);
  facing.push((a[2] + b[2] + c[2]) / 3 > 0.2 ? Math.abs(nz) : nz);
}

for (const id of process.argv.slice(2)) {
  const category = id.split("_")[0];
  const { data: art, info } = await sharp(join(LAYERS, category, `${id}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(SIZE * SIZE * 4);
  const done = new Uint8Array(SIZE * SIZE);
  for (let t = 0; t < idx.length; t += 3) {
    const nz = facing[t / 3];
    if (nz < 0.05) continue;
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const [a, b, c] = tri.map((i) => [uv[i][0] * SIZE, uv[i][1] * SIZE]);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (!area) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(SIZE - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area;
        const w1 = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.01 || w1 < -0.01 || w2 < -0.01) continue;
        const p = [0, 1].map((k) => pos[tri[0]][k] * w0 + pos[tri[1]][k] * w1 + pos[tri[2]][k] * w2);
        const sx = Math.round(TOP[0] + p[0] * PX_PER_UNIT), sy = Math.round(TOP[1] + (0.476 - p[1]) * PX_PER_UNIT);
        if (sx < 0 || sy < 0 || sx >= info.width || sy >= info.height) continue;
        const s = (sy * info.width + sx) * 4, o = (y * SIZE + x) * 4;
        // Sui fianchi la proiezione si allunga: lì il disegno sfuma.
        const fade = Math.min(1, (nz - 0.05) / 0.25);
        for (let k = 0; k < 3; k++) out[o + k] = art[s + k];
        out[o + 3] = art[s + 3] * fade;
        done[y * SIZE + x] = 1;
      }
  }
  // Un pixel di margine attorno alle isole UV, per non vedere bordi chiari.
  for (let i = 0; i < done.length; i++) {
    if (done[i]) continue;
    for (const n of [i - 1, i + 1, i - SIZE, i + SIZE]) {
      if (n < 0 || n >= done.length || !done[n]) continue;
      out.copy(out, i * 4, n * 4, n * 4 + 4);
      break;
    }
  }
  const file = join(OUT, `decal_${id}.webp`);
  await sharp(out, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: 88, alphaQuality: 90 }).toFile(file);
  console.log(file);
}
