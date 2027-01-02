/**
 * Il paese attorno alla pista, in un pomeriggio d'oro: le case vere con le loro altezze, i negozi con il loro nome, le
 * rotatorie, gli alberi e le colline. Muri e larghezze stanno dove li mette pista.ts; qui si vestono, con lo stesso tratto
 * della piazza dello sparatutto. Quello che c'è in un paese solo sta nel suo file: camucia.ts, cortona.ts.
 */
import * as THREE from "three";
import { at, Batch, box, dice, grain, mesh, painted, stones, type Own } from "@/sparatutto/scena3d/batch";
import { atlas, cellOf, type Cell, type Wall as Stone } from "@/sparatutto/scena3d/case";
import { mixed, quad, type P } from "@/sparatutto/scena3d/muri";
import { GATE } from "../inquadratura";
import { PAD, type Track } from "../pista";
import { createOutskirts, type Outskirts } from "./dintorni";
import { bayOf, facades, PAINTS, type Bay, type Paint } from "./facciate";
import { shopArt, type Shop } from "./negozi";

const { PI, sin, cos, min, max, abs, hypot, atan2, round, floor } = Math;
type C = CanvasRenderingContext2D;
type UV = readonly [number, number, number, number];
/** Le case un po' lontane dalla pista hanno muri più semplici, della tinta più vicina. */
const COAT: Record<Paint, number> = { ocra: 0, giallo: 1, crema: 2, rosa: 3, bianco: 4, cotto: 3, salvia: 4, pesca: 3 }, COAT_OLD: Record<Stone, number> = { ocra: 0, giallo: 1, crema: 2, rosa: 3, pietra: 4, serena: 4 };
/** In centro storico quasi tutto è di pietra; ogni tanto un intonaco. */
const OLD: readonly Stone[] = ["pietra", "ocra", "serena", "crema", "pietra", "giallo", "serena", "pietra", "rosa", "crema"];
type Row = readonly number[];
export type TreeKind = "frondoso" | "pino" | "cipresso" | "viale" | "cedro" | "macchia";
/** Quello che scrive kart-pipeline/pista.py per ogni paese. */
interface Town {
  readonly HOUSES: readonly Row[]; readonly ROOFS: string; readonly ROADS: readonly Row[]; readonly SHOPS: readonly Shop[]; readonly TREES: readonly Row[];
  readonly LAWN: { readonly x: number; readonly z: number; readonly rows: readonly string[] };
  readonly HILLS: { readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] };
  readonly SKYLINE: readonly Row[]; readonly RAMPART?: readonly Row[];
}
/** Un paese da mettere attorno a una pista: i suoi dati, le sue misure, e quello che c'è solo lì. */
export interface Place {
  readonly town: Town;
  readonly far: Outskirts;
  /** Per l'arco della partenza e gli striscioni. */
  readonly name: string;
  /** Quanto prende il disegno del terreno (metri), quanti punti al metro, e in quanti quadretti si piega. */
  readonly map: { readonly x: number; readonly z: number; readonly w: number; readonly h: number; readonly px: number; readonly cells: number; /** Quadretti da nord a sud, se non è quadrato. */ readonly cellsZ?: number };
  /** Il marciapiede: quanto è largo e quanto è alto. */
  readonly walk: { readonly wide: number; readonly high: number };
  /** Di che colore sono le strade dove non si corre. */
  readonly lane: string;
  /** Centro storico: muri di pietra e vicoli in discesa. Senza, palazzine del Novecento. */
  readonly old?: { /** Dove al piano terra ci sono botteghe. */ trade: (s: number) => boolean };
  /** Dove la pista è lastricata, da che metro a che metro. */
  readonly paved?: readonly (readonly [number, number])[];
  /** Fino a che metro il fondo è di ghiaia. */
  readonly gravel?: number;
  /** Cosa c'è scritto sull'arco della partenza. */
  readonly title?: string;
  /** Dove ci sono le strisce pedonali, e dove le bandierine da una casa all'altra. */
  readonly zebra: readonly number[];
  readonly flags: readonly number[];
  readonly lamp: (s: number) => "strada" | "globi" | "lanterna";
  /** Dove si può parcheggiare fuori dalle barriere. */
  readonly cars: (s: number, side: number) => boolean;
  readonly tree: (x: number, z: number, i: number, off: number, k: number) => TreeKind | null;
  /** Quanto si ingrandisce un albero: `k` viene dai dati, `dice` è un numero tra 0 e 1. */
  readonly size?: (kind: TreeKind, k: number, dice: number) => number;
  /** Alberi che la foto aerea non mostra bene: x, z, quanto sono grandi. */
  readonly trees?: (clear: Kit["clear"]) => readonly Row[];
  /** Quanto si alza il terreno oltre alle quote della pista. */
  readonly rise?: (x: number, z: number) => number;
  /** Sopra a prati e strade, nel disegno del terreno: in metri. */
  readonly draw?: (c: C) => void;
  /** Fino a che quota (metri sopra il traguardo) ci sono i campi, e fino a dove gli olivi; sopra, il bosco. */
  readonly bands: readonly [number, number];
  /** Una fortezza sul punto più alto di questo rettangolo: da x a x, da z a z. */
  readonly fort?: readonly [number, number, number, number];
  readonly scenery: (kit: Kit) => void;
}
/** Quello che serve a chi aggiunge i pezzi di un paese solo. */
export interface Kit {
  own: Own; track: Track; group: THREE.Group;
  /** Quello che fa ombra e quello che non la fa. */
  b: Batch; flat: Batch;
  std: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
  /** Libero da case e mura per `m` metri attorno. */
  clear: (x: number, z: number, m: number) => boolean;
  plant: (kind: TreeKind, m: THREE.Matrix4) => void;
  /** Le facciate (con `old`, quelle di pietra) e le altre tinte. */
  paint: Record<"face" | "glowing" | "iron" | "steel" | "plaster" | "rock" | "wood" | "red" | "pale" | "green" | "dark" | "tiles" | "slab", THREE.Material>;
}

