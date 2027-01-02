import { describe, expect, it } from "vitest";
import { place, type Vec } from "./arena";
import { WEAPONS } from "./armi";
import type { Skill } from "./computer";
import { MAP_IDS, MAPS, type MapId } from "./mappe";
import { FOOT, LOGGIA, RAMP, REPUBBLICA, STAIR } from "./mappe/repubblica";
import { HP, RESPAWN, SAFE, still, World, type Intent, type Mode, type WorldEvent } from "./mondo";

const { blocked, cast, clear, floor, ground, inside, push } = REPUBBLICA;
/** Numeri a caso sempre uguali. */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const NAMES = ["Anna", "Bruno", "Carla", "Dino", "Elio", "Fabio", "Gina", "Ugo"];
const make = (n: number, mode: Mode = "tutti", o: { goal?: number; seconds?: number; skill?: Skill; seed?: number; map?: MapId } = {}) =>
  new World({ mode, map: o.map, fighters: NAMES.slice(0, n).map((name, i) => ({ name, team: (i % 2) as 0 | 1 })), goal: o.goal ?? 15, seconds: o.seconds ?? 300, skill: o.skill ?? "sveglio" }, dice(o.seed ?? 7));
const DT = 1 / 60;
function run(w: World, seconds: number, mine: Partial<Intent> | ((w: World) => Partial<Intent>) = {}) {
  const seen: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    w.step(DT, { ...still(w.me.yaw), ...(typeof mine === "function" ? mine(w) : mine) });
    seen.push(...w.take());
  }
  return seen;
}
/** Uno contro uno, fermi uno davanti all'altro: l'altro non pensa. */
function duel(far = 8, mode: Mode = "tutti") {
  const w = make(2, mode), [me, foe] = w.fighters;
  foe.brain!.think = () => still(Math.PI);
  run(w, 3.05);
  Object.assign(me, { x: 4, z: -9.5, yaw: 0, safe: 0 });
  Object.assign(foe, { x: 4, z: -9.5 + far, yaw: Math.PI, safe: 0 });
  return { w, me, foe };
}
/** Mira al petto dell'altro partendo dalla camera. */
function at(w: World, y = 1.15): Partial<Intent> {
  const foe = w.fighters[1];
  let yaw = w.me.yaw, pitch = w.me.pitch;
  for (let i = 0; i < 6; i++) {
    const { pivot } = w.eye(w.me, { yaw, pitch }), dx = foe.x - pivot[0], dz = foe.z - pivot[2];
    yaw = Math.atan2(dx, dz);
    pitch = Math.atan2(floor(foe.x, foe.z) + y - pivot[1], Math.hypot(dx, dz));
  }
  return { yaw, pitch };
}

