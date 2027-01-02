/** Il mondo ridotto a numeri, per mandarlo agli altri telefoni, e rimesso insieme quando arriva. */
import { turnOf } from "../arena";
import { ARSENAL, WEAPONS } from "../armi";
import type { Fighter, World } from "../mondo";

/** Come sta uno: dov'è, dove va, dove guarda e cos'ha in mano. Lo dice chi lo muove. */
export type Pose = number[];
/** Cosa gli è successo: fuori, vita, intoccabile, punti. Lo dice l'arbitro. */
export type Life = number[];
const FIXED = 12, POSE = FIXED + ARSENAL.length * 2, LIFE = 8;
/** I colpi che non finiscono mai: in JSON l'infinito non c'è. */
const ENDLESS = -1;

export const poseOf = (f: Fighter): Pose => [
  f.x, f.z, f.vx, f.vz, turnOf(f.yaw), f.pitch, ARSENAL.indexOf(f.weapon), f.reloading, f.rolling, f.rollX, f.rollZ, f.rest,
  ...ARSENAL.flatMap((id) => { const b = f.bag[id]; return b ? [b.clip, Number.isFinite(b.rest) ? b.rest : ENDLESS] : [-1, 0]; }),
];
export const isPose = (p: unknown): p is Pose => Array.isArray(p) && p.length === POSE && p.every(Number.isFinite) && !!ARSENAL[p[6] as number] && (p[FIXED + 2 * (p[6] as number)] as number) >= 0;
export function setPose(f: Fighter, p: Pose) {
  [f.x, f.z, f.vx, f.vz, f.yaw, f.pitch] = p;
  f.weapon = ARSENAL[p[6]];
  [f.reloading, f.rolling, f.rollX, f.rollZ, f.rest] = p.slice(7, FIXED);
  f.bag = {};
  ARSENAL.forEach((id, i) => {
    const clip = p[FIXED + i * 2], rest = p[FIXED + i * 2 + 1];
    if (clip >= 0) f.bag[id] = { clip: Math.min(clip, WEAPONS[id].clip), rest: rest === ENDLESS ? Infinity : rest };
  });
}

export const lifeOf = (f: Fighter): Life => [Math.max(0, f.out), f.hp, f.safe, f.kills, f.deaths, f.heads, f.streak, f.best];
export const isLife = (p: unknown): p is Life => Array.isArray(p) && p.length === LIFE && p.every(Number.isFinite);
export function setLife(f: Fighter, p: Life) { [f.out, f.hp, f.safe, f.kills, f.deaths, f.heads, f.streak, f.best] = p; }

/** Tutto: per chi entra, chi torna, e per riprendere da dove si era. */
export interface Dump { phase: World["phase"]; clock: number; pads: number[]; fighters: { name: string; pose: Pose; life: Life }[] }
export const dumpOf = (w: World): Dump => ({ phase: w.phase, clock: w.clock, pads: w.pads.map((p) => p.back), fighters: w.fighters.map((f) => ({ name: f.name, pose: poseOf(f), life: lifeOf(f) })) });
/** `keep`: il proprio personaggio sta dov'è, perché lo si sta già muovendo. */
export function restore(w: World, d: Dump, keep = false): boolean {
  if (d?.fighters?.length !== w.fighters.length || !d.fighters.every((f) => isPose(f.pose) && isLife(f.life)) || !Number.isFinite(d.clock)) return false;
  w.phase = d.phase;
  w.clock = d.clock;
  w.pads.forEach((p, i) => { p.back = d.pads[i] || 0; });
  w.fighters.forEach((f, i) => {
    f.name = d.fighters[i].name;
    if (!(keep && f === w.me && f.out <= 0 && d.fighters[i].life[0] <= 0)) setPose(f, d.fighters[i].pose);
    setLife(f, d.fighters[i].life);
  });
  return true;
}

/** Tre decimali bastano, e i messaggi restano corti. */
export const write = (m: unknown) => JSON.stringify(m, (_, v: unknown) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v));
