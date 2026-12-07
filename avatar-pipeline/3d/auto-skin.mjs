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
/** Centro del braccio 3D a T (m) e quanto si stringe il suo spessore per stare nel braccio 2D. */
const ARM_Y = 1.265, ARM_SQUEEZE = 0.6;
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
/**
 * Sagome con maniche lunghe: il 2D (mezzo busto) le maniche non le mostra, quindi maniche, colletto e retro prendono
 * un solo colore (il dominante dei fianchi del 2D) con le ombre della sagoma. `hem`: orlo (m); `cloth`: il pixel della
 * sagoma è il capo (e non pelle, camicia o pantaloni).
 */
const JACKET = {
  giacca: { hem: 0.79, cloth: (buf, i) => buf[i * 3 + 2] > buf[i * 3] + 35 && buf[i * 3 + 2] > buf[i * 3 + 1] + 20 },
  giubbotto: {
    hem: 0.85,
    cloth: (buf, i) => Math.min(buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]) > 90 && Math.max(buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]) - Math.min(buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]) < 28,
  },
};
/** Tinte scelte a mano dove il colore medio dei fianchi verrebbe fangoso (patchwork). */
const TINTA = { outfit_milo: [225, 110, 40], outfit_apron_abs: [81, 113, 165] };
const lum = (buf, i) => 0.3 * buf[i * 3] + 0.59 * buf[i * 3 + 1] + 0.11 * buf[i * 3 + 2];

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
  return { data, own, last: last - 6 };
}

/** Colore del vestito sui fianchi del 2D (maniche e lati del busto): media dei gruppi più frequenti fino al 40%. */
function dominant(id, { own, last }) {
  if (TINTA[id]) return TINTA[id];
  const bins = new Map();
  for (let y = 1450; y < last; y += 2)
    for (let x = 0; x < SIZE; x += 2) {
      const dx = Math.abs(x - SIZE / 2);
      const o = (y * SIZE + x) * 4;
      if (dx < 250 || dx > 470 || own[o + 3] < 200) continue;
      const key = (own[o] >> 5) * 64 + (own[o + 1] >> 5) * 8 + (own[o + 2] >> 5);
      const b = bins.get(key) ?? [0, 0, 0, 0];
      b[0] += own[o]; b[1] += own[o + 1]; b[2] += own[o + 2]; b[3]++;
      bins.set(key, b);
    }
  const sorted = [...bins.values()].sort((a, b) => b[3] - a[3]);
  if (!sorted.length) throw new Error("Vestito 2D vuoto sui fianchi");
  const total = sorted.reduce((n, b) => n + b[3], 0);
  const sum = [0, 0, 0, 0];
  for (const b of sorted) {
    b.forEach((v, k) => (sum[k] += v));
    if (sum[3] >= total * 0.4) break;
  }
  return sum.slice(0, 3).map((v) => v / sum[3]);
}

/** Il colore con l'ombra della sagoma: luminosità del pixel rispetto a quella tipica del capo. */
const shaded = (color, buf, i, ref) => {
  const k = Math.min(1.25, Math.max(0.55, lum(buf, i) / ref));
  return color.map((v) => Math.min(255, Math.round(v * k)));
};

/** Luminosità mediana dei pixel `ok` del busto della sagoma. */
function refLum(buf, ok) {
  const l = [];
  for (let ty = 0; ty < SIZE; ty += 2)
    for (let tx = 0; tx < SIZE; tx += 2) {
      const [xm, ym] = toMeters(tx, ty);
      const i = ty * SIZE + tx;
      if (Math.abs(xm) < 0.17 && ym > 0.9 && ym < 1.3 && ok(buf, i)) l.push(lum(buf, i));
    }
  return l.sort((a, b) => a - b)[l.length >> 1] || 128;
}

/** Sotto il fondo del 2D le giacche sfumano nella tinta in questi px (2D). */
const FADE = 60;

function sample2D(art, x, y) {
  const px = Math.min(SIZE - 1, Math.max(0, Math.round(x)));
  // Le spalle 2D scendono, quelle 3D (a T) no: se si cade sullo sfondo si scende finché si trova il vestito.
  for (let py = Math.max(0, Math.round(y)); py < Math.min(SIZE, Math.round(y) + 220); py++) {
    const o = (py * SIZE + px) * 4;
    if (art[o + 3] > 128) return [art[o], art[o + 1], art[o + 2]];
  }
  return null;
}

