/**
 * Prova 3D: dai modelli di Meshy (Downloads/Assets/3d) ai file leggeri per l'app.
 *
 *   npm run build [cartella-sorgente]   (da avatar-pipeline/3d)
 *
 * - corpi: toglie la testa (quella giusta è unica, `head.glb`) e tiene lo scheletro
 * - clip: solo le animazioni, senza modello: l'app le adatta a ogni corpo
 * - texture: allarga le isole UV (senza, sulle cuciture compaiono puntini chiari), riduce e converte in WebP
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, statSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, resample, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";

const SRC = process.argv[2] ?? join(homedir(), "Downloads", "Assets", "3d");
const OUT = join(import.meta.dirname, "..", "..", "bestia-web", "public", "prova3d");
/** Altezze (m): dove si taglia il collo del corpo e fin dove risale, dentro la testa. */
const NECK_CUT = 1.352;
const NECK_TOP = 1.47;
/** Raggio (m) del collo: un cilindro dritto, non un cono che si allarga verso la scollatura. */
const NECK_RADIUS = { body_muscoli: 0.07 };
const NECK_RADIUS_DEFAULT = 0.052;
/** Alla base il collo si allarga appena, come verso le spalle (1 = cilindro). */
const NECK_FLARE = 1.22;
/** Corpi senza colletto: attorno al collo si taglia tutto, anche la pelle così chiara da sembrare stoffa. */
const NO_COLLAR = new Set(["body_tunica"]);
/** Sopra questa altezza non c'è più stoffa, solo testa. */
const COLLAR_TOP = 1.42;

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
mkdirSync(OUT, { recursive: true });

const prims = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());

/**
 * Toglie la testa del corpo e ci mette un collo nuovo: dal bordo della scollatura un raccordo quasi piano
 * fino al collo, poi un cilindro dritto fin dentro la testa unica (NECK_TOP), che segue l'osso della testa. Il tratto nuovo prende il colore dalla
 * pelle chiara della nuca della vecchia testa, sopra la zona che skin.mjs dipinge, con UV fisse: così i colletti delle skin
 * non salgono sul collo.
 * La stoffa (colletti) resta fino a COLLAR_TOP: si riconosce dal colore. Va chiamata dopo padTextures.
 */
