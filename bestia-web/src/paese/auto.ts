/** Le macchine: quanto sono grandi, come si guidano e cosa succede quando sbattono. Niente disegno. */
import { clamp, turnOf, type Arena } from "@/sparatutto/arena";
import { CARS } from "@/sparatutto/mappe/chinon";

const { sin, cos, tan, hypot, abs, max, min, exp, sign } = Math;

/** `look`: modello e colore, come per quelle in sosta; da 100 in su è un furgone. */
export interface Car {
  id: string; look: number; x: number; z: number; yaw: number;
  /** Velocità vera (metri al secondo), e quanto sono girate le ruote davanti. */
  vx: number; vz: number; steer: number;
  /** Sta frenando: le luci di coda si accendono. */
  brake: boolean;
}
const VAN = { long: 5.4, wide: 2.05 };
export const isVan = (look: number) => look >= 100;
export const sizeOf = (look: number): { long: number; wide: number } => (isVan(look) ? VAN : CARS[look % CARS.length]);
export const carAt = (id: string, look: number, x: number, z: number, yaw: number): Car => ({ id, look, x, z, yaw, vx: 0, vz: 0, steer: 0, brake: false });
/** Quanto va avanti (negativo: in retromarcia). */
export const speedOf = (c: Car) => c.vx * sin(c.yaw) + c.vz * cos(c.yaw);

/** Com'è il motore di ognuna: l'utilitaria scatta, la familiare allunga, il furgone è un furgone. */
const ENGINES = [{ push: 8, top: 24, grip: 9 }, { push: 7.6, top: 26, grip: 8 }, { push: 7.4, top: 29, grip: 7 }, { push: 6.8, top: 25, grip: 6.5 }] as const, LORRY = { push: 5.4, top: 21, grip: 6 };
export const engineOf = (look: number) => (isVan(look) ? LORRY : ENGINES[look % ENGINES.length]);
export interface Wheel { /** -1 tutto a sinistra, 1 tutto a destra. */ right: number; /** Gas; negativo frena e poi va indietro. */ ahead: number; /** Freno a mano: il dietro parte. */ hand: boolean }

/** Un pezzetto di strada al volante. Dice quanto forte ha sbattuto (metri al secondo persi), 0 se non ha toccato niente. */
export function drive(c: Car, w: Wheel, dt: number, arena: Arena): number {
  const { push, top, grip } = engineOf(c.look), { long, wide } = sizeOf(c.look), fx = sin(c.yaw), fz = cos(c.yaw);
  let v = c.vx * fx + c.vz * fz, side = c.vx * fz - c.vz * fx;
  const gas = clamp(w.ahead, -1, 1), slowing = gas !== 0 && sign(gas) !== sign(v) && abs(v) > 0.6;
  c.brake = slowing || w.hand;
  if (slowing) v -= sign(v) * min(abs(v), 15 * abs(gas) * dt);
  else if (gas > 0) v += push * gas * max(0, 1 - v / top) * dt;
  else if (gas < 0) v += push * 0.7 * gas * max(0, 1 + v / 7) * dt;
  // Attrito, motore e freno a mano.
  v -= sign(v) * min(abs(v), ((gas ? 0.15 : 1.6) + (w.hand ? 7 : 0)) * dt);
  side *= exp(-(w.hand ? grip * 0.22 : grip) * dt);
  // Più si va forte meno si gira: a fondo corsa il volante non ribalta nessuno.
  const most = 0.62 / (1 + abs(v) / 9), want = clamp(w.right, -1, 1) * most;
  c.steer += clamp(want - c.steer, -2.6 * dt, 2.6 * dt);
  // A destra vuol dire girare verso -yaw: la camera guarda da dietro.
  const turn = (-v / (long * 0.62)) * tan(c.steer) * (w.hand && abs(v) > 4 ? 1.7 : 1), yaw = turnOf(c.yaw + turn * dt), nx = sin(yaw), nz = cos(yaw);
  // La velocità gira con il muso solo per quanto tengono le gomme: il resto è sbandata.
  const vx = fx * v + fz * side, vz = fz * v - fx * side;
  c.yaw = yaw; c.vx = vx; c.vz = vz;
  const ahead = vx * nx + vz * nz, off = vx * nz - vz * nx;
  c.vx = nx * ahead + nz * off; c.vz = nz * ahead - nx * off;
  c.x += c.vx * dt; c.z += c.vz * dt;
  return bump(c, long, wide, arena);
}

