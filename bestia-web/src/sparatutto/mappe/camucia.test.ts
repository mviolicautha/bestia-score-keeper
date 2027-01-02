import { describe, expect, it } from "vitest";
import type { Flat } from "../arena";
import { CAMUCIA as A, HOMES, PLACES, SHOPS, SQUARE, ground, placeAt } from "./camucia";
import { CHINON, ground as yard } from "./chinon";

const { abs, hypot, PI, sin, cos } = Math;
const area = (at: readonly Flat[]) => at.reduce((s, [x, z], i) => { const [a, b] = at[(i + 1) % at.length]; return s + x * b - a * z; }, 0);

describe("Camucia intera", () => {
  it("ha le case girate tutte allo stesso modo", () => {
    expect(HOMES.length).toBeGreaterThan(700);
    for (const h of A.houses) expect(area(h.at), JSON.stringify(h.at[0])).toBeLessThan(0);
    for (const h of HOMES) expect(h.sides.length, JSON.stringify(h.at[0])).toBe(h.at.length);
  });
  it("ferma i colpi e le persone contro le case", () => {
    const odd: string[] = [];
    for (const h of HOMES) {
      h.at.forEach(([x, z], i) => {
        const [a, b] = h.at[(i + 1) % h.at.length], long = hypot(a - x, b - z);
        if (long < 2.5 || h.sides[i] === "x") return;
        // Verso fuori, con l'area negativa.
        const mx = (x + a) / 2, mz = (z + b) / 2, nx = -(b - z) / long, nz = (a - x) / long, y = ground(mx, mz) + 1.2;
        const free = A.cast([mx + nx * 0.5, y, mz + nz * 0.5], [-nx, 0, -nz], 3);
        if (abs(free - 0.5) > 0.05) odd.push([mx, mz, free, h.high, h.kind, h.base - y, nx, nz, i].join(" "));
        const p = { x: mx - nx * 0.1, z: mz - nz * 0.1 };
        expect(A.push(p, 0.34)).toBe(true);
      });
    }
    expect(odd).toEqual([]);
  });
  it("mette chi entra e la roba dove si può stare", () => {
    const bad = [...A.spawns.map(([x, z]) => ["entra", x, z] as const), ...A.pads].filter(([, x, z]) => A.blocked(x, z, 0.34));
    expect(bad).toEqual([]);
  });
  it("si fonde con la piazza già fatta", () => {
    for (const [x, z] of CHINON.spawns) { expect(ground(x, z)).toBeCloseTo(yard(x, z), 5); expect(A.blocked(x, z, 0.3)).toBe(false); }
    for (let i = 0; i < 400; i++) { const a = (i / 400) * 2 * PI, d = Math.abs(ground(100 * cos(a), 100 * sin(a)) - ground(101 * cos(a), 101 * sin(a))); expect(d).toBeLessThan(0.3); }
  });
  it("sa dove ci si trova", () => {
    expect(placeAt(SQUARE.x, SQUARE.z)).toBe("Piazza Sergardi");
    expect(placeAt(0, 0)).toBe("Piazza Château-Chinon");
    expect(SHOPS.some((s) => /Violi/.test(s.name) && hypot(s.x - SQUARE.x, s.z - SQUARE.z) < 35)).toBe(true);
    for (const p of PLACES) expect(placeAt(p.x, p.z)).toBe(p.name);
  });
  it("si attraversa a piedi, dalla stazione a piazza Château-Chinon", () => {
    const routes = A.paths(), stops = [[-933, 45], [SQUARE.x, SQUARE.z], [0, 20]] as const, p = { x: stops[0][0] as number, z: stops[0][1] as number };
    for (const [x, z] of stops.slice(1)) {
      let t = 0;
      for (; t < 4000 && hypot(p.x - x, p.z - z) > 3; t++) {
        if (t % 24 === 0) routes.aim([{ x, z }], p);
        const go = routes.next(p);
        if (go) { p.x += go[0] * 0.4; p.z += go[1] * 0.4; }
        A.push(p, 0.34);
      }
      expect(hypot(p.x - x, p.z - z), `fermo in ${p.x.toFixed(0)},${p.z.toFixed(0)} andando a ${x},${z}`).toBeLessThan(3.1);
    }
  });
  it("regge lo sguardo: un raggio costa poco", () => {
    const t = performance.now();
    for (let i = 0; i < 20000; i++) { const a = i * 0.37; A.cast([SQUARE.x + (i % 20), ground(SQUARE.x, SQUARE.z) + 1.5, SQUARE.z], [sin(a), 0, cos(a)], 60); }
    expect((performance.now() - t) / 20000).toBeLessThan(0.2);
  });
});
