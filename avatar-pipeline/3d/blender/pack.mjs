/** Dai .glb usciti da Blender ai file leggeri dell'app: node pack.mjs <cartella> <nome> … */
import { join } from "node:path";
import { statSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTTextureWebP } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const OUT = join(import.meta.dirname, "..", "..", "..", "bestia-web", "public", "prova3d");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const [src, ...names] = process.argv.slice(2);
for (const name of names) {
  const doc = await io.read(join(src, `${name}.glb`));
  for (const t of doc.getRoot().listTextures()) {
    // Della pelle restano mani e collo: basta metà misura. Le stampe (nome "stampa…") tengono 1024.
    const size = /stampa/.test(t.getName() + t.getURI()) ? 1024 : 512;
    t.setImage(await sharp(t.getImage()).resize(size, size, { fit: "fill" }).webp({ quality: 86 }).toBuffer()).setMimeType("image/webp");
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  await doc.transform(prune({ keepLeaves: true }), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const file = join(OUT, `${name}.glb`);
  await io.write(file, doc);
  console.log(name, Math.round(statSync(file).size / 1024), "KB");
}