describe("piazza", () => {
  it.each(MAP_IDS)("%s: si entra in campo dove c'è posto, e da ogni ingresso si arriva a tutti gli altri", (map) => {
    const { bases, blocked, pads, paths: routes, spawns } = MAPS[map].arena, paths = routes();
    for (const [x, z] of [...spawns, ...bases.flat(), ...pads.map(([, x, z]) => [x, z] as const)]) {
      expect(blocked(x, z, 0.4), `${x},${z}`).toBe(false);
      paths.aim([{ x, z }]);
      for (const [a, b] of spawns) expect(paths.steps({ x: a, z: b }), `${a},${b} -> ${x},${z}`).toBeLessThan(Infinity);
    }
  });
  it("le facciate fermano i colpi, le transenne no, il banco solo in basso", () => {
    const from = (x: number, y: number, z: number): Vec => [x, ground(x, z) + y, z];
    expect(cast(from(-10, 1.4, 5), [0, 0, 1], 50)).toBeCloseTo(8.1, 1);
    expect(cast(from(20.6, 3, 22.2), [0.8, 0.05, 0.6], 50)).toBe(50);
    expect(clear(from(-10.5, 0.5, 0), from(-10.5, 0.5, 5))).toBe(false);
    expect(clear(from(-10.5, 1.6, 0), from(-10.5, 1.6, 5))).toBe(true);
  });
  it("il suolo segue la pendenza e i gradini: un colpo verso terra si ferma lì", () => {
    const [x, z] = place(STAIR, 0, -STAIR.run / 2), [px, pz] = place(STAIR, 0, -STAIR.run - 1);
    expect(floor(x, z)).toBeCloseTo(FOOT + STAIR.high / 2);
    expect(floor(px, pz)).toBeCloseTo(FOOT + STAIR.high);
    for (const [a, b] of [[x, z], [px, pz], [4, 0], [-15, 8]]) expect(cast([a, floor(a, b) + 3, b], [0, -1, 0], 50)).toBeCloseTo(3, 2);
  });
  it("sulla scalinata si sale a piedi, di lato ci sono i muretti", () => {
    const w = make(2), me = w.me, [x, z] = place(STAIR, 0, 1.5);
    run(w, 3.05);
    Object.assign(me, { x, z });
    run(w, 2.6, { yaw: STAIR.turn + Math.PI, ahead: 1 });
    expect(floor(me.x, me.z)).toBeCloseTo(FOOT + STAIR.high, 1);
    run(w, 3, { yaw: STAIR.turn + Math.PI / 2, ahead: 1 });
    expect(floor(me.x, me.z)).toBeGreaterThan(FOOT + STAIR.high - 0.5);
  });
  it("la Pescheria sale in rampa dalle transenne alla terrazza della loggetta, con il muro di lato", () => {
    expect(floor(22.8, -14.4) - ground(22.8, -14.4)).toBeLessThan(0.15);
    for (const [x, z, px, pz] of [[22.8, -14, 23.8, -10], [23.8, -10, 24.6, -5], [24.6, -5, 26, 1]]) expect(floor(px, pz)).toBeGreaterThan(floor(x, z) + 0.5);
    expect(floor(27, 3)).toBeCloseTo(RAMP.top);
    // Da dietro le transenne un colpo verso la piazza si ferma sul fianco della loggetta, e uno verso terra sulla rampa.
    const from: Vec = [22.5, ground(22.5, -15.5) + 1.5, -15.5], to: Vec = [20, from[1], -8], long = Math.hypot(to[0] - from[0], to[2] - from[2]);
    expect(cast(from, [(to[0] - from[0]) / long, 0.1, (to[2] - from[2]) / long], 50)).toBeLessThan(long);
    expect(cast([24.6, LOGGIA.ridge, -5], [0, -1, 0], 50)).toBeCloseTo(LOGGIA.ridge - floor(24.6, -5), 2);
    for (const [x, z] of [[23, -13], [25, -4]]) expect(inside(x, z)).toBe(false);
  });
  it("nessuno passa attraverso le cose, né attraverso i muri", () => {
    const p = { x: -9.8, z: 8.6 }, q = { x: -10, z: 13 };
    expect(push(p, 0.35)).toBe(true);
    expect(Math.hypot(p.x + 10, p.z - 8.6)).toBeCloseTo(0.85);
    expect(push(q, 0.35)).toBe(true);
    expect(blocked(q.x, q.z, 0.34)).toBe(false);
  });
});

