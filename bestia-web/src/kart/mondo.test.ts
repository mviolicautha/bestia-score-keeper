import { describe, expect, it } from "vitest";
import { Brain } from "./computer";
import { IDLE, sparkOf, SPARKS, World, type Intent, type Setup, type WorldEvent } from "./mondo";
import { ALL, draw } from "./oggetti";
import { TRACK_IDS, TRACKS } from "./piste";

const { LAP, PADS } = TRACKS.camucia.track;
const dice = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const GO: Intent = { ...IDLE, gas: true }, DT = 1 / 60;
const make = (o: Partial<Setup> = {}, names = ["Anna"]) => new World({ track: "camucia", racers: names.map((name) => ({ name })), laps: 1, engine: "100", skill: "sveglio", ...o }, dice(5));
const run = (w: World, seconds: number, want: Intent | ((w: World) => Intent) = GO) => {
  const out: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += DT) { w.step(DT, typeof want === "function" ? want(w) : want); out.push(...w.take()); }
  return out;
};
/** Salta il conto alla rovescia e mette il kart a `s` metri dal traguardo. */
const drop = (w: World, s: number, d = 0, v = 18, who = 0) => {
  if (w.phase === "via") run(w, 3.5, IDLE);
  const { locate, spotAt, surface } = w.track, k = w.karts[who], p = spotAt(s, d), spot = locate(p.x, p.z, p.i);
  Object.assign(k, { x: p.x, z: p.z, y: surface(p.x, p.z, spot), yaw: p.yaw, v, spot, run: s, air: false, vy: 0, boost: 0, pad: 0 });
  return k;
};
const kinds = (e: WorldEvent[]) => e.map((x) => x.type);

describe("partenza", () => {
  it("prima del via non ci si muove, e il gas a tempo giusto fa partire a razzo", () => {
    const early = make(), x = early.me.x;
    run(early, 2, GO);
    expect(early.me.x).toBe(x);
    expect(run(early, 1.6, GO).filter((e) => e.type === "turbo")).toEqual([]);
    const sharp = make(), out = [...run(sharp, 2.7, IDLE), ...run(sharp, 0.9, GO)];
    expect(out).toContainEqual(expect.objectContaining({ type: "turbo", why: "partenza" }));
  });
  it("chi gioca parte dal fondo", () => {
    expect(make({}, ["Anna", "Bruno", "Carla", "Dino"]).order().map((k) => k.name)).toEqual(["Bruno", "Carla", "Dino", "Anna"]);
  });
});

