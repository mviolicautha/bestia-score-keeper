/**
 * Skin dei corpi 3D: stesso modello, disegno diverso (fatto con Nano Banana).
 *
 *   node skin.mjs sagome [forma]         → sagome/<forma>_fronte.png e _retro.png da modificare
 *   node skin.mjs applica <forma> <nome> → legge Downloads/Assets/3d/skin/<nome>_fronte.* e _retro.*
 *                                          e scrive bestia-web/public/prova3d/skin_<nome>.webp
 *
 * Le sagome sono viste ortografiche del modello in T-pose: ogni pixel corrisponde a un punto preciso
 * del corpo, quindi il disegno si riporta sulla texture come con due proiettori, uno davanti e uno dietro.
 * Dove il disegno è uguale alla sagoma resta la texture originale (mani, pelle, scarpe).
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const ASSETS = join(homedir(), "Downloads", "Assets", "3d");
const SHEETS = join(import.meta.dirname, "sagome");
const OUT = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d");
const FORMS = { maglietta: "body_base", giacca: "body_suit", giubbotto: "body_giubbotto", muscoli: "body_muscoli", tunica: "body_tunica", suora: "body_suora" };
const SIZE = 2048;
/** Metri inquadrati e altezza del centro: il personaggio è alto 1,70. NON cambiare: le skin già disegnate non combacerebbero più. */
const FRAME = { span: 1.8, y: 0.85 };
/** Lato della texture finale. */
const TEXTURE = 2048;
const BG = [169, 199, 232];
/** Sopra questa altezza il corpo non si disegna: c'è la testa unica. */
const HEAD_FROM = 1.43;
/** I muscoli hanno la testa originale più in basso: davanti si taglia prima, o la bocca spunta sotto il mento. */
const SHOW_UP_TO = { muscoli: 1.385 };
const HEAD = { y: 1.54, scale: 0.338 };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

async function loadMesh(name, place = (p) => p) {
  const doc = await io.read(join(ASSETS, `${name}.glb`));
  const p = doc.getRoot().listMeshes()[0].listPrimitives()[0];
  const img = await sharp(p.getMaterial().getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const list = (sem) => { const a = p.getAttribute(sem); return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])); };
  const pos = list("POSITION").map(place);
  const idx = Array.from(p.getIndices().getArray());
  const uv = list("TEXCOORD_0");
  return { pos, idx, uv, normal: normals(pos, idx), tex: { data: img.data, w: img.info.width, h: img.info.height } };
}

/** Normali morbide, unite anche dove le UV dividono i vertici. */
function normals(pos, idx) {
  const key = pos.map((p) => p.map((x) => Math.round(x * 1e5)).join());
  const sum = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]];
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (let k = 0; k < 3; k++) {
      const s = sum.get(key[idx[i + k]]) ?? [0, 0, 0];
      sum.set(key[idx[i + k]], s.map((x, j) => x + n[j]));
    }
  }
  return key.map((k) => { const n = sum.get(k) ?? [0, 0, 1]; const l = Math.hypot(...n) || 1; return n.map((x) => x / l); });
}

/** Visita i pixel di un triangolo 2D con le coordinate baricentriche. */
function raster([a, b, c], w, h, visit) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (!area) return;
  const [x0, x1] = [Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])))];
  const [y0, y1] = [Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])))];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const u = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area;
      const v = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area;
      const t = 1 - u - v;
      if (u >= -1e-6 && v >= -1e-6 && t >= -1e-6) visit(y * w + x, u, v, t);
    }
}
const mix = (l, i, u, v, t, k) => l[i[0]][k] * u + l[i[1]][k] * v + l[i[2]][k] * t;

/** Dal punto del corpo (m) al pixel della vista; `side` 1 = fronte, -1 = retro. */
const toView = (p, side, size) => [(0.5 + (side * p[0]) / FRAME.span) * size, (0.5 - (p[1] - FRAME.y) / FRAME.span) * size];

