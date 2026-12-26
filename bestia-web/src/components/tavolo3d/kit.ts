/** Attrezzi per costruire oggetti nel codice (strumenti della band, moto in palio). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Raccoglie i pezzi per colore: alla fine ogni colore è un disegno solo. */
export class Kit<P extends string> {
  private readonly parts = new Map<P, THREE.BufferGeometry[]>();
  constructor(private readonly paints: Record<P, THREE.MeshStandardMaterialParameters>) {}
  add(paint: P, g: THREE.BufferGeometry, place = new THREE.Matrix4()) {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    flat.deleteAttribute("uv");
    flat.applyMatrix4(place);
    g.dispose();
    this.parts.set(paint, [...(this.parts.get(paint) ?? []), flat]);
  }
  build(own: { dispose: () => void }[]) {
    return [...this.parts].map(([paint, list]) => {
      const g = mergeGeometries(list)!, m = new THREE.MeshStandardMaterial(this.paints[paint]);
      list.forEach((x) => x.dispose());
      own.push(g, m);
      return new THREE.Mesh(g, m);
    });
  }
}
export const spot = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(1, 1, 1));
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const rod = (r: number, h: number, r2 = r, n = 16) => new THREE.CylinderGeometry(r2, r, h, n);
