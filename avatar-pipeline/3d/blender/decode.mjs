/** Apre i .glb compressi dell'app (meshopt + webp) e li riscrive semplici in .cache, così Blender li legge. */
import { join } from "node:path";
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dequantize } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";

const HERE = join(import.meta.dirname, "..");
const SRC = join(HERE, "..", "..", "bestia-web", "public", "prova3d");
mkdirSync(join(HERE, ".cache"), { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
for (const name of process.argv.slice(2)) {
  const doc = await io.read(join(SRC, `${name}.glb`));
  await doc.transform(dequantize());
  for (const t of doc.getRoot().listTextures()) t.setImage(await sharp(t.getImage()).png().toBuffer()).setMimeType("image/png");
  for (const e of doc.getRoot().listExtensionsUsed()) e.dispose();
  await io.write(join(HERE, ".cache", `${name}.glb`), doc);
  console.log(name);
}
