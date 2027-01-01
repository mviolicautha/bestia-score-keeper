/** Oggetti fermi: i pezzi con lo stesso materiale diventano un disegno solo. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Own = { dispose: () => void }[];

export class Batch {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(material: THREE.Material, g: THREE.BufferGeometry, place?: THREE.Matrix4) {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv"].includes(name)) flat.deleteAttribute(name);
    if (place) flat.applyMatrix4(place);
    g.dispose();
    this.parts.set(material, [...(this.parts.get(material) ?? []), flat]);
  }
  build(own: Own, { cast = true }: { cast?: boolean } = {}) {
    const group = new THREE.Group();
    for (const [material, list] of this.parts) {
      const g = mergeGeometries(list)!, m = new THREE.Mesh(g, material);
      list.forEach((x) => x.dispose());
      own.push(g);
      m.castShadow = cast && !material.transparent;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    return group;
  }
}

/** Una texture disegnata al momento. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, own: Own, repeat?: readonly [number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  own.push(t);
  return t;
}
/** Numeri a caso sempre uguali: la piazza è la stessa a ogni partita. */
export function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