async function makeFront(form, { data: art, own, last }, color, mode) {
  const { data: sheet } = await sharp(join(SHEETS, `${form}_fronte.png`)).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(sheet);
  const isBody = (i) => Math.abs(sheet[i * 3] - BG[0]) + Math.abs(sheet[i * 3 + 1] - BG[1]) + Math.abs(sheet[i * 3 + 2] - BG[2]) > 30;
  const jacket = JACKET[form];
  // Le giacche (e con --retro tinta|sagoma anche le magliette) sotto il fondo del 2D sfumano nella tinta.
  const fade = jacket?.cloth ?? (mode === "tinta" || mode === "sagoma" ? isGreyShirt : null);
  const clothOf = jacket?.cloth ?? isGreyShirt;
  const ref = refLum(sheet, clothOf);
  for (let ty = 0; ty < SIZE; ty++) {
    const [, ym] = toMeters(0, ty);
    if (ym < (jacket?.hem ?? SHIRT.bottom) || ym > SHIRT.top) continue;
    for (let tx = 0; tx < SIZE; tx++) {
      const i = ty * SIZE + tx;
      if (!isBody(i)) continue;
      if (jacket ? ym < HEM_ZONE && !jacket.cloth(sheet, i) : ym < HEM_ZONE && !(HEM[form] ?? isGreyShirt)(sheet, i, ym)) continue;
      const [xm] = toMeters(tx, ty);
      let c;
      if (Math.abs(xm) <= SHOULDER_3D.x) {
        // Busto: stessa posizione, scale diverse in orizzontale e verticale; sotto il bordo del 2D si ripete il fondo.
        const cloth = fade?.(sheet, i);
        const shoulder = jacket && cloth && Math.abs(xm) > 0.13;
        const y = HEAD_TOP_PX + (HEAD_TOP_M - ym) * V;
        if (jacket && cloth) {
          // Giacca: il 2D solo se lì c'è proprio (niente ricerca verso il basso, che sulle spalle pesca la maglietta
          // grigia della base); sulle spalle conta solo il vestito, senza bordi sfumati. Sennò tinta unica.
          const o = (Math.round(Math.min(last, y)) * SIZE + Math.round(SIZE / 2 + xm * H)) * 4;
          const ok = shoulder ? own[o + 3] > 240 : art[o + 3] > 200;
          c = ok ? [art[o], art[o + 1], art[o + 2]] : shaded(color, sheet, i, ref);
        } else if (!jacket && clothOf(sheet, i)) {
          // Maglietta: idem, senza ricerca verso il basso (sulle spalle farebbe strisce grigie).
          const o = (Math.round(Math.min(last, y)) * SIZE + Math.round(SIZE / 2 + xm * H)) * 4;
          c = art[o + 3] > 200 ? [art[o], art[o + 1], art[o + 2]] : shaded(color, sheet, i, ref);
        } else c = sample2D(art, SIZE / 2 + xm * H, Math.min(last, y));
        // Sotto il fondo del 2D la giacca sfuma nella tinta invece di allungare l'ultima riga (la maglietta che si
        // vede dalla giacca aperta, di un altro colore, invece si allunga).
        const tee = c && Math.min(...c) > 140 && Math.max(...c) - Math.min(...c) < 28 &&
          Math.abs(c[0] - color[0]) + Math.abs(c[1] - color[1]) + Math.abs(c[2] - color[2]) > 110;
        if (c && cloth && y > last && !tee) {
          const t = Math.min(1, (y - last) / FADE);
          const tint = shaded(color, sheet, i, ref);
          c = c.map((v, k) => Math.round(v * (1 - t) + tint[k] * t));
        }
      } else if (jacket) {
        // Maniche lunghe: tinta unica con le ombre della sagoma (mani e polsini restano).
        if (jacket.cloth(sheet, i)) c = shaded(color, sheet, i, ref);
      } else {
        // Braccio: lungo il braccio 3D (verso l'esterno) = verso il basso nel 2D; lo spessore = la larghezza del braccio 2D.
        // Il braccio 3D (spesso ~10 cm, centro a 1,265 m) si stringe sulla larghezza di quello 2D; niente ricerca verso
        // il basso (strisce): fuori dal braccio 2D la manica prende la tinta e la pelle resta quella della sagoma.
        const side = Math.sign(xm);
        const along = Math.abs(xm) - SHOULDER_3D.x;
        const across = (ym - ARM_Y) * ARM_SQUEEZE;
        const o = (Math.round(Math.min(SIZE - 4, ARM_2D.y + along * V)) * SIZE + Math.round(SIZE / 2 + side * (SIZE / 2 - ARM_2D.x) - side * across * H)) * 4;
        if (art[o + 3] > 128) c = [art[o], art[o + 1], art[o + 2]];
        else if (clothOf(sheet, i)) c = shaded(color, sheet, i, ref);
      }
      if (c) out.set(c, i * 3);
    }
  }
  return out;
}

/**
 * Dietro. Giacche: tutto il capo a tinta unica con le ombre della sagoma. Magliette: busto a righe (per ogni riga il
 * colore dei fianchi del davanti, per le maglie a righe) o a tinta unica (maglie lisce: niente fondo in ombra né righe
 * finte); `auto` sceglie da quanto cambiano le righe. Maniche: il davanti dello stesso braccio, specchiato.
 */
