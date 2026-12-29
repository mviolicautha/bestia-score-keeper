/** Texture disegnate nel codice. */
import * as THREE from "three";

export const canvasTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
export type Owned = { dispose: () => void }[];
/** Con un seme fisso: sassi, finestre e stelle sono sempre gli stessi. */
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
