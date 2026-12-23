/**
 * I pezzi modellati sono fatti di tante parti (tessuto, bottoni, cuciture…), e ognuna costa un disegno, più uno per
 * l'ombra. Quelle dipinte nei vertici si fondono in una sola: ruvidezza e metallo, che cambiano da parte a parte,
 * passano nei vertici. Restano a parte pelle, stampe, vetri e mani.
 */
import * as THREE from "three";

const PAINTED = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide });
PAINTED.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFinish = finish;");
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec2 vFinish;")
    .replace("#include <roughnessmap_fragment>", "float roughnessFactor = roughness * vFinish.x;")
    .replace("#include <metalnessmap_fragment>", "float metalnessFactor = metalness * vFinish.y;");
};
PAINTED.customProgramCacheKey = () => "parti-fuse";

const canMerge = (o: THREE.Mesh, keep: (name: string) => boolean) => {
  const m = o.material as THREE.MeshStandardMaterial, g = o.geometry as THREE.BufferGeometry;
  return m.vertexColors && !m.map && !m.transparent && !m.alphaTest && m.emissive.getHex() === 0 && m.side === THREE.DoubleSide
    && !g.morphAttributes.position && !!g.getIndex() && !keep(o.name);
};

/** Fonde le parti di `root` sul posto. `keep`: nomi da lasciare a sé. */
export function mergeParts(root: THREE.Object3D, keep: (name: string) => boolean = () => false) {
  root.updateMatrixWorld(true);
  const skinned: THREE.SkinnedMesh[] = [], rigid: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) skinned.push(o);
    else if (o instanceof THREE.Mesh) rigid.push(o);
  });
  if (skinned.length) shareSkeleton(skinned);
  const inverse = root.matrixWorld.clone().invert();
  merge(rigid.filter((o) => canMerge(o, keep)), (o) => inverse.clone().multiply(o.matrixWorld), (g) => new THREE.Mesh(g, PAINTED), root);
  const parts = skinned.filter((o) => canMerge(o, keep));
  merge(parts, (o) => o.bindMatrix, (g) => {
    const mesh = new THREE.SkinnedMesh(g, PAINTED);
    mesh.bind(parts[0].skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    return mesh;
  }, root);
}

/**
 * Ogni parte arriva con uno scheletro suo, che differisce solo per la scala in cui sono salvati i vertici: quella
 * differenza va in `bindMatrix` e lo scheletro diventa uno solo.
 */
function shareSkeleton(meshes: THREE.SkinnedMesh[]) {
  const main = meshes[0].skeleton;
  const toMain = main.boneInverses[0].clone().invert();
  const slot = new Map(main.bones.map((b, i) => [b.name, i]));
  for (const m of meshes) {
    if (m.skeleton === main) continue;
    const { bones, boneInverses } = m.skeleton;
    m.bindMatrix.premultiply(toMain.clone().multiply(boneInverses[slotOf(bones, main.bones[0].name)]));
    const from = m.geometry.getAttribute("skinIndex");
    const to = new Uint16Array(from.count * 4);
    for (let i = 0; i < from.count; i++) for (let c = 0; c < 4; c++) to[i * 4 + c] = slot.get(bones[from.getComponent(i, c)].name)!;
    m.geometry.setAttribute("skinIndex", new THREE.BufferAttribute(to, 4));
    m.skeleton = main;
  }
}
const slotOf = (bones: THREE.Object3D[], name: string) => bones.findIndex((b) => b.name === name);

function merge<T extends THREE.Mesh>(parts: T[], place: (o: T) => THREE.Matrix4, make: (g: THREE.BufferGeometry) => THREE.Mesh, root: THREE.Object3D) {
  if (parts.length < 2) return;
  const verts = parts.reduce((n, o) => n + o.geometry.getAttribute("position").count, 0);
  const withBones = parts[0] instanceof THREE.SkinnedMesh;
  const position = new Float32Array(verts * 3), normal = new Float32Array(verts * 3);
  const color = new Uint16Array(verts * 3), finish = new Uint8Array(verts * 2);
  const bones = new Uint16Array(withBones ? verts * 4 : 0), weights = new Float32Array(withBones ? verts * 4 : 0);
  const index: number[] = [];
  const v = new THREE.Vector3();
  let at = 0;
  for (const o of parts) {
    const g = o.geometry as THREE.BufferGeometry, m = o.material as THREE.MeshStandardMaterial;
    const [p, n, c, si, sw] = ["position", "normal", "color", "skinIndex", "skinWeight"].map((k) => g.getAttribute(k));
    const matrix = place(o), turn = new THREE.Matrix3().getNormalMatrix(matrix), tone = [m.color.r, m.color.g, m.color.b];
    for (let i = 0; i < p.count; i++) {
      const to = at + i;
      v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(position, to * 3);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray(normal, to * 3);
      for (let k = 0; k < 3; k++) color[to * 3 + k] = Math.round(Math.min(1, c.getComponent(i, k) * tone[k]) * 65535);
      finish[to * 2] = Math.round(m.roughness * 255);
      finish[to * 2 + 1] = Math.round(m.metalness * 255);
      if (withBones) for (let k = 0; k < 4; k++) { bones[to * 4 + k] = si.getComponent(i, k); weights[to * 4 + k] = sw.getComponent(i, k); }
    }
    const idx = g.getIndex()!, flip = matrix.determinant() < 0;
    for (let i = 0; i < idx.count; i += 3) index.push(at + idx.getX(i), at + idx.getX(i + (flip ? 2 : 1)), at + idx.getX(i + (flip ? 1 : 2)));
    at += p.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.BufferAttribute(color, 3, true));
  g.setAttribute("finish", new THREE.BufferAttribute(finish, 2, true));
  if (withBones) {
    g.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
  }
  g.setIndex(index);
  for (const o of parts) o.removeFromParent();
  const out = make(g);
  out.name = "parti";
  root.add(out);
}
