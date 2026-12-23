import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { around, seating } from "./scena";
import { ZOOM } from "./types";
import { isOutside, seatView } from "./vista";

const SCREENS = { "telefono dritto": 390 / 844, "riquadro nella pagina": 366 / 490, "telefono sdraiato": 844 / 390 };
const ZOOMS = Array.from({ length: ZOOM.max - ZOOM.min + 1 }, (_, i) => ZOOM.min + i);
/** Quanto ci si può girare al massimo trascinando. */
const FULL_TURN = 1.25;

function cameraFor(o: { angle: number; aspect: number; zoom: number; look?: number }) {
  const view = seatView({ radius: 1.5, rise: 0, look: 0, ...o }), camera = new THREE.PerspectiveCamera(view.fov, o.aspect, 0.1, 40);
  camera.position.copy(view.position);
  camera.rotation.set(view.pitch, view.yaw, 0, "YXZ");
  camera.updateMatrixWorld();
  /** Dov'è un punto nell'inquadratura: da -1 a 1 in orizzontale e in verticale. */
  const at = (p: THREE.Vector3) => p.clone().project(camera);
  return { view, camera, at, sees: (p: THREE.Vector3) => { const q = at(p); return q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1; } };
}

describe.each(Object.entries(SCREENS))("dal proprio posto, %s", (_, aspect) => {
  it("tutto indietro si vedono tutti, sé compresi, da qualunque posto e comunque ci si giri", () => {
    for (let n = 2; n <= 10; n++) {
      const { angles, radius } = seating(n, true);
      for (const angle of angles)
        for (const look of [-FULL_TURN, 0, FULL_TURN]) {
          const { sees } = cameraFor({ angle, aspect, zoom: ZOOM.min, look });
          for (const a of angles) expect(sees(around(a, radius, 1.4))).toBe(true);
        }
    }
  });

  it("da fuori il piatto resta al centro anche girandosi; l'orizzonte è sempre dritto", () => {
    for (const zoom of ZOOMS)
      for (const look of [-FULL_TURN, -0.4, 0, 0.4, FULL_TURN]) {
        const { at, camera } = cameraFor({ angle: 1.1, aspect, zoom, look }), pot = at(new THREE.Vector3(0, 0.8, 0));
        if (zoom < 0) expect(Math.abs(pot.x)).toBeLessThan(0.01);
        if (zoom < 0 || look === 0) expect(Math.abs(pot.y)).toBeLessThan(0.75);
        expect(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).y).toBeCloseTo(0);
      }
  });

  it("dagli occhi ci si gira su sé stessi: la scena segue il dito", () => {
    const straight = cameraFor({ angle: 0, aspect, zoom: 0 }), turned = cameraFor({ angle: 0, aspect, zoom: 0, look: 0.3 });
    expect(turned.view.position).toEqual(straight.view.position);
    const front = around(Math.PI, 1.5, 1.2);
    expect(straight.at(front).x).toBeCloseTo(0);
    expect(turned.at(front).x).toBeGreaterThan(0.1);
    // anche girando attorno al tavolo chi è più vicino si sposta dalla stessa parte
    expect(cameraFor({ angle: 0, aspect, zoom: ZOOM.min, look: 0.3 }).at(around(0, 1.5, 1.2)).x).toBeGreaterThan(0.1);
  });

  it("passando da uno zoom all'altro la camera non salta mai, e il cartello non cresce avvicinandosi", () => {
    let before = cameraFor({ angle: 2, aspect, zoom: ZOOM.min, look: 0.8 });
    for (let zoom = ZOOM.min; zoom <= ZOOM.max; zoom += 0.02) {
      const now = cameraFor({ angle: 2, aspect, zoom, look: 0.8 });
      expect(now.view.position.distanceTo(before.view.position)).toBeLessThan(0.12);
      expect(now.camera.quaternion.angleTo(before.camera.quaternion)).toBeLessThan(0.05);
      before = now;
    }
    const wide = (zoom: number) => { const { view } = cameraFor({ angle: 0, aspect, zoom }); return view.signSize / Math.tan((view.fov * Math.PI) / 360); };
    expect(wide(1)).toBeCloseTo(wide(0));
    expect(wide(ZOOM.max)).toBeCloseTo(wide(0));
  });
});

it("la propria testa si vede solo da fuori", () => {
  expect(ZOOMS.map(isOutside)).toEqual([true, true, true, false, false, false]);
});
