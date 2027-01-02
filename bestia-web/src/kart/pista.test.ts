import { describe, expect, it } from "vitest";
import * as camucia from "./camucia/paese";
import * as cortona from "./cortona/paese";
import * as parterre from "./parterre/paese";
import { AHEAD, framing, GATE, seen, WIDE } from "./inquadratura";
import { TRACK_IDS, TRACKS } from "./piste";

const TOWNS = { camucia, cortona, parterre };
describe.each(TRACK_IDS)("pista di %s", (id) => {
  const { CRATES, fence, gap, LAP, locate, PADS, raceLine, RAMPS, spotAt } = TRACKS[id].track, { HOUSES, ROOFS, SHOPS } = TOWNS[id];
  it("è un giro chiuso, sempre abbastanza largo per tre kart", () => {
    const [a, b] = [spotAt(0), spotAt(LAP - 0.01)];
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1);
    for (let s = 0; s < LAP; s += 3) { const p = spotAt(s); expect(p.left + p.road).toBeGreaterThan(7.4); }
  });
  it("da un punto alla pista e ritorno", () => {
    for (let s = 5; s < LAP; s += 37) { const p = spotAt(s, 1.5), q = locate(p.x, p.z, p.i); expect(Math.abs(gap(s, q.s))).toBeLessThan(0.8); expect(q.d).toBeCloseTo(1.5, 0); }
  });
  it("strisce, rampe, casse e linea buona stanno sulla strada", () => {
    for (const o of [...PADS, ...RAMPS, ...CRATES]) { const p = spotAt(o.s, o.d); expect(fence({ x: p.x, z: p.z }, 0.9)).toBeNull(); }
    for (let s = 0; s < LAP; s += 5) { const p = spotAt(s), d = raceLine(s); expect(d).toBeGreaterThanOrEqual(-p.left); expect(d).toBeLessThanOrEqual(p.road); }
  });
  it("nessuna casa entra in strada", () => {
    for (const h of HOUSES) for (let i = 1; i < h.length; i += 2) { const q = locate(h[i], h[i + 1]), p = spotAt(q.s), near = Math.hypot(h[i] - p.x, h[i + 1] - p.z) < 25; if (near) expect(q.d > -q.left && q.d < q.right).toBe(false); }
  });
  it("ogni negozio ha un nome solo suo, ogni casa ha il suo tetto", () => {
    expect(new Set(SHOPS.map(([n]) => n)).size).toBe(SHOPS.length);
    expect(ROOFS).toHaveLength(HOUSES.length);
  });
});

const { fence, ground, LAP, locate, ROUNDS, spotAt, streetAt } = TRACKS.camucia.track, { HOUSES, SHOPS } = camucia;

describe("pista di Camucia", () => {
  it("è lunga più di un chilometro, con spazio per tre kart", () => {
    expect(LAP).toBeGreaterThan(1100);
    expect(LAP).toBeLessThan(1300);
    for (let s = 0; s < LAP; s += 3) { const p = spotAt(s); expect(p.left + p.road).toBeGreaterThan(8.4); }
  });
  it("sale verso viale Regina Elena e scende al traguardo, come la strada vera", () => {
    const high = Array.from({ length: 60 }, (_, i) => { const p = spotAt((i * LAP) / 60); return ground(p.x, p.z); });
    expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(9);
  });
  it("barriere e isole spartitraffico tengono fuori", () => {
    const out = spotAt(300, 30), k = { x: out.x, z: out.z };
    expect(fence(k, 0.8)).not.toBeNull();
    expect(locate(k.x, k.z).d).toBeLessThanOrEqual(spotAt(300).right);
    const o = ROUNDS[0], p = { x: o.x + 1, z: o.z };
    fence(p, 0.8);
    expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeCloseTo(o.r + 0.8, 1);
  });
});

describe("pista di Cortona", () => {
  const { ground, LAP, spotAt, streetAt } = TRACKS.cortona.track, high = (s: number) => { const p = spotAt(s); return ground(p.x, p.z); };
  it("fa il giro delle vie vere, nell'ordine vero", () => {
    expect(LAP).toBeGreaterThan(850);
    expect(LAP).toBeLessThan(970);
    expect([10, 140, 300, 420, 600, 780, 880].map(streetAt)).toEqual(["Via Nazionale", "Piazza della Repubblica", "Via Guelfa", "Piazzale Porta Guelfa", "Via Gioco del Pallone", "Piazza Garibaldi", "Via Nazionale"]);
  });
  it("ha il dislivello vero: via Nazionale in piano, via Guelfa tutta in discesa, e si risale sotto le mura", () => {
    const all = Array.from({ length: LAP / 5 }, (_, i) => high(i * 5));
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(38);
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(43);
    for (let s = 0; s < 110; s += 10) expect(Math.abs(high(s))).toBeLessThan(1.5);
    for (let s = 150; s < 390; s += 10) expect(high(s + 10)).toBeLessThan(high(s) - 0.5);
    for (let s = 610; s < 735; s += 10) expect(high(s + 10)).toBeGreaterThan(high(s) + 0.8);
    // Da un lato all'altro la strada è in piano, o quasi.
    for (let s = 0; s < LAP; s += 15) { const [a, b] = [spotAt(s, -3), spotAt(s, 3)]; expect(Math.abs(ground(a.x, a.z) - ground(b.x, b.z))).toBeLessThan(1); }
  });
});

