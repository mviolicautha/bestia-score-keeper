import { beforeEach, describe, expect, it } from "vitest";
import { CAMUCIA, PARKED } from "@/sparatutto/mappe/camucia";
import { SQUARE } from "@/sparatutto/mappe/camucia-vero";
import { still, type Intent } from "@/sparatutto/mondo";
import { dice } from "@/sparatutto/scena3d/batch";
import { carAt, sizeOf } from "./auto";
import { CARDS, cardOf } from "./carte";
import { DESKS, offer } from "./lavori";
import { openWorld, Paese, type News } from "./paese";
import { EDGES, footLane } from "./strade";

const { hypot, max, abs } = Math;
const open = (seed = 5, now = () => 100) => { const r = dice(seed); return new Paese(openWorld("Tu", r), "io", r, now); };
const run = (p: Paese, seconds: number, want: (p: Paese) => Partial<Intent> = () => ({})) => { const seen: News[] = []; for (let t = 0; t < seconds * 30; t++) { p.play(1 / 30, { ...still(p.world.me.yaw), ...want(p) }); seen.push(...p.take()); } return seen; };
const put = (p: Paese, x: number, z: number) => Object.assign(p.world.me, { x, z, vx: 0, vz: 0, safe: 0 });
/** Di fianco a una macchina in sosta che ha posto per scendere. */
const beside = (p: Paese) => { for (const [i, c] of PARKED.entries()) for (const k of [1, -1]) { const d = sizeOf(c.look).wide / 2 + 0.6, x = c.x + Math.cos(c.turn) * d * k, z = c.z - Math.sin(c.turn) * d * k; if (!CAMUCIA.blocked(x, z, 0.36)) { put(p, x, z); return i; } } throw new Error("nessuna"); };

beforeEach(() => { const m = new Map<string, string>(); Object.assign(globalThis, { window: { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) } } }); });

