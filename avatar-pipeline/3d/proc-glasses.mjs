/**
 * Occhiali costruiti nel codice (bestia-web/src/app/prova-3d/proceduralGlasses.ts) dai livelli 2D, senza Meshy.
 *
 *   node proc-glasses.mjs
 *
 * Nel 2D le lenti mostrano gli occhi e la pelle dietro: sulla testa 3D sarebbero un secondo paio di occhi.
 * Si tiene la montatura (colore vicino a `frame`); dentro le lenti (riempimento dal centro, chiuso dalla montatura)
 * va un vetro del colore `tint` con trasparenza `alpha`; con `opaque` le lenti restano come nel disegno
 * (lenti specchiate o scure). Il resto (pelle, ombre) sparisce.
 */
import { join } from "node:path";
import sharp from "sharp";

const LAYERS = join(import.meta.dirname, "..", "output", "layers", "glasses");
const OUT = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d");
/** Riquadro (px su 2048), colore della montatura, vetro, centri delle lenti. */
const GLASSES = {
  glasses_orange: { box: [753, 766, 541, 208], frame: [174, 90, 56], tol: 70, tint: [255, 240, 225], alpha: 40, lenses: [[905, 860], [1145, 860]] },
  glasses_aviator_orange: { box: [762, 748, 523, 211], frame: [186, 94, 41], tol: 60, tint: [230, 120, 50], alpha: 120, lenses: [[903, 849], [1147, 849]], lensShape: [114, 90] },
  glasses_veloci: { box: [753, 744, 540, 231], opaque: true },
};

const skinLike = (r, g, b) => r > 140 && r > g * 1.1 && b > g * 0.55 && g > 85;

for (const [id, spec] of Object.entries(GLASSES)) {
  const [left, top, w, h] = spec.box;
  const { data } = await sharp(join(LAYERS, `${id}.png`)).extract({ left, top, width: w, height: h }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(w * h * 4);
  const px = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  if (spec.opaque) {
    for (let i = 0; i < w * h; i++) {
      const [r, g, b, a] = px(i);
      if (a > 60 && !skinLike(r, g, b)) out.set([r, g, b, a], i * 4);
    }
  } else {
    const isFrame = (i) => {
      const [r, g, b, a] = px(i);
      // Montature arancioni: molto sature (pupille e contorni degli occhi no).
      return a > 120 && !skinLike(r, g, b) && r - b > 85 && Math.abs(r - spec.frame[0]) + Math.abs(g - spec.frame[1]) + Math.abs(b - spec.frame[2]) < spec.tol * 1.6;
    };
    // Lenti colorate quanto la montatura (aviator): la lente è un'ellisse fissa, la montatura solo fuori.
    const inLens = (i) => spec.lensShape && spec.lenses.some(([lx, ly]) => (((i % w) + left - lx) / spec.lensShape[0]) ** 2 + ((((i / w) | 0) + top - ly) / spec.lensShape[1]) ** 2 < 1);
    for (let i = 0; i < w * h; i++) {
      if (inLens(i)) out.set([...spec.tint, spec.alpha], i * 4);
      else if (isFrame(i)) out.set([...px(i).slice(0, 3), 255], i * 4);
    }
    // Lenti: riempimento dal centro fino alla montatura, entro un'ellisse (se la montatura ha un buco non si esce).
    for (const [lx, ly] of spec.lensShape ? [] : spec.lenses) {
      const cx = lx - left, cy = ly - top, rx = 120, ry = 85;
      const seen = new Uint8Array(w * h);
      const stack = [cy * w + cx];
      while (stack.length) {
        const i = stack.pop();
        if (seen[i]) continue;
        seen[i] = 1;
        const x = i % w, y = (i / w) | 0;
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1 || isFrame(i)) continue;
        out.set([...spec.tint, spec.alpha], i * 4);
        for (const n of [i - 1, i + 1, i - w, i + w]) if (n >= 0 && n < w * h && !seen[n]) stack.push(n);
      }
    }
  }
  const file = join(OUT, `proc_${id}.webp`);
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 90, alphaQuality: 95 }).toFile(file);
  console.log(file);
}
