import { beforeEach, describe, expect, it } from "vitest";
import { CAMUCIA } from "@/sparatutto/mappe/camucia";
import { still } from "@/sparatutto/mondo";
import { dice } from "@/sparatutto/scena3d/batch";
import { DESKS, loadPurse } from "./lavori";
import { PRIZES, scratch, wareOf } from "./negozi";
import { openWorld, Paese } from "./paese";

const run = (p: Paese, seconds: number) => { for (let t = 0; t < seconds * 30; t++) p.play(1 / 30, still(p.world.me.yaw)); return p.take(); };
/** Davanti al primo locale che vende quella cosa. */
const at = (what: string, money: number) => {
  const r = dice(5), p = new Paese(openWorld("Tu", r), "io", r, () => 100), d = DESKS.find((k) => wareOf(k)?.what === what)!;
  Object.assign(p.world.me, { x: d.x, z: d.z, vx: 0, vz: 0, safe: 999 });
  p.purse.money = money;
  run(p, 0.3);
  return p;
};
beforeEach(() => { const m = new Map<string, string>(); Object.assign(globalThis, { window: { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) } } }); });

describe("i negozi", () => {
  it("ognuno vende il suo, e nessuno vende armi", () => {
    const sold = DESKS.map((d) => wareOf(d));
    for (const w of ["caffe", "gelato", "panino", "pizza", "giubbotto", "gratta"]) expect(sold.some((s) => s?.what === w)).toBe(true);
    for (const s of sold) expect(["mitra", "doppietta", "bombarda", "colpi"]).not.toContain(s?.what);
    expect(wareOf({ shop: "Pasticceria Tiramisù", sells: "pizza" })?.name).toContain("pasta");
  });
  it("si mangia pagando, e si paga solo se serve", () => {
    const p = at("pizza", 20), { me } = p.world, { price } = p.ware!;
    p.buy();
    expect(p.purse.money).toBe(20);
    me.hp = 30;
    p.buy();
    expect(me.hp).toBe(100);
    expect(p.purse.money).toBe(20 - price);
    expect(loadPurse().money).toBe(20 - price);
  });
  it("senza soldi non si compra", () => {
    const p = at("giubbotto", 24);
    p.buy();
    expect(p.world.me.armour).toBe(0);
    expect(p.purse.money).toBe(24);
    p.purse.money = 25;
    p.buy();
    expect(p.world.me.armour).toBe(100);
    expect(p.purse.money).toBe(0);
  });
  it("si compra anche con una consegna in corso, e lontano dai locali no", () => {
    const p = at("caffe", 10);
    p.use();
    expect(p.job).not.toBeNull();
    run(p, 0.3);
    p.buy();
    expect(p.world.me.fast).toBeGreaterThan(0);
    const left = p.purse.money, [x, z] = CAMUCIA.spawns.find(([a, b]) => DESKS.every((d) => Math.hypot(d.x - a, d.z - b) > 20))!;
    Object.assign(p.world.me, { x, z });
    run(p, 0.3);
    expect(p.ware).toBeNull();
    p.buy();
    expect(p.purse.money).toBe(left);
  });
  it("il titolo resta anche se si spende tutto", () => {
    window.localStorage.setItem("camucia:conti", JSON.stringify({ money: 320, cards: [], jobs: 4, best: 2 }));
    const p = at("pizza", 9);
    expect(p.rank).toBe("Fattorino");
    p.world.me.hp = 10;
    p.buy();
    expect(p.purse.money).toBe(0);
    expect(p.rank).toBe("Fattorino");
    expect(loadPurse().earned).toBe(320);
  });
  it("il gratta e vinci ogni tanto paga, ma alla lunga ci si rimette", () => {
    const r = dice(9), n = 20000, all = Array.from({ length: n }, () => scratch(r)), mean = all.reduce((a, b) => a + b, 0) / n;
    expect(mean).toBeGreaterThan(3);
    expect(mean).toBeLessThan(5);
    for (const [prize] of PRIZES) expect(all).toContain(prize);
  });
});