describe("guida", () => {
  it("volante a destra, kart a destra; i muri tengono dentro", () => {
    const w = make(), k = drop(w, 30), out = run(w, 0.3, { ...GO, steer: 1 });
    expect(k.spot.d).toBeGreaterThan(0.2);
    out.push(...run(w, 2, { ...GO, steer: 1 }));
    expect(kinds(out)).toContain("botto");
    expect(k.spot.d).toBeLessThanOrEqual(k.spot.right);
  });
  it("derapando si carica il turbo, e lasciando scatta", () => {
    const w = make(), k = drop(w, 100, 12, 18), turn: Intent = { ...GO, steer: -0.3, drift: true };
    let level = 0;
    for (let i = 0; i < 240 && level < 1; i++) { w.step(DT, turn); level = sparkOf(k.charge); }
    expect(level).toBe(1);
    w.take();
    expect(run(w, 0.05, GO)).toContainEqual(expect.objectContaining({ type: "turbo", why: "derapata", level: 1 }));
    expect(k.boost).toBeGreaterThan(SPARKS[0].boost - 0.1);
  });
  it("la derapata non gira di scatto: sul dritto resta puntata lungo la strada, e il controsterzo la allarga", () => {
    const swing = (steer: number) => {
      const w = make(), k = drop(w, 180, 0, 20);
      // Prima c'è il saltello: la derapata comincia quando si ritocca terra.
      for (let i = 0; i < 40 && !k.drift; i++) w.step(DT, { ...GO, steer: 1, drift: true });
      const from = k.yaw; run(w, 0.5, { ...GO, steer, drift: true });
      expect(k.drift).toBe(1);
      return Math.abs(Math.atan2(Math.sin(k.yaw - from), Math.cos(k.yaw - from)));
    };
    const [out, none, full] = [-1, 0, 1].map(swing);
    expect(out).toBeLessThan(0.2);
    expect(none).toBeGreaterThan(out);
    expect(full).toBeGreaterThan(none);
    expect(full).toBeLessThan(0.75);
  });
  it.each(TRACK_IDS)("nelle curve vere di %s si derapa col pollice a metà senza finire nel muro interno", (track) => {
    const { bend, LAP } = TRACKS[track].track, bends = Array.from({ length: LAP / 2 }, (_, i) => i * 2).filter((s) => Math.abs(bend(s, 30)) > 0.7).filter((s, i, all) => !i || s - all[i - 1] > 2);
    expect(bends.length).toBeGreaterThanOrEqual(3);
    for (const b of bends) for (const d of [-2, 0, 2]) {
      // Nei vicoli, e alla boa, non c'è posto per entrare di traverso prima della curva: si comincia dove la strada gira davvero.
      let s = b;
      if (track !== "camucia") while (bend(s, 8) * Math.sign(bend(s, 30)) < 0.3) s += 1;
      const w = make({ track }), k = drop(w, s, d, 20), way = Math.sign(bend(s, 30));
      let inside = 0;
      for (let t = 0; t < 1.3; t += DT) { w.step(DT, { ...GO, steer: way * 0.6, drift: true }); for (const e of w.take()) if (e.type === "botto" && k.spot.d * way > 0) inside = Math.max(inside, e.hard); }
      expect(inside, `curva a ${s} m, partendo da ${d}`).toBeLessThan(0.2);
    }
  });
  it("la striscia dà il turbo, e si va più forte del massimo", () => {
    const w = make(), p = PADS[0], k = drop(w, p.s - 8, p.d);
    expect(run(w, 0.8)).toContainEqual(expect.objectContaining({ type: "turbo", why: "striscia" }));
    expect(k.v).toBeGreaterThan(w.top * 1.1);
  });
  it("in salita si rallenta, in discesa si va di più: a Cortona si sente", () => {
    // Via Guelfa scende, l'ultimo tratto di via Gioco del Pallone è il più ripido.
    const pace = (s: number) => { const w = make({ track: "cortona" }), k = drop(w, s, 0, w.top); run(w, 1); return k.v / w.top; };
    expect(pace(282)).toBeGreaterThan(1.08);
    expect(pace(695)).toBeLessThan(0.86);
  });
  it("le salite e le discese vere non fanno decollare: si vola solo dalle rampe", () => {
    const { RAMPS, LAP, gap } = TRACKS.cortona.track, w = make({ track: "cortona", engine: "150" }), brain = new Brain(w.me, "sveglio", dice(3)), from: number[] = [];
    for (let t = 0; t < 70 && w.me.done === null; t += DT) { w.step(DT, { ...brain.think(w, DT), use: false }); for (const e of w.take()) if (e.type === "volo") from.push(w.me.spot.s); }
    expect(w.me.run).toBeGreaterThan(LAP - 1);
    for (const s of from) expect(RAMPS.some((r) => gap(r.s, s) > 0 && gap(r.s, s) < r.long + 6), `volo a ${s.toFixed(0)} m`).toBe(true);
  });
  it.each(TRACK_IDS)("dalle rampe di %s si vola, e con l'acrobazia si atterra scattando", (track) => {
    for (const r of TRACKS[track].track.RAMPS) {
      const w = make({ track }), k = drop(w, r.s - 6, r.d, 21), out: WorldEvent[] = [];
      for (let i = 0; i < 150; i++) { w.step(DT, { ...GO, drift: k.jumped && k.air && !k.trick }); out.push(...w.take()); }
      expect(kinds(out)).toEqual(expect.arrayContaining(["volo", "acrobazia", "atterra"]));
      expect(out).toContainEqual(expect.objectContaining({ type: "turbo", why: "salto" }));
    }
  });
});

