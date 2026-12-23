import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { faceBox, placeLabels, type Box, type Shot } from "./etichette";
import { around, seating } from "./scena";

/** Il tavolo visto da davanti come fa tavolo.ts, con teste alte a caso ma sempre uguali. */
function shot(n: number, w: number, h: number): Shot {
  const { angles, radius, extra } = seating(n, false), far = Math.max(1, 1.45 / (w / h)) * (1 + extra / 3);
  const camera = new THREE.PerspectiveCamera(30, w / h, 0.1, 40);
  camera.position.set(0, (3.5 + 2 * extra) * far, 4.75 * far);
  camera.lookAt(0, 0.75, -0.2);
  camera.updateMatrixWorld();
  const at = (p: THREE.Vector3) => {
    const scale = h / 2 / Math.tan(Math.PI / 12) / p.distanceTo(camera.position), v = p.clone().project(camera);
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, scale };
  };
  const sign = at(new THREE.Vector3(0, 0.81, 0)), k = Math.min(1.35, far) * sign.scale;
  return {
    heads: angles.map((a, i) => { const { x, y, scale } = at(around(a, radius - 0.07, 1.17)); return { x, y, r: 0.165 * scale, tall: (0.18 + ((i * 7) % 5) * 0.05) * scale }; }),
    sign: { x0: sign.x - 0.55 * k, x1: sign.x + 0.55 * k, y0: sign.y - 0.6 * k, y1: sign.y },
  };
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

describe("etichette del tavolo 3D", () => {
  for (const [w, h] of [[1280, 720], [1100, 850], [905, 757], [360, 400]])
    for (let n = 1; n <= 10; n++)
      it(`${n} giocatori con nomi lunghi in ${w}×${h}: niente si copre`, () => {
        const font = Math.min(34, Math.max(11, 0.027 * Math.min(w, h))), view = shot(n, w, h);
        const sizes = view.heads.map((_, i) => ({ w: Math.min(0.22 * w, (i % 4 === 2 ? 5 : 8.5) * font), h: 2.7 * font }));
        const out = placeLabels([view], sizes, { w, h });
        const boxes = out.map((o, i): Box => {
          const x = view.heads[i]!.x + o!.dx, y = view.heads[i]!.y + o!.dy;
          return { x0: x - sizes[i].w / 2, x1: x + sizes[i].w / 2, y0: y - sizes[i].h / 2, y1: y + sizes[i].h / 2 };
        });
        const bad: string[] = [];
        boxes.forEach((b, i) => {
          boxes.forEach((c, j) => { if (j > i && overlap(b, c) > 1) bad.push(`${i} su ${j}`); });
          view.heads.forEach((f, j) => { if (overlap(b, faceBox(f!)) > 0.1 * sizes[i].w * sizes[i].h) bad.push(`${i} sul viso ${j}`); });
          if (overlap(b, view.sign) > 1) bad.push(`${i} sul cartello`);
          if (overlap(b, { x0: 0, y0: 0, x1: w, y1: h }) < sizes[i].w * sizes[i].h * 0.98) bad.push(`${i} fuori`);
        });
        expect(bad).toEqual([]);
      });

  it("non va dove ci sono i pulsanti", () => {
    const w = 844, h = 390, view = shot(9, w, h), sizes = view.heads.map(() => ({ w: 70, h: 32 }));
    const boxes = (taken?: Box[]) => placeLabels([view], sizes, { w, h }, [], taken).map((o, i): Box => {
      const x = view.heads[i]!.x + o!.dx, y = view.heads[i]!.y + o!.dy;
      return { x0: x - 35, x1: x + 35, y0: y - 16, y1: y + 16 };
    });
    // un pulsante proprio dove starebbe un'etichetta
    const button = boxes()[4];
    expect(boxes([button]).filter((b) => overlap(b, button) > 1)).toEqual([]);
  });

  it("senza misure (tavolo nascosto) non mette niente", () => {
    const view = shot(3, 1280, 720);
    expect(placeLabels([view], view.heads.map(() => ({ w: 0, h: 0 })), { w: 0, h: 0 })).toEqual([null, null, null]);
  });
});