describe("verticale e orizzontale", () => {
  const SCREENS = { "telefono in verticale": 390 / 844, "telefono nel browser": 390 / 700, "tavoletta in verticale": 3 / 4, "tavoletta in orizzontale": 4 / 3, computer: 16 / 9, "telefono in orizzontale": 844 / 390 };
  it("si vede la stessa larghezza di strada su ogni schermo", () => {
    for (const aspect of Object.values(SCREENS)) expect(seen(aspect)).toBeCloseTo(WIDE, 6);
    // E anche più vicino e più lontano la differenza resta piccola.
    for (const ahead of [10, AHEAD * 2]) { const all = Object.values(SCREENS).map((a) => seen(a, ahead)); expect(Math.max(...all) / Math.min(...all)).toBeLessThan(1.09); }
  });
  it("la camera passa sotto l'arco della partenza, anche in verticale: a ogni giro, senza attraversarlo", () => {
    for (const aspect of Object.values(SCREENS)) expect(framing(aspect).up).toBeLessThan(GATE - 0.6);
  });
  it("la strada davanti prende in altezza circa gli stessi punti", () => {
    const tall = (w: number, h: number) => { const f = framing(w / h), px = h / 2 / Math.tan((f.fov * Math.PI) / 360); return px * f.up * (1 / (f.back + 6) - 1 / (f.back + 26)); };
    const [v, o] = [tall(390, 844), tall(844, 390)];
    expect(Math.max(v, o) / Math.min(v, o)).toBeLessThan(1.25);
  });
  it("passa per le vie vere, nell'ordine vero", () => {
    expect([10, 250, 500, 700, 880, 1050, 1200].map(streetAt)).toEqual(["Via Alberto Sandrelli", "Viale Antonio Gramsci", "Viale Regina Elena", "Via Ipogeo", "Via Lauretana", "Via XXV Aprile", "Via Alberto Sandrelli"]);
    expect(streetAt(LAP + 250)).toBe("Viale Antonio Gramsci");
    expect(streetAt(-3)).toBe("Via Alberto Sandrelli");
  });
  it("ogni negozio sta nella sua via, vicino a una casa", () => {
    const where = (name: string) => { const [, , x, z] = SHOPS.find(([n]) => n === name)!; return streetAt(locate(x, z).s); };
    expect([where("Pasticceria Vannelli"), where("Peccati di Gola"), where("Cristallo Caffè"), where("Banca Popolare di Cortona")]).toEqual(["Viale Regina Elena", "Via XXV Aprile", "Via Lauretana", "Viale Antonio Gramsci"]);
    for (const [, , x, z] of SHOPS) expect(HOUSES.some(([, ...p]) => p.some((_, i) => { if (i % 2) return false; const k = (i + 2) % p.length, [a, b, c, d] = [p[i], p[i + 1], p[k], p[k + 1]], l = (c - a) ** 2 + (d - b) ** 2 || 1, u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)); return Math.hypot(a + (c - a) * u - x, b + (d - b) * u - z) < 24; }))).toBe(true);
  });
});

describe("pista del Parterre", () => {
  const t = TRACKS.parterre.track;
  it("va dalla Carbonaia ai campi da tennis e torna sulla stessa strada, girando attorno a un'isola per parte", () => {
    expect(t.LAP).toBeGreaterThan(2200);
    expect(t.LAP).toBeLessThan(2400);
    expect([10, 500, 1000, 1500, 2160].map(t.streetAt)).toEqual(["Parterre", "Parterre", "Campi da tennis", "Parterre", "Piazza Carbonaia"]);
    expect(t.ROUNDS).toHaveLength(2);
    const back = (s: number) => { const p = t.spotAt(s); return Math.min(...Array.from({ length: Math.floor(t.LAP) }, (_, k) => t.spotAt(k)).filter((q) => q.tx * p.tx + q.tz * p.tz < -0.9).map((q) => Math.hypot(q.x - p.x, q.z - p.z))); };
    for (const s of [30, 300, 600, 900]) expect(back(s)).toBeLessThan(1.1);
  });
  it("attorno alle boe si gira in senso antiorario, tenendo la destra", () => {
    for (const [s, o] of [[1000, t.ROUNDS[1]], [2160, t.ROUNDS[0]]] as const) { const p = t.spotAt(s); expect(t.locate(o.x, o.z, p.i).d).toBeLessThan(-8); }
  });
  it("il viale è in piano da un lato all'altro, e non ci sono scalini", () => {
    for (let s = 0; s < t.LAP; s += 7) { const [a, b, c] = [-5, 0, 5].map((d) => { const p = t.spotAt(s, d); return t.ground(p.x, p.z); }); expect(Math.abs(a - c)).toBeLessThan(0.5); const n = t.spotAt(s + 2); expect(Math.abs(t.ground(n.x, n.z) - b)).toBeLessThan(0.25); }
  });
  it("strisce, dossi e casse stanno sulla strada; la linea buona tiene la destra e non tocca le isole", () => {
    for (const o of [...t.PADS, ...t.RAMPS, ...t.CRATES]) { const p = t.spotAt(o.s, o.d); expect(t.fence({ x: p.x, z: p.z }, 0.9, p.i), `${o.s} ${o.d}`).toBeNull(); }
    for (let s = 0; s < t.LAP; s += 5) { const d = t.raceLine(s), p = t.spotAt(s, d); expect(t.fence({ x: p.x, z: p.z }, 0.9, p.i)).toBeNull(); if (s < 930) expect(d).toBeGreaterThan(1); }
  });
  it("nessuna casa entra in strada", () => {
    for (const h of parterre.HOUSES) for (let i = 1; i < h.length; i += 2) { const q = t.locate(h[i], h[i + 1]), p = t.spotAt(q.s); if (Math.hypot(h[i] - p.x, h[i + 1] - p.z) < 25) expect(q.d > -q.left && q.d < q.right).toBe(false); }
  });
});
