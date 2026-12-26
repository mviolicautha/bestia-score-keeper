import { describe, expect, it } from "vitest";
import { BARS, poseAt, turnAt } from "./danza";

describe("numero alla pertica", () => {
  it("la fine si riattacca all'inizio: stessa posa e un numero intero di giri", () => {
    poseAt(0).forEach((x, i) => expect(poseAt(BARS)[i]).toBeCloseTo(x));
    const turns = (turnAt(0) - turnAt(BARS)) / (Math.PI * 2);
    expect(turns).toBeGreaterThan(1);
    expect(turns).toBeCloseTo(Math.round(turns));
  });

  it("gira sempre nello stesso verso e senza scatti", () => {
    for (let bar = 0; bar < BARS; bar += 0.01) {
      const step = turnAt(bar) - turnAt(Math.min(BARS, bar + 0.01));
      expect(step).toBeGreaterThanOrEqual(-1e-9);
      expect(step).toBeLessThan(0.13);
      poseAt(bar + 0.01 > BARS ? BARS : bar + 0.01).forEach((x, i) => expect(Math.abs(x - poseAt(bar)[i])).toBeLessThan(4.5));
    }
  });
});