describe("piazza Château-Chinon", () => {
  const { cast, clear, floor } = MAPS.chinon.arena, from = (x: number, y: number, z: number): Vec => [x, floor(x, z) + y, z];
  it("oltre il cofano di una macchina si spara, oltre l'abitacolo no", () => {
    // La prima della fila sotto la scuola media: muso a settentrione.
    const nose = place({ x: -29, z: -41.3, turn: -0.29 }, 0, -1.5), back = place({ x: -29, z: -41.3, turn: -0.29 }, 0, 0.6);
    const across = ([x, z]: readonly [number, number], y: number) => clear(from(x - 1.4, y, z), from(x + 1.25, y, z));
    expect([across(nose, 1.25), across(nose, 0.6), across(back, 1.25)]).toEqual([true, false, false]);
  });
  it("le ringhiere non fermano i colpi, la facciata della scuola sì", () => {
    expect(cast(from(-60, 1.4, 12), [-0.9, 0.1, 0.43], 50)).toBe(50);
    const far = cast(from(18, 2, -24), [0.28, 0.02, -0.96], 50);
    expect(far).toBeGreaterThan(15);
    expect(far).toBeLessThan(26);
  });
});

describe("sparare", () => {
  it("il colpo va dove guarda il mirino, e in testa fa più male", () => {
    const { w, foe } = duel();
    run(w, DT, { ...at(w), fire: true });
    expect(foe.hp).toBeCloseTo(HP - WEAPONS.pistola.damage);
    const other = duel();
    const seen = run(other.w, DT, { ...at(other.w, 1.64), fire: true });
    expect(other.foe.hp).toBeLessThan(HP - WEAPONS.pistola.damage * 1.5);
    expect(seen).toContainEqual(expect.objectContaining({ type: "colpito", head: true }));
  });
  it("dietro un riparo non si viene colpiti", () => {
    const { w, me, foe } = duel();
    Object.assign(me, { x: -10.5, z: -0.5 });
    Object.assign(foe, { x: -10.5, z: 3.7 });
    w.assist = 0;
    run(w, 1, () => ({ ...at(w, 0.55), fire: true }));
    expect(foe.hp).toBe(HP);
  });
  it("finito il caricatore si ricarica da solo", () => {
    const { w, me } = duel(20);
    run(w, WEAPONS.pistola.clip * WEAPONS.pistola.every + 0.2, { yaw: Math.PI, fire: true });
    expect(me.bag.pistola!.clip).toBe(0);
    expect(me.reloading).toBeGreaterThan(0);
    run(w, WEAPONS.pistola.reload);
    expect(me.bag.pistola!.clip).toBe(WEAPONS.pistola.clip);
  });
  it("la bombarda scoppia e fa male anche a chi la lancia troppo vicino", () => {
    const { w, me, foe } = duel(7);
    me.bag.bombarda = { clip: 1, rest: 0 };
    me.weapon = "bombarda";
    const seen = run(w, 1, () => ({ ...at(w, 0.6), fire: w.me.bag.bombarda!.clip > 0 && w.me.weapon === "bombarda" }));
    expect(seen.some((e) => e.type === "scoppio")).toBe(true);
    expect(foe.hp).toBeLessThan(HP);
    expect(me.hp).toBe(HP);
    const close = duel(20);
    close.me.bag.bombarda = { clip: 1, rest: 0 };
    close.me.weapon = "bombarda";
    run(close.w, 0.6, { yaw: 0, pitch: -1.1, fire: true });
    expect(close.me.hp).toBeLessThan(HP);
  });
  it("a squadre i compagni non si feriscono", () => {
    const { w, me, foe } = duel(6, "squadre");
    foe.team = me.team;
    run(w, 1, () => ({ ...at(w), fire: true }));
    expect(foe.hp).toBe(HP);
  });
});