describe("il paese", () => {
  it("si comincia in piazza Sergardi, e non finisce mai", () => {
    const p = open(), { me } = p.world;
    expect(hypot(me.x - SQUARE.x, me.z - SQUARE.z)).toBeLessThan(40);
    me.kills = 500;
    run(p, 3);
    expect(p.world.phase).toBe("gioco");
    expect(p.traffic.cars.length).toBeGreaterThan(6);
    expect(p.people.list.length).toBeGreaterThan(15);
  });
  it("chi va dritto si mette a correre, chi spara no", () => {
    const pace = (fire: boolean) => { const p = open(); let top = 0; run(p, 2.5, () => { top = max(top, hypot(p.world.me.vx, p.world.me.vz)); return { ahead: 1, fire }; }); return top; };
    expect(pace(false)).toBeGreaterThan(6.5);
    expect(pace(true)).toBeLessThan(5);
  });
  it("si prende una macchina in sosta, si guida, si scende, e il parcheggio resta vuoto", () => {
    const p = open(), { me } = p.world;
    run(p, 0.2);
    const i = beside(p);
    run(p, 0.2);
    expect(p.chance?.kind).toBe("sali");
    p.use();
    expect(p.mine?.id).toBe(`p${i}`);
    expect(me.inside).toBe(true);
    expect(p.isAway(i)).toBe(true);
    expect(CAMUCIA.blocked(PARKED[i].x, PARKED[i].z, 0.3)).toBe(false);
    const from = { x: me.x, z: me.z };
    run(p, 2, () => ({ ahead: 1 })); run(p, 2, () => ({ ahead: -1 }));
    expect(hypot(me.x - from.x, me.z - from.z) + p.speed).toBeGreaterThan(0.5);
    run(p, 2, () => ({ hand: true }));
    expect(p.chance?.kind).toBe("scendi");
    p.use();
    expect(p.mine).toBeNull();
    expect(me.inside).toBe(false);
    expect(p.free.size).toBe(1);
    expect(CAMUCIA.blocked(me.x, me.z, 0.3)).toBe(false);
  });
  it("ci si fa dare una macchina che passa, e chi guidava scende", () => {
    const p = open(7);
    run(p, 0.2);
    const r = p.traffic.cars[0];
    Object.assign(r, { vx: 0, vz: 0 });
    put(p, r.x + Math.cos(r.yaw) * 1.5, r.z - Math.sin(r.yaw) * 1.5);
    p.use();
    if (!p.mine) { run(p, 0.15); p.use(); }
    expect(p.mine?.id).toBe(r.id);
    expect(p.traffic.cars.some((c) => c.id === r.id)).toBe(false);
    expect(p.people.list.some((w) => hypot(w.x - r.x, w.z - r.z) < 4)).toBe(true);
  });
  it("una consegna in tempo paga, in ritardo no", () => {
    const p = open(), desk = DESKS[0];
    run(p, 0.2);
    put(p, desk.x, desk.z);
    run(p, 0.2);
    expect(p.chance?.kind).toBe("lavoro");
    p.use();
    const { pay, to } = p.job!;
    put(p, ...to);
    const news = run(p, 0.2);
    expect(news.find((n) => n.what === "soldi")?.text).toMatch(/Consegnato/);
    expect(p.purse.money).toBeGreaterThanOrEqual(pay);
    expect(p.purse.jobs).toBe(1);
    put(p, desk.x, desk.z);
    run(p, 0.2);
    p.use();
    p.job!.left = 0.05;
    expect(run(p, 0.2).some((n) => n.what === "tardi")).toBe(true);
    expect(p.job).toBeNull();
    expect(p.purse.row).toBe(0);
  });
  it("ogni lavoro ha una strada, e correndo ci si arriva", () => {
    const r = dice(3);
    for (const d of DESKS) for (let i = 0; i < 4; i++) {
      const j = offer(d, r);
      expect(Number.isFinite(j.time) && Number.isFinite(j.pay), `${d.shop} → ${j.where}`).toBe(true);
      expect(j.way.length).toBeGreaterThan(1);
      let long = 0;
      j.way.forEach(([x, z], k) => { if (k) long += hypot(x - j.way[k - 1][0], z - j.way[k - 1][1]); });
      expect(long / j.time, "metri al secondo").toBeLessThan(6.9);
    }
  });
  it("le carte sono quaranta, tutte diverse, raggiungibili, e restano trovate", () => {
    expect(CARDS).toHaveLength(40);
    expect(new Set(CARDS.map((_, i) => cardOf(i).name)).size).toBe(40);
    for (const [x, z] of CARDS) {
      expect(CAMUCIA.blocked(x, z, 0.4), `${x} ${z}`).toBe(false);
      expect(EDGES.some((e) => [true, false].some((a) => footLane(e, a)?.at.some((q) => abs(q[0] - x) < 20 && abs(q[1] - z) < 20 && CAMUCIA.walkable({ x: q[0], z: q[1] }, { x, z }, 0.34)))), `${x} ${z}`).toBe(true);
    }
    const p = open();
    put(p, ...CARDS[3]);
    expect(run(p, 0.2).find((n) => n.what === "carta")?.text).toMatch(/1 su 40/);
    expect(open().purse.cards).toEqual([3]);
  });
  it("tra chi gioca non ci si fa male, e gli spari fanno scappare la gente", () => {
    const p = open(), { world } = p, [me, other] = world.fighters;
    run(p, 0.2);
    Object.assign(other, { name: "Ale", out: 0, x: me.x + Math.sin(me.yaw) * 4, z: me.z + Math.cos(me.yaw) * 4, hp: 100, safe: 0 });
    Object.assign(p.people.list[0], { x: me.x + 5, z: me.z + 2, mood: "sta" });
    run(p, 1, () => ({ fire: true }));
    expect(other.hp).toBe(100);
    expect(p.people.list.some((w) => w.mood === "scappa")).toBe(true);
  });
  it("chi mette sotto qualcuno paga la multa", () => {
    const p = open(), { me } = p.world;
    run(p, 0.2);
    p.purse.money = 50;
    // La gente si rivede poco a poco, dove si arriva.
    beside(p); run(p, 5); p.use();
    const c = p.mine!, w = p.people.list[0], fines: News[] = [];
    Object.assign(w, { x: c.x + Math.sin(c.yaw) * 2.2, z: c.z + Math.cos(c.yaw) * 2.2, mood: "sta" });
    Object.assign(c, { vx: Math.sin(c.yaw) * 12, vz: Math.cos(c.yaw) * 12 });
    fines.push(...run(p, 0.5, () => ({ ahead: 1 })));
    // Ci si può anche tuffare via: allora niente multa.
    expect(w.mood === "tuffo" || fines.some((n) => n.what === "multa" && p.purse.money < 50)).toBe(true);
    expect(me.inside).toBe(true);
  });
  it("se in due prendono la stessa macchina resta a uno solo", () => {
    const p = open();
    run(p, 0.2);
    const i = beside(p);
    run(p, 0.2); p.use();
    const m = p.moved.get(`p${i}`)!;
    p.hear({ ...m, by: "lui", at: m.at + 5 });
    expect(p.mine).toBeNull();
    expect(p.world.me.inside).toBe(false);
    p.orphan("lui", carAt("x", m.look, 10, 20, 1));
    expect(p.free.get(`p${i}`)).toMatchObject({ x: 10, z: 20 });
    p.hear({ ...m, home: true, by: "", at: m.at + 9 });
    expect(p.isAway(i)).toBe(false);
  });
  it("fa raccogliere di tutto", () => {
    const { world: w } = open(), { me: f } = w;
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
  it("chi cade si rialza lì vicino, con le sue armi", () => {
    const p = open(), { me, arena } = p.world;
    run(p, 0.2);
    p.world.grab(me, "mitra");
    me.safe = 0;
    const { x, z } = me;
    p.world.hurt(me, 999);
    expect(me.out).toBeGreaterThan(0);
    run(p, 4);
    expect(me.out).toBeLessThanOrEqual(0);
    expect(hypot(me.x - x, me.z - z)).toBeLessThan(110);
    expect(me.bag.mitra).toBeDefined();
    expect(arena.blocked(me.x, me.z, 0.3)).toBe(false);
  });
  it("sta al passo", () => {
    const p = open(), t = performance.now();
    run(p, 8, () => ({ ahead: 1 }));
    expect((performance.now() - t) / 480, "millisecondi a passo").toBeLessThan(5);
  });
});