/** Tre tondi, dal muso alla coda: dove uno tocca, la macchina si sposta e gira un po'. */
function bump(c: Car, long: number, wide: number, arena: Arena): number {
  const r = min(0.98, wide / 2), far = long / 2 - r;
  let hit = 0;
  for (const o of [far, -far, 0]) {
    const x = c.x + sin(c.yaw) * o, z = c.z + cos(c.yaw) * o, p = { x, z };
    if (!arena.push(p, r)) continue;
    const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz);
    if (d < 1e-5) continue;
    hit = max(hit, shove(c, dx / d, dz / d, d, o));
  }
  return hit;
}
/** La spinge di `d` metri verso (nx, nz), toccata a `o` metri dal mezzo. Dice quanta velocità ha perso. */
export function shove(c: Car, nx: number, nz: number, d: number, o: number, bounce = 0.25): number {
  c.x += nx * d; c.z += nz * d;
  const long = o * (cos(c.yaw) * nx - sin(c.yaw) * nz);
  c.yaw = turnOf(c.yaw + clamp((long * d) / (o * o + 2), -0.06, 0.06));
  const into = -(c.vx * nx + c.vz * nz);
  if (into <= 0) return 0;
  c.vx += nx * into * (1 + bounce); c.vz += nz * into * (1 + bounce);
  return into;
}

/** Due macchine si toccano? Ognuna è due tondi. Se sì, si scostano (`a` per `share`, l'altra per il resto) e si scambiano il colpo. */
export function crash(a: Car, b: Car, share = 0.5): number {
  const A = sizeOf(a.look), B = sizeOf(b.look), ra = A.wide / 2, rb = B.wide / 2, fa = A.long / 2 - ra, fb = B.long / 2 - rb;
  if (hypot(a.x - b.x, a.z - b.z) > (A.long + B.long) / 2) return 0;
  let most = 0;
  for (const p of [fa, 0, -fa]) for (const q of [fb, 0, -fb]) {
    const dx = a.x + sin(a.yaw) * p - b.x - sin(b.yaw) * q, dz = a.z + cos(a.yaw) * p - b.z - cos(b.yaw) * q, d = hypot(dx, dz), gap = ra + rb - d;
    if (gap <= 0 || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d, into = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
    a.x += nx * gap * share; a.z += nz * gap * share; b.x -= nx * gap * (1 - share); b.z -= nz * gap * (1 - share);
    if (into <= 0) continue;
    most = max(most, into);
    const k = into * 0.62;
    if (share > 0) { a.vx += nx * k; a.vz += nz * k; a.yaw = turnOf(a.yaw + clamp(p * (cos(a.yaw) * nx - sin(a.yaw) * nz) * into * 0.006, -0.12, 0.12)); }
    if (share < 1) { b.vx -= nx * k; b.vz -= nz * k; b.yaw = turnOf(b.yaw - clamp(q * (cos(b.yaw) * nx - sin(b.yaw) * nz) * into * 0.006, -0.12, 0.12)); }
  }
  return most;
}

/** Uno a piedi contro una macchina: lo sposta fuori dalla fiancata. Dice se la toccava. */
export function keepOff(p: { x: number; z: number }, c: Car, r: number): boolean {
  const { long, wide } = sizeOf(c.look), dx = p.x - c.x, dz = p.z - c.z;
  if (abs(dx) + abs(dz) > long + r * 2) return false;
  const s = sin(c.yaw), k = cos(c.yaw), a = dx * k - dz * s, b = dx * s + dz * k, hx = wide / 2 + r, hz = long / 2 + r;
  if (abs(a) >= hx || abs(b) >= hz) return false;
  let u = a, v = b;
  if (hx - abs(a) < hz - abs(b)) u = (a < 0 ? -1 : 1) * hx; else v = (b < 0 ? -1 : 1) * hz;
  p.x = c.x + u * k + v * s; p.z = c.z - u * s + v * k;
  return true;
}
/** Quanto è lontano uno dalla carrozzeria. */
export function gapTo(c: Car, x: number, z: number): number {
  const { long, wide } = sizeOf(c.look), dx = x - c.x, dz = z - c.z, s = sin(c.yaw), k = cos(c.yaw);
  return hypot(max(0, abs(dx * k - dz * s) - wide / 2), max(0, abs(dx * s + dz * k) - long / 2));
}
/** A che distanza un colpo prende una macchina; Infinity se la manca. `feet`: dove poggia. */
export function shotAt(c: Car, feet: number, [ox, oy, oz]: readonly [number, number, number], [dx, dy, dz]: readonly [number, number, number]): number {
  const { long, wide } = sizeOf(c.look), s = sin(c.yaw), k = cos(c.yaw), px = ox - c.x, pz = oz - c.z;
  let near = -Infinity, far = Infinity;
  for (const [o, d, h0, h1] of [[px * k - pz * s, dx * k - dz * s, -wide / 2, wide / 2], [px * s + pz * k, dx * s + dz * k, -long / 2, long / 2], [oy - feet, dy, 0, isVan(c.look) ? 2.4 : 1.4]] as const) {
    if (abs(d) < 1e-9) { if (o < h0 || o > h1) return Infinity; continue; }
    near = max(near, min((h0 - o) / d, (h1 - o) / d)); far = min(far, max((h0 - o) / d, (h1 - o) / d));
  }
  return near <= far && near >= 0 ? near : Infinity;
}
