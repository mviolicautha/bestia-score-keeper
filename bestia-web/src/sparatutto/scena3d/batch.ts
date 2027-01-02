/** Oggetti fermi: i pezzi con lo stesso materiale diventano un disegno solo. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Own = { dispose: () => void }[];

/** Una volta dati alla scheda grafica i numeri non servono più: si buttano, che sui telefoni la memoria è poca. */
function handOver(g: THREE.BufferGeometry) {
  g.computeBoundingSphere();
  for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload(function (this: THREE.BufferAttribute) { this.array = new Float32Array(0); });
}

export class Batch {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(material: THREE.Material, g: THREE.BufferGeometry, place?: THREE.Matrix4) {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "uv"].includes(name)) flat.deleteAttribute(name);
    if (place) flat.applyMatrix4(place);
    g.dispose();
    const list = this.parts.get(material);
    if (list) list.push(flat); else this.parts.set(material, [flat]);
  }
  build(own: Own, { cast = true }: { cast?: boolean } = {}) {
    const group = new THREE.Group();
    for (const [material, list] of this.parts) {
      const g = mergeGeometries(list)!, m = new THREE.Mesh(g, material);
      list.forEach((x) => x.dispose());
      handOver(g);
      own.push(g);
      m.castShadow = cast && !material.transparent;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    return group;
  }
}

export const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const lathe = (pts: readonly (readonly [number, number])[], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
/** Triangoli dati punto per punto. */
export const mesh = (pos: number[], uv: number[]) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
};

/** Gira i triangoli che guardano in giù: un foglio visto da sopra prende la luce dal verso giusto. */
export const upward = (g: THREE.BufferGeometry) => {
  const p = g.attributes.position, t = g.attributes.uv, n = g.attributes.normal, swap = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, j: number) => { for (let k = 0; k < a.itemSize; k++) { const v = a.getComponent(i, k); a.setComponent(i, k, a.getComponent(j, k)); a.setComponent(j, k, v); } };
  for (let i = 0; i < p.count; i += 3) if (n.getY(i) + n.getY(i + 1) + n.getY(i + 2) < 0) for (const a of [p, t]) swap(a, i + 1, i + 2);
  g.computeVertexNormals();
  return g;
};

/**
 * Dove si disegna una texture: in mano al processore. Su fogli pieni di segni piccoli la scheda grafica è molto più lenta,
 * e intanto fa aspettare anche il 3D: entrare a Camucia costava il doppio.
 */
export const pen = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!;
/** Una texture disegnata al momento. Data alla scheda grafica, il foglio si svuota: se la scena va persa si rifà da capo. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, own: Own, repeat?: readonly [number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(pen(canvas));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.onUpdate = () => { canvas.width = canvas.height = 0; };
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

/** Macchie e grana, perché niente sia di un colore solo. */
export function grain(c: CanvasRenderingContext2D, w: number, h: number, seed: number, n: number, dark = 0.07, light = 0.05) {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.55 ? `rgba(40,20,10,${r() * dark})` : `rgba(255,240,215,${r() * light})`;
    const s = 2 + r() * r() * 46;
    c.beginPath();
    c.ellipse(r() * w, r() * h, s, s * (0.4 + r() * 0.6), r() * 3, 0, 7);
    c.fill();
  }
}
/** Pietre a corsi irregolari. */
export function stones(c: CanvasRenderingContext2D, w: number, h: number, seed: number, base: readonly [number, number, number], row: number) {
  const r = dice(seed);
  c.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] - 15}%)`;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h - 1; y += row)
    for (let x = -r() * row; x < w; ) {
      const long = row * (1.1 + r() * 1.6);
      c.fillStyle = `hsl(${base[0] + r() * 8 - 4} ${base[1] + r() * 8 - 4}% ${base[2] + r() * 11 - 5}%)`;
      c.beginPath();
      c.roundRect(x + 1.5, y + 1.5, long - 3, row - 3, 4);
      c.fill();
      x += long;
    }
  grain(c, w, h, seed + 1, 260);
}