async function makeBack(form, front, color, mode) {
  const { data: sheet } = await sharp(join(SHEETS, `${form}_retro.png`)).raw().toBuffer({ resolveWithObject: true });
  const { data: tpl } = await sharp(join(SHEETS, `${form}_fronte.png`)).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(sheet);
  const isBody = (buf, i) => Math.abs(buf[i * 3] - BG[0]) + Math.abs(buf[i * 3 + 1] - BG[1]) + Math.abs(buf[i * 3 + 2] - BG[2]) > 30;
  if (mode === "sagoma") return out;
  const jacket = JACKET[form];
  const clothOf = jacket?.cloth ?? isGreyShirt;
  const ref = refLum(sheet, clothOf);
  const changed = (i) => Math.abs(front[i * 3] - tpl[i * 3]) + Math.abs(front[i * 3 + 1] - tpl[i * 3 + 1]) + Math.abs(front[i * 3 + 2] - tpl[i * 3 + 2]) > 40;
  let rows = null;
  if (!jacket && mode !== "tinta") {
    rows = new Map();
    for (let ty = 0; ty < SIZE; ty++) {
      const [, ym] = toMeters(0, ty);
      if (ym < SHIRT.bottom || ym > SHIRT.top - 0.03) continue;
      // Solo i pixel cambiati rispetto alla sagoma: sono il vestito, non la pelle.
      const row = [];
      for (let tx = 0; tx < SIZE; tx++) {
        const i = ty * SIZE + tx;
        const [xm] = toMeters(tx, ty);
        if (Math.abs(xm) >= 0.1 && Math.abs(xm) <= 0.17 && isBody(front, i) && changed(i)) row.push([front[i * 3], front[i * 3 + 1], front[i * 3 + 2]]);
      }
      // Un po' sopra la mediana: i fianchi del 2D sono in ombra, il retro verrebbe troppo scuro.
      if (row.length >= 12) rows.set(ty, [0, 1, 2].map((k) => row.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(row.length * 0.68)]));
    }
    if (mode === "auto") {
      // Maglia a righe se la luminosità delle righe nel petto va su e giù (non conta la sfumatura lenta dell'ombra):
      // scarto medio dalla media mobile su ~40 righe.
      const l = [...rows].filter(([ty]) => toMeters(0, ty)[1] > 1.05 && toMeters(0, ty)[1] < 1.35).map(([, c]) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]);
      let wobble = 0;
      for (let k = 0; k < l.length; k++) {
        const win = l.slice(Math.max(0, k - 20), k + 21);
        wobble += Math.abs(l[k] - win.reduce((a, b) => a + b, 0) / win.length);
      }
      console.log(`righe: scarto ${(wobble / (l.length || 1)).toFixed(1)}`);
      if (wobble / (l.length || 1) <= 8) rows = null;
    }
  }
  for (let ty = 0; ty < SIZE; ty++)
    for (let tx = 0; tx < SIZE; tx++) {
      const [xm, ym] = toMeters(tx, ty);
      const i = ty * SIZE + tx;
      if (!isBody(sheet, i)) continue;
      if (jacket) {
        if (ym >= jacket.hem && ym < 1.6 && jacket.cloth(sheet, i)) out.set(shaded(color, sheet, i, ref), i * 3);
        continue;
      }
      if (ym < SHIRT.bottom || ym > 1.5 || (ym < HEM_ZONE && !(HEM[form] ?? isGreyShirt)(sheet, i, ym))) continue;
      if (Math.abs(xm) <= SHOULDER_3D.x) {
        // Busto; sopra le righe (colletto, spalle) solo il capo, a tinta.
        if (ym <= SHIRT.top - 0.03) out.set(rows?.get(ty) ?? shaded(color, sheet, i, ref), i * 3);
        else if (clothOf(sheet, i)) out.set(shaded(color, sheet, i, ref), i * 3);
      } else if (mode !== "tinta") {
        // Maniche: il davanti dello stesso braccio, dove la skin l'ha cambiato.
        const mirror = ty * SIZE + (SIZE - 1 - tx);
        if (changed(mirror)) out.set(front.subarray(mirror * 3, mirror * 3 + 3), i * 3);
      }
    }
  return out;
}

const args = process.argv.slice(2);
const at = args.indexOf("--retro");
const mode = at >= 0 ? args.splice(at, 2)[1] : "auto";
const [form, ...ids] = args;
if (!form || !ids.length || !["auto", "righe", "tinta", "sagoma"].includes(mode))
  throw new Error("Uso: node auto-skin.mjs <forma> [--retro auto|righe|tinta|sagoma] <id del vestito 2D> …");
for (const id of ids) {
  const art = await load2D(id);
  const color = dominant(id, art);
  const front = await makeFront(form, art, color, mode);
  const back = await makeBack(form, front, color, mode);
  const name = `auto_${id}`;
  for (const [view, buf] of [["fronte", front], ["retro", back]])
    await sharp(buf, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(join(OUT, `${name}_${view}.png`));
  execFileSync(process.execPath, [join(import.meta.dirname, "skin.mjs"), "applica", form, name], { stdio: "inherit" });
}