describe("oggetti", () => {
  const give = (w: World, item: (typeof ALL)[number], who = 0) => Object.assign(w.karts[who], { item, uses: 1 });
  it("una cassa dà un oggetto, che si usa una volta", () => {
    const w = make(), c = w.crates[1], k = drop(w, c.s - 5, c.d, 12), out = run(w, 2.4, { ...GO, gas: false });
    expect(kinds(out)).toEqual(expect.arrayContaining(["cassa", "pronto"]));
    expect(["caffe", "moka"]).toContain(k.item);
    expect(kinds(run(w, 0.02, { ...GO, use: true }))).toContain("usa");
  });
  it("chi prende la boccia gira su sé stesso, chi ha l'asso no", () => {
    for (const star of [0, 5]) {
      const w = make({}, ["Anna", "Bruno"]);
      drop(w, 30); drop(w, 44, 0, 0, 1);
      w.karts[1].star = star;
      give(w, "boccia");
      const hit = run(w, 0.8, (x) => ({ ...IDLE, use: !!x.me.item })).some((e) => e.type === "colpito" && e.who === 1 && e.what === "boccia");
      expect(hit).toBe(star === 0);
    }
  });
  it("l'autovelox multa solo chi sta davanti", () => {
    const w = make({}, ["Anna", "Bruno", "Carla"]);
    drop(w, 60); drop(w, 90, 0, 15, 1); drop(w, 30, 0, 15, 2);
    run(w, 0.02, IDLE);
    give(w, "autovelox");
    expect(run(w, 0.02, { ...IDLE, use: true }).filter((e) => e.type === "multa").map((e) => e.type === "multa" && e.who)).toEqual([1]);
  });
  it("il primo trova olio, l'ultimo le cose grosse; da soli solo scatti", () => {
    const many = (back: number, alone = false) => { const r = dice(9); return new Set(Array.from({ length: 300 }, () => draw(back, r, alone))); };
    expect([...many(0)].sort()).toEqual(["boccia", "caffe", "olio"]);
    expect(many(1).has("olio")).toBe(false);
    expect([...many(1)]).toEqual(expect.arrayContaining(["asso", "autovelox", "cinghiale", "moka"]));
    expect([...many(0.5, true)].sort()).toEqual(["caffe", "moka"]);
  });
});

describe("gara", () => {
  it("il giro conta solo se è intero: avanti e indietro sul traguardo non vale", () => {
    const w = make({ laps: 2 }), k = drop(w, -3, 0, 15);
    run(w, 0.5);
    k.yaw += Math.PI;
    run(w, 0.8);
    k.yaw += Math.PI;
    run(w, 0.8);
    expect(k.laps).toEqual([]);
    k.run = LAP - 5;
    drop(w, LAP - 5);
    expect(run(w, 0.6)).toContainEqual(expect.objectContaining({ type: "giro", who: 0, lap: 1 }));
  });
  it.each(TRACK_IDS)("a %s il computer finisce il giro in tutte le cilindrate, e a gara finita la classifica torna", (track) => {
    // Su un giro più lungo ci vuole di più.
    const long = Math.max(1, TRACKS[track].track.LAP / 1200);
    for (const engine of ["50", "150"] as const) {
      const w = make({ track, engine }, ["Anna", "Bruno", "Carla", "Dino"]), me = new Brain(w.me, "sveglio", dice(3));
      for (let i = 0; i < 130 * 30 * long && w.karts.some((k) => k.done === null); i++) w.step(1 / 30, me.think(w, 1 / 30));
      expect(w.phase).toBe("fine");
      expect(w.karts.every((k) => k.done !== null && k.done > 35 && k.done < 110 * long)).toBe(true);
      const times = w.order().map((k) => k.done!);
      expect(times).toEqual([...times].sort((a, b) => a - b));
    }
  });
});

