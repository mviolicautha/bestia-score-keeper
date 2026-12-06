/**
 * Skin automatiche dai vestiti 2D, senza Nano Banana: il pezzo 2D (mezzo busto, braccia lungo i fianchi) si
 * ridisegna sulle sagome 3D (figura intera, braccia a T), poi skin.mjs lo proietta sul modello.
 *
 *   node auto-skin.mjs maglietta outfit_ce outfit_tshirt …
 *
 * Scrive Downloads/Assets/3d/skin/auto_<id>_fronte.png e _retro.png e la texture skin_<id>.webp.
 * Davanti: il disegno 2D, rimappato. Dietro il 2D non c'è: per ogni riga il colore mediano del davanti
 * (strisce e colori restano, scritte e loghi no).
 *
 * Corrispondenze (misurate su base.png): la testa 3D è quella del 2D, quindi in verticale 2405 px per metro con la
 * cima della testa (y 476 px) a 1,701 m; in orizzontale il busto 2D è largo come quello 3D a ~2600 px per metro.
 * Le braccia 2D pendono da spalle a (±517, 1450 px): la distanza dalla spalla lungo il braccio 3D diventa la distanza
 * verso il basso nel 2D.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import sharp from "sharp";

const LAYERS = join(import.meta.dirname, "..", "output", "layers");
const SHEETS = join(import.meta.dirname, "sagome");
const OUT = join(homedir(), "Downloads", "Assets", "3d", "skin");
const SIZE = 2048;
const FRAME = { span: 1.8, y: 0.85 };
const BG = [169, 199, 232];
const V = 2405, H = 2600, HEAD_TOP_M = 1.701, HEAD_TOP_PX = 476;
/** Spalla nel 3D (m) e attaccatura del braccio nel 2D (px). */
const SHOULDER_3D = { x: 0.19, y: 1.3 };
const ARM_2D = { x: 517, y: 1450 };
/** Fin dove arriva la maglia nel 3D e da dove inizia il collo (m). */
const SHIRT = { bottom: 0.84, top: 1.43 };
/** Sotto questa altezza si dipinge solo dove la sagoma è la maglietta grigia (i jeans restano). */
const HEM_ZONE = 1.0;
/** Sotto HEM_ZONE: cosa è ancora vestito. Giacca: tutto fino all'orlo (giacca e pantaloni sono dello stesso blu). */
const HEM = { giacca: (buf, i, ym) => ym > 0.955 };
const isGreyShirt = (buf, i) => {
  const [r, g, b] = [buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]];
  return Math.min(r, g, b) > 140 && Math.max(r, g, b) - Math.min(r, g, b) < 28;
};

mkdirSync(OUT, { recursive: true });
const toMeters = (tx, ty) => [((tx - SIZE / 2) / SIZE) * FRAME.span, FRAME.y + ((SIZE / 2 - ty) / SIZE) * FRAME.span];

async function load2D(id) {
  const file = join(LAYERS, id.split("_")[0], `${id}.png`);
  if (!existsSync(file)) throw new Error(`Manca ${file}`);
  // Il pezzo sopra la base: si vede come nel gioco 2D.
  const { data } = await sharp(join(LAYERS, "base.png")).composite([{ input: file }]).raw().toBuffer({ resolveWithObject: true });
  // Ultima riga in cui il vestito c'è davvero al centro del busto: sotto, si allunga quella (niente maglietta grigia della base).
  const { data: own } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let last = SIZE - 1;
  while (last > 1200 && own[(last * SIZE + SIZE / 2) * 4 + 3] < 128) last--;
  return { data, last: last - 6 };
}

function sample2D(art, x, y) {
  const px = Math.min(SIZE - 1, Math.max(0, Math.round(x)));
  // Le spalle 2D scendono, quelle 3D (a T) no: se si cade sullo sfondo si scende finché si trova il vestito.
  for (let py = Math.max(0, Math.round(y)); py < Math.min(SIZE, Math.round(y) + 220); py++) {
    const o = (py * SIZE + px) * 4;
    if (art[o + 3] > 128) return [art[o], art[o + 1], art[o + 2]];
  }
  return null;
}

