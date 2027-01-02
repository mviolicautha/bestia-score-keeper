import { describe, expect, it } from "vitest";
import { townWorld } from "./giro";
import { SQUARE } from "./mappe/camucia-vero";
import { still, type Intent } from "./mondo";
import { walkers } from "./partita";
import { dice } from "./scena3d/batch";

const { hypot } = Math, me = { name: "Tu" };
const open = (crowd: "nessuno" | "qualcuno" | "tanti") => townWorld(walkers(me, crowd), "sveglio", dice(5));
const run = (w: ReturnType<typeof open>, seconds: number, want: () => Intent = () => still(w.me.yaw)) => { const seen: string[] = []; for (let t = 0; t < seconds * 60; t++) { w.step(1 / 60, want()); seen.push(...w.take().map((e) => e.type)); } return seen; };

describe("giro libero", () => {
  it("comincia subito, in piazza Sergardi, e non finisce mai", () => {
    const w = open("nessuno");
    expect(hypot(w.me.x - SQUARE.x, w.me.z - SQUARE.z)).toBeLessThan(40);
    run(w, 30);
    expect(w.phase).toBe("gioco");
    w.me.kills = 500;
    run(w, 1);
    expect(w.phase).toBe("gioco");
  });
  it("chi va dritto si mette a correre, chi spara no", () => {
    const w = open("nessuno"), pace = (fire: boolean) => { let top = 0; run(w, 2.5, () => { top = Math.max(top, hypot(w.me.vx, w.me.vz)); return { ...still(w.me.yaw), ahead: 1, fire }; }); return top; };
    expect(pace(false)).toBeGreaterThan(6.5);
    run(w, 1);
    expect(pace(true)).toBeLessThan(5);
  });
  it("tiene gli altri nei paraggi di chi gioca", () => {
    const w = open("tanti"), d = () => w.fighters.slice(1).filter((f) => f.out <= 0).map((f) => hypot(f.x - w.me.x, f.z - w.me.z));
    expect(Math.max(...d())).toBeLessThan(125);
    Object.assign(w.me, { x: -933, z: 45, safe: 999 });
    run(w, 14);
    expect(Math.max(...d())).toBeLessThan(160);
  });
  it("fa raccogliere di tutto", () => {
    const w = open("nessuno"), { me: f } = w;
    expect(w.grab(f, "pizza")).toBe(false);
    f.hp = 20;
    expect(w.grab(f, "gelato")).toBe(true);
    expect(f.hp).toBe(45);
    expect(w.grab(f, "pizza")).toBe(true);
    expect(f.hp).toBe(100);
    expect(w.grab(f, "caffe")).toBe(true);
    expect(f.fast).toBeGreaterThan(20);
    expect(w.grab(f, "caffe")).toBe(false);
    expect(w.grab(f, "colpi")).toBe(false);
    w.grab(f, "mitra");
    f.bag.mitra!.rest = 0;
    expect(w.grab(f, "colpi")).toBe(true);
    expect(f.bag.mitra!.rest).toBe(64);
    expect(w.grab(f, "giubbotto")).toBe(true);
    expect(w.grab(f, "giubbotto")).toBe(false);
  });
  it("con il giubbotto si regge di più, e chi cade riparte vicino con le sue armi", () => {
    const w = open("qualcuno"), [f, foe] = w.fighters;
    run(w, 0.1);
    f.safe = 0; f.armour = 100; w.grab(f, "mitra");
    w.claim(1, { to: 0, amount: 50, weapon: "mitra", head: false, at: [f.x, 1, f.z] });
    expect(f.hp).toBeCloseTo(80); expect(f.armour).toBeCloseTo(70);
    const { x, z } = f;
    w.claim(foe.id, { to: 0, amount: 999, weapon: "mitra", head: false, at: [x, 1, z] });
    expect(f.out).toBeGreaterThan(0);
    run(w, 3.1);
    expect(f.out).toBeLessThanOrEqual(0);
    expect(hypot(f.x - x, f.z - z)).toBeLessThan(110);
    expect(f.bag.mitra).toBeDefined();
  });
  it("sta al passo anche con tanta gente", () => {
    const w = open("tanti"), t = performance.now();
    run(w, 10);
    expect((performance.now() - t) / 600, "millisecondi a passo").toBeLessThan(6);
  });
});
