/**
 * Cappelli costruiti nel codice, senza Meshy: forma semplice (cupola o cilindro, visiera, tesa) e colore
 * proiettato dal livello 2D del pezzo, che è già allineato alla testa. Costo: 0 crediti.
 *
 * Unità della testa: alta ±0,476, cima a y = 0,476. In altezza il livello 2D (2048 px) si mappa con
 * y_px = 476 + (0,476 − y) · 813 (vedi avatar-pipeline/3d/README.md); in larghezza ogni parte si scala sulla
 * sua mezza larghezza misurata nel 2D, perché il cappello 3D è più largo per coprire tutta la testa.
 * La texture è il ritaglio `crop` del livello, preparato da `avatar-pipeline/3d/proc-hat.mjs`.
 */
import * as THREE from "three";

export interface HatSpec {
  label: string;
  /** Ritaglio del livello 2D usato come texture: x, y, larghezza, altezza in px su 2048. */
  crop: readonly [number, number, number, number];
  /**
   * Cupola, in unità della testa: semiassi orizzontali, centro z, cima, altezza del bordo davanti e dietro.
   * `square` > 2 la rende un cilindro (2 = cupola tonda); `flare` la allarga verso la cima.
   */
  crown: { rx: number; rz: number; z: number; top: number; front: number; back: number; square?: number; flare?: number };
  /** Nel 2D: fin dove si vede la cupola davanti e quanto è larga alla base (mezza larghezza, px). */
  crownBottomPx: number;
  crownHalfPx: number;
  /** Visiera davanti: quanto sporge, quanto è larga (gradi per lato); fasce del 2D per sopra e sotto (px). */
  visor?: { length: number; spread: number; topPx: readonly [number, number]; underPx: readonly [number, number] };
  /** Tesa tutto intorno: quanto sporge e quanto scende al bordo; fascia del 2D e mezza larghezza nel 2D (px). */
  brim?: { width: number; droop: number; px: readonly [number, number]; halfPx: number };
  /** Sopra il piano y = covers + coversSlope · z il cappello copre: capelli e cranio non si disegnano. */
  covers: number;
  coversSlope: number;
  /** Fascia del 2D (px) da usare dietro, dove il disegno non mostra nulla: solo stoffa, niente scritte. */
  backPx: readonly [number, number];
}

/** Quota della mezza larghezza del 2D usata ai fianchi. */
const EDGE = 0.86;
const CAP_COVERS = { covers: 0.2, coversSlope: 0.33 } as const;

export const PROC_HATS = {
  hat_cap_camo: {
    label: "Cappellino",
    crop: [746, 347, 559, 412],
    crown: { rx: 0.37, rz: 0.47, z: -0.03, top: 0.64, front: 0.36, back: 0.06 },
    crownBottomPx: 548,
    crownHalfPx: 263,
    visor: { length: 0.3, spread: 62, topPx: [470, 540], underPx: [575, 650] },
    ...CAP_COVERS,
    backPx: [362, 430],
  },
  hat_d: {
    label: "Cappellino D",
    crop: [756, 385, 537, 375],
    crown: { rx: 0.37, rz: 0.47, z: -0.03, top: 0.59, front: 0.33, back: 0.06 },
    crownBottomPx: 598,
    crownHalfPx: 250,
    visor: { length: 0.3, spread: 62, topPx: [530, 595], underPx: [612, 700] },
    ...CAP_COVERS,
    backPx: [425, 470],
  },
  hat_flat_cap: {
    label: "Coppola",
    crop: [694, 370, 660, 360],
    crown: { rx: 0.41, rz: 0.5, z: -0.04, top: 0.61, front: 0.31, back: 0.05, square: 2.6 },
    crownBottomPx: 618,
    crownHalfPx: 322,
    visor: { length: 0.17, spread: 58, topPx: [565, 612], underPx: [628, 700] },
    covers: 0.19,
    coversSlope: 0.3,
    backPx: [450, 520],
  },
  hat_military_helmet: {
    label: "Elmetto",
    crop: [629, 301, 790, 432],
    crown: { rx: 0.44, rz: 0.52, z: -0.03, top: 0.69, front: 0.19, back: 0.07 },
    crownBottomPx: 712,
    crownHalfPx: 352,
    brim: { width: 0.035, droop: 0.01, px: [712, 730], halfPx: 362 },
    covers: 0.15,
    coversSlope: 0.12,
    backPx: [420, 640],
  },
  hat_straw_hat: {
    label: "Paglia",
    crop: [529, 289, 990, 420],
    crown: { rx: 0.37, rz: 0.43, z: -0.03, top: 0.71, front: 0.37, back: 0.37, square: 2.4 },
    crownBottomPx: 562,
    crownHalfPx: 291,
    brim: { width: 0.25, droop: 0.06, px: [572, 700], halfPx: 494 },
    covers: 0.36,
    coversSlope: 0,
    backPx: [330, 470],
  },
  hat_cappello_gnomo: {
    label: "Cilindro",
    crop: [597, 58, 853, 640],
    crown: { rx: 0.33, rz: 0.38, z: -0.03, top: 0.99, front: 0.3, back: 0.3, square: 10, flare: 0.22 },
    crownBottomPx: 622,
    crownHalfPx: 260,
    brim: { width: 0.2, droop: 0.02, px: [632, 690], halfPx: 426 },
    covers: 0.29,
    coversSlope: 0,
    backPx: [200, 440],
  },
} satisfies Record<string, HatSpec>;
export type ProcHatId = keyof typeof PROC_HATS;

