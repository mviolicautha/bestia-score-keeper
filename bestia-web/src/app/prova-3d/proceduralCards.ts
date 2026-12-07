/**
 * Sfondi ed extra come sagome piatte: il livello 2D ritagliato (`avatar-pipeline/3d/cards.mjs`) su un piano
 * agganciato al petto, dietro (sfondi) o davanti (extra). 0 crediti; di lato si vede che sono piatti.
 *
 * Posizione: stessa scala della testa (2405 px per metro, cima della testa a y 476 px = 1,701 m).
 */
import * as THREE from "three";

export interface CardSpec {
  label: string;
  /** Riquadro del livello 2D (px su 2048), come lo stampa cards.mjs. */
  box: readonly [number, number, number, number];
  /** Distanza dal centro del corpo: negativa dietro, positiva davanti (m). */
  z: number;
  /** Bordi sfumati o trasparenze (aura, ali di fata): niente ritaglio netto. */
  soft?: boolean;
}

export const CARDS = {
  back_angry_girls: { label: "Ragazze arrabbiate", box: [0, 323, 2048, 1725], z: -0.2 },
  back_aura: { label: "Aura", box: [68, 24, 1934, 2024], z: -0.22, soft: true },
  back_curioso: { label: "Curioso", box: [364, 473, 1346, 1575], z: -0.2 },
  back_dragon: { label: "Drago", box: [0, 136, 2048, 1912], z: -0.24 },
  back_dragon_wings: { label: "Ali di drago", box: [0, 285, 2048, 1763], z: -0.17 },
  back_fairy_wings: { label: "Ali di fata", box: [83, 423, 1880, 1625], z: -0.17, soft: true },
  back_gabrosa: { label: "Gabrosa", box: [397, 333, 1531, 1715], z: -0.2 },
  back_girls: { label: "Ragazze", box: [152, 339, 1817, 1709], z: -0.2 },
  back_lgbt_flag: { label: "Bandiera", box: [0, 260, 1980, 1788], z: -0.22 },
  back_ludopatia: { label: "Ludopatia", box: [57, 0, 1990, 2047], z: -0.22 },
  back_smooth: { label: "Smooth", box: [85, 28, 1879, 2020], z: -0.22 },
  back_with_the_guys: { label: "Con i ragazzi", box: [0, 24, 2048, 2024], z: -0.24 },
  extra_black_scooter_poseidon: { label: "Scooter", box: [393, 1330, 1261, 716], z: 0.26 },
  extra_e_scooter: { label: "Monopattino", box: [278, 1430, 1492, 616], z: 0.26 },
  extra_pig: { label: "Maialino", box: [481, 1365, 894, 681], z: 0.22 },
} satisfies Record<string, CardSpec>;
export type CardId = keyof typeof CARDS;

const PX_PER_M = 2405;

/** Il piano, già messo al suo posto nello spazio del personaggio (metri, in T-pose). */
export function cardMesh(spec: CardSpec, map: THREE.Texture): THREE.Mesh {
  const [x, y, w, h] = spec.box;
  const material = new THREE.MeshStandardMaterial({
    map,
    side: THREE.DoubleSide,
    roughness: 0.9,
    ...(spec.soft ? { transparent: true, depthWrite: false } : { alphaTest: 0.5 }),
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w / PX_PER_M, h / PX_PER_M), material);
  mesh.position.set((x + w / 2 - 1024) / PX_PER_M, 1.701 - (y + h / 2 - 476) / PX_PER_M, spec.z);
  if (spec.soft) mesh.renderOrder = -1;
  return mesh;
}