export function createTown(own: Own, track: Track, place: Place) {
  const { bend, ground, LAP, LINE, locate, PADS, RAMPS, ROUNDS, spotAt, STARTS, STREETS, surface, twoWay, gridAt } = track, title = place.title ?? `GRAN PREMIO DI ${place.name.toUpperCase()}`, { town: { HILLS, HOUSES, LAWN, RAMPART = [], ROADS, ROOFS, SHOPS, SKYLINE, TREES }, map: MAP, walk: { wide: WALK, high: KERB }, old, rise = () => 0 } = place;
  const paved = (s: number) => !!place.paved?.some(([a, z]) => s >= a && s < z);
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }));
  const r = dice(77), b = new Batch(), flat = new Batch();
  const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };

  // --- Materiali ---
  const asphalt = std({ roughness: 0.96, map: painted(1024, 1024, (c) => {
    const d = dice(5);
    c.fillStyle = "#67666b"; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26000; i++) { c.fillStyle = d() < 0.5 ? `rgba(30,28,34,${d() * 0.35})` : `rgba(215,208,200,${d() * 0.24})`; c.fillRect(d() * 1024, d() * 1024, 1.5 + d() * 2, 1.5 + d() * 2); }
    grain(c, 1024, 1024, 9, 150, 0.1, 0.06);
    // Rappezzi e crepe.
    for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(40,38,44,${0.12 + d() * 0.12})`; c.fillRect(d() * 900, d() * 900, 60 + d() * 160, 40 + d() * 90); }
    c.strokeStyle = "rgba(35,32,36,.5)"; c.lineWidth = 2;
    for (let i = 0; i < 9; i++) { let x = d() * 1024, y = d() * 1024; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) c.lineTo((x += d() * 44 - 16), (y += d() * 44 - 16)); c.stroke(); }
  }, own, [1, 1]) });
  const slab = std({ map: painted(512, 512, (c) => {
    const d = dice(8);
    c.fillStyle = "#8f8578"; c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `hsl(${32 + d() * 10} ${10 + d() * 8}% ${62 + d() * 9}%)`; c.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
    grain(c, 512, 512, 4, 120, 0.08, 0.06);
  }, own, [1, 1]) });
  // Il viale del Parterre non è asfaltato: ghiaino chiaro, più scuro e con qualche foglia sui bordi.
  const grit0 = (base: string, leaves: number, seed: number) => std({ roughness: 1, map: painted(1024, 1024, (c) => {
    const d = dice(seed);
    c.fillStyle = base; c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${d() < 0.5 ? "120,98,66" : "238,226,196"},.09)`; c.beginPath(); c.ellipse(d() * 1024, d() * 1024, 60 + d() * 130, 30 + d() * 70, d() * 3, 0, 7); c.fill(); }
    for (let i = 0; i < 30000; i++) { c.fillStyle = d() < 0.5 ? `rgba(92,76,54,${d() * 0.4})` : `rgba(250,242,222,${d() * 0.45})`; c.fillRect(d() * 1024, d() * 1024, 1.5 + d() * 2.5, 1.5 + d() * 2.5); }
    for (let i = 0; i < leaves; i++) { c.fillStyle = `hsla(${30 + d() * 50},${40 + d() * 20}%,${30 + d() * 18}%,.8)`; c.beginPath(); c.ellipse(d() * 1024, d() * 1024, 7, 4, d() * 3, 0, 7); c.fill(); }
  }, own, [1, 1]) });
  const [gravel, verge] = place.gravel ? [grit0("#b3a586", 40, 5), grit0("#94866a", 420, 6)] : [asphalt, slab];
  const kerb = std({ color: "#c9c0b0" }), white = std({ color: "#f4f1e8", roughness: 0.8, ...decal }), iron = std({ color: "#3a3d40", metalness: 0.6, roughness: 0.45 }), steel = std({ color: "#b9bec4", metalness: 0.7, roughness: 0.35 });
  const { day, night } = old ? atlas(own, { grain, stones }) : facades(own), face = std({ map: day, emissive: "#ffffff", emissiveMap: night, emissiveIntensity: 0.75 });
  const tiles = std({ side: THREE.DoubleSide, map: painted(256, 256, (c) => {
    const d = dice(14);
    c.fillStyle = "#8a4128"; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `hsl(${14 + d() * 9} 54% ${42 + d() * 14}%)`; c.beginPath(); c.roundRect(x * 32 + 2, y * 32 - 4, 28, 34, [0, 0, 14, 14]); c.fill(); }
  }, own, [0.5, 0.5]) });
  const tilesOld = std({ side: THREE.DoubleSide, map: tiles.map, color: "#cdbfb2" }), tilesDark = std({ side: THREE.DoubleSide, map: tiles.map, color: "#98897f" }), flatPale = std({ side: THREE.DoubleSide, color: "#d9d3c6" }), flatGrey = std({ side: THREE.DoubleSide, color: "#8f9396", roughness: 0.7 });
  const plaster = std({ color: "#eadfca" }), rail = std({ color: "#5a6a60", metalness: 0.4, roughness: 0.5 });
  const rock = std({ map: painted(512, 512, (c) => stones(c, 512, 512, 21, [34, 20, 57], 42.67), own, [0.25, 0.25]), side: THREE.DoubleSide });
  const planks = std({ side: THREE.DoubleSide, map: painted(256, 256, (c) => { const d = dice(33); for (let i = 0; i < 6; i++) { c.fillStyle = `hsl(30 50% ${44 + d() * 12}%)`; c.fillRect(0, i * 42.7, 256, 41); c.fillStyle = "rgba(30,14,5,.5)"; c.fillRect(0, i * 42.7 + 40, 256, 3); for (let k = 0; k < 12; k++) { c.fillStyle = `rgba(50,24,8,${d() * 0.3})`; c.fillRect(d() * 200, i * 42.7 + d() * 38, 30 + d() * 120, 1.5); } } }, own) });
  const straw = std({ roughness: 1, map: painted(256, 256, (c) => { const d = dice(41); c.fillStyle = "#cfa548"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { c.strokeStyle = `hsl(${40 + d() * 10} ${52 + d() * 20}% ${40 + d() * 36}%)`; c.lineWidth = 1 + d() * 1.5; const x = d() * 256, y = d() * 256, a = (d() - 0.5) * 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * 26, y + sin(a) * 26); c.stroke(); } }, own) });
  const wood = std({ color: "#6b4023" }), rubber = std({ color: "#242226", roughness: 0.85 }), red = std({ color: "#cf3a2e", roughness: 0.6 }), pale = std({ color: "#f3eee2", roughness: 0.6 }), green = std({ color: "#5d8a3c" }), dark = std({ color: "#3a2c22" }), clay = std({ color: "#b5613d" });
  const glowing = keep(new THREE.MeshBasicMaterial({ color: "#ffdf9a" }));

  // --- Il terreno: un disegno solo, visto dall'alto, con prati, cortili e strade ---
  const soil = painted(round(MAP.w * MAP.px), round(MAP.h * MAP.px), (c) => {
    const d = dice(3), line = (p: readonly number[], w: number, color: string, from = 1) => { c.strokeStyle = color; c.lineWidth = w; c.beginPath(); for (let i = from; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
    c.scale(MAP.px, MAP.px); c.translate(-MAP.x, -MAP.z);
    c.fillStyle = "#b5a68c"; c.fillRect(MAP.x, MAP.z, MAP.w, MAP.h);
    c.lineJoin = c.lineCap = "round";
    for (let i = 0; i < 1500; i++) { c.fillStyle = `hsla(${34 + d() * 14},${16 + d() * 14}%,${56 + d() * 16}%,.35)`; c.beginPath(); c.ellipse(MAP.x + d() * MAP.w, MAP.z + d() * MAP.h, 2 + d() * 9, 2 + d() * 5, d() * 3, 0, 7); c.fill(); }
    LAWN.rows.forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") for (let k = 0; k < 2; k++) { c.fillStyle = `hsl(${78 + d() * 20} ${34 + d() * 12}% ${36 + d() * 11}%)`; c.beginPath(); c.arc(LAWN.x + i * 4 + d() * 2 - 1, LAWN.z + j * 4 + d() * 2 - 1, 2.6 + d() * 1.4, 0, 7); c.fill(); } }));
    for (const [x, z, k] of TREES) { c.fillStyle = `hsla(${80 + d() * 20},34%,30%,.6)`; c.beginPath(); c.arc(x, z, 2 + k, 0, 7); c.fill(); }
    for (const road of ROADS) line(road, road[0] + 2.6, "#c4b9a6");
    for (const road of ROADS) line(road, road[0], place.lane);
    for (const road of ROADS) if (!old && road[0] > 7) { c.setLineDash([3, 4]); line(road, 0.15, "#e9e4d8"); c.setLineDash([]); }
    place.draw?.(c);
  }, own);
  const { cells, cellsZ = cells } = MAP, land = keep(new THREE.PlaneGeometry(1, 1, cells, cellsZ)), spot = land.attributes.position, span = land.attributes.uv;
  for (let j = 0, k = 0; j <= cellsZ; j++) for (let i = 0; i <= cells; i++, k++) {
    const x = MAP.x + (i / cells) * MAP.w, z = MAP.z + (j / cellsZ) * MAP.h;
    spot.setXYZ(k, x, ground(x, z) - 0.16 + rise(x, z), z);
    span.setXY(k, (x - MAP.x) / MAP.w, 1 - (z - MAP.z) / MAP.h);
  }
  land.computeVertexNormals();
  const field = new THREE.Mesh(land, std({ map: soil, roughness: 1 }));
  field.receiveShadow = true;
  group.add(field);
  const around = createOutskirts(own, place.far, MAP, (x, z) => ground(x, z) - 0.16);
  group.add(around.group);

  // --- La pista: asfalto, cordoli, marciapiedi ---
  const n = LINE.length, cross = (s: number, d: number, up = 0) => { const p = spotAt(s, d); return [p.x, ground(p.x, p.z) + up, p.z] as const; };
  /** Una striscia che segue la pista da `s0` a `s1`, tra due distanze dalla mezzeria. */
  const strip = (s0: number, s1: number, from: (s: number) => number, to: (s: number) => number, { up = 0, up2: last, across = 1, every = 2, tile = 0, lay = 0 }: { up?: number; up2?: number; across?: number; every?: number; /** Un disegno ogni tanti metri, fermo sul terreno; o steso lungo la strada. */ tile?: number; lay?: number } = {}) => {
    const up2 = last ?? up;
    const pos: number[] = [], uv: number[] = [], m = max(1, round((s1 - s0) / every));
    for (let i = 0; i < m; i++) for (let j = 0; j < across; j++) {
      const [a, z] = [s0 + ((s1 - s0) * i) / m, s0 + ((s1 - s0) * (i + 1)) / m], [u, v] = [j / across, (j + 1) / across];
      const q = (s: number, k: number) => cross(s, from(s) + (to(s) - from(s)) * k, up + (up2 - up) * k), [A, B, D, E] = [q(a, u), q(a, v), q(z, u), q(z, v)];
      for (const [p, x, y] of [[A, u, a - s0], [B, v, a - s0], [D, u, z - s0], [B, v, a - s0], [E, v, z - s0], [D, u, z - s0]] as const) { pos.push(...p); uv.push(...(lay ? [(from(s0 + y) + (to(s0 + y) - from(s0 + y)) * x) / lay, (s0 + y) / lay] : tile ? [p[0] / tile, p[2] / tile] : [x, y / (s1 - s0)])); }
    }
    return mesh(pos, uv);
  };
  const L = (o = 0) => (s: number) => -spotAt(s).left - o, D = (o = 0) => (s: number) => spotAt(s).right + o;
  // Avanti e indietro la strada è una sola: ognuno disegna la metà alla sua destra (appena di più, che in mezzo non resti una fessura), e agli slarghi anche quello che ha a sinistra.
  const wide = (s: number) => spotAt(s).left > 6.6, every = (fn: (s: number) => void) => { for (let s = 0; s < LAP; s += 2) if (wide(s) || wide(s + 2)) fn(s); };
  const grit = place.gravel ?? 0, beds = (twoWay ? [[0, grit, gravel, verge], [grit, LAP, asphalt, slab]] : [[0, LAP, null, slab]]) as readonly (readonly [number, number, THREE.Material | null, THREE.Material])[];
  if (twoWay) for (const [s0, s1, top] of beds) {
    flat.add(top!, strip(s0, s1, () => -0.4, D(0.05), { across: 3, tile: 9 }));
    every((s) => { if (s >= s0 - 1 && s < s1 - 1) flat.add(top!, strip(s, min(LAP, s + 2), L(0.05), () => 0.4, { across: 6, tile: 9 })); });
  } else if (!place.paved) flat.add(asphalt, strip(0, LAP, L(0.05), D(0.05), { across: 5, tile: 9 }));
  else {
    // Lastre di pietra serena messe di traverso, un po' consumate in mezzo.
    const flags = std({ roughness: 0.93, map: painted(1024, 1024, (c) => {
      const d = dice(5);
      c.fillStyle = "#575049"; c.fillRect(0, 0, 1024, 1024);
      for (let j = 0; j < 14; j++) { const y = (j * 1024) / 14, n = 5 + (j % 3), long = 1024 / n, off = d() * long; for (let i = -1; i <= n; i++) { c.fillStyle = `hsl(${32 + d() * 12} ${7 + d() * 7}% ${47 + d() * 12}%)`; c.beginPath(); c.roundRect(i * long + off + 2, y + 2, long - 4, 1024 / 14 - 4, 6); c.fill(); } }
      grain(c, 1024, 1024, 9, 420, 0.1, 0.07);
    }, own, [1, 1]) });
    let last = 0;
    for (const [a, z] of [...place.paved.map(([a, z]) => [a, min(z, LAP)]), [LAP, LAP]]) { if (a > last) flat.add(asphalt, strip(last, a, L(0.05), D(0.05), { across: 5, tile: 9 })); if (z > a) flat.add(flags, strip(a, z, L(0.05), D(0.05), { across: 5, lay: 5 })); last = z; }
  }
  for (const [s0, s1, , top] of beds) for (const side of twoWay ? [D] : [L, D]) {
    const out = side === D;
    const [p, q] = [side(), side(WALK)];
    flat.add(top, out ? strip(s0, s1, p, q, { up: KERB, tile: 4 }) : strip(s0, s1, q, p, { up: KERB, tile: 4 }));
    flat.add(kerb, out ? strip(s0, s1, p, p, { up: -0.05, up2: KERB }) : strip(s0, s1, p, p, { up: KERB, up2: -0.05 }));
    flat.add(kerb, out ? strip(s0, s1, q, q, { up: KERB, up2: -0.5 }) : strip(s0, s1, q, q, { up: -0.5, up2: KERB }));
  }
  const road = (s: number) => spotAt(s).road;
  const at2 = (d: number) => () => d, lines = (s0: number, s1: number, d: (s: number) => number, w = 0.14) => flat.add(white, strip(s0, s1, (s) => d(s) - w / 2, (s) => d(s) + w / 2, { up: 0.012 }));
  if (!place.paved && !twoWay) lines(0, LAP, (s) => -spotAt(s).left + 0.35);
  else for (const [i, [, a]] of (place.paved ?? []).entries()) if (a < LAP) lines(a, place.paved![i + 1]?.[0] ?? LAP, (s) => -spotAt(s).left + 0.35);
  /** La mezzeria va disegnata una volta sola, e non negli slarghi. */
  const middle = (s: number) => !twoWay || (!wide(s) && spotAt(s).tx > 0);
  for (let s = 2 * Math.ceil(grit / 2); s < LAP; s += 2) if (!paved(s) && spotAt(s).right - road(s) < 0.3 && spotAt(s + 2).right - road(s + 2) < 0.3) lines(s, s + 2, (t) => road(t) - 0.35);
  for (let s = 8; s < LAP - 6; s += 9) if (!paved(s) && middle(s) && middle(s + 4) && !RAMPS.some((p) => s > p.s - 6 && s < p.s + p.long + 2)) lines(s, s + 4, at2(0));
  // Strisce pedonali, dove sono davvero.
  for (const s of place.zebra) for (let d = -spotAt(s).left + 0.8; d < road(s) - 0.9; d += 1) flat.add(white, strip(s, s + 2.6, at2(d), at2(d + 0.5), { up: 0.014 }));
  // Il traguardo a scacchi.
  const checks = std({ map: painted(256, 64, (c) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? "#f6f2e8" : "#1c1a1d"; c.fillRect(i * 16, j * 16, 16, 16); } }, own), ...decal });
  for (const s of STARTS) flat.add(checks, strip(s - 1.3, s + 1.3, L(-0.05), D(-0.05), { up: 0.02, across: 4, every: 1.3 }));
  for (let i = 0; i < 8; i++) { const row = floor(i / STARTS.length), s = gridAt(i, 8).start - 5 - row * 3.6 + 1.1, d = row % 2 ? 2 : -2; lines(s, s + 0.16, at2(d), 1.7); for (const k of [-0.85, 0.85]) lines(s - 0.9, s + 0.1, at2(d + k), 0.12); }

  // --- Turbo e rampe ---
  const arrows = painted(128, 256, (c) => {
    const g = c.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, "#e2571f"); g.addColorStop(1, "#ffb52e"); c.fillStyle = g; c.fillRect(0, 0, 128, 256);
    c.strokeStyle = "#fff3cf"; c.lineWidth = 17; c.lineJoin = "round";
    for (const y of [70, 148, 226]) { c.beginPath(); c.moveTo(22, y); c.lineTo(64, y - 44); c.lineTo(106, y); c.stroke(); }
    c.strokeStyle = "#7a2a10"; c.lineWidth = 7; c.strokeRect(3, 3, 122, 250);
  }, own);
  arrows.wrapT = THREE.RepeatWrapping;
  const turbo = keep(new THREE.MeshStandardMaterial({ map: arrows, emissive: "#ffffff", emissiveMap: arrows, emissiveIntensity: 0.55, roughness: 0.5, ...decal }));
  for (const p of PADS) flat.add(turbo, strip(p.s - PAD.long / 2, p.s + PAD.long / 2, at2(p.d - PAD.half), at2(p.d + PAD.half), { up: 0.03, every: 1 }));
  const chevron = std({ map: painted(256, 256, (c) => { c.fillStyle = "#f3eee2"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "#cf3a2e"; c.lineWidth = 34; for (const y of [90, 190, 290]) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y - 74); c.lineTo(256, y); c.stroke(); } grain(c, 256, 256, 3, 50, 0.1, 0.05); }, own) });
  for (const p of RAMPS) {
    if (twoWay && spotAt(p.s).tx < 0) continue;
    const pos: number[] = [], uv: number[] = [], m = 8, sides: number[] = [], suv: number[] = [];
    const up = (v: number) => (p.hump ? 1 - abs(2 * v - 1) : v);
    const top = (i: number, d: number) => { const q = spotAt(p.s + (p.long * i) / m, d); return [q.x, surface(q.x, q.z, { s: p.s + (p.long * i) / m - 1e-4, d: p.d }) + 0.02, q.z] as const; }, low = (i: number, d: number) => { const q = spotAt(p.s + (p.long * i) / m, d); return [q.x, ground(q.x, q.z) - 0.1, q.z] as const; };
    const [a, z] = [p.d - p.half, p.d + p.half];
    for (let i = 0; i < m; i++) {
      for (const [q, u, v] of [[top(i, a), 0, up(i / m)], [top(i, z), 1, up(i / m)], [top(i + 1, a), 0, up((i + 1) / m)], [top(i, z), 1, up(i / m)], [top(i + 1, z), 1, up((i + 1) / m)], [top(i + 1, a), 0, up((i + 1) / m)]] as const) { pos.push(...q); uv.push(u, v); }
      for (const d of [a, z]) { const [A, B, E, F] = [low(i, d), low(i + 1, d), top(i, d), top(i + 1, d)]; for (const q of d === z ? [A, E, B, B, E, F] : [A, B, E, B, F, E]) { sides.push(...q); suv.push(i / m, q[1]); } }
    }
    for (const q of [low(m, a), low(m, z), top(m, a), low(m, z), top(m, z), top(m, a)]) { sides.push(...q); suv.push(q[0], q[1]); }
    b.add(chevron, mesh(pos, uv)); b.add(planks, mesh(sides, suv));
  }

  // --- Dove c'è posto ---
  const plans = HOUSES.map((h) => { const xs = h.filter((_, i) => i % 2 === 1), zs = h.filter((_, i) => i && i % 2 === 0); return { pts: xs.map((x, i): P => [x, zs[i]]), x0: min(...xs), x1: max(...xs), z0: min(...zs), z1: max(...zs) }; });
  const beside = ([ax, az]: P, [bx, bz]: P, x: number, z: number) => { const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, u = max(0, min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); return hypot(ax + (bx - ax) * u - x, az + (bz - az) * u - z); };
  /** Lontano `m` metri da case e mura. */
  const clear = (x: number, z: number, m: number) => !plans.some(({ pts, x0, x1, z0, z1 }) => {
    if (x < x0 - m || x > x1 + m || z < z0 - m || z > z1 + m) return false;
    let odd = false;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; if (beside(p, q, x, z) < m) return true; if (p[1] > z !== q[1] > z && x < p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])) odd = !odd; }
    return odd;
  }) && !RAMPART.some((w) => { for (let i = 0; i < w.length - 2; i += 2) if (abs(w[i] - x) < 6 + m && abs(w[i + 1] - z) < 6 + m && beside([w[i], w[i + 1]], [w[i + 2], w[i + 3]], x, z) < m + 0.6) return true; return false; });

  // --- Barriere: transenne con gli striscioni sui rettilinei, gomme e frecce in curva ---
  const ADS: readonly (readonly [string, string, string])[] = [["BESTIA", "#1b2a4a", "#ffd54a"], [old ? "CORTONA" : "CAMUCIA", "#b8352c", "#fff3da"], ["MERCANTE IN FIERA", "#2f6b4f", "#fff3da"], [title, "#f4ead2", "#8d2f2b"], ["BILIARDO", "#14574a", "#ffe08a"], ["VALDICHIANA", "#d9912e", "#3a1d0c"], ["SPARATUTTO", "#3a2a4a", "#ff9d5c"], [old ? "TRASIMENO" : "CORTONA", "#f4ead2", "#31568f"]];
  const ads = std({ side: THREE.DoubleSide, map: painted(1024, 1024, (c) => ADS.forEach(([t, back, ink], i) => { c.fillStyle = back; c.fillRect(0, i * 128, 1024, 128); c.fillStyle = ink; c.font = "900 84px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; for (const x of t.length > 14 ? [512] : [256, 768]) c.fillText(t, x, i * 128 + 68, t.length > 14 ? 940 : 440); c.fillStyle = ink; c.fillRect(0, i * 128, 1024, 6); c.fillRect(0, i * 128 + 122, 1024, 6); }), own) });
  const signs = std({ side: THREE.DoubleSide, map: painted(256, 128, (c) => { c.fillStyle = "#cf3a2e"; c.fillRect(0, 0, 256, 128); c.fillStyle = "#fff8ea"; for (const x of [0, 128]) { c.beginPath(); c.moveTo(x + 24, 12); c.lineTo(x + 64, 12); c.lineTo(x + 108, 64); c.lineTo(x + 64, 116); c.lineTo(x + 24, 116); c.lineTo(x + 68, 64); c.fill(); } }, own) });
  const edge = (i: number, side: 1 | -1, out = 0.14): readonly [number, number, number] => { const p = spotAt((i * LAP) / n, 0), d = side < 0 ? -p.left - out : p.right + out, q = spotAt((i * LAP) / n, d); return [q.x, ground(q.x, q.z), q.z]; };
  const panel = (m: THREE.Material, a: readonly [number, number, number], z: readonly [number, number, number], y0: number, y1: number, [u0, v0, u1, v1]: UV) =>
    b.add(m, mesh([a[0], a[1] + y0, a[2], z[0], z[1] + y0, z[2], z[0], z[1] + y1, z[2], a[0], a[1] + y0, a[2], z[0], z[1] + y1, z[2], a[0], a[1] + y1, a[2]], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]));
  const tyre = new THREE.TorusGeometry(0.27, 0.13, 7, 12).rotateX(PI / 2);
  for (const side of twoWay ? ([1] as const) : ([-1, 1] as const)) for (let i = 0; i < n; i++) {
    const s = (i * LAP) / n, turn = bend(s - 9, 20), outer = turn * side < -0.5, inner = turn * side > 0.5, a = edge(i, side), z = edge(i + 1, side), yaw = atan2(z[0] - a[0], z[2] - a[2]), mid = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2, (a[2] + z[2]) / 2] as const, long = hypot(z[0] - a[0], z[2] - a[2]);
    // Nei vicoli il muro di casa fa già da barriera.
    const e = old && edge(i, side, 0.5), tight = !!e && !clear(e[0], e[2], 0.8);
    if (outer) {
      // All'esterno gomme impilate, e sopra le frecce che dicono da che parte si gira.
      for (let k = 0, m = max(1, round(long / 0.72)); k < m; k++) for (let y = 0; y < 2; y++) { const u = (k + 0.5) / m; b.add((i + k) % 4 < 2 ? (y ? red : rubber) : y ? pale : rubber, tyre.clone(), at(a[0] + (z[0] - a[0]) * u, a[1] + 0.13 + y * 0.26, a[2] + (z[2] - a[2]) * u)); }
      if (i % 2 === 0) { const [p, q] = [edge(i, side, tight ? 0.3 : 0.6), edge(i + 2, side, tight ? 0.3 : 0.6)]; panel(signs, p, q, 0.72, 1.42, side < 0 === turn > 0 ? [0, 0, 1, 1] : [0, 0, 1, 1]); for (const e of [p, q]) b.add(iron, box(0.07, 1.5, 0.07), at(e[0], e[1] + 0.7, e[2])); }
    } else if (inner) {
      b.add(straw, box(0.55, 0.6, max(0.4, long * 0.94)), at(mid[0], mid[1] + 0.3, mid[2], yaw));
    } else if (tight) {
      // Un vaso di gerani ogni tanto, contro al muro.
      if ((i + (side > 0 ? 4 : 0)) % 9 === 0) { const [x, y, z] = edge(i, side, 0.24); b.add(clay, new THREE.CylinderGeometry(0.21, 0.15, 0.36, 10), at(x, y + 0.2, z)); b.add(green, new THREE.IcosahedronGeometry(0.26, 1), at(x, y + 0.5, z, i, 0, 0, 1, 0.75, 1)); for (let k = 0; k < 6; k++) b.add(k % 3 ? red : pale, new THREE.IcosahedronGeometry(0.07, 0), at(x + sin(k * 1.05 + i) * 0.2, y + 0.58 + (k % 2) * 0.1, z + cos(k * 1.05 + i) * 0.2)); }
    } else {
      const k = floor(i / 4), ad = (k * 3 + (side > 0 ? 1 : 5)) % 8, u = (i % 4) / 4;
      // Visto da chi corre: a sinistra si legge nel verso di marcia, a destra al contrario.
      if (k % 5 !== 4) panel(ads, a, z, 0.16, 0.84, side < 0 ? [u, 1 - (ad + 1) / 8, u + 0.25, 1 - ad / 8] : [1 - u, 1 - (ad + 1) / 8, 0.75 - u, 1 - ad / 8]);
      else for (let j = 0; j < 7; j++) b.add(steel, box(0.025, 0.7, 0.025), at(a[0] + ((z[0] - a[0]) * (j + 0.5)) / 7, mid[1] + 0.5, a[2] + ((z[2] - a[2]) * (j + 0.5)) / 7));
      const lean = atan2(z[1] - a[1], long);
      b.add(steel, box(0.05, 0.05, long + 0.03), at(mid[0], mid[1] + 0.9, mid[2], yaw, -lean));
      b.add(steel, box(0.05, 0.94, 0.05), at(a[0], a[1] + 0.45, a[2]));
      if (i % 2 === 0) b.add(steel, box(0.6, 0.04, 0.06), at(a[0], a[1] + 0.03 + KERB, a[2], yaw));
    }
  }

  // --- Case ---
  const zones = new Map<string, Batch>(), zone = (x: number, z: number) => { const k = `${floor(x / 130)},${floor(z / 130)}`; return zones.get(k) ?? zones.set(k, new Batch()).get(k)!; };
  /** Una parete che guarda la strada: p è la sua sinistra per chi la guarda. */
  interface Wall { p: P; q: P; out: P; root: number; tall: number; near: number; /** I negozi: quale, dove (metri da p), quanto largo. */ shops: { i: number; u: number; w: number }[] }
  const fronts: Wall[] = [];
  const houses = HOUSES.map((h) => {
    const raw: P[] = []; for (let i = 1; i < h.length; i += 2) raw.push([h[i], h[i + 1]]);
    const high = h[0], pts = raw.reduce((m, [x, z], i) => { const [a, c] = raw[(i + 1) % raw.length]; return m + x * c - a * z; }, 0) < 0 ? [...raw].reverse() : raw;
    const root = pts.reduce((m, p) => m + ground(...p), 0) / pts.length, tall = max(2.9, min(3.5, high / max(1, round(high / 3.1)))), walls = pts.map((p, i) => {
      // Con questo verso la casa sta a destra di chi va da p a q: da fuori il muro si legge da q a p.
      const q = pts[(i + 1) % pts.length], long = hypot(q[0] - p[0], q[1] - p[1]) || 1, out: P = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long], c = mixed(p, q, 0.5), e = spotAt(locate(...c).s);
      return { wall: { p: q, q: p, out, root, tall, near: hypot(c[0] - e.x, c[1] - e.z), shops: [] } as Wall, sees: out[0] * (e.x - c[0]) + out[1] * (e.z - c[1]) > 0 };
    });
    for (const { wall, sees } of walls) if (sees && wall.near < 46 && hypot(wall.q[0] - wall.p[0], wall.q[1] - wall.p[1]) > 1.6) fronts.push(wall);
    return { high, pts, root, tall, walls };
  });
  // Ogni negozio vero sulla parete più vicina al suo posto che guarda la pista; chi è più vicino sceglie per primo.
  const places = SHOPS.flatMap(([, , x, z], i) => fronts.flatMap((w) => {
    // Dalla sua parte della strada, sempre: i pari restano tra i pari.
    if (locate(x, z).d * locate(...mixed(w.p, w.q, 0.5)).d < 0) return [];
    const l = hypot(w.q[0] - w.p[0], w.q[1] - w.p[1]), t = ((x - w.p[0]) * (w.q[0] - w.p[0]) + (z - w.p[1]) * (w.q[1] - w.p[1])) / l, u = max(1.9, min(l - 1.9, t)), c = mixed(w.p, w.q, u / l), off = hypot(c[0] - x, c[1] - z);
    return l < 3.8 || off > 24 ? [] : [{ i, w, l, t: u, far: off + w.near * 0.25 }];
  })).sort((a, c) => a.far - c.far), placed = new Set<number>();
  for (const { i, w, l, t } of places) {
    if (placed.has(i)) continue;
    // Se il posto è preso si scala di lato, dove c'è ancora parete.
    const free = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((k) => t + k).find((u) => u >= 1.9 && u <= l - 1.9 && w.shops.every((o) => abs(o.u - u) >= 3.9));
    if (free === undefined) continue;
    placed.add(i); w.shops.push({ i, u: free, w: 0 });
  }
  for (const w of fronts) { const l = hypot(w.q[0] - w.p[0], w.q[1] - w.p[1]); for (const o of w.shops) o.w = min(5.8, 2 * o.u - 0.2, 2 * (l - o.u) - 0.2, ...w.shops.filter((x) => x !== o).map((x) => abs(x.u - o.u) - 0.15)); }
  /** Una parete di centro storico: il piano terra segue la salita, le finestre stanno in fila con il tetto. */
  const alley = (t: Batch, stone: Stone, p: P, q: P, out: P, top: number, tall: number, bays: number, main: boolean, shops: Wall["shops"], d: () => number) => {
    const long = hypot(q[0] - p[0], q[1] - p[1]), none = cellOf(stone, "cieca");
    const piece = (a: P, z: P, y0: number, y1: number, cell: Cell) => { const [u0, v0, u1, v1] = cellOf(stone, cell); t.add(face, quad(a, z, y0, y1, [u0, v0, u1, v0 + (v1 - v0) * min(1, (y1 - y0) / tall)])); };
    for (let k = 0; k < bays; k++) {
      const [a, z] = [mixed(p, q, k / bays), mixed(p, q, (k + 1) / bays)], c = mixed(a, z, 0.5), g = ground(c[0] + out[0] * 0.3, c[1] + out[1] * 0.3), low = min(ground(...a), ground(...z), g) - 0.5, middle = ((k + 0.5) * long) / bays;
      const here = shops.some((o) => abs(o.u - middle) < o.w / 2 + long / bays / 2 - 0.5), busy = main && old!.trade(locate(...c).s), roll = d();
      const door: Cell = here ? "cieca" : busy ? (roll < 0.16 ? "bottega" : roll < 0.44 ? "vetrina" : roll < 0.66 ? "portone" : roll < 0.78 ? "chiusa" : "cieca") : roll < (main ? 0.24 : 0.12) ? "portone" : roll < 0.5 ? "chiusa" : roll < 0.58 ? "spenta" : "cieca";
      t.add(face, quad(a, z, low, g, none));
      if (top < g + tall * 0.9) { if (top > g) piece(a, z, g, top, "cieca"); continue; }
      const rows = floor((top - g) / tall - 0.9), first = top - rows * tall;
      piece(a, z, g, min(first, g + tall), door);
      if (first > g + tall + 0.02) piece(a, z, g + tall, first, "cieca");
      for (let y = 0; y < rows; y++) { const o = d(); piece(a, z, first + y * tall, first + (y + 1) * tall, o < 0.22 ? "accesa" : o < 0.55 ? "spenta" : o < 0.8 ? "chiusa" : o < 0.83 && main ? "nicchia" : "cieca"); }
    }
  };
  houses.forEach(({ high, pts, root, tall, walls }, index) => {
    const d = dice((index + 3) * 131), mid: P = [pts.reduce((m, p) => m + p[0], 0) / pts.length, pts.reduce((m, p) => m + p[1], 0) / pts.length];
    const paint: Paint = PAINTS[floor(d() * PAINTS.length)], t = zone(...mid), stone = OLD[(index * 7 + abs(floor(mid[0] / 9))) % OLD.length], coat = around.coats[old ? COAT_OLD[stone] : COAT[paint]], blank = () => (old ? cellOf(stone, "cieca") : bayOf(paint, "cieca")), base = min(...pts.map((p) => ground(...p))) - 0.4, floors = max(1, round(high / tall)), top = root + floors * tall;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], long = hypot(q[0] - p[0], q[1] - p[1]), { wall: { out, near, shops }, sees } = walls[i], bays = max(1, round(long / 3.2));
      if (long < 0.3) return;
      if (near > 75 && long > 3) { t.add(face, quad(q, p, base, root, blank())); t.add(coat, quad(q, p, root, top, [0, 0, round(long / 3.5) / 2, floors / 2])); return; }
      if (near > 75 || long < 1.6) { t.add(face, quad(q, p, base, top, blank())); return; }
      if (old) { alley(t, stone, q, p, out, top, tall, bays, sees && near < 22, shops, d); return; }
      if (base < root) t.add(face, quad(q, p, base, root, blank()));
      const balcony = d() < 0.6 ? floor(d() * bays) : -1, main = sees && near < 22;
      for (let y = 0; y < floors; y++) for (let k = 0; k < bays; k++) {
        const roll = d(), [a, z] = [mixed(q, p, k / bays), mixed(q, p, (k + 1) / bays)], y0 = root + y * tall, open = y > 0 && main && (k === balcony || k === balcony + 2) && (y > 1 || !shops.some((o) => abs(o.u - ((k + 0.5) * long) / bays) < o.w / 2 + 1));
        const middle = ((k + 0.5) * long) / bays, here = shops.some((o) => abs(o.u - middle) < o.w / 2 + long / bays / 2 - 0.5);
        const what: Bay = y === 0 ? (here ? "cieca" : main && shops.length && roll < 0.3 ? "portone" : roll < 0.22 ? "portone" : roll < 0.38 ? "garage" : roll < 0.72 ? "persiane" : "cieca") : open ? "portafinestra" : roll < 0.3 ? "accesa" : roll < 0.68 ? "persiane" : roll < 0.9 ? "tapparella" : "cieca";
        t.add(face, quad(a, z, y0, y0 + tall, bayOf(paint, what)));
        if (!open) continue;
        // Il balcone: soletta, ringhiera e qualche geranio.
        const m = mixed(a, z, 0.5), turn = atan2(out[0], out[1]), w = long / bays - 0.3, on = (x: number, h: number, o: number) => at(m[0], y0 + h, m[1], turn).multiply(at(x, 0, o));
        t.add(plaster, box(w, 0.16, 1), on(0, 0.02, 0.5));
        t.add(rail, box(w, 0.05, 0.05), on(0, 1, 0.95));
        for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) t.add(rail, box(0.05, 0.05, 0.95), on(x, 1, 0.48));
        for (let j = 0, e = round(w / 0.24); j <= e; j++) t.add(rail, box(0.025, 0.95, 0.025), on(-w / 2 + 0.03 + ((w - 0.06) * j) / e, 0.52, 0.95));
        if (roll < 0.5) for (let j = 0; j < 4; j++) t.add(j % 2 ? red : green, new THREE.IcosahedronGeometry(0.15, 0), on(-w / 2 + 0.3 + j * 0.28, 1.05, 0.95));
      }
    });
    // Il tetto: a padiglione con il colmo se la casa è un rettangolo, se no falde verso il mezzo. La gronda sporge.
    const eave = pts.map((p): P => { const l = hypot(p[0] - mid[0], p[1] - mid[1]) || 1; return [p[0] + ((p[0] - mid[0]) / l) * 0.6, p[1] + ((p[1] - mid[1]) / l) * 0.6]; }), span4 = (i: number) => hypot(eave[(i + 1) % 4][0] - eave[i][0], eave[(i + 1) % 4][1] - eave[i][1]);
    const slope = (list: readonly (readonly [number, number, number])[], p: P, q: P) => { const l = hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / l, uz = (q[1] - p[1]) / l; t.add(tiled, mesh(list.flat(), list.flatMap(([x, , z]) => [(x - p[0]) * ux + (z - p[1]) * uz, abs(-(x - p[0]) * uz + (z - p[1]) * ux)]))); };
    const kind = ROOFS[index], tiled = kind === "b" ? tilesOld : kind === "c" ? tilesDark : tiles;
    if (kind === "p" || kind === "g") {
      // Piano, o di lamiera: si vede così anche dall'alto.
      t.add(kind === "p" ? flatPale : flatGrey, new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)))).rotateX(PI / 2), at(0, top + 0.05));
      pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], l = hypot(q[0] - p[0], q[1] - p[1]), c = mixed(p, q, 0.5); if (l > 0.5) t.add(plaster, box(l + 0.2, 0.7, 0.24), at(c[0], top + 0.25, c[1], atan2(-(q[1] - p[1]), q[0] - p[0]))); });
      return;
    }
    if (pts.length === 4) {
      const first = span4(0) >= span4(1) ? 0 : 1, e = (i: number) => eave[(first + i) % 4], short = min(span4(0), span4(1)), lng = max(span4(0), span4(1)), k = min(0.49, short / 2 / lng), peak = top + short * 0.2;
      const r0 = mixed(mixed(e(0), e(3), 0.5), mixed(e(1), e(2), 0.5), k), r1 = mixed(mixed(e(0), e(3), 0.5), mixed(e(1), e(2), 0.5), 1 - k), E = (p: P) => [p[0], top, p[1]] as const, R = (p: P) => [p[0], peak, p[1]] as const;
      slope([E(e(0)), R(r1), E(e(1)), E(e(0)), R(r0), R(r1)], e(0), e(1)); slope([E(e(2)), R(r0), E(e(3)), E(e(2)), R(r1), R(r0)], e(2), e(3));
      slope([E(e(1)), R(r1), E(e(2))], e(1), e(2)); slope([E(e(3)), R(r0), E(e(0))], e(3), e(0));
    } else eave.forEach((p, i) => { const q = eave[(i + 1) % eave.length]; slope([[p[0], top, p[1]], [mid[0], top + 1.6, mid[1]], [q[0], top, q[1]]], p, q); });
    eave.forEach((p, i) => { const q = eave[(i + 1) % eave.length], l = hypot(q[0] - p[0], q[1] - p[1]), c = mixed(p, q, 0.5); if (locate(...c) && l > 1) t.add(plaster, box(l, 0.2, 0.5), at(c[0], top - 0.08, c[1], atan2(-(q[1] - p[1]), q[0] - p[0]))); });
    if (d() < 0.7) { const c = mixed(mid, pts[0], 0.35); t.add(rock, box(0.6, 1.6, 0.6), at(c[0], top + 1.5, c[1], d() * 3)); t.add(tiles, box(0.85, 0.1, 0.85), at(c[0], top + 2.35, c[1])); }
  });

  // --- Insegne: i negozi veri, al loro posto ---
  const art = shopArt(own, SHOPS), { frontOf, plateOf, bladeOf, clothOf } = art, shown = (map: THREE.Texture, glow: number, o: THREE.MeshStandardMaterialParameters = {}) => std({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow, roughness: 0.6, ...o });
  const plate = shown(art.plates, 0.4), blade = shown(art.blades, 0.4), front = shown(art.windows, 0.3, { roughness: 0.35 }), awning = shown(art.cloth, 0.08, { side: THREE.DoubleSide, roughness: 0.9 }), sign5 = keep(new THREE.MeshBasicMaterial({ color: "#3fe07a" }));
  const card = (w: number, h: number, [u0, v0, u1, v1]: UV) => mesh([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]);
  for (const { p, q, out, root, tall, shops } of fronts) for (const { i, u, w } of shops) {
    const c = mixed(p, q, u / hypot(q[0] - p[0], q[1] - p[1])), y = old ? ground(c[0] + out[0] * 0.3, c[1] + out[1] * 0.3) : max(root, ground(c[0] + out[0], c[1] + out[1])), on = (a: number, h: number, o: number, ry = 0) => at(c[0], y + h, c[1], atan2(out[0], out[1])).multiply(at(a, 0, o, ry)), high = tall - 0.62, drape = clothOf(i);
    b.add(dark, box(w, high, 0.1), on(0, high / 2, 0.03)); flat.add(front, card(w, high, frontOf(i)), on(0, high / 2, 0.1));
    b.add(dark, box(w + 0.1, 1.02, 0.2), on(0, tall - 0.06, 0.1)); flat.add(plate, card(w, 0.94, plateOf(i)), on(0, tall - 0.06, 0.21));
    if (drape) {
      const [u0, v0, u1, v1] = drape, e = w / 2 - 0.1, [a, z] = [0.2, old ? 0.85 : 1.25], [hi, lo] = [0, -0.42];
      b.add(awning, mesh([-e, lo, z, e, lo, z, e, hi, a, -e, lo, z, e, hi, a, -e, hi, a, -e, lo - 0.24, z, e, lo - 0.24, z, e, lo, z, -e, lo - 0.24, z, e, lo, z, -e, lo, z], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1, u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]), on(0, high, 0));
    }
    // A bandiera: di taglio sulla strada, si legge arrivando da tutte e due le parti.
    const side = w / 2 - 0.25, up = tall + 1.35;
    b.add(iron, box(0.05, 0.05, 1.6), on(side, up + 0.74, 0.8)); b.add(dark, box(0.1, 1.36, 1.36), on(side, up, 0.92));
    for (const k of [-1, 1]) flat.add(blade, card(1.3, 1.3, bladeOf(i)), on(side + k * 0.06, up, 0.92, (k * PI) / 2));
    if (SHOPS[i][1] === "pharmacy") for (const [h, o] of [[1.1, 0.36], [0.36, 1.1]]) flat.add(sign5, box(0.16, h, o), on(-side, up, 0.85));
  }

  // --- Le targhe delle vie, sulla prima casa che c'è ---
  const names = [...new Set(STREETS.map(([, n]) => n))], marble = std({ map: painted(1024, names.length * 192, (c) => names.forEach((n, i) => {
    c.fillStyle = "#f1ede2"; c.fillRect(0, i * 192, 1024, 192); grain(c, 1024, names.length * 192, 3, 8, 0.04, 0.03); c.strokeStyle = "#2b3d5c"; c.lineWidth = 8; c.strokeRect(14, i * 192 + 14, 996, 164);
    c.fillStyle = "#1f2f4d"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 92px Georgia, serif"; c.fillText(n.toLocaleUpperCase("it"), 512, i * 192 + 102, 930);
  }), own), roughness: 0.5 });
  STREETS.forEach(([from, n], k) => {
    const to = STREETS[k + 1]?.[0] ?? LAP, row = names.indexOf(n);
    for (let s = from + 14, last = -99; s < to - 10; s += 4) {
      if (s - last < 120) continue;
      const e = spotAt(s);
      let best: { w: Wall; c: P; far: number } | null = null;
      for (const w of fronts) for (const m of [1.4, hypot(w.q[0] - w.p[0], w.q[1] - w.p[1]) - 1.4]) {
        const l = hypot(w.q[0] - w.p[0], w.q[1] - w.p[1]), c = mixed(w.p, w.q, m / l), far = hypot(c[0] - e.x, c[1] - e.z);
        if (l > 3 && far < (best?.far ?? 19) && abs(w.out[0] * e.tx + w.out[1] * e.tz) < 0.5 && w.shops.every((o) => abs(o.u - m) > o.w / 2 + 1.4)) best = { w, c, far };
      }
      if (!best) continue;
      last = s; const { w, c } = best, m = at(c[0] + w.out[0] * 0.08, (old ? ground(c[0] + w.out[0], c[1] + w.out[1]) : w.root) + w.tall - 0.25, c[1] + w.out[1] * 0.08, atan2(w.out[0], w.out[1]));
      b.add(dark, box(2.5, 0.52, 0.06), m); flat.add(marble, card(2.44, 0.46, [0, 1 - (row + 1) / names.length, 1, 1 - row / names.length]), m.clone().multiply(at(0, 0, 0.04)));
    }
  });

  // --- Lampioni lungo la strada ---
  for (let s = 14, k = 0; s < LAP; s += 27, k++) {
    const side = k % 2 || twoWay ? 1 : -1, kind = place.lamp(s), e = spotAt(s), off = kind === "lanterna" ? 0.35 : 1.3, d = side < 0 ? -e.left - off : e.right + off, p = spotAt(s, d), y = ground(p.x, p.z), m = at(p.x, y, p.z, atan2(-side * -e.tz, -side * e.tx));
    if (kind === "lanterna") {
      // Lanterne di ferro: appese al muro dove c'è una casa, su un palo dove non c'è.
      const wall = Array.from({ length: 14 }, (_, k) => 0.2 * k).find((u) => { const q = spotAt(s, d + side * u); return !clear(q.x, q.z, 0.12); }), up = wall === undefined ? 3.5 : 4.3, out = wall === undefined ? 0 : 0.95 - wall, on = (x: number, h: number, z: number, ...v: number[]) => m.clone().multiply(at(x, h, z, ...v));
      if (wall === undefined) { b.add(iron, new THREE.CylinderGeometry(0.05, 0.08, up, 8), on(0, up / 2, 0)); b.add(iron, new THREE.CylinderGeometry(0.14, 0.18, 0.5, 8), on(0, 0.25, 0)); }
      else { b.add(iron, box(0.05, 0.05, 1), on(0, up + 0.75, 0.45 - wall)); b.add(iron, box(0.04, 0.7, 0.04), on(0, up + 0.5, 0.22 - wall, 0, 0.6)); b.add(iron, box(0.03, 0.18, 0.03), on(0, up + 0.66, out)); }
      flat.add(glowing, new THREE.CylinderGeometry(0.17, 0.11, 0.42, 6), on(0, up + 0.24, out)); b.add(iron, new THREE.ConeGeometry(0.24, 0.2, 6), on(0, up + 0.55, out)); b.add(iron, new THREE.CylinderGeometry(0.13, 0.13, 0.05, 6), on(0, up + 0.01, out));
      continue;
    }
    // In centro quelli neri con i globi, come in piazza Sergardi; fuori quelli stradali.
    if (kind === "globi") {
      b.add(iron, new THREE.CylinderGeometry(0.06, 0.1, 4.3, 10), m.clone().multiply(at(0, 2.15, 0))); b.add(iron, new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10), m.clone().multiply(at(0, 0.35, 0))); b.add(iron, box(1.3, 0.06, 0.06), m.clone().multiply(at(0, 4.1, 0)));
      for (const k of [-0.62, 0.62]) { flat.add(glowing, new THREE.SphereGeometry(0.26, 16, 12), m.clone().multiply(at(k, 4.42, 0))); b.add(iron, new THREE.SphereGeometry(0.29, 16, 6, 0, PI * 2, 0, PI / 2), m.clone().multiply(at(k, 4.45, 0))); }
      continue;
    }
    b.add(iron, new THREE.CylinderGeometry(0.05, 0.09, 5.4, 8), m.clone().multiply(at(0, 2.7, 0)));
    b.add(iron, box(0.06, 0.06, 1.3), m.clone().multiply(at(0, 5.35, 0.6)));
    b.add(iron, box(0.3, 0.1, 0.6), m.clone().multiply(at(0, 5.33, 1.3))); flat.add(glowing, box(0.22, 0.03, 0.48), m.clone().multiply(at(0, 5.27, 1.3)));
  }

  // --- Rotatorie ---
  ROUNDS.forEach(({ x, z, r: R }, i) => {
    const y = ground(x, z);
    b.add(kerb, new THREE.CylinderGeometry(R, R + 0.05, 0.5, 48), at(x, y - 0.02, z));
    for (let k = 0, m = round(R * 5); k < m; k++) { const a = (k / m) * PI * 2; b.add(k % 2 ? red : pale, box(0.12, 0.24, (PI * 2 * R) / m), at(x + sin(a) * (R + 0.02), y + 0.17, z + cos(a) * (R + 0.02), a)); }
    b.add(green, new THREE.SphereGeometry(R * 1.35, 32, 10, 0, PI * 2, 0, 0.7), at(x, y + 0.24 - R * 1.35 * 0.77 + (i ? 0.1 : 0.3), z));
    const petals = [red, pale, std({ color: "#f2c13a" })];
    for (let k = 0, m = i ? 14 : 60; k < m; k++) { const a = (k / m) * PI * 2, q = R * (k % 2 ? 0.86 : 0.76); b.add(petals[k % 3], new THREE.IcosahedronGeometry(0.17, 0), at(x + sin(a) * q, y + 0.5 + (i ? 0.02 : 0.15), z + cos(a) * q)); }
  });

  // --- L'arco della partenza, uno per griglia ---
  const arch = (s0: number) => {
    const gate = spotAt(s0), gy = ground(gate.x, gate.z), across = gate.left + gate.right + 1.6, span0 = (gate.right - gate.left) / 2, frame = at(gate.x, gy, gate.z, gate.yaw + PI), gatex = -span0;
    const banner = (c: C) => { c.fillStyle = "#1b2a4a"; c.fillRect(0, 0, 1024, 160); for (let i = 0; i < 64; i++) for (const y of [0, 144]) { c.fillStyle = (i + (y ? 1 : 0)) % 2 ? "#f6f2e8" : "#1c1a1d"; c.fillRect(i * 16, y, 16, 16); } c.fillStyle = "#ffd54a"; c.font = "900 66px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("KARTMUCIA", 512, 58); c.fillStyle = "#fff3da"; c.font = "800 38px system-ui, sans-serif"; c.fillText(title, 512, 116); };
    const sheet = painted(1024, 160, banner, own), cloth = std({ map: sheet, emissive: "#ffffff", emissiveMap: sheet, emissiveIntensity: 0.25 });
    for (const k of [-1, 1]) { b.add(steel, box(0.5, GATE + 2.1, 0.5), frame.clone().multiply(at(gatex + (k * across) / 2, GATE / 2 + 1.05, 0))); for (let i = 0; i < 8; i++) b.add(i % 2 ? red : pale, box(0.6, 1, 0.6), frame.clone().multiply(at(gatex + (k * across) / 2, 0.55 + i, 0))); }
    b.add(steel, box(across, 2, 0.34), frame.clone().multiply(at(gatex, GATE + 1.88, 0)));
    for (const k of [0, PI]) flat.add(cloth, new THREE.PlaneGeometry(across - 0.6, 1.8), frame.clone().multiply(at(gatex, GATE + 1.88, 0, k)).multiply(at(0, 0, 0.19)));
    const lamps = Array.from({ length: 3 }, (_, i) => { const m = new THREE.Mesh(keep(new THREE.SphereGeometry(0.27, 20, 14)), keep(new THREE.MeshBasicMaterial({ color: "#3a1512" }))); m.applyMatrix4(frame.clone().multiply(at(gatex + (i - 1) * 0.85, GATE + 0.43, 0.1))); group.add(m); return m; });
    b.add(dark, box(2.9, 0.85, 0.4), frame.clone().multiply(at(gatex, GATE + 0.43, -0.08)));
    return lamps;
  };
  const lamps = STARTS.map(arch);

  // --- Auto parcheggiate, dove fuori dalle barriere c'è posto ---
  const coats = ["#c9d2d6", "#b8352c", "#31568f", "#f1ead8", "#5a6a60", "#d9912e"].map((color) => std({ color, roughness: 0.35, metalness: 0.25 })), window0 = std({ color: "#26323c", roughness: 0.2 });
  for (let s = 20, k = 0; s < LAP; s += 5.6, k++) for (const side of [-1, 1]) {
    const e = spotAt(s), d = side < 0 ? -e.left - 2.9 : e.right + 2.9, p = spotAt(s, d);
    if (r() < 0.45 || e.right - e.road > 0.5 || abs(bend(s - 10, 20)) > 0.4 || !clear(p.x, p.z, 1.3) || TREES.some(([x, z]) => hypot(x - p.x, z - p.z) < 2.6) || !place.cars(s, side)) continue;
    const m = at(p.x, ground(p.x, p.z) + 0.02, p.z, e.yaw + (r() < 0.5 ? 0 : PI)), coat = coats[floor(r() * coats.length)], on = (x: number, y: number, z: number, rz = 0) => m.clone().multiply(at(x, y, z, 0, 0, rz));
    const shape = new THREE.Shape([[-1.75, 0.32], [1.75, 0.32], [1.78, 0.78], [1.15, 0.92], [0.72, 1.42], [-1.25, 1.45], [-1.72, 0.95]].map(([x, y]) => new THREE.Vector2(x, y))), pane = new THREE.Shape([[1.02, 0.95], [0.68, 1.34], [-1.18, 1.36], [-1.5, 0.97]].map(([x, y]) => new THREE.Vector2(x, y)));
    b.add(coat, new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), m.clone().multiply(at(-0.75, 0, 0, PI / 2)).multiply(at(0, 0, 0)));
    b.add(window0, new THREE.ExtrudeGeometry(pane, { depth: 1.64, bevelEnabled: false }), m.clone().multiply(at(-0.82, 0, 0, PI / 2)));
    for (const x of [-0.72, 0.72]) for (const z of [-1.05, 1.1]) b.add(rubber, new THREE.CylinderGeometry(0.31, 0.31, 0.2, 14), on(x, 0.31, z, PI / 2));
  }

  // --- Bandierine da una casa all'altra ---
  const flags = ["#3f86dd", "#d9463f", "#f2c13a", "#2f8a5a"].map((color) => std({ color, side: THREE.DoubleSide }));
  for (const s of place.flags) {
    const e = spotAt(s), [p, q] = [spotAt(s - 2, -e.left - WALK - 0.3), spotAt(s + 2, e.right + WALK + 0.3)], y = ground(e.x, e.z) + 7, turn = atan2(-(q.z - p.z), q.x - p.x), m = 22;
    const pts = Array.from({ length: m + 1 }, (_, i) => new THREE.Vector3(p.x + ((q.x - p.x) * i) / m, y - 1.1 * (1 - ((2 * i) / m - 1) ** 2), p.z + ((q.z - p.z) * i) / m));
    flat.add(iron, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), m, 0.015, 4));
    pts.slice(1, -1).forEach((v, i) => flat.add(flags[i % 4], new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.24, 0), new THREE.Vector2(0.24, 0), new THREE.Vector2(0, -0.5)])), at(v.x, v.y, v.z, turn)));
  }

  // --- Alberi: uno stampo per tipo, ripetuto; a zone, così quelli fuori vista non si disegnano ---
  const bark = new THREE.Color("#6b4a2f"), painted3 = (list: readonly (readonly [THREE.BufferGeometry, THREE.Matrix4, THREE.Color])[]) => {
    const pos: number[] = [], nor: number[] = [], col: number[] = [];
    for (const [g0, m, color] of list) { const g = (g0.index ? g0.toNonIndexed() : g0).applyMatrix4(m), p = g.attributes.position, q = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); const k = 0.82 + 0.3 * max(0, q.getY(i)); col.push(color.r * k, color.g * k, color.b * k); } }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return g;
  };
  const ball = (q: number) => new THREE.IcosahedronGeometry(q, 1), leaf = (h: number, l: number) => new THREE.Color().setHSL(h / 360, 0.36, l / 100);
  const KINDS = {
    frondoso: painted3([[new THREE.CylinderGeometry(0.13, 0.22, 2.4, 7), at(0, 1.2, 0), bark], [ball(1.5), at(0, 3.5, 0, 0, 0, 0, 1, 0.9, 1), leaf(88, 30)], [ball(1.1), at(1, 2.9, 0.4), leaf(80, 34)], [ball(1.15), at(-0.8, 3, -0.7), leaf(95, 27)], [ball(0.95), at(0.1, 4.5, 0.1), leaf(76, 38)]]),
    pino: painted3([[new THREE.CylinderGeometry(0.15, 0.26, 6.4, 7), at(0, 3.2, 0), bark], [ball(1.9), at(0, 6.8, 0, 0, 0, 0, 1.15, 0.42, 1.15), leaf(104, 24)], [ball(1.3), at(1.2, 6.4, 0.5, 0, 0, 0, 1.1, 0.42, 1.1), leaf(96, 28)], [ball(1.3), at(-1.1, 6.5, -0.7, 0, 0, 0, 1.1, 0.42, 1.1), leaf(110, 22)], [ball(1.2), at(0.1, 7.3, 0, 0, 0, 0, 1, 0.4, 1), leaf(90, 32)]]),
    cipresso: painted3([[new THREE.CylinderGeometry(0.1, 0.16, 1, 6), at(0, 0.5, 0), bark], [new THREE.SphereGeometry(0.85, 10, 9), at(0, 4, 0, 0, 0, 0, 1, 4.1, 1), leaf(112, 21)]]),
    // Quelli alti del viale: il tronco nudo, e la chioma larga che passa sopra la strada.
    viale: painted3([[new THREE.CylinderGeometry(0.15, 0.3, 7.2, 8), at(0, 3.6, 0), new THREE.Color("#6f6354")], [ball(3.1), at(0, 10.2, 0, 0, 0, 0, 1.1, 0.72, 1.1), leaf(92, 27)], ...[0, 1, 2, 3, 4, 5].map((k) => { const a = k * 1.047; return [ball(2.25 + (k % 3) * 0.2), at(sin(a) * 2.9, 8.5 + (k % 2) * 0.7, cos(a) * 2.9, a, 0, 0, 1.05, 0.68, 1.05), leaf(80 + (k % 4) * 7, 25 + (k % 3) * 4)] as const; })]),
    // Il cedro del Libano, l'Alberone: piani larghi e piatti di verde azzurro.
    cedro: painted3([[new THREE.CylinderGeometry(0.5, 1.05, 13, 10), at(0, 6.5, 0), new THREE.Color("#5f554a")], ...[[0, 8, 0, 5.4], [4.6, 8.6, 1.4, 4.6], [-4.4, 8.2, 2, 4.8], [0.6, 8.9, -5, 4.5], [-1.4, 9.4, 5.2, 4], [2.6, 11, -1.6, 4.6], [-2.8, 11.5, -0.8, 4.2], [0.4, 13.4, 0.8, 3.9], [0, 15.2, 0, 2.4]].map(([x, y, z, q], k) => [ball(q), at(x, y, z, k, 0, 0, 1, 0.2, 1), leaf(146 + (k % 3) * 6, 21 + (k % 4) * 2)] as const)]),
    macchia: painted3([[new THREE.CylinderGeometry(0.12, 0.2, 2.4, 5), at(0, 1.2, 0), bark], [new THREE.IcosahedronGeometry(1.9, 1), at(0, 3.4, 0, 0, 0, 0, 1, 0.9, 1), leaf(90, 27)], [new THREE.IcosahedronGeometry(1.3, 0), at(0.7, 4.3, 0.5), leaf(80, 33)]]),
  };
  const bush = std({ vertexColors: true, flatShading: true }), groves = new Map<string, THREE.Matrix4[]>();
  [...TREES, ...(place.trees?.(clear) ?? [])].forEach(([x, z, k], i) => {
    const e = locate(x, z), off = hypot(x - spotAt(e.s).x, z - spotAt(e.s).z), kind = place.tree(x, z, i, off, k);
    if (!kind) return;
    const size = place.size ? place.size(kind, k, r()) : (k / 2) * (0.85 + r() * 0.45) * (off < 11 ? 0.72 : 1), key = `${kind}|${floor(x / 90)}|${floor(z / 90)}`;
    groves.set(key, [...(groves.get(key) ?? []), at(x, ground(x, z) + rise(x, z) - 0.15, z, r() * 6, 0, 0, size, size * (0.9 + r() * 0.25), size)]);
  });
  // Quello che c'è solo qui.
  place.scenery({ own, track, group, b, flat, std, clear, plant: (kind, m) => void groves.set(`${kind}|qui`, [...(groves.get(`${kind}|qui`) ?? []), m]), paint: { face, glowing, iron, steel, plaster, rock, wood, red, pale, green, dark, tiles, slab } });
  group.add(b.build(own), flat.build(own, { cast: false }), ...[...zones.values()].map((x) => x.build(own)));
  for (const [key, list] of groves) { const m = new THREE.InstancedMesh(KINDS[key.split("|")[0] as TreeKind], bush, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); keep(m); group.add(m); }

  // --- Le colline, e il paese là in fondo ---
  const far = (x: number, z: number) => { const { rows, step } = HILLS, u = max(0, min(rows[0].length - 1.001, (x - HILLS.x) / step)), v = max(0, min(rows.length - 1.001, (z - HILLS.z) / step)), i = floor(u), j = floor(v), a = u - i, c = v - j; return (rows[j][i] * (1 - a) + rows[j][i + 1] * a) * (1 - c) + (rows[j + 1][i] * (1 - a) + rows[j + 1][i + 1] * a) * c; };
  const hills = keep(new THREE.PlaneGeometry(1, 1, HILLS.rows[0].length - 1, HILLS.rows.length - 1)), hp = hills.attributes.position, hu = hills.attributes.uv, tone: number[] = [], paint0 = new THREE.Color(), d2 = dice(19);
  for (let j = 0, k = 0; j < HILLS.rows.length; j++) for (let i = 0; i < HILLS.rows[0].length; i++, k++) {
    const x = HILLS.x + i * HILLS.step, z = HILLS.z + j * HILLS.step, y = HILLS.rows[j][i], down = around.sunk(x, z);
    hp.setXYZ(k, x, y - down, z); hu.setXY(k, x / 110, z / 110);
    // In basso campi, a mezza costa olivi, in alto bosco.
    if (y < place.bands[0]) paint0.setHSL((44 + d2() * 50) / 360, 0.4, 0.36 + d2() * 0.12); else if (y < place.bands[1]) paint0.setHSL((74 + d2() * 22) / 360, 0.3, 0.33 + d2() * 0.09); else paint0.setHSL((96 + d2() * 16) / 360, 0.32, 0.29 + d2() * 0.07);
    tone.push(paint0.r, paint0.g, paint0.b);
  }
  hills.setAttribute("color", new THREE.Float32BufferAttribute(tone, 3)); hills.computeVertexNormals();
  const groveMap = painted(256, 256, (c) => { const d = dice(6); c.fillStyle = "#e9e4d2"; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) { c.fillStyle = `hsl(${78 + d() * 20} 24% ${44 + d() * 20}%)`; c.beginPath(); c.arc(x * 23.3 + 10 + d() * 6, y * 23.3 + 10 + d() * 6, 5 + d() * 5, 0, 7); c.fill(); } }, own, [1, 1]);
  group.add(new THREE.Mesh(hills, std({ vertexColors: true, map: groveMap, roughness: 1 })));
  const there = new Batch(), coatsOld = ["#d8bf97", "#c9ad83", "#e0cba6", "#b99f7a"].map((color) => std({ color })), cap = std({ color: "#b5694a" });
  SKYLINE.forEach(([x, z, , long, deep, high, turn], i) => {
    const y = far(x, z); there.add(coatsOld[i % 4], box(long, high + 24, deep), at(x, y + high / 2 - 12, z, turn));
    there.add(cap, new THREE.ConeGeometry(0.74, 1, 4).rotateY(PI / 4), at(x, y + high + 1.4, z, turn, 0, 0, long, 2.8, deep));
    if (place.fort && i % 47 === 5) { there.add(coatsOld[1], box(6, 30, 6), at(x, y + 20, z, turn)); there.add(cap, new THREE.ConeGeometry(4.6, 5, 4).rotateY(PI / 4), at(x, y + 37, z, turn)); }
  });
  // La fortezza, in cima.
  if (place.fort) { const [x0, x1, z0, z1] = place.fort; let px = 0, pz = 0, py = 0; for (let x = x0; x < x1; x += 40) for (let z = z0; z < z1; z += 40) if (far(x, z) > py) { py = far(x, z); px = x; pz = z; } if (py) { there.add(coatsOld[3], box(90, 34, 60), at(px - 60, py + 2, pz + 60, 0.4)); there.add(coatsOld[1], box(26, 26, 26), at(px - 60, py + 30, pz + 60, 0.4)); } }
  group.add(there.build(own, { cast: false }));

  // --- Cielo e sole ---
  const dome = new THREE.Mesh(keep(new THREE.SphereGeometry(7000, 32, 20)), keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: painted(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512), d = dice(2);
    for (const [k, color] of [[0, "#3f6fc0"], [0.24, "#6c9bd8"], [0.38, "#a9c4e0"], [0.46, "#f7d3a6"], [0.5, "#ffe0ae"], [1, "#ffe0ae"]] as const) g.addColorStop(k, color);
    c.fillStyle = g; c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 64; i++) {
      const x = d() * 1024, y = 110 + d() * 110, w = 30 + d() * 90, k = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      k.addColorStop(0, `rgba(255,${232 + d() * 20},${205 + d() * 40},.55)`); k.addColorStop(1, "rgba(255,225,200,0)");
      for (const o of [0, 1024, -1024]) { c.save(); c.translate(x + o, y); c.scale(w, 8 + d() * 12); c.fillStyle = k; c.fillRect(-1, -1, 2, 2); c.restore(); }
    }
  }, own) })));
  dome.renderOrder = -1;
  dome.add(around.ring);
  group.add(dome);
  const sun = new THREE.DirectionalLight("#ffe0b0", 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 150 });
  group.add(sun, sun.target);
  const from = new THREE.Vector3(-34, 58, 38);

  const LIT = { off: "#3a1512", red: "#ff3b26", green: "#3dff74" };
  return {
    group, sun,
    /** Le frecce del turbo scorrono, le ombre si disegnano attorno a chi si guarda, il semaforo segue la partenza. */
    update(eye: THREE.Vector3, time: number, count: number | null) {
      arrows.offset.y = -(time * 1.3) % 1;
      dome.position.copy(eye);
      const x = round(eye.x / 2) * 2, z = round(eye.z / 2) * 2, y = ground(x, z);
      sun.target.position.set(x, y, z);
      sun.position.copy(sun.target.position).add(from);
      for (const three of lamps) three.forEach((m, i) => (m.material as THREE.MeshBasicMaterial).color.set(count === null || count > 3 - i ? LIT.off : count <= 0 ? LIT.green : LIT.red));
    },
  };
}
