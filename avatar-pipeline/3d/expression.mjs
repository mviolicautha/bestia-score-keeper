/**
 * Espressioni del viso per la testa 3D, gratis.
 *
 *   node expression.mjs felice arrabbiato …
 *
 * Legge Downloads/Assets/3d/espressioni/<nome>.png (o .jpg): la base 2D (`base.png`, 2048 px) modificata in
 * Nano Banana cambiando solo l'espressione. Tiene solo ciò che è cambiato rispetto alla base, ne fa un livello
 * trasparente (output/layers/expr/expr_<nome>.png) e lo proietta sulla testa con decal.mjs.
 *
 * Funziona bene per bocca, sopracciglia e guance. NON per gli occhi: sulla testa 3D sono in rilievo e spezzati in
 * tanti pezzi, e un disegno proiettato lascia vedere le pupille. Gli occhi chiusi sono palpebre 3D (characters3d.ts).
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const SRC = join(homedir(), "Downloads", "Assets", "3d", "espressioni");
const BASE = join(import.meta.dirname, "..", "output", "layers", "base.png");
const LAYERS = join(import.meta.dirname, "..", "output", "layers", "expr");
/** Solo il viso: il resto (orecchie, collo, maglietta) non deve mai cambiare. */
const FACE = { left: 760, top: 640, width: 530, height: 520 };

mkdirSync(SRC, { recursive: true });
mkdirSync(LAYERS, { recursive: true });

async function extract(name) {
  const file = ["png", "jpg", "jpeg", "webp"].map((e) => join(SRC, `${name}.${e}`)).find(existsSync);
  if (!file) throw new Error(`Manca ${name} in ${SRC}`);
  const base = await sharp(BASE).flatten({ background: "#ff00ff" }).raw().toBuffer();
  const art = await sharp(file).removeAlpha().resize(2048, 2048, { fit: "fill" }).raw().toBuffer();
  // Quanto è cambiato ogni pixel, solo dentro il riquadro del viso.
  const diff = Buffer.alloc(2048 * 2048);
  for (let y = FACE.top; y < FACE.top + FACE.height; y++)
    for (let x = FACE.left; x < FACE.left + FACE.width; x++) {
      const o = (y * 2048 + x) * 3;
      const d = Math.max(Math.abs(art[o] - base[o]), Math.abs(art[o + 1] - base[o + 1]), Math.abs(art[o + 2] - base[o + 2]));
      diff[y * 2048 + x] = Math.min(255, Math.max(0, (d - 14) * 10));
    }
  // Sfuma la maschera e la rinforza: il bordo del cambiamento si fonde con la pelle, il centro resta pieno.
  const mask = await sharp(diff, { raw: { width: 2048, height: 2048, channels: 1 } }).blur(5).toColourspace("b-w").raw().toBuffer();
  if (mask.length !== diff.length) throw new Error("Maschera con canali inattesi");
  const out = Buffer.alloc(2048 * 2048 * 4);
  for (let i = 0; i < 2048 * 2048; i++) {
    out[i * 4] = art[i * 3];
    out[i * 4 + 1] = art[i * 3 + 1];
    out[i * 4 + 2] = art[i * 3 + 2];
    out[i * 4 + 3] = Math.min(255, mask[i] * 2.5);
  }
  const layer = join(LAYERS, `expr_${name}.png`);
  await sharp(out, { raw: { width: 2048, height: 2048, channels: 4 } }).png().toFile(layer);
  execFileSync(process.execPath, [join(import.meta.dirname, "decal.mjs"), `expr_${name}`], { stdio: "inherit" });
}

for (const name of process.argv.slice(2)) await extract(name);