describe("partita", () => {
  it("prima del via non si muove nessuno", () => {
    const w = make(4), { x, z } = w.me;
    run(w, 2.5, { ahead: 1, fire: true });
    expect([w.me.x, w.me.z, w.phase]).toEqual([x, z, "via"]);
    expect(run(w, 1)).toContainEqual({ type: "via" });
  });
  it("chi è fuori rientra dopo poco, intero e per un attimo intoccabile", () => {
    const { w, me, foe } = duel();
    foe.hp = 10;
    const seen = run(w, 0.1, { ...at(w), fire: true });
    expect(seen).toContainEqual({ type: "fuori", who: 1, by: 0, weapon: "pistola", head: false });
    expect([me.kills, foe.deaths, me.streak]).toEqual([1, 1, 1]);
    run(w, RESPAWN);
    expect([foe.hp, foe.out]).toEqual([HP, 0]);
    expect(foe.safe).toBeGreaterThan(SAFE - 0.3);
  });
  it("arma e panino si raccolgono, e dopo un po' tornano", () => {
    const { w, me } = duel(20);
    const [gun, food] = [w.pads.find((p) => p.what === "mitra")!, w.pads.find((p) => p.what === "panino")!];
    Object.assign(me, { x: food.x, z: food.z });
    run(w, 0.1);
    expect(food.back).toBe(0);
    me.hp = 30;
    me.hurt = 0;
    run(w, 0.1);
    expect(me.hp).toBe(80);
    expect(food.back).toBeGreaterThan(0);
    Object.assign(me, { x: gun.x, z: gun.z });
    run(w, 0.1);
    expect(me.weapon).toBe("mitra");
    run(w, 15);
    expect(gun.back === 0 || me.bag.mitra!.rest > WEAPONS.mitra.start).toBe(true);
  });
  it("la capriola sposta in fretta e poi si aspetta", () => {
    const { w, me } = duel(20), z = me.z;
    run(w, 0.5, { roll: true, ahead: 1 });
    expect(me.z - z).toBeGreaterThan(3);
    expect(me.rest).toBeGreaterThan(1);
  });
  it("vince chi arriva per primo al traguardo; allo scadere, chi è in testa", () => {
    const { w, me, foe } = duel();
    me.kills = 14;
    foe.hp = 1;
    expect(run(w, 0.1, { ...at(w), fire: true })).toContainEqual({ type: "fine" });
    expect(w.leaders()).toEqual([me]);
    const t = make(4, "squadre", { seconds: 1 });
    t.fighters[1].kills = t.fighters[3].kills = 2;
    run(t, 4.2);
    expect(t.phase).toBe("fine");
    expect(t.leaders().map((f) => f.team)).toEqual([1, 1]);
  });
});

describe("computer", () => {
  it.each(MAP_IDS.flatMap((map) => (["tutti", "squadre"] as const).map((mode) => [map, mode] as const)))("%s, %s: le partite finiscono, tutti si danno da fare e nessuno esce dalla piazza", (map, mode) => {
    const w = make(8, mode, { goal: mode === "tutti" ? 10 : 25, seed: 11, map }), { inside } = w.arena;
    const me: Vec[] = [];
    for (let t = 0; t < 303 && w.phase !== "fine"; t += 1 / 30) {
      w.step(1 / 30, still());
      for (const f of w.fighters) {
        expect(Number.isFinite(f.x + f.z + f.yaw + f.pitch + f.hp)).toBe(true);
        expect(inside(f.x, f.z)).toBe(true);
      }
      me.push([w.me.x, 0, w.me.z]);
      w.take();
    }
    expect(w.phase).toBe("fine");
    expect(w.fighters.slice(1).every((f) => f.shots > 5)).toBe(true);
    expect(w.fighters.reduce((n, f) => n + f.kills, 0)).toBeGreaterThan(10);
    // Cinque minuti di partita tutti d'un fiato: con il computer occupato ci vuole un po'.
  }, 20_000);
  it("chi è più bravo vince contro chi è scarso", () => {
    const hit = (skill: Skill) => {
      let shots = 0, hits = 0;
      for (const seed of [3, 5, 8]) {
        const w = make(6, "tutti", { skill, goal: 99, seconds: 60, seed });
        for (let t = 0; t < 64; t += 1 / 30) w.step(1 / 30, still());
        for (const f of w.fighters.slice(1)) { shots += f.shots; hits += f.hits; }
      }
      return hits / shots;
    };
    expect(hit("cecchino")).toBeGreaterThan(hit("scarso") * 1.3);
  });
});
