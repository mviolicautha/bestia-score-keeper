import { expect, it } from "vitest";
import { edge, focal, fovOf } from "./scena3d/lente";
import { insets, turned, turnOf, within } from "./verso";

it("il gioco si gira solo se lo schermo non è già nel verso scelto", () => {
  expect(turnOf("orizzontale", true, 90)).toBe(0);
  expect(turnOf("verticale", false, 0)).toBe(0);
  expect(turnOf("orizzontale", false, 0)).toBe(90);
  // Il telefono è girato di qua o di là: la cima del gioco resta quella del telefono.
  expect(turnOf("verticale", true, 90)).toBe(-90);
  expect(turnOf("verticale", true, 270)).toBe(90);
  expect(turnOf("verticale", true, -90)).toBe(90);
});

it("girato, il dito va dove sembra andare", () => {
  // Cima del gioco sul fianco destro dello schermo: andare a destra nel gioco è scendere.
  expect(turned(90, 0, 10)).toEqual([10, 0]);
  expect(turned(90, -10, 0)).toEqual([0, 10]);
  expect(turned(-90, 0, -10)).toEqual([10, 0]);
  const box = { left: 0, top: 0, right: 375, bottom: 812 };
  expect(within(90, box, 375, 0)).toEqual([0, 0]);
  expect(within(90, box, 300, 100)).toEqual([100, 75]);
  expect(within(-90, box, 75, 712)).toEqual([100, 75]);
  expect(insets(90)).toMatchObject({ "--st": "env(safe-area-inset-right, 0px)", "--sl": "env(safe-area-inset-top, 0px)" });
  expect(insets(-90)).toMatchObject({ "--st": "env(safe-area-inset-left, 0px)", "--sl": "env(safe-area-inset-bottom, 0px)" });
});

it("orizzontale e verticale sono pari: avversari grandi uguali, e si sa di loro le stesse cose", () => {
  for (const [long, short] of [[812, 375], [667, 375], [915, 412], [1180, 820]]) {
    const shown = (wide: number, high: number) => high / (2 * Math.tan((fovOf(wide / high) * Math.PI) / 360));
    expect(shown(long, short)).toBeCloseTo(shown(short, long), 6);
    expect(shown(long, short)).toBeCloseTo(focal(long, short), 6);
    const half = (wide: number, high: number) => [wide / 2 / focal(wide, high), high / 2 / focal(wide, high)];
    let marked = 0;
    for (let i = 0; i < 4000; i++) {
      const p = { x: Math.sin(i * 1.7) * 14, y: Math.sin(i * 2.9) * 9, z: Math.cos(i * 0.37) * 20 };
      const known = (wide: number, high: number) => {
        const [a, b] = half(wide, high), mark = edge(p, wide / high);
        const seen = p.z < -0.1 && Math.abs(p.x / p.z) <= a && Math.abs(p.y / p.z) <= b;
        expect(seen && mark).toBeFalsy();
        if (mark) { marked++; expect(Math.max(...mark.map(Math.abs))).toBe(1); }
        return seen || !!mark;
      };
      expect(known(long, short)).toBe(known(short, long));
    }
    expect(marked).toBeGreaterThan(100);
  }
});
