/**
 * Il traffico: macchine che girano per il paese attorno a chi gioca, ognuna nella sua corsia. Rallentano in curva, si fermano
 * se hanno qualcuno davanti, suonano se non si sposta. Chi resta lontano sparisce e ne arriva un'altra da un'altra parte.
 */
import { clamp, turnOf } from "@/sparatutto/arena";
import { carAt, sizeOf, speedOf, type Car } from "./auto";
import { carLane, exits, LANES, STEP, type Lane } from "./strade";

const { sin, cos, hypot, atan2, abs, max, min, sqrt, exp, floor } = Math;

export interface Rider extends Car {
  lane: Lane; next: Lane;
  /** A che punto della corsia è, contato in passi. */
  at: number;
  /** Secondi: fermo per la botta, da quanto aspetta, al prossimo colpo di clacson. */
  dazed: number; waits: number; horn: number;
  /** Aggira qualcosa che non si sposta: di quanto si butta a sinistra, e per quanto. */
  swing: number; swings: number;
  /** Chi ci ha davanti adesso. */
  ahead: string | null;
}
/** Qualcosa che sta per strada. `r`: quanto è larga metà. */
export interface Thing { id: string; x: number; z: number; r: number; vx: number; vz: number; /** È una persona: si aspetta sempre. */ alive: boolean }
/** Da dove guarda chi gioca: le macchine non spuntano sotto i suoi occhi. */
export interface Eye { x: number; z: number; dx: number; dz: number }

/** Quante sono, da che distanza arrivano e oltre quale spariscono. */
export const TRAFFIC = 14;
const NEAR = 70, FAR = 190, GONE = 230;
export const unseen = (e: Eye, x: number, z: number, near: number) => { const dx = x - e.x, dz = z - e.z, d = hypot(dx, dz); return d > near || (d > 22 && dx * e.dx + dz * e.dz < -0.1 * d); };

/** Un punto della corsia, anche oltre la fine: si attraversa l'incrocio dritti e si entra in quella dopo. */
function on(r: Rider, at: number): readonly [number, number] {
  const last = r.lane.at.length - 1, i = floor(at), u = at - i, point = (k: number) => (k <= last ? r.lane.at[max(0, k)] : r.next.at[min(k - last - 1, r.next.at.length - 1)]), [x, z] = point(i), [a, b] = point(i + 1);
  return [x + (a - x) * u, z + (b - z) * u];
}

export class Traffic {
  cars: Rider[] = [];
  private made = 0;
  constructor(private readonly random: () => number, private readonly tag: string, private readonly most = TRAFFIC) {}
  private turn(l: Lane, was?: Lane): Lane {
    const list = exits(l, carLane), wide = list.filter((x) => x.edge !== was?.edge);
    const from = wide.length ? wide : list, sum = from.reduce((n, x) => n + x.speed, 0);
    let k = this.random() * sum;
    return from.find((x) => (k -= x.speed) <= 0) ?? from[0];
  }
  private look() { return this.random() < 0.12 ? 100 + floor(this.random() * 3) : floor(this.random() * 48); }
  private put(lane: Lane, at: number): Rider {
    const next = this.turn(lane), r: Rider = { ...carAt(`${this.tag}${this.made++}`, this.look(), 0, 0, 0), lane, next, at, dazed: 0, waits: 0, horn: 0, swing: 0, swings: 0, ahead: null }, [x, z] = on(r, at), [a, b] = on(r, at + 1);
    return Object.assign(r, { x, z, yaw: atan2(a - x, b - z), vx: 0, vz: 0 });
  }
  /** Ne fa arrivare una dove chi gioca non guarda; `start`: all'inizio vanno bene anche vicino. */
  private arrive(eye: Eye, things: readonly Thing[], start: boolean) {
    for (let n = 0; n < 24; n++) {
      const lane = LANES[floor(this.random() * LANES.length)], at = this.random() * max(0, lane.at.length - 2), [x, z] = lane.at[floor(at)], d = hypot(x - eye.x, z - eye.z);
      if (d > FAR || (start ? d < 14 : !unseen(eye, x, z, 105) || d < NEAR * 0.4)) continue;
      if (this.cars.some((c) => hypot(c.x - x, c.z - z) < 12) || things.some((t) => hypot(t.x - x, t.z - z) < 7)) continue;
      const r = this.put(lane, at);
      r.vx = sin(r.yaw) * lane.speed * 0.8; r.vz = cos(r.yaw) * lane.speed * 0.8;
      this.cars.push(r);
      return;
    }
  }
  fill(eye: Eye, things: readonly Thing[]) { for (let i = 0; i < 60 && this.cars.length < this.most; i++) this.arrive(eye, things, true); }
  drop(r: Rider) { this.cars = this.cars.filter((c) => c !== r); }

