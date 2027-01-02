import { beforeEach, describe, expect, it } from "vitest";
import { CAMUCIA } from "@/sparatutto/mappe/camucia";
import { still, type Intent } from "@/sparatutto/mondo";
import { dice } from "@/sparatutto/scena3d/batch";
import type { Walker } from "./gente";
import { openWorld, Paese, type News } from "./paese";

const { hypot, atan2, sin, cos } = Math;
const open = (seed = 5) => { const r = dice(seed), p = new Paese(openWorld("Tu", r), "io", r, () => 100); run(p, 0.2); p.world.me.safe = 0; p.purse.money = 200; return p; };
const run = (p: Paese, seconds: number, want: (p: Paese) => Partial<Intent> = () => ({})) => { const seen: News[] = []; for (let t = 0; t < seconds * 30; t++) { p.play(1 / 30, { ...still(p.world.me.yaw), ...want(p) }); seen.push(...p.take()); } return seen; };
/** Uno solo, davanti a chi gioca e allo scoperto. */
function alone(p: Paese, o: Partial<Walker>, far = 6) {
  const { me } = p.world, yaw = Array.from({ length: 32 }, (_, i) => (i / 16) * Math.PI).find((a) => [1, far / 2, far, far + 2].every((d) => !CAMUCIA.blocked(me.x + sin(a) * d, me.z + cos(a) * d, 0.5)) && CAMUCIA.clear([me.x, CAMUCIA.floor(me.x, me.z) + 1.2, me.z], [me.x + sin(a) * far, CAMUCIA.floor(me.x + sin(a) * far, me.z + cos(a) * far) + 1.2, me.z + cos(a) * far]))!;
  const w = p.people.list[0];
  p.people.list = [w];
  p.traffic.cars.length = 0;
  Object.assign(w, { type: "uomo", size: 1, gun: null, hp: 50, mood: "sta", post: null, left: 99, x: me.x + sin(yaw) * far, z: me.z + cos(yaw) * far, vx: 0, vz: 0, ...o });
  me.yaw = yaw;
  return w;
}
/** Tiene il mirino addosso. */
const at = (w: Walker, fire = true) => (p: Paese) => ({ yaw: atan2(w.x - p.world.me.x, w.z - p.world.me.z), fire });

beforeEach(() => { const m = new Map<string, string>(); Object.assign(globalThis, { window: { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) } } }); });

describe("sparare alla gente", () => {
  it("chi non è armato scappa, poi va giù, costa una multa e si rialza", () => {
    const p = open(), w = alone(p, {});
    run(p, 0.1, at(w));
    expect(w.hp).toBeLessThan(50);
    expect(w.mood).toBe("scappa");
    const news = run(p, 2, at(w));
    expect(w.mood).toBe("steso");
    expect(news.find((n) => n.what === "multa")?.text).toMatch(/25/);
    expect(p.purse.money).toBe(175);
    expect(p.world.me.hp).toBe(100);
    run(p, 10);
    expect(w.mood).not.toBe("steso");
    expect(w.hp).toBe(50);
  });
  it("chi è armato risponde, e può avere la meglio", () => {
    const p = open(), w = alone(p, { gun: "pistola", hp: 1e4 });
    run(p, 0.1, at(w));
    expect(w.mood).toBe("mira");
    const news = run(p, 30, () => ({ fire: false }));
    expect(news.some((n) => n.what === "sparo")).toBe(true);
    expect(p.world.me.deaths).toBeGreaterThan(0);
    // Finita la lite torna alle sue cose, e chi si rialza non se lo ritrova addosso.
    run(p, 4);
    expect(w.mood).not.toBe("mira");
  });
  it("chi vince un duello ci guadagna", () => {
    const p = open(), w = alone(p, { gun: "doppietta", hp: 85 });
    const news = run(p, 4, at(w));
    expect(news.some((n) => n.text?.startsWith("Duello vinto"))).toBe(true);
    expect(p.purse.money).toBeGreaterThan(200);
  });
  it("i bambini non si possono colpire, nemmeno con la bombarda: scappano", () => {
    const p = open(), w = alone(p, { type: "bimbo", size: 0.7 });
    run(p, 1.5, at(w));
    expect(w.hp).toBe(50);
    expect(w.mood).toBe("scappa");
    p.defence.blast([w.x, CAMUCIA.floor(w.x, w.z) + 0.3, w.z]);
    expect(w.hp).toBe(50);
    expect(w.mood).toBe("scappa");
    for (let seed = 1; seed < 9; seed++) for (const o of open(seed).people.list) if (o.type === "bimbo") expect(o.gun).toBeNull();
  });
  it("uno scoppio stende chi c'è vicino", () => {
    const p = open(), w = alone(p, {});
    p.notice({ type: "scoppio", by: 0, at: [w.x + 0.6, CAMUCIA.floor(w.x, w.z) + 0.3, w.z] });
    expect(w.mood).toBe("steso");
  });
  it("in giro c'è chi è armato, ma non tutti, e non rispondono mai in più di tre", () => {
    let guns = 0, all = 0;
    for (let seed = 1; seed < 9; seed++) for (const w of open(seed).people.list) { all++; if (w.gun) guns++; }
    expect(guns / all).toBeGreaterThan(0.2);
    expect(guns / all).toBeLessThan(0.55);
    const p = open(), { me } = p.world;
    p.people.list.forEach((w, i) => Object.assign(w, { type: "uomo", gun: "pistola", hp: 1e4, mood: "sta", post: null, left: 99, x: me.x + 5 * sin(i), z: me.z + 5 * cos(i) }));
    for (const w of [...p.people.list]) p.defence.strike(w.id, 1, false, [w.x, 1, w.z], [0, 1]);
    expect(p.people.list.filter((w) => w.mood === "mira")).toHaveLength(3);
  });
  it("chi si allontana se ne libera", () => {
    const p = open(), w = alone(p, { gun: "pistola", hp: 1e4 });
    run(p, 0.1, at(w));
    w.x += 60;
    run(p, 0.1);
    expect(w.mood).not.toBe("mira");
    expect(hypot(w.vx, w.vz)).toBeLessThan(5);
  });
});