describe("Parterre: avanti e indietro sulla stessa strada", () => {
  const race = (names = ["Anna", "Bruno"], o: Partial<Setup> = {}) => make({ track: "parterre", ...o }, names);
  /** Due kart uno contro l'altro in mezzo al viale, `off` metri di lato. */
  const clash = (off = 0) => {
    const w = race(), { LAP, locate, spotAt, gap } = w.track, a = drop(w, 560, 0, 20), p = spotAt(570);
    let back = 0, near = Infinity;
    for (let s = 0; s < LAP; s += 1) { const q = spotAt(s), d = Math.hypot(q.x - p.x, q.z - p.z); if (q.tx * p.tx + q.tz * p.tz < -0.5 && d < near) { near = d; back = s; } }
    expect(Math.abs(gap(570, back))).toBeGreaterThan(500);
    const b = drop(w, back, off, 20, 1);
    expect(locate(b.x, b.z, b.spot.i).s).toBeCloseTo(back, 0);
    return { w, a, b };
  };
  it("chi va e chi torna si scontrano di faccia: si fermano, rimbalzano e poi riescono a passare", () => {
    const { w, a, b } = clash(), [from, back] = [a.run, b.run];
    let hit: WorldEvent | undefined;
    for (let t = 0; t < 1.5 && !hit; t += DT) { w.step(DT, GO); hit = w.take().find((e) => e.type === "frontale"); }
    expect(hit).toMatchObject({ who: 0, other: 1 });
    expect(a.v).toBeLessThan(5);
    expect(b.v).toBeLessThan(5);
    run(w, 5);
    expect(a.run).toBeGreaterThan(from + 45);
    expect(b.run).toBeGreaterThan(back + 30);
  });
  it("metà parte da una parte e metà dall'altra, e fanno tutti la stessa strada", () => {
    const w = race(["Anna", "Bruno", "Carla", "Dino"]), side = (k: World["karts"][number]) => w.track.spotAt(k.start).tx > 0;
    expect(side(w.me)).toBe(true);
    expect(w.karts.filter(side)).toHaveLength(2);
    for (const k of w.karts) { expect(k.run).toBeGreaterThan(-10); expect(k.run).toBeLessThan(0); }
  });
  it("chi ha l'asso travolge chi gli viene incontro e non si ferma", () => {
    const { w, a } = clash();
    a.star = 5;
    expect(run(w, 1.2)).toContainEqual(expect.objectContaining({ type: "colpito", who: 1, what: "asso" }));
    expect(a.v).toBeGreaterThan(15);
  });
  it("il dosso si salta da tutte e due le parti", () => {
    const { RAMPS } = TRACKS.parterre.track;
    expect(RAMPS).toHaveLength(6);
    for (const engine of ["50", "150"] as const) for (const r of RAMPS) { const w = race(["Anna"], { engine }); drop(w, r.s - 10, r.d, w.top); expect(kinds(run(w, 1.5))).toContain("volo"); }
  });
  it("la striscia di chi arriva contro non spinge all'indietro chi la prende al contrario", () => {
    const w = race(["Anna"]), p = w.pads[2], k = drop(w, p.s + 8, p.d);
    k.yaw += Math.PI;
    expect(kinds(run(w, 0.8))).not.toContain("turbo");
  });
  it("tornare indietro senza girare la boa non vale", () => {
    const w = race(["Anna"]), k = drop(w, 800);
    k.yaw += Math.PI;
    run(w, 3);
    expect(k.run).toBeLessThan(780);
    expect(k.wrong).toBeGreaterThan(1);
  });
  it.each(["50", "100", "150"] as const)("il computer gira le due boe e finisce la gara, con qualche frontale: %s", (engine) => {
    const w = race(["Anna", "Bruno", "Carla", "Dino", "Elio", "Franca", "Gino", "Ida"], { engine, laps: 2 }), me = new Brain(w.me, "sveglio", dice(3));
    let crashes = 0;
    for (let i = 0; i < 420 * 60 && w.karts.some((k) => k.done === null); i++) { w.step(DT, me.think(w, DT)); crashes += w.take().filter((e) => e.type === "frontale").length; }
    expect(w.karts.every((k) => k.done !== null)).toBe(true);
    expect(crashes).toBeGreaterThan(0);
  });
});
