import { describe, expect, it } from "vitest";
import { initialState } from "@/engine";
import { around, potCoins, seating, tableNow } from "./scena";

describe("posti al tavolo 3D", () => {
  for (const ring of [false, true])
    for (let n = 0; n <= 10; n++)
      it(`${n} giocatori${ring ? ", visti da uno di loro" : ""}: tutti con il loro spazio`, () => {
        const { angles, radius } = seating(n, ring), at = angles.map((a) => around(a, radius, 0));
        expect(angles).toHaveLength(n);
        expect(angles.every(Number.isFinite)).toBe(true);
        // Spalle e gomiti di un personaggio stanno in poco più di 70 cm.
        at.forEach((p, i) => at.slice(i + 1).forEach((q) => expect(p.distanceTo(q)).toBeGreaterThan(0.72)));
        // Visto dall'alto il giro va in senso antiorario, come nel tavolo 2D: da un posto al dopo l'angolo cala, tranne dove il giro ricomincia.
        expect(angles.filter((a, i) => i > 0 && a > angles[i - 1]).length).toBeLessThanOrEqual(ring ? 0 : 1);
      });

  it("da davanti il primo sta in fondo e nessuno dà le spalle alla camera", () => {
    for (let n = 1; n <= 10; n++) {
      const { angles } = seating(n, false);
      expect(Math.abs(angles[0])).toBe(Math.min(...angles.map(Math.abs)));
      expect(Math.max(...angles.map(Math.abs))).toBeLessThan(2.3);
    }
  });
});

it("monete: nessuna a piatto vuoto, poi sempre di più fino al massimo", () => {
  expect(potCoins(0, 30)).toBe(0);
  const some = [30, 60, 300, 3000, 300000].map((c) => potCoins(c, 30));
  expect(some).toEqual([...some].sort((a, b) => a - b));
  expect(some.at(-1)).toBe(34);
});

it("a partita finita nessuno è mazziere", () => {
  expect(tableNow({ ...initialState(), status: "ended", dealerId: "a" }, null).dealerId).toBeNull();
});