async function makeFront(form, { data: art, last }) {
  const { data: sheet } = await sharp(join(SHEETS, `${form}_fronte.png`)).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(sheet);
  const isBody = (i) => Math.abs(sheet[i * 3] - BG[0]) + Math.abs(sheet[i * 3 + 1] - BG[1]) + Math.abs(sheet[i * 3 + 2] - BG[2]) > 30;
  // Mezza larghezza del busto per riga, sotto le ascelle (dove le braccia non si attaccano).
  for (let ty = 0; ty < SIZE; ty++) {
    const [, ym] = toMeters(0, ty);
    if (ym < SHIRT.bottom || ym > SHIRT.top) continue;
    for (let tx = 0; tx < SIZE; tx++) {
      const i = ty * SIZE + tx;
      if (!isBody(i) || (ym < HEM_ZONE && !(HEM[form] ?? isGreyShirt)(sheet, i, ym))) continue;
      const [xm] = toMeters(tx, ty);
      let c;
      if (Math.abs(xm) <= SHOULDER_3D.x) {
        // Busto: stessa posizione, scale diverse in orizzontale e verticale; sotto il bordo del 2D si allunga l'ultima riga.
        c = sample2D(art, SIZE / 2 + xm * H, Math.min(last, HEAD_TOP_PX + (HEAD_TOP_M - ym) * V));
      } else {
        // Braccio: lungo il braccio 3D (verso l'esterno) = verso il basso nel 2D; lo spessore = la larghezza del braccio 2D.
        const side = Math.sign(xm);
        const along = Math.abs(xm) - SHOULDER_3D.x;
        const across = ym - SHOULDER_3D.y;
        c = sample2D(art, SIZE / 2 + side * (SIZE / 2 - ARM_2D.x) - side * across * H, Math.min(SIZE - 4, ARM_2D.y + along * V));
      }
      if (c) out.set(c, i * 3);
    }
  }
  return out;
}

/** Dietro: per ogni riga il colore mediano dei fianchi del davanti (le stampe stanno al centro), sulla sagoma del retro. */
async function makeBack(form, front) {
  const { data: sheet } = await sharp(join(SHEETS, `${form}_retro.png`)).raw().toBuffer({ resolveWithObject: true });
  const { data: tpl } = await sharp(join(SHEETS, `${form}_fronte.png`)).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(sheet);
  const isBody = (buf, i) => Math.abs(buf[i * 3] - BG[0]) + Math.abs(buf[i * 3 + 1] - BG[1]) + Math.abs(buf[i * 3 + 2] - BG[2]) > 30;
  for (let ty = 0; ty < SIZE; ty++) {
    const [, ym] = toMeters(0, ty);
    if (ym < SHIRT.bottom || ym > SHIRT.top - 0.03) continue;
    // Solo i pixel cambiati rispetto alla sagoma: sono il vestito, non la pelle.
    const row = [];
    for (let tx = 0; tx < SIZE; tx++) {
      const i = ty * SIZE + tx;
      const [xm] = toMeters(tx, ty);
      if (Math.abs(xm) < 0.1 || Math.abs(xm) > 0.17 || !isBody(front, i)) continue;
      const d = Math.abs(front[i * 3] - tpl[i * 3]) + Math.abs(front[i * 3 + 1] - tpl[i * 3 + 1]) + Math.abs(front[i * 3 + 2] - tpl[i * 3 + 2]);
      if (d > 40) row.push([front[i * 3], front[i * 3 + 1], front[i * 3 + 2]]);
    }
    if (row.length < 12) continue;
    // Un po' sopra la mediana: i fianchi del 2D sono in ombra, il retro verrebbe troppo scuro.
    const median = [0, 1, 2].map((k) => row.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(row.length * 0.68)]);
    for (let tx = 0; tx < SIZE; tx++) {
      const i = ty * SIZE + tx;
      const [xm] = toMeters(tx, ty);
      // Busto e maniche fin dove arrivano davanti.
      const mirror = ty * SIZE + (SIZE - 1 - tx);
      const changedFront = Math.abs(front[mirror * 3] - tpl[mirror * 3]) + Math.abs(front[mirror * 3 + 1] - tpl[mirror * 3 + 1]) + Math.abs(front[mirror * 3 + 2] - tpl[mirror * 3 + 2]) > 40;
      if (ym < HEM_ZONE && !(HEM[form] ?? isGreyShirt)(sheet, i, ym)) continue;
      if (isBody(sheet, i) && (Math.abs(xm) <= SHOULDER_3D.x || changedFront)) out.set(median, i * 3);
    }
  }
  return out;
}

const [form, ...ids] = process.argv.slice(2);
if (!form || !ids.length) throw new Error("Uso: node auto-skin.mjs <forma> <id del vestito 2D> …");
for (const id of ids) {
  const art = await load2D(id);
  const front = await makeFront(form, art);
  const back = await makeBack(form, front);
  const name = `auto_${id}`;
  for (const [view, buf] of [["fronte", front], ["retro", back]])
    await sharp(buf, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(join(OUT, `${name}_${view}.png`));
  execFileSync(process.execPath, [join(import.meta.dirname, "skin.mjs"), "applica", form, name], { stdio: "inherit" });
}
