// Personaggi speciali: un giocatore con una base tutta sua (la sua faccia) al posto di quella comune.
//
//   npm run special
//
// Per ogni special/<nome>.jpg (una modifica di body.jpg generata come gli altri asset: stessa posa,
// stesso sfondo magenta, solo la faccia diversa) scrive in <webDir>/public/speciali/:
//   <nome>.webp       la base trasparente, a 512 px, con le sue sopracciglia (non si ricolorano)
//   <nome>_face.webp  solo la faccia, con il bordo sfumato: l'app la disegna sopra a tutto,
//                     così nessun pezzo può coprirla
//
// Sta fuori da public/avatars perché `npm run export` svuota quella cartella.
// Il nome del file è il nome del giocatore (minuscolo); l'elenco dei giocatori speciali è in
// bestia-web/src/lib/avatar/special.ts.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8'));
const SRC = path.join(HERE, 'special');
const OUT = path.join(path.resolve(HERE, config.webDir), 'public', 'speciali');
const S = config.webSize || 512;

// Faccia: ellisse dalle sopracciglia al mento, orecchie escluse (frazioni dell'immagine).
const FACE = { cx: 0.5, cy: 0.469, rx: 0.125, ry: 0.133, feather: 0.012 };

const despill = (r, g, b) => { const mn = Math.min(r, b); if (mn > g) { const k = mn - g; r -= k; b -= k; } return [r, g, b]; };
const webp = (buf) => sharp(buf, { raw: { width: S, height: S, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, effort: 5 });

fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC).filter((f) => /\.(jpe?g|png|webp)$/i.test(f))) {
  const id = path.parse(f).name.toLowerCase();
  // Stesso scontorno del magenta di build.mjs, già alla misura dell'app.
  const data = await sharp(path.join(SRC, f)).removeAlpha().resize(S, S, { kernel: 'lanczos3' }).raw().toBuffer();
  const base = Buffer.alloc(S * S * 4), face = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const v = (Math.min(r, b) - g - 55) / (150 - 55);
    const a = 1 - (v < 0 ? 0 : v > 1 ? 1 : v);
    const px = a < 0.999 ? despill(r, g, b) : [r, g, b];
    base.set([...px, Math.round(a * 255)], i * 4);
    // distanza dal bordo dell'ellisse (in frazioni dell'immagine, circa)
    const x = (i % S) / S, y = Math.floor(i / S) / S;
    const d = (Math.hypot((x - FACE.cx) / FACE.rx, (y - FACE.cy) / FACE.ry) - 1) * Math.min(FACE.rx, FACE.ry);
    const fa = d <= -FACE.feather ? 1 : d >= 0 ? 0 : -d / FACE.feather;
    face.set([...px, Math.round(a * fa * 255)], i * 4);
  }
  await webp(base).toFile(path.join(OUT, `${id}.webp`));
  await webp(face).toFile(path.join(OUT, `${id}_face.webp`));
  console.log(`  ✓ ${id}`);
}
