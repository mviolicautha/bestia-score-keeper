/** Tante cose uguali sparse per il paese: si disegna solo quello che si ha davanti, per bene da vicino e con poco da lontano. */
import * as THREE from "three";
import type { Own } from "./batch";

/** Una cosa: dov'è, quanto è larga vista dall'alto, come sta messa e di che colore. */
export interface One { x: number; z: number; r: number; place: THREE.Matrix4; tint?: THREE.Color; /** Adesso non c'è. */ gone?: boolean }
/** Come si vede fino a `to` metri. `tinted`: prende il colore della cosa. */
export interface Level { to: number; cast: boolean; parts: readonly { geometry: THREE.BufferGeometry; material: THREE.Material; tinted?: boolean; cast?: boolean }[] }
/** Da dove e verso dove si guarda: `wide` è mezzo angolo di vista. */
export interface Gaze { x: number; z: number; dx: number; dz: number; wide: number }

const { cos, sin, sqrt, min } = Math;
/** Quello che sta qui attorno si tiene anche se è alle spalle: la sua ombra può cadere davanti. */
const HERE = 26;
export class Herd {
  readonly group = new THREE.Group();
  private readonly levels: { to: number; place: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute | null; meshes: THREE.InstancedMesh[]; n: number }[];
  constructor(private readonly list: readonly One[], levels: readonly Level[], own: Own, most = 1200) {
    const cap = Math.max(1, min(most, list.length));
    this.levels = levels.map(({ to, cast, parts }) => {
      const place = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16).setUsage(THREE.DynamicDrawUsage), tint = parts.some((p) => p.tinted) ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage) : null;
      const meshes = parts.map(({ geometry, material, tinted, cast: own = true }) => {
        const m = new THREE.InstancedMesh(geometry, material, 0);
        m.instanceMatrix = place;
        if (tinted) m.instanceColor = tint;
        m.count = 0; m.frustumCulled = false; m.castShadow = cast && own; m.receiveShadow = true; m.matrixAutoUpdate = false;
        this.group.add(m);
        return m;
      });
      return { to, place, tint, meshes, n: 0 };
    });
    own.push({ dispose: () => { for (const l of this.levels) l.meshes.forEach((m) => m.dispose()); } });
  }
  look({ x, z, dx, dz, wide }: Gaze) {
    const far = this.levels[this.levels.length - 1].to, c = cos(wide), s = sin(wide);
    for (const l of this.levels) l.n = 0;
    for (const o of this.list) {
      if (o.gone) continue;
      const a = o.x - x, b = o.z - z, d2 = a * a + b * b;
      if (d2 > far * far) continue;
      const d = sqrt(d2), ahead = a * dx + b * dz, side = Math.abs(a * dz - b * dx);
      // Fuori dal cono, allargato di quanto è grande la cosa.
      if (d > HERE + o.r && side * c - ahead * s > o.r) continue;
      const l = this.levels.find((q) => d <= q.to)!;
      if ((l.n + 1) * 16 > l.place.array.length) continue;
      o.place.toArray(l.place.array, l.n * 16);
      if (l.tint && o.tint) o.tint.toArray(l.tint.array, l.n * 3);
      l.n++;
    }
    for (const l of this.levels) {
      for (const m of l.meshes) { m.count = l.n; m.visible = l.n > 0; }
      if (!l.n) continue;
      for (const a of [l.place, l.tint]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * a.itemSize); a.needsUpdate = true; }
    }
  }
}
