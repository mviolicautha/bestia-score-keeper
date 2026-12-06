/**
 * Sagome piatte per sfondi ed extra (drago, ali, bandiera, maialino…): il livello 2D ritagliato, con la sua
 * trasparenza, da mettere dietro o davanti al busto 3D. 0 crediti.
 *
 *   node cards.mjs back_dragon extra_pig …
 *
 * Scrive bestia-web/public/prova3d/card_<id>.webp e stampa i riquadri (px su 2048) da copiare in proceduralCards.ts.
 */
import { join } from "node:path";
import sharp from "sharp";

const LAYERS = join(import.meta.dirname, "..", "output", "layers");
const OUT = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d");

for (const id of process.argv.slice(2)) {
  const file = join(LAYERS, id.split("_")[0], `${id}.png`);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  let b = [W, W, 0, 0];
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 40) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  const box = [b[0], b[1], b[2] - b[0] + 1, b[3] - b[1] + 1];
  const scale = Math.min(1, 1024 / Math.max(box[2], box[3]));
  await sharp(file)
    .extract({ left: box[0], top: box[1], width: box[2], height: box[3] })
    .resize(Math.round(box[2] * scale), Math.round(box[3] * scale))
    .webp({ quality: 86, alphaQuality: 90 })
    .toFile(join(OUT, `card_${id}.webp`));
  console.log(`  ${id}: [${box.join(", ")}],`);
}
