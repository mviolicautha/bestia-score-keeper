/**
 * Cappelli costruiti nel codice, senza Meshy: forma semplice (cupola + visiera) e colore proiettato
 * dal livello 2D del pezzo, che è già allineato alla testa. Costo: 0 crediti.
 *
 * Unità della testa: alta ±0,476, cima a y = 0,476. Il livello 2D (2048 px) si mappa con
 * y_px = 476 + (0,476 − y) · 813 (vedi avatar-pipeline/3d/README.md); in larghezza si scala sul raggio della cupola.
 * La texture è il ritaglio `crop` del livello, preparato da `avatar-pipeline/3d/proc-hat.mjs`.
 */
import * as THREE from "three";


export interface CapSpec {
  label: string;
  /** Ritaglio del livello 2D usato come texture: x, y, larghezza, altezza in px su 2048. */
  crop: readonly [number, number, number, number];
  /**
   * Cupola, in unità della testa: semiassi orizzontali, centro z, cima, e altezza del bordo
   * davanti e dietro (i cappellini stanno alti sulla fronte e scendono sulla nuca).
   */
  crown: { rx: number; rz: number; z: number; top: number; front: number; back: number };
  /** Nel 2D, fin dove si vede la cupola davanti (px su 2048): sotto c'è la visiera. */
  crownBottomPx: number;
  /** Visiera: quanto sporge e quanto è larga (gradi per lato); fasce del 2D per sopra e sotto (px). */
  visor?: { length: number; spread: number; topPx: readonly [number, number]; underPx: readonly [number, number] };
  /** Sopra il piano y = covers + coversSlope · z il cappello copre: capelli e cranio non si disegnano. */
  covers: number;
  coversSlope: number;
  /** Fascia del 2D (px) da usare dietro, dove il disegno non mostra nulla: solo stoffa, niente scritte. */
  backPx: readonly [number, number];
}

export const PROC_HATS = {
  hat_cap_camo: {
    label: "Cappellino",
    crop: [746, 347, 559, 412],
    crown: { rx: 0.37, rz: 0.47, z: -0.03, top: 0.64, front: 0.36, back: 0.06 },
    crownBottomPx: 548,
    visor: { length: 0.3, spread: 62, topPx: [470, 540], underPx: [575, 650] },
    covers: 0.2,
    coversSlope: 0.33,
    backPx: [362, 430],
  },
} satisfies Record<string, CapSpec>;
export type ProcHatId = keyof typeof PROC_HATS;

export function capMesh(spec: CapSpec, map: THREE.Texture): THREE.Group {
  const [, cy, , ch] = spec.crop;
  // In larghezza il ritaglio copre già tutto il cappello: si scala sul raggio, così i fianchi non escono dal disegno.
  const u = (x: number) => 0.5 + 0.47 * (x / spec.crown.rx);
  const v = (px: number) => (px - cy) / ch;
  const { rx, rz, z: cz, top, front, back } = spec.crown;
  const baseAt = (theta: number) => front + (back - front) * (1 - Math.cos(theta)) / 2;

  const grid = (cols: number, rows: number, at: (i: number, j: number) => [number, number, number, number, number]) => {
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const [x, y, z, tu, tv] = at(i, j);
        pos.push(x, y, z);
        uv.push(tu, tv);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        index.push(a, c, b, b, c, d);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };

  // Cupola: θ attorno alla testa (0 = davanti), φ dal bordo alla cima.
  const dome = (fromTheta: number, back: boolean) =>
    grid(24, 12, (i, j) => {
      const theta = fromTheta + (i / 24) * Math.PI;
      const phi = (j / 12) * (Math.PI / 2);
      const base = baseAt(theta);
      const x = rx * Math.cos(phi) * Math.sin(theta);
      const z = cz + rz * Math.cos(phi) * Math.cos(theta);
      const y = base + (top - base) * Math.sin(phi);
      // Davanti: la cupola del 2D va dalla cima del ritaglio a crownBottomPx. Dietro: fascia di sola stoffa, specchiata.
      const px = cy + (1 - Math.sin(phi)) * (spec.crownBottomPx - cy);
      return back
        ? [x, y, z, 1 - u(x), v(spec.backPx[0] + (1 - Math.sin(phi)) * (spec.backPx[1] - spec.backPx[0]))]
        : [x, y, z, u(x), v(px)];
    });

  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(dome(-Math.PI / 2, false), material), new THREE.Mesh(dome(Math.PI / 2, true), material));

  // Visiera: due facce vicine, sopra la stoffa e sotto il colore scuro che il 2D mostra da sotto.
  if (spec.visor) {
    const { length, spread, topPx, underPx } = spec.visor;
    const sheet = (lift: number, band: readonly [number, number]) =>
      grid(24, 4, (i, j) => {
        const theta = THREE.MathUtils.degToRad(-spread + (i / 24) * spread * 2);
        const t = j / 4;
        const reach = t * length * Math.cos(theta * 0.9);
        const x = (rx + reach * 0.3) * Math.sin(theta);
        const z = cz + (rz + reach) * Math.cos(theta);
        const y = baseAt(theta) + lift - 0.06 * t ** 1.5;
        return [x, y, z, u(x), v(band[0] + t * (band[1] - band[0]))];
      });
    group.add(new THREE.Mesh(sheet(0.012, topPx), material), new THREE.Mesh(sheet(0, underPx), material));
  }
  return group;
}