type Vertex = [x: number, y: number, z: number, u: number, v: number];

function grid(cols: number, rows: number, at: (i: number, j: number) => Vertex) {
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
}

export function hatMesh(spec: HatSpec, map: THREE.Texture): THREE.Group {
  const [cx, cy, cw, ch] = spec.crop;
  const { rx, rz, z: cz, top, front, back, square = 2, flare = 0 } = spec.crown;
  // In larghezza: posizione normalizzata (−1…1 sul raggio della parte) → mezza larghezza misurata nel 2D.
  // Ai bordi del ritaglio i pixel sono più chiari (contorno del disegno): i fianchi pescano un po' più dentro.
  const u = (n: number, halfPx: number) => (1024 + n * halfPx * EDGE - cx) / cw;
  const v = (px: number) => (px - cy) / ch;
  const lerp = (band: readonly [number, number], t: number) => band[0] + t * (band[1] - band[0]);
  const baseAt = (theta: number) => front + (back - front) * (1 - Math.cos(theta)) / 2;
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  const group = new THREE.Group();

  // Cupola: θ attorno alla testa (0 = davanti), φ dal bordo alla cima; profilo a superellisse.
  const dome = (fromTheta: number, isBack: boolean) =>
    grid(24, 14, (i, j) => {
      const theta = fromTheta + (i / 24) * Math.PI;
      const phi = (j / 14) * (Math.PI / 2);
      const radial = Math.cos(phi) ** (2 / square);
      const rise = Math.sin(phi) ** (2 / square);
      const widen = 1 + flare * rise;
      const base = baseAt(theta);
      const x = rx * widen * radial * Math.sin(theta);
      const z = cz + rz * widen * radial * Math.cos(theta);
      const y = base + (top - base) * rise;
      // Davanti: la cupola del 2D va dalla cima del ritaglio a crownBottomPx. Dietro: fascia di sola stoffa, specchiata.
      const t = 1 - rise;
      return isBack ? [x, y, z, u(-x / rx, spec.crownHalfPx), v(lerp(spec.backPx, t))] : [x, y, z, u(x / rx, spec.crownHalfPx), v(cy + t * (spec.crownBottomPx - cy))];
    });
  group.add(new THREE.Mesh(dome(-Math.PI / 2, false), material), new THREE.Mesh(dome(Math.PI / 2, true), material));

  // Visiera: due facce vicine, sopra la stoffa e sotto il colore che il 2D mostra da sotto.
  if (spec.visor) {
    const { length, spread, topPx, underPx } = spec.visor;
    const sheet = (lift: number, band: readonly [number, number]) =>
      grid(24, 4, (i, j) => {
        const theta = THREE.MathUtils.degToRad(-spread + (i / 24) * spread * 2);
        const t = j / 4;
        const reach = t * length * Math.cos(theta * 0.9);
        const x = (rx + reach * 0.3) * Math.sin(theta);
        const z = cz + (rz + reach) * Math.cos(theta);
        return [x, baseAt(theta) + lift - 0.06 * t ** 1.5, z, u(x / rx, spec.crownHalfPx), v(lerp(band, t))];
      });
    group.add(new THREE.Mesh(sheet(0.012, topPx), material), new THREE.Mesh(sheet(0, underPx), material));
  }

  // Tesa: anello attorno alla base, che scende un po' verso il bordo.
  if (spec.brim) {
    const { width, droop, px, halfPx } = spec.brim;
    group.add(
      new THREE.Mesh(
        grid(48, 4, (i, j) => {
          const theta = -Math.PI + (i / 48) * Math.PI * 2;
          const t = j / 4;
          const x = (rx + width * t) * Math.sin(theta);
          const z = cz + (rz + width * t) * Math.cos(theta);
          return [x, baseAt(theta) - droop * t * t, z, u(x / (rx + width), halfPx), v(lerp(px, t))];
        }),
        material,
      ),
    );
  }
  return group;
}
