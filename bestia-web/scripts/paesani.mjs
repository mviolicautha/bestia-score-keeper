/**
 * I paesani di GTA Camucia: node scripts/paesani.mjs   (prima, una volta: npm ci in avatar-pipeline/3d)
 *
 * Veste l'omino con lo stesso codice del gioco (Character3D) secondo `src/paese/vestiti.ts`, fonde i pezzi in una maglia sola con il suo
 * scheletro e la alleggerisce in due misure, da vicino e da lontano. Colori nei vertici; viso e stampe in una sola immagine per tutti.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { rolldown } from "rolldown";
import sharp from "sharp";
import * as THREE from "three";

const WEB = join(import.meta.dirname, ".."), OUT = join(WEB, "public", "camucia");
const from = createRequire(join(WEB, "..", "avatar-pipeline", "3d", "package.json")), load = (name) => import(pathToFileURL(from.resolve(name)));
const [{ Document, NodeIO }, { ALL_EXTENSIONS, EXTTextureWebP }, { meshopt, dedup, prune }, { MeshoptEncoder, MeshoptSimplifier }] = await Promise.all(["@gltf-transform/core", "@gltf-transform/extensions", "@gltf-transform/functions", "meshoptimizer"].map(load));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

// --- Il codice del gioco, fuori dal browser ---
globalThis.self = globalThis;
globalThis.ProgressEvent ??= class extends Event {};
globalThis.createImageBitmap = async (blob) => { const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: info.width, height: info.height, data, close() {} }; };
const HOST = "http://modelli", web = globalThis.fetch;
THREE.DefaultLoadingManager.setURLModifier((url) => (url.startsWith("/") ? HOST + url : url));
globalThis.fetch = async (r, o) => { const url = typeof r === "string" ? r : r.url; return url.startsWith(HOST) ? new Response(readFileSync(join(WEB, "public", url.slice(HOST.length)))) : web(r, o); };
const entry = join(WEB, "node_modules", ".paesani-entry.ts"), bundle = join(WEB, "node_modules", ".paesani.mjs");
writeFileSync(entry, `export { loadAssets, Character3D } from "@/components/tavolo3d/characters3d";\nexport { WARDROBE, folkId } from "@/paese/vestiti";\n`);
const b = await rolldown({ input: entry, external: /^three/, resolve: { alias: { "@": join(WEB, "src") } }, platform: "node", logLevel: "silent" });
await b.write({ file: bundle, format: "esm" });
const { loadAssets, Character3D, WARDROBE, folkId } = await import(pathToFileURL(bundle));

// --- Immagine comune: a sinistra il viso, a destra le stampe, in un angolo un punto bianco per quello che è dipinto nei vertici ---
const HEAD = 1024, CELL = 256, W = HEAD + CELL * 3, H = HEAD, sheet = Buffer.alloc(W * H * 4, 255), slots = new Map();
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
let cells = 1;
async function slotOf(map, tone, head, label) {
  const key = `${map.image.width}:${map.source.uuid}`;
  if (slots.has(key)) return slots.get(key);
  const size = head ? HEAD : CELL, n = head ? 0 : cells++, x = head ? 0 : HEAD + (n % 3) * CELL, y = head ? 0 : Math.floor(n / 3) * CELL;
  if (y + size > H) throw new Error("troppe stampe per l'immagine comune");
  const raw = await sharp(map.image.data, { raw: { width: map.image.width, height: map.image.height, channels: 4 } }).resize(size, size, { fit: "fill" }).raw().toBuffer();
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const a = (j * size + i) * 4, to = ((y + j) * W + x + i) * 4; for (let k = 0; k < 3; k++) sheet[to + k] = Math.round(Math.min(1, srgb(linear(raw[a + k] / 255) * tone[k])) * 255); sheet[to + 3] = raw[a + 3]; }
  if (!head) console.log("  stampa", n, map.name, label);
  const slot = { x, y, size };
  slots.set(key, slot);
  return slot;
}
const WHITE = [(HEAD + 20) / W, 20 / H];
const sample = (map, u, v) => { const { width: w, height: h, data } = map.image, x = Math.min(w - 1, Math.floor((((u % 1) + 1) % 1) * w)), y = Math.min(h - 1, Math.floor((((v % 1) + 1) % 1) * h)), i = (y * w + x) * 4; return [0, 1, 2].map((k) => linear(data[i + k] / 255)); };

// --- Da omino vestito a maglia sola ---
const CHAIN = [["Hips", null], ["Spine02", "Hips"], ["Spine01", "Spine02"], ["Spine", "Spine01"], ["neck", "Spine"], ["Head", "neck"], ...["Left", "Right"].flatMap((s) => [[`${s}Shoulder`, "Spine"], [`${s}Arm`, `${s}Shoulder`], [`${s}ForeArm`, `${s}Arm`], [`${s}Hand`, `${s}ForeArm`], [`${s}UpLeg`, "Hips"], [`${s}Leg`, `${s}UpLeg`], [`${s}Foot`, `${s}Leg`], [`${s}ToeBase`, `${s}Foot`]])];
const SLOT = new Map(CHAIN.map(([n], i) => [n, i]));
/** Stoffe ripetute: il disegno è fitto, e da qui basta il colore di ogni punto. */
const dull = new Set();
const seen = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
async function flatten(char, look) {
  const root = char.root, parts = [];
  root.updateMatrixWorld(true);
  const head = root.getObjectByName("Head"), skins = [];
  const skip = new Set([...char.lids, ...char.faceParts.values()].flatMap((g) => { const l = []; g.traverse((o) => l.push(o)); return l; }));
  root.traverse((o) => { if (o.isMesh && seen(o) && !skip.has(o)) parts.push(o); });
  const P = [], N = [], C = [], U = [], J = [], K = [], I = [], locks = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const o of parts) {
    const g = o.geometry, m = o.material, inHead = !o.isSkinnedMesh, a = (k) => g.getAttribute(k), base = P.length / 3;
    if (m.transparent && m.opacity < 0.5 && !m.map) continue;
    let place = o.matrixWorld;
    if (o.isSkinnedMesh) { const i = o.skeleton.bones.indexOf(o.skeleton.bones.find((b) => b.name === "Hips")); place = o.skeleton.bones[i].matrixWorld.clone().multiply(o.skeleton.boneInverses[i]).multiply(o.bindMatrix); skins.push(o.skeleton); }
    nm.getNormalMatrix(place);
    const [p, n, c, uv, si, sw] = ["position", "normal", "color", "uv", "skinIndex", "skinWeight"].map(a);
    // Il viso e le stampe tengono la loro immagine; la pelle di mani e collo, quasi tutta uguale, va nei vertici.
    const face = inHead && m.map && !c, inside = uv && Array.from({ length: uv.count }, (_, i) => Math.max(Math.abs(uv.getX(i) - 0.5), Math.abs(uv.getY(i) - 0.5))).every((x) => x < 0.52), print = m.map && !face && inside && m.map.name.startsWith("stampa"), tone = [m.color.r, m.color.g, m.color.b];
    const slot = face ? await slotOf(m.map, tone, true) : print ? await slotOf(m.map, [1, 1, 1], false, `${look.body} ${o.name} ${m.name}`) : null;
    if (m.map && !face && !print && m.map.name.startsWith("stampa") && !dull.has(m.map.name)) { dull.add(m.map.name); console.log("  stoffa nei vertici:", m.map.name); }
    let mean = 1;
    const tinted = m.customProgramCacheKey?.() === "capelli-modellati", hex = new THREE.Color(look.hairHex ?? "#fff");
    if (tinted) { let s = 0; for (let i = 0; i < c.count; i++) s += 0.3 * c.getX(i) + 0.59 * c.getY(i) + 0.11 * c.getZ(i); mean = Math.max(0.005, s / c.count); }
    const names = o.isSkinnedMesh ? o.skeleton.bones.map((b) => { let q = b; while (q && !SLOT.has(q.name)) q = q.parent; return q ? SLOT.get(q.name) : 0; }) : null;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(place); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
      let rgb = c ? [c.getX(i), c.getY(i), c.getZ(i)] : [1, 1, 1];
      if (tinted) { const k = Math.min(1.9, Math.max(0.15, (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]) / mean)); rgb = [hex.r * k, hex.g * k, hex.b * k]; }
      else if (!face) rgb = rgb.map((x, k) => x * tone[k]);
      if (m.map && !slot) { const s = sample(m.map, uv.getX(i), uv.getY(i)); rgb = rgb.map((x, k) => x * s[k]); }
      C.push(...rgb.map((x) => Math.min(1, x)), 1);
      if (slot) U.push((slot.x + 1 + Math.min(1, Math.max(0, uv.getX(i))) * (slot.size - 2)) / W, (slot.y + 1 + Math.min(1, Math.max(0, uv.getY(i))) * (slot.size - 2)) / H); else U.push(...WHITE);
      if (inHead) { J.push(SLOT.get("Head"), 0, 0, 0); K.push(1, 0, 0, 0); } else { const w = [0, 1, 2, 3].map((k) => sw.getComponent(i, k)), s = w.reduce((x, y) => x + y) || 1; J.push(...[0, 1, 2, 3].map((k) => (w[k] ? names[si.getComponent(i, k)] : 0))); K.push(...w.map((x) => x / s)); }
      locks.push(0);
    }
    const idx = g.getIndex(), flip = place.determinant() < 0, two = [0, flip ? 2 : 1, flip ? 1 : 2];
    for (let i = 0; i < idx.count; i += 3) I.push(...two.map((k) => base + idx.getX(i + k)));
  }
  const bones = CHAIN.map(([n]) => root.getObjectByName(n).matrixWorld.clone());
  return { P: new Float32Array(P), N: new Float32Array(N), C: new Float32Array(C), U: new Float32Array(U), J, K, I: new Uint32Array(I), bones, head, parts: parts.map((o) => o.name) };
}
/** Alleggerisce fino a `most` triangoli, badando a forma, colori e disegno del viso. */
function lighten(g, most, error) {
  const n = g.P.length / 3, attr = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) { attr.set(g.N.subarray(i * 3, i * 3 + 3), i * 8); attr.set(g.C.subarray(i * 4, i * 4 + 3), i * 8 + 3); attr.set(g.U.subarray(i * 2, i * 2 + 2), i * 8 + 6); }
  const [idx, off] = MeshoptSimplifier.simplifyWithAttributes(g.I, g.P, 3, attr, 8, [0.25, 0.25, 0.25, 0.6, 0.6, 0.6, 1, 1], null, most * 3, error, ["Prune", "Permissive"]);
  const map = new Map(), index = new Uint16Array(idx.length), pick = (src, k, T) => { const out = new T(map.size * k); for (const [a, b] of map) for (let i = 0; i < k; i++) out[b * k + i] = src[a * k + i]; return out; };
  idx.forEach((a, i) => { let b = map.get(a); if (b === undefined) map.set(a, (b = map.size)); index[i] = b; });
  return { index, off, position: pick(g.P, 3, Float32Array), normal: pick(g.N, 3, Float32Array), color: pick(g.C, 4, Float32Array), uv: pick(g.U, 2, Float32Array), joints: pick(g.J, 4, Uint16Array), weights: pick(g.K, 4, Float32Array) };
}

