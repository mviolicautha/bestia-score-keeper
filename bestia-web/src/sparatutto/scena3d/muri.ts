/** Muri: pareti, archi e merli tirati su dalla pianta. */
import * as THREE from "three";
import { at, box, mesh, type Batch } from "./batch";

const { PI, min } = Math;
/** Un punto in pianta. */
export type P = readonly [number, number];
/** Un rettangolo di muro da `p` a `q` (si guarda da fuori con `p` a sinistra). */
export const quad = ([ax, az]: P, [bx, bz]: P, y0: number, y1: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) =>
  mesh([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
/** Lo stesso, ma in basso finisce dove comincia il selciato, anche in pendenza. */
export const rootedOn = (ground: (x: number, z: number) => number) => (p: P, q: P, y1: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) => {
  const a = min(y1, ground(...p) - 0.04), c = min(y1, ground(...q) - 0.04);
  return mesh([p[0], a, p[1], q[0], c, q[1], q[0], y1, q[1], p[0], a, p[1], q[0], y1, q[1], p[0], y1, p[1]], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
};
export const mixed = (p: P, q: P, k: number): P => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
export const away = (p: P, q: P, d: number): P => { const long = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(-(q[1] - p[1]) / long) * d, ((q[0] - p[0]) / long) * d]; };
export const plus = (p: P, d: P): P => [p[0] + d[0], p[1] + d[1]];

/** Gli attrezzi del muratore: `stone` per gli spigoli, `rock` (con le misure in metri) per i muri. */
export function masonry(b: Batch, stone: THREE.Material, rock: THREE.Material) {
  /** Spigolo di pietra: una trave da `p` a `q`, sporgente. */
  const beam = (m: THREE.Material, p: P, q: P, y: number, h: number, d: number, more = 0) => { const long = Math.hypot(q[0] - p[0], q[1] - p[1]) + more, c = mixed(p, q, 0.5); b.add(m, box(long, h, d), at(c[0], y, c[1], Math.atan2(-(q[1] - p[1]), q[0] - p[0]))); };
  const merlons = (p: P, q: P, y: number, size = 0.75) => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(long / (size * 2)));
    beam(stone, p, q, y + 0.1, 0.22, 0.75, 0.3);
    beam(rock, p, q, y + 0.45, 0.5, 0.4);
    for (let i = 0; i < n; i++) { const a = mixed(p, q, (i + 0.25) / n), z = mixed(p, q, (i + 0.75) / n); beam(rock, a, z, y + 1.15, 0.95, 0.4); beam(stone, a, z, y + 1.67, 0.1, 0.5, 0.08); }
  };
  /** Un muro di pietra con archi aperti: `n` archi larghi `w`, alti `high` in tutto. */
  const arched = (p: P, q: P, y0: number, y1: number, n: number, w: number, high: number, deep = 0.5) => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]), low = y0 - 1.5, s = new THREE.Shape([new THREE.Vector2(0, low), new THREE.Vector2(long, low), new THREE.Vector2(long, y1), new THREE.Vector2(0, y1)]), turn = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    for (let i = 0; i < n; i++) {
      const c = (long * (i + 0.5)) / n, R = w / 2, hole = new THREE.Path();
      hole.moveTo(c - R, low + 0.001);
      hole.lineTo(c - R, y0 + high - R);
      hole.absarc(c, y0 + high - R, R, PI, 0, true);
      hole.lineTo(c + R, low + 0.001);
      hole.lineTo(c - R, low + 0.001);
      s.holes.push(hole);
      // La ghiera dell'arco.
      const ringed = new THREE.Shape();
      ringed.absarc(0, 0, R + 0.28, 0, PI, false);
      ringed.absarc(0, 0, R, PI, 0, true);
      b.add(stone, new THREE.ExtrudeGeometry(ringed, { depth: 0.1, bevelEnabled: false, curveSegments: 14 }), at(p[0], 0, p[1], turn).multiply(at(c, y0 + high - R, -0.02)));
    }
    b.add(rock, new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 14 }), at(p[0], 0, p[1], turn).multiply(at(0, 0, -deep)));
  };
  return { beam, merlons, arched };
}
