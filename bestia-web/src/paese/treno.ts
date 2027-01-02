/** Il treno regionale: passa ogni tre minuti, una volta verso Arezzo e una verso Chiusi, e si ferma in stazione. Va con l'orologio, così è lo stesso per tutti. */
import { RAILS } from "@/sparatutto/mappe/camucia";
import type { Flat } from "@/sparatutto/arena";

const { hypot, atan2, min, max, abs } = Math;
const same = (a: Flat, b: Flat) => hypot(a[0] - b[0], a[1] - b[1]) < 0.2;
/** I due binari, da sud a nord: pezzi di linea attaccati l'uno all'altro. */
const join = (from: Flat): Flat[] => {
  const left = RAILS.map((r) => [...r]), out: Flat[] = [from];
  for (;;) { const i = left.findIndex((r) => same(r[0], out[out.length - 1]) || same(r[r.length - 1], out[out.length - 1])); if (i < 0) return out; const [r] = left.splice(i, 1); out.push(...(same(r[0], out[out.length - 1]) ? r : r.reverse()).slice(1)); }
};
export const TRACKS = [join([-615.5, 700]), join([-620.4, 700])] as const;
const LONG = TRACKS.map((t) => t.reduce((n, p, i) => (i ? n + hypot(p[0] - t[i - 1][0], p[1] - t[i - 1][1]) : 0), 0));
/** Dove sta la banchina, contato lungo i binari. */
const STOP = TRACKS.map((t) => { let s = 0; for (let i = 1; i < t.length; i++) { const l = hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1]); if (same(t[i], [-968.1, 28.1]) || same(t[i], [-971, 31.5])) return s + l; s += l; } return s / 2; });
export const WAGONS = 4, WAGON = 19.4;
/** Secondi tra un treno e l'altro, sosta, velocità (m/s) e quanto frena. */
const EVERY = 180, WAIT = 16, SPEED = 24, BRAKE = 1.1;

/** Un punto a `s` metri dall'inizio del binario. */
export function onTrack(n: 0 | 1, s: number): { x: number; z: number; yaw: number } {
  const t = TRACKS[n];
  for (let i = 1, left = s; i < t.length; i++) { const [x, z] = t[i - 1], [a, b] = t[i], l = hypot(a - x, b - z); if (left <= l || i === t.length - 1) { const k = left / l; return { x: x + (a - x) * k, z: z + (b - z) * k, yaw: atan2(a - x, b - z) }; } left -= l; }
  return { x: 0, z: 0, yaw: 0 };
}
export interface Train { track: 0 | 1; /** Il mezzo di ogni vagone, dalla testa alla coda. */ wagons: { x: number; z: number; yaw: number }[]; speed: number; /** È fermo in stazione. */ stopped: boolean; /** Secondi prima di fermarsi, mentre arriva. */ away: number }
/** Il treno che c'è in questo momento (secondi dell'orologio); null se non ne passa nessuno. */
export function trainAt(now: number): Train | null {
  const turn = Math.floor(now / EVERY), track = (((turn % 2) + 2) % 2) as 0 | 1, t = now - turn * EVERY - 30, slow = SPEED / BRAKE, d = (SPEED * slow) / 2;
  // `t` = 0 quando si ferma. Prima frena, poi riparte allo stesso modo.
  const far = t < 0 ? (t > -slow ? -(BRAKE * t * t) / 2 : -d - SPEED * (-slow - t)) : t < WAIT ? 0 : t < WAIT + slow ? (BRAKE * (t - WAIT) ** 2) / 2 : d + SPEED * (t - WAIT - slow);
  const speed = t < 0 ? min(SPEED, -BRAKE * t) : t < WAIT ? 0 : min(SPEED, BRAKE * (t - WAIT)), way = track ? -1 : 1, half = (WAGONS * WAGON) / 2;
  const at = STOP[track] + way * (far + half), wagons = Array.from({ length: WAGONS }, (_, i) => at - way * (i + 0.5) * WAGON);
  if (wagons.every((s) => s < 0 || s > LONG[track])) return null;
  return { track, wagons: wagons.map((s) => { const p = onTrack(track, max(0, min(LONG[track], s))); return { ...p, yaw: p.yaw + (way < 0 ? Math.PI : 0) }; }), speed, stopped: abs(speed) < 0.05, away: max(0, -t) };
}
/** Le campane di Cristo Re: a che rintocco si è, o -1. Ogni cinque minuti, tre colpi. */
export const bellAt = (now: number) => { const t = now % 300; return t < 9 ? Math.floor(t / 3) : -1; };