/** I pesi in byte, con la somma che torna esatta: se no la maglia si apre. */
const weights = (a) => { const out = Uint8Array.from(a, (x) => Math.round(x * 255)); for (let i = 0; i < out.length; i += 4) { const four = [...out.subarray(i, i + 4)]; out[i + four.indexOf(Math.max(...four))] += 255 - four.reduce((x, y) => x + y); } return out; };
const assets = await loadAssets(), doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(), texture = doc.createTexture("paesani"), cloth = doc.createMaterial("paesani").setBaseColorTexture(texture).setRoughnessFactor(0.8).setMetallicFactor(0).setDoubleSided(true);
let skin = null, rest = null;
const near = Number(process.argv[2] ?? 6000), far = Number(process.argv[3] ?? 1400);
for (const [type, looks] of Object.entries(WARDROBE)) for (const [i, look] of looks.entries()) {
  await assets.ensure(look);
  const g = await flatten(new Character3D(assets, look), look);
  if (!skin) {
    rest = g.bones; skin = doc.createSkin("omino");
    const nodes = CHAIN.map(([name, up], j) => { const m = up ? g.bones[SLOT.get(up)].clone().invert().multiply(g.bones[j]) : g.bones[j], t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(t, q, s); return doc.createNode(name).setTranslation(t.toArray()).setRotation(q.toArray()).setScale(s.toArray()); });
    CHAIN.forEach(([, up], j) => { if (up) nodes[SLOT.get(up)].addChild(nodes[j]); skin.addJoint(nodes[j]); });
    skin.setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(new Float32Array(g.bones.flatMap((m) => m.clone().invert().toArray()))).setBuffer(buffer));
    scene.addChild(doc.createNode("omino").addChild(nodes[0]));
  }
  const drift = Math.max(...g.bones.map((m, j) => Math.max(...m.elements.map((x, k) => Math.abs(x - rest[j].elements[k])))));
  if (drift > 0.02) console.warn(`  ${look.body}: lo scheletro è diverso (${drift.toFixed(3)})`);
  for (const [suffix, most, error] of [["", near, 0.02], ["_lontano", far, 0.06]]) {
    const l = lighten(g, most, error), acc = (type, array, norm = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(norm).setBuffer(buffer);
    const prim = doc.createPrimitive().setMaterial(cloth).setIndices(acc("SCALAR", l.index)).setAttribute("POSITION", acc("VEC3", l.position)).setAttribute("NORMAL", acc("VEC3", l.normal)).setAttribute("TEXCOORD_0", acc("VEC2", l.uv)).setAttribute("COLOR_0", acc("VEC4", Uint16Array.from(l.color, (x) => Math.round(x * 65535)), true)).setAttribute("JOINTS_0", acc("VEC4", Uint8Array.from(l.joints))).setAttribute("WEIGHTS_0", acc("VEC4", weights(l.weights), true));
    scene.addChild(doc.createNode(folkId(type, i) + suffix).setMesh(doc.createMesh(folkId(type, i) + suffix).addPrimitive(prim)).setSkin(skin));
    console.log(folkId(type, i) + suffix, look.body, g.I.length / 3, "→", l.index.length / 3, "triangoli,", l.position.length / 3, "vertici, scarto", l.off.toFixed(4));
  }
}
mkdirSync(OUT, { recursive: true });
texture.setImage(await sharp(sheet, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 86 }).toBuffer()).setMimeType("image/webp");
doc.createExtension(EXTTextureWebP).setRequired(true);
await doc.transform(prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeColor: 12, quantizePosition: 14, quantizeTexcoord: 14 }));
const file = join(OUT, "paesani.glb");
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).write(file, doc);
console.log("stampe:", cells - 1, "—", Math.round(statSync(file).size / 1024), "KB");
