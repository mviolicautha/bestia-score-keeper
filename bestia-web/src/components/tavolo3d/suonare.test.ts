import { describe, expect, it } from "vitest";
import { PLAYING, type Playing } from "./suonare";

const flat = (p: Playing) => [p.lean, p.side, p.nod, p.tilt, p.look, ...[p.l, p.r].flatMap((g) => [...g.at, ...g.to].map((x) => x * 100))];

describe.each(PLAYING)("$id", (pose) => {
  it("la battuta si ripete senza scatti", () => {
    const steps = 400, at = Array.from({ length: steps }, (_, i) => flat(pose.at((i / steps) * 4)));
    // Il passo dalla fine all'inizio non è più grande dei passi normali dentro la battuta.
    at[0].forEach((_, k) => {
      const step = (i: number) => Math.abs(at[(i + 1) % steps][k] - at[i][k]);
      const inside = Math.max(...Array.from({ length: steps - 1 }, (_, i) => step(i)));
      expect(step(steps - 1)).toBeLessThanOrEqual(inside + 1e-6);
      expect(inside).toBeLessThan(2);
    });
  });

  it("le mani restano a portata di braccio", () => {
    for (let b = 0; b < 4; b += 0.1)
      for (const { at } of [pose.at(b).l, pose.at(b).r]) expect(Math.hypot(at[0] - 0.17, at[1] - 1 - pose.rise, at[2])).toBeLessThan(0.75);
  });
});