async function swapNeck(doc, radius, noCollar = false) {
  const joints = doc.getRoot().listSkins()[0].listJoints();
  const headJoint = joints.findIndex((j) => j.getName() === "Head");
  const neckJoint = joints.findIndex((j) => j.getName() === "neck");
  for (const p of prims(doc)) {
    const { data, info } = await sharp(p.getMaterial().getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const pos = p.getAttribute("POSITION");
    const uv = p.getAttribute("TEXCOORD_0");
    const idx = Array.from(p.getIndices().getArray());
    const y = (i) => pos.getElement(i, [])[1];
    const isSkin = (t) => {
      const c = t.map((i) => uv.getElement(i, []));
      const px = (k, size) => Math.min(size - 1, Math.max(0, Math.floor(((c[0][k] + c[1][k] + c[2][k]) / 3) * size)));
      const o = (px(1, info.height) * info.width + px(0, info.width)) * 3;
      return data[o] > 90 && data[o] > data[o + 1] * 1.12 && data[o] > data[o + 2] * 1.2 && data[o + 1] > data[o] * 0.4;
    };
    // Vertici nello stesso punto (divisi dalle UV) contano come uno solo.
    const key = (i) => pos.getElement(i, []).map((x) => Math.round(x * 1e5)).join();
    const at = Array.from({ length: pos.getCount() }, (_, i) => key(i));
    const edge = (a, b) => (at[a] < at[b] ? `${at[a]}_${at[b]}` : `${at[b]}_${at[a]}`);

    const keep = [];
    const keptEdges = new Set();
    const removed = [];
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx.slice(i, i + 3);
      const h = (y(t[0]) + y(t[1]) + y(t[2])) / 3;
      // Sotto COLLAR_TOP si toglie solo la pelle vicina al collo: le spalle scoperte (tunica, muscoli) restano.
      const c = [0, 2].map((k) => (pos.getElement(t[0], [])[k] + pos.getElement(t[1], [])[k] + pos.getElement(t[2], [])[k]) / 3);
      const nearNeck = Math.hypot(c[0], c[1] + 0.02) < radius * 3.3;
      if (h > COLLAR_TOP || (h > NECK_CUT && nearNeck && (noCollar || isSkin(t)))) removed.push(t);
      else {
        keep.push(...t);
        for (let k = 0; k < 3; k++) keptEdges.add(edge(t[k], t[(k + 1) % 3]));
      }
    }
    // Lati tra ciò che resta e la pelle tolta, presi dal lato della pelle (così hanno le sue UV).
    const rim = removed.filter((t) => noCollar || isSkin(t)).flatMap((t) => [0, 1, 2].map((k) => [t[k], t[(k + 1) % 3]])).filter(([a, b]) => keptEdges.has(edge(a, b)));
    if (!rim.length) throw new Error("Collo non trovato");
    const verts = [...new Set(rim.flat())];
    // Centro del collo: sotto l'osso della testa. La media della scollatura sbaglia con le scollature asimmetriche (tunica).
    const headAt = joints[headJoint].getWorldTranslation();
    const [cx, cz] = [headAt[0], headAt[2]];
    const n = pos.getCount();
    const added = new Map(verts.map((v, i) => [v, n + i]));
    const foot = new Map(verts.map((v, i) => [v, n + verts.length + i]));
    const base = new Map(verts.map((v, i) => [v, n + verts.length * 2 + i]));
    // Colore del collo nuovo: la pelle chiara più vicina alla nuca bassa del vecchio collo (niente barba né ombre).
    const bright = (t) => {
      const q = uv.getElement(t[0], []);
      const o = (Math.min(info.height - 1, Math.floor(q[1] * info.height)) * info.width + Math.min(info.width - 1, Math.floor(q[0] * info.width))) * 3;
      return data[o] + data[o + 1] + data[o + 2] > 420;
    };
    // Solo sopra 1,44 m: lì skin.mjs non dipinge mai (i colletti delle skin non arrivano sul collo).
    const unpainted = (t) => t.every((i) => y(i) > 1.44);
    const nape = removed.filter((t) => isSkin(t) && bright(t) && unpainted(t)).reduce((best, t) => {
      const d = (q) => Math.hypot(...q.map((i) => pos.getElement(i, [])).reduce((m, p) => m.map((x, k) => x + p[k] / 3), [0, 0, 0]).map((x, k) => x - [0, 1.47, -0.08][k]));
      return !best || d(t) < d(best) ? t : best;
    }, null);
    const skinUv = [0, 1].map((k) => nape.reduce((m, i) => m + uv.getElement(i, [])[k] / 3, 0));
    for (const sem of p.listSemantics()) {
      const acc = p.getAttribute(sem);
      const old = acc.getArray();
      const arr = new old.constructor((n + verts.length * 3) * acc.getElementSize());
      arr.set(old);
      acc.setArray(arr);
      // Luce da cilindro liscio, qualunque sia la forma del bordo.
      const round = (v) => {
        const q = pos.getElement(v, []);
        const l = Math.hypot(q[0] - cx, q[2] - cz) || 1;
        return [(q[0] - cx) / l, 0, (q[2] - cz) / l];
      };
      for (const [v, w] of foot) acc.setElement(w, sem === "TEXCOORD_0" ? skinUv : sem === "NORMAL" ? round(v) : acc.getElement(v, []));
      // Anello alla base del collo (segue l'osso del collo) e anello in cima, dentro la testa (segue la testa).
      for (const [ring, top] of [[base, false], [added, true]]) {
        for (const [v, w] of ring) {
          const el = acc.getElement(v, []);
          if (sem === "TEXCOORD_0") el.splice(0, 2, ...skinUv);
          if (sem === "POSITION") {
            const [nx, , nz] = round(v);
            const r = Math.min(top ? radius : radius * NECK_FLARE, Math.hypot(el[0] - cx, el[2] - cz));
            el[0] = cx + nx * r;
            // Il raccordo resta alla stessa altezza del bordo: orizzontale, mai una parete di pelle.
            if (top) el[1] = NECK_TOP;
            el[2] = cz + nz * r;
          }
          if (sem === "NORMAL") el.splice(0, 3, ...round(v));
          if (sem === "JOINTS_0") el.fill(top ? headJoint : neckJoint);
          if (sem === "WEIGHTS_0") el.fill(0).splice(0, 1, 1);
          acc.setElement(w, el);
        }
      }
    }
    // Ogni quadrato guarda fuori dal collo: alcuni bordi hanno il verso invertito e mostrerebbero il retro (righe scure).
    const quad = (lo, hi, a, b) => {
      const P = (i) => pos.getElement(i, []);
      const [pa, pb, ph] = [P(lo.get(a)), P(lo.get(b)), P(hi.get(a))];
      const u = pb.map((x, k) => x - pa[k]), w = ph.map((x, k) => x - pa[k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const out = [pa[0] - cx, 0, pa[2] - cz];
      if (n[0] * out[0] + n[2] * out[2] < 0) [a, b] = [b, a];
      keep.push(lo.get(a), lo.get(b), hi.get(b), lo.get(a), hi.get(b), hi.get(a));
    };
    for (const [a, b] of rim) {
      quad(foot, base, a, b);
      quad(base, added, a, b);
    }
    p.getIndices().setArray(new Uint32Array(keep));
    console.log(`  collo: ${rim.length} lati prolungati`);
  }
}

/** Copia il colore del bordo delle isole UV nei pixel vuoti intorno. */
async function padTextures(doc, size) {
  for (const p of prims(doc)) {
    const tex = p.getMaterial()?.getBaseColorTexture();
    if (!tex) continue;
    const { data, info } = await sharp(tex.getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const uv = p.getAttribute("TEXCOORD_0");
    const idx = p.getIndices().getArray();
    const owner = new Int32Array(w * h).fill(-1);
    const a = [], b = [], c = [];
    for (let i = 0; i < idx.length; i += 3) {
      uv.getElement(idx[i], a); uv.getElement(idx[i + 1], b); uv.getElement(idx[i + 2], c);
      const [ax, ay, bx, by, cx, cy] = [a[0] * w, a[1] * h, b[0] * w, b[1] * h, c[0] * w, c[1] * h];
      const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (!area) continue;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(h - 1, Math.ceil(Math.max(ay, by, cy))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
          const px = x + 0.5, py = y + 0.5;
          const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
          const v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
          if (u >= 0 && v >= 0 && u + v <= 1) owner[y * w + x] = y * w + x;
        }
    }
    // Il bordo delle isole è già sporcato dallo sfondo: via 2 pixel, poi si riempie verso l'esterno.
    for (let k = 0; k < 2; k++) {
      const edge = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (owner[i] >= 0 && (owner[i - 1] < 0 || owner[i + 1] < 0 || owner[i - w] < 0 || owner[i + w] < 0)) edge.push(i);
      }
      for (const i of edge) owner[i] = -1;
    }
    let front = [];
    for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) front.push(i);
    while (front.length) {
      const next = [];
      for (const i of front) {
        const x = i % w;
        for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
          if (n < 0 || n >= owner.length || owner[n] >= 0) continue;
          owner[n] = owner[i];
          next.push(n);
        }
      }
      front = next;
    }
    const out = Buffer.alloc(data.length);
    for (let i = 0; i < owner.length; i++) {
      const o = Math.max(0, owner[i]);
      out[i * 3] = data[o * 3]; out[i * 3 + 1] = data[o * 3 + 1]; out[i * 3 + 2] = data[o * 3 + 2];
    }
    tex.setImage(await sharp(out, { raw: { width: w, height: h, channels: 3 } }).resize(size, size).webp({ quality: 86 }).toBuffer()).setMimeType("image/webp");
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
}

async function save(doc, name) {
  await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const file = join(OUT, `${name}.glb`);
  await io.write(file, doc);
  const tris = prims(doc).reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  console.log(`${name.padEnd(12)} ${String(Math.round(statSync(file).size / 1024)).padStart(5)} KB  ${tris} triangoli`);
}

for (const name of ["body_base", "body_suit", "body_giubbotto", "body_muscoli", "body_tunica", "body_suora"]) {
  const doc = await io.read(join(SRC, `${name}.glb`));
  doc.getRoot().listAnimations().forEach((a) => a.dispose());
  await doc.transform(weld());
  await padTextures(doc, 1024);
  await swapNeck(doc, NECK_RADIUS[name] ?? NECK_RADIUS_DEFAULT, NO_COLLAR.has(name));
  await save(doc, name);
}
for (const [name, size] of [["head", 1024], ["hair", 512], ["hair_long", 512], ["hat", 512], ["hat_velo", 512], ["hat_lupo", 1024], ["glasses_sun_black", 256]]) {
  const doc = await io.read(join(SRC, `${name}.glb`));
  await padTextures(doc, size);
  await save(doc, name);
}
for (const [file, name] of [["clips_base", "clips"], ["clips_base_2", "clips_2"], ["clips_base_3", "clips_3"]]) {
  const doc = await io.read(join(SRC, `${file}.glb`));
  for (const a of doc.getRoot().listAnimations())
    for (const ch of a.listChannels()) {
      // Le ossa non si allungano: bastano le rotazioni, più lo spostamento del bacino.
      const keep = ch.getTargetPath() === "rotation" || (ch.getTargetPath() === "translation" && ch.getTargetNode().getName() === "Hips");
      if (!keep) ch.dispose();
    }
  for (const n of doc.getRoot().listNodes()) n.setMesh(null).setSkin(null);
  doc.getRoot().listSkins().forEach((s) => s.dispose());
  doc.getRoot().listMeshes().forEach((m) => m.dispose());
  await doc.transform(prune({ keepLeaves: true }), resample());
  await save(doc, name);
}