function render(meshes, side, size) {
  const rgb = new Uint8Array(size * size * 3);
  for (let i = 0; i < size * size; i++) rgb.set(BG, i * 3);
  const depth = new Float32Array(size * size).fill(-Infinity);
  for (const m of meshes)
    for (let i = 0; i < m.idx.length; i += 3) {
      const t3 = m.idx.slice(i, i + 3);
      if (m.maxY && t3.every((v) => m.pos[v][1] > (m.pos[v][2] > 0 ? m.maxY : HEAD_FROM))) continue;
      raster(t3.map((v) => toView(m.pos[v], side, size)), size, size, (o, u, v, t) => {
        const z = side * mix(m.pos, t3, u, v, t, 2);
        if (z <= depth[o]) return;
        depth[o] = z;
        const tx = Math.min(m.tex.w - 1, Math.max(0, Math.floor(mix(m.uv, t3, u, v, t, 0) * m.tex.w)));
        const ty = Math.min(m.tex.h - 1, Math.max(0, Math.floor(mix(m.uv, t3, u, v, t, 1) * m.tex.h)));
        const s = (ty * m.tex.w + tx) * 3;
        // Ombre leggere: fanno capire i volumi senza sporcare troppo il disegno.
        const light = 0.8 + 0.2 * Math.max(0, side * mix(m.normal, t3, u, v, t, 2)) + 0.05 * mix(m.normal, t3, u, v, t, 1);
        for (let k = 0; k < 3; k++) rgb[o * 3 + k] = Math.min(255, m.tex.data[s + k] * light);
      });
    }
  return { rgb, depth };
}

/** Riempie i pixel non validi con il colore del valido più vicino. */
function spread(data, valid, w) {
  const from = new Int32Array(valid.length).fill(-1);
  let front = [];
  for (let i = 0; i < valid.length; i++) if (valid[i]) { from[i] = i; front.push(i); }
  while (front.length) {
    const next = [];
    for (const i of front)
      for (const n of [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w])
        if (n >= 0 && n < valid.length && from[n] < 0) { from[n] = from[i]; next.push(n); }
    front = next;
  }
  for (let i = 0; i < valid.length; i++) if (!valid[i] && from[i] >= 0) for (let k = 0; k < 3; k++) data[i * 3 + k] = data[from[i] * 3 + k];
}

function erode(valid, w, times) {
  let cur = valid;
  for (let t = 0; t < times; t++) {
    const next = cur.slice();
    for (let i = w; i < cur.length - w; i++) if (cur[i] && !(cur[i - 1] && cur[i + 1] && cur[i - w] && cur[i + w])) next[i] = 0;
    cur = next;
  }
  return cur;
}

async function sheets(form) {
  const body = await loadMesh(FORMS[form]);
  body.maxY = SHOW_UP_TO[form] ?? HEAD_FROM;
  const head = await loadMesh("head", (p) => [p[0] * HEAD.scale, p[1] * HEAD.scale + HEAD.y, p[2] * HEAD.scale]);
  return { body, views: { fronte: render([body, head], 1, SIZE), retro: render([body, head], -1, SIZE) } };
}

async function makeSheets(form) {
  mkdirSync(SHEETS, { recursive: true });
  const { views } = await sheets(form);
  for (const [name, v] of Object.entries(views)) {
    const file = join(SHEETS, `${form}_${name}.png`);
    await sharp(v.rgb, { raw: { width: SIZE, height: SIZE, channels: 3 } }).png().toFile(file);
    console.log(file);
  }
}