  /** `honk`: quella macchina suona, perché c'è qualcuno davanti. */
  step(dt: number, eye: Eye, things: readonly Thing[], honk: (r: Rider) => void) {
    this.cars = this.cars.filter((c) => { const d = hypot(c.x - eye.x, c.z - eye.z); return d < GONE && !(c.waits > 14 && unseen(eye, c.x, c.z, 60)); });
    if (this.cars.length < this.most) this.arrive(eye, things, false);
    for (const c of this.cars) this.go(c, dt, things, honk);
  }
  private go(c: Rider, dt: number, things: readonly Thing[], honk: (r: Rider) => void) {
    c.horn = max(0, c.horn - dt);
    c.swings = max(0, c.swings - dt);
    c.swing += clamp((c.swings > 0 ? 2.9 : 0) - c.swing, -2.4 * dt, 2.4 * dt);
    if (c.dazed > 0) {
      // Appena tamponata: scivola e si ferma, poi riprende la sua strada.
      c.dazed -= dt;
      const k = exp(-3 * dt);
      c.vx *= k; c.vz *= k; c.brake = true;
      c.x += c.vx * dt; c.z += c.vz * dt;
      return;
    }
    const { long, wide } = sizeOf(c.look), v = max(0, speedOf(c)), fx = sin(c.yaw), fz = cos(c.yaw);
    // Il punto della corsia che ha davanti: va avanti finché il prossimo è più vicino.
    for (let n = 0; n < 8; n++) { const [x0, z0] = on(c, c.at), [x1, z1] = on(c, c.at + 0.25), ex = x1 - x0, ez = z1 - z0; if ((c.x - x0) * ex + (c.z - z0) * ez < ex * ex + ez * ez) break; c.at += 0.25; }
    const last = c.lane.at.length - 1;
    if (c.at >= last + 1) { c.at -= last + 1; const was = c.lane; c.lane = c.next; c.next = this.turn(c.lane, was); }
    const aim = (m: number): [number, number] => { const [x, z] = on(c, c.at + m / STEP), [a, b] = on(c, c.at + m / STEP + 0.6), l = hypot(a - x, b - z) || 1; return [x + ((b - z) / l) * c.swing, z - ((a - x) / l) * c.swing]; };
    const [ax, az] = aim(3.4 + v * 0.42), off = turnOf(atan2(ax - c.x, az - c.z) - c.yaw), [bx, bz] = aim(7 + v * 1.1), bend = abs(turnOf(atan2(bx - c.x, bz - c.z) - c.yaw));
    let want = c.lane.speed * clamp(1.2 - bend * 1.15, 0.28, 1);

    // --- Chi c'è davanti ---
    let gap = Infinity, who: Thing | null = null;
    for (const t of things) {
      if (t.id === c.id) continue;
      const dx = t.x - c.x, dz = t.z - c.z;
      if (abs(dx) > 30 || abs(dz) > 30) continue;
      const a = dx * fx + dz * fz;
      if (a <= 0 || a > 28) continue;
      // Guarda lungo la curva che sta per fare, non solo dritto.
      const k = a * off * 0.35, s = dx * fz - dz * fx - k, to = t.vx * fx + t.vz * fz;
      const room = wide / 2 + t.r + (t.alive ? 0.35 : 0.15);
      if (abs(s) > room) {
        // Uno a piedi che sta attraversando: si frena prima.
        const sv = t.vx * fz - t.vz * fx;
        if (!t.alive || abs(s) > room + 2 || sv * s >= -0.3) continue;
      }
      if (c.swings > 0 && !t.alive && hypot(t.vx, t.vz) < 0.5) continue;
      // Chi viene incontro nella sua corsia passa.
      if (to < -1.5 && abs(s) > 1.1 && !t.alive) continue;
      const g = a - long / 2 - t.r;
      if (g < gap) { gap = g; who = t; }
    }
    c.ahead = who?.id ?? null;
    want = min(want, sqrt(max(0, 2 * 5.5 * (gap - 1.3))));
    if (gap < 1.4) want = 0;
    if (who && want < 0.8 && v < 0.8) {
      const before = c.waits;
      c.waits += dt;
      if (c.waits > 1.3 && before <= 1.3 && c.horn <= 0) { honk(c); c.horn = 2.5 + this.random() * 3; }
      else if (c.waits > 2 && c.horn <= 0 && who.alive) { honk(c); c.horn = 3 + this.random() * 4; }
      // Non si sposta: la si aggira, o a un incrocio passa chi aspetta da più tempo.
      if (c.waits > 2.6 && !who.alive) { c.swings = 3.4; c.waits = 0.5; }
    } else if (v > 1) c.waits = 0;

    const grow = want > v ? 3.2 : 9, now = v + clamp(want - v, -grow * dt, grow * dt);
    c.brake = want < v - 0.6 || now < 0.3;
    c.steer = clamp(-atan2(2 * long * 0.62 * sin(off), max(2, hypot(ax - c.x, az - c.z))), -0.72, 0.72);
    c.yaw = turnOf(c.yaw - (now / (long * 0.62)) * Math.tan(c.steer) * dt);
    c.vx = sin(c.yaw) * now; c.vz = cos(c.yaw) * now;
    c.x += c.vx * dt; c.z += c.vz * dt;
  }
}
