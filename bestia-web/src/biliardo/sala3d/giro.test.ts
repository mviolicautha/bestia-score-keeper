import { describe, expect, it } from "vitest";
import { HALF_L, HALF_W, type Point } from "../table";
import { LOOP, pointOf, shootingSpot, spotOf, waitingSpots, wayTo } from "./giro";
import { OUT_X, OUT_Z } from "./misure";

describe("giro attorno al tavolo", () => {
  it("spot e punto si corrispondono, e non si sta mai sul tavolo", () => {
    for (let i = 0; i < 97; i++) for (const off of [0.13, 0.4, 0.8]) {
      const s = { u: (i / 97) * LOOP, off }, p = pointOf(s), back = spotOf(p);
      expect(Math.abs(p[0]) > OUT_X || Math.abs(p[1]) > OUT_Z).toBe(true);
      expect(Math.abs(wayTo(back.u, s.u))).toBeLessThan(0.01);
      expect(back.off).toBeCloseTo(off, 5);
    }
  });

  it("si va dalla parte più corta", () => {
    expect(wayTo(0.1, LOOP - 0.1)).toBeCloseTo(-0.2);
    expect(wayTo(LOOP - 0.1, 0.1)).toBeCloseTo(0.2);
  });

  it("chi tira sta dietro la bianca, mai davanti", () => {
    for (let i = 0; i < 200; i++) {
      const a = i * 0.7, cue: Point = [HALF_L * 0.95 * Math.sin(i * 1.3), HALF_W * 0.95 * Math.sin(i * 2.1)], dir: Point = [Math.cos(a), Math.sin(a)];
      const [x, y] = pointOf(shootingSpot(cue, dir));
      expect((x - cue[0]) * dir[0] + (y - cue[1]) * dir[1]).toBeLessThan(0.12);
    }
    const [x] = pointOf(shootingSpot([-0.6, 0], [1, 0]));
    expect(x).toBeLessThan(-OUT_X);
  });

  it("chi aspetta non sta addosso a chi tira né agli altri", () => {
    const spots = waitingSpots(3, 1, 5);
    for (const [i, s] of spots.entries()) {
      expect(Math.abs(wayTo(s.u, 1))).toBeGreaterThan(0.8);
      for (const o of spots.slice(i + 1)) expect(Math.abs(wayTo(s.u, o.u))).toBeGreaterThan(0.5);
    }
  });
});