async function apply(form, name, dir = join(ASSETS, "skin")) {
  const { body, views } = await sheets(form);
  const find = (v) => ["png", "jpg", "jpeg", "webp"].map((e) => join(dir, `${name}_${v}.${e}`)).find(existsSync);
  const sides = [];
  for (const [view, side] of [["fronte", 1], ["retro", -1]]) {
    const file = find(view);
    if (!file) throw new Error(`Manca ${name}_${view} in ${dir}`);
    const art = await sharp(file).removeAlpha().resize(SIZE, SIZE, { fit: "fill" }).raw().toBuffer();
    const { rgb, depth } = views[view];
    const valid = erode(Uint8Array.from(depth, (d) => (d > -Infinity ? 1 : 0)), SIZE, 5);
    // Quanto il disegno è cambiato rispetto alla sagoma, un po' sfumato.
    const diff = new Uint8Array(SIZE * SIZE);
    for (let i = 0; i < diff.length; i++) {
      const d = Math.max(...[0, 1, 2].map((k) => Math.abs(art[i * 3 + k] - rgb[i * 3 + k])));
      diff[i] = Math.min(255, Math.max(0, (d - 14) * 12));
    }
    const changed = await sharp(diff, { raw: { width: SIZE, height: SIZE, channels: 1 } }).median(7).blur(2).toColourspace("b-w").raw().toBuffer();
    if (changed.length !== diff.length) throw new Error("Maschera con canali inattesi");
    const packed = new Uint8Array(SIZE * SIZE * 3);
    for (let i = 0; i < changed.length; i++) packed[i * 3] = changed[i];
    spread(art, valid, SIZE);
    spread(packed, valid, SIZE);
    sides.push({ side, art, depth, changed: packed });
  }

  const { w, h, data } = body.tex;
  const out = Buffer.from(data);
  const done = new Uint8Array(w * h);
  for (let i = 0; i < body.idx.length; i += 3) {
    const t3 = body.idx.slice(i, i + 3);
    // La vecchia testa resta com'è: il collo prende da lì il colore della pelle (vedi build.mjs).
    if (t3.every((v) => body.pos[v][1] > HEAD_FROM)) { raster(t3.map((v) => [body.uv[v][0] * w, body.uv[v][1] * h]), w, h, (o) => { done[o] = 1; }); continue; }
    raster(t3.map((v) => [body.uv[v][0] * w, body.uv[v][1] * h]), w, h, (o, u, v, t) => {
      const p = [0, 1, 2].map((k) => mix(body.pos, t3, u, v, t, k));
      const nz = mix(body.normal, t3, u, v, t, 2);
      let total = 0, amount = 0;
      const col = [0, 0, 0];
      for (const s of sides) {
        const [x, y] = toView(p, s.side, SIZE);
        const px = Math.min(SIZE - 1, Math.max(0, Math.floor(x))), py = Math.min(SIZE - 1, Math.max(0, Math.floor(y)));
        const q = py * SIZE + px;
        const seen = s.side * p[2] > s.depth[q] - 0.02 ? 1 : 0.02;
        const weight = (Math.max(0, s.side * nz + 0.25) ** 3 + 1e-5) * seen;
        total += weight;
        amount += weight * s.changed[q * 3];
        for (let k = 0; k < 3; k++) col[k] += weight * s.art[q * 3 + k];
      }
      const a = amount / total / 255;
      for (let k = 0; k < 3; k++) out[o * 3 + k] = data[o * 3 + k] * (1 - a) + (col[k] / total) * a;
      done[o] = 1;
    });
  }
  spread(out, erode(done, w, 1), w);
  const file = join(OUT, `skin_${name}.webp`);
  await sharp(out, { raw: { width: w, height: h, channels: 3 } }).resize(TEXTURE, TEXTURE).webp({ quality: 86 }).toFile(file);
  console.log(file);
}

const [cmd, form = "maglietta", name, dir] = process.argv.slice(2);
if (!FORMS[form]) throw new Error(`Forma sconosciuta: ${form} (${Object.keys(FORMS).join(", ")})`);
if (cmd === "sagome") await makeSheets(form);
else if (cmd === "applica" && name) await apply(form, name, dir);
else console.log("Uso: node skin.mjs sagome [forma] | applica <forma> <nome>");
