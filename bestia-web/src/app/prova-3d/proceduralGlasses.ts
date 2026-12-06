/**
 * Occhiali costruiti nel codice, senza Meshy: una lastra curva davanti agli occhi con il disegno 2D
 * (montatura e vetro, preparati da `avatar-pipeline/3d/proc-glasses.mjs`) e due stanghette fino alle orecchie.
 *
 * Unità della testa: dal livello 2D (2048 px) x = (px − 1024) / 813, y = 0,476 − (py − 476) / 813.
 */
import * as THREE from "three";

export interface GlassesSpec {
  label: string;
  /** Riquadro del livello 2D (px su 2048): lo stesso usato per la texture. */
  box: readonly [number, number, number, number];
  /** Colore delle stanghette. */
  temple: string;
}

export const PROC_GLASSES = {
  glasses_orange: { label: "Arancioni", box: [753, 766, 541, 208], temple: "#ae5a38" },
  glasses_aviator_orange: { label: "Aviatore", box: [762, 748, 523, 211], temple: "#ba5e29" },
  glasses_veloci: { label: "Da bici", box: [753, 744, 540, 231], temple: "#3b2f39" },
} satisfies Record<string, GlassesSpec>;
export type ProcGlassesId = keyof typeof PROC_GLASSES;

const PX = 813;
/** Davanti agli occhi (la loro superficie arriva a z ≈ 0,31) e curvatura attorno al viso. */
const FRONT_Z = 0.37;
const CURVE = 0.9;

export function glassesMesh(spec: GlassesSpec, map: THREE.Texture): THREE.Group {
  const [bx, by, bw, bh] = spec.box;
  const x0 = (bx - 1024) / PX, x1 = (bx + bw - 1024) / PX;
  const yTop = 0.476 - (by - 476) / PX, yBottom = 0.476 - (by + bh - 476) / PX;
  const z = (x: number) => FRONT_Z - CURVE * x * x;

  const cols = 24, rows = 2, pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = x0 + (i / cols) * (x1 - x0), y = yTop + (j / rows) * (yBottom - yTop);
      pos.push(x, y, z(x));
      uv.push(i / cols, j / rows);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const lens = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.02, side: THREE.DoubleSide, roughness: 0.35, depthWrite: false });
  const group = new THREE.Group();
  const card = new THREE.Mesh(geometry, lens);
  card.renderOrder = 3;
  group.add(card);

  // Stanghette: dal bordo esterno, all'altezza di un quarto della montatura, fino sopra le orecchie.
  const arm = new THREE.MeshStandardMaterial({ color: spec.temple, roughness: 0.6 });
  const y = yTop - (yTop - yBottom) * 0.25;
  for (const x of [x0 + 0.01, x1 - 0.01]) {
    const length = z(x) + 0.08;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.028, length), arm);
    t.position.set(x * 1.02, y, z(x) - length / 2);
    group.add(t);
  }
  return group;
}
