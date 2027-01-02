/**
 * I colpi e la gente. Chi viene preso di solito scappa; qualcuno invece è armato, e risponde: per sé o per chi gli sta vicino.
 * Chi va a terra dopo un po' si rialza. I bambini non si possono colpire: corrono via e basta.
 */
import { clamp, turnOf, type Vec } from "@/sparatutto/arena";
import { WEAPONS } from "@/sparatutto/armi";
import { aimOf, struck, type World } from "@/sparatutto/mondo";
import type { People, Walker } from "./gente";

const { sin, cos, hypot, atan2, asin, acos, max, min, sqrt, PI } = Math;
/** In quanti rispondono insieme, da quanto lontano sparano, e oltre quanto lasciano perdere (metri). */
const MOST = 3, SEES = 32, GONE = 46;
/** Secondi a terra, e di arrabbiatura se non succede altro. */
const DOWN = 9, ANGER = 12;
/** Come spara chi si difende: peggio di chi gioca, e più piano. */
const AIM = { pistola: { pellets: 1, damage: 10, wide: 0.034, wait: 0.7 }, doppietta: { pellets: 5, damage: 6, wide: 0.06, wait: 1.5 } } as const;

/** Un colpo di chi si difende, e un colpo andato a segno su un paesano: li guarda chi disegna. */
export interface Bang { weapon: keyof typeof AIM; from: Vec; at: Vec; wall: boolean; /** Il primo della rosa: la fiammata è una. */ first: boolean; /** Ha preso chi gioca. */ hit: boolean }
export interface Blow { at: Vec; head: boolean; down: boolean }

const armed = (w: Walker) => w.mood === "mira";
const downed = (w: Walker) => w.mood === "steso" || w.mood === "tuffo";

export class Defence {
  bangs: Bang[] = [];
  blows: Blow[] = [];
  constructor(private readonly world: World, private readonly people: People, private readonly random: () => number, /** A che distanza un colpo trova una macchina. */ private readonly cars: (from: Vec, dir: Vec, reach: number) => number) {}
  private feet(w: Walker) { return this.world.arena.floor(w.x, w.z); }
  private within(a: number, b: number) { return a + this.random() * (b - a); }
  /** Chi si può colpire. */
  private *marks() { for (const w of this.people.list) if (w.type !== "bimbo" && w.mood !== "steso") yield w; }
  private body(w: Walker, from: Vec, dir: Vec) { return struck(from, dir, [w.x, this.feet(w), w.z], w.mood === "tuffo", w.size, w.mood === "siede" ? 0.45 : 0); }

  // --- I colpi di chi gioca ---
  /** Il primo che un colpo trova entro `reach`. */
  ray(from: Vec, dir: Vec, reach: number): { at: number; who: number; head: boolean } | null {
    let best: { at: number; who: number; head: boolean } | null = null;
    for (const w of this.marks()) {
      if (hypot(w.x - from[0], w.z - from[2]) > reach + 1) continue;
      const t = this.body(w, from, dir);
      if (t && t.at < (best?.at ?? reach)) best = { ...t, who: w.id };
    }
    return best;
  }
  /** Dove tirare se il mirino passa su qualcuno, o a meno di `near` radianti. */
  aim(from: Vec, dir: Vec, reach: number, near: number): Vec | null {
    const hit = this.ray(from, dir, reach);
    if (hit) return [from[0] + dir[0] * hit.at, from[1] + dir[1] * hit.at, from[2] + dir[2] * hit.at];
    let pull: Vec | null = null;
    for (const w of this.marks()) {
      const c: Vec = [w.x, this.feet(w) + (w.mood === "siede" ? 0.75 : 1.15) * w.size, w.z], v = [c[0] - from[0], c[1] - from[1], c[2] - from[2]], d = hypot(...v);
      if (d > reach || d < 0.5) continue;
      const off = acos(clamp((v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / d, -1, 1)) - 0.28 / d;
      if (off < near && this.world.arena.clear(from, c)) { near = off; pull = c; }
    }
    return pull;
  }
  /** Preso. Dice se è andato a terra, e se stava rispondendo al fuoco. */
  strike(id: number, amount: number, head: boolean, at: Vec, push: readonly [number, number]): { down: boolean; fought: boolean } {
    const w = this.people.list.find((o) => o.id === id);
    if (!w || w.type === "bimbo" || w.mood === "steso") return { down: false, fought: false };
    const fought = armed(w), down = (w.hp -= amount) <= 0;
    this.blows.push({ at, head, down });
    this.people.rouse(w);
    if (down) {
      Object.assign(w, { mood: "steso", left: DOWN, vx: push[0] * 2.6, vz: push[1] * 2.6, yaw: atan2(-push[0], -push[1]) });
      this.people.say(w, "colpo");
    } else if (fought) w.left = ANGER;
    else if (!this.draw(w)) {
      Object.assign(w, { mood: "scappa", left: this.within(5, 8), yaw: atan2(w.x - this.world.me.x, w.z - this.world.me.z) + this.within(-0.4, 0.4) });
      this.people.say(w, "colpo");
    }
    // Chi è lì accanto può mettersi in mezzo.
    for (const o of this.people.list) if (o !== w && !armed(o) && !downed(o) && hypot(o.x - w.x, o.z - w.z) < 14 && this.random() < 0.4) this.draw(o);
    return { down, fought };
  }
  /** Uno scoppio: a tutti quelli attorno. Dà indietro chi è finito a terra. */
  blast([x, y, z]: Vec) {
    const wide = WEAPONS.bombarda.blast!, out: { down: boolean; fought: boolean }[] = [];
    for (const w of [...this.marks()]) {
      const c: Vec = [w.x, this.feet(w) + 0.95 * w.size, w.z], d = hypot(c[0] - x, c[1] - y, c[2] - z), flat = hypot(w.x - x, w.z - z) || 1;
      if (d > wide || !this.world.arena.clear([x, y + 0.1, z], c)) continue;
      out.push(this.strike(w.id, WEAPONS.bombarda.damage * (1 - 0.75 * clamp((d - 0.8) / (wide - 0.8), 0, 1)), false, c, [((w.x - x) / flat) * 1.6, ((w.z - z) / flat) * 1.6]));
    }
    return out;
  }
  /** Tira fuori l'arma, se ce l'ha e se non sono già in troppi. */
  private draw(w: Walker): boolean {
    if (!w.gun || this.people.list.filter(armed).length >= MOST) return false;
    this.people.rouse(w);
    Object.assign(w, { mood: "mira", left: ANGER, wait: this.within(0.7, 1.2), side: this.random() < 0.5 ? 1 : -1, peek: 0, sees: false });
    this.people.say(w, "difesa");
    return true;
  }

  // --- Chi risponde ---
  step(dt: number) {
    const { world } = this, { me, arena } = world;
    for (const w of this.people.list) {
      w.fired += dt;
      if (!armed(w)) continue;
      const dx = me.x - w.x, dz = me.z - w.z, d = hypot(dx, dz);
      // Chi gli ha sparato è a terra, o se n'è andato: finita lì.
      if (me.out > 0 || d > GONE) { if (me.out > 0) this.people.say(w, "vinto"); w.mood = "va"; w.lane = null; continue; }
      const off = turnOf(atan2(dx, dz) - w.yaw);
      w.yaw = turnOf(w.yaw + clamp(off, -6 * dt, 6 * dt));
      if ((w.peek -= dt) <= 0) {
        w.peek = 0.2;
        w.sees = arena.clear([w.x, arena.floor(w.x, w.z) + 1.4 * w.size, w.z], world.chest(me));
        if (w.sees) w.left = max(w.left, 6);
        if (this.random() < 0.13) w.side = -w.side;
      }
      // Si avvicina se non vede, se no gira di lato per non farsi prendere.
      const [ahead, right] = !w.sees || d > 18 ? [2.6, 0] : d < 5 ? [-1.5, 0.6 * w.side] : [0, 1.2 * w.side];
      w.vx = sin(w.yaw) * ahead - cos(w.yaw) * right; w.vz = cos(w.yaw) * ahead + sin(w.yaw) * right;
      w.wait -= dt;
      if (w.sees && w.wait <= 0 && d < SEES && Math.abs(off) < 0.2) this.fire(w, d);
    }
  }
  private fire(w: Walker, d: number) {
    const { world } = this, { me, arena } = world, kind = w.gun!, g = AIM[kind], { reach } = WEAPONS[kind];
    w.wait = this.within(g.wait, g.wait * 1.7);
    w.fired = 0;
    const from: Vec = [w.x - cos(w.yaw) * 0.16 + sin(w.yaw) * 0.5, arena.floor(w.x, w.z) + 1.38 * w.size, w.z + sin(w.yaw) * 0.16 + cos(w.yaw) * 0.5], c = world.chest(me), v = [c[0] - from[0], c[1] - from[1], c[2] - from[2]], l = hypot(...v) || 1;
    const yaw = atan2(v[0], v[2]), pitch = asin(clamp(v[1] / l, -1, 1)), lost = g.wide + 0.007 * min(8, hypot(me.vx, me.vz)) + (me.rolling > 0 ? 0.09 : 0);
    let hurt = 0;
    for (let n = 0; n < g.pellets; n++) {
      const turn = this.random() * PI * 2, wide = sqrt(this.random()) * lost, dir = aimOf(yaw + cos(turn) * wide, pitch + sin(turn) * wide);
      let long = this.cars(from, dir, arena.cast(from, dir, reach));
      const wall = long < reach, t = me.out > 0 ? null : struck(from, dir, [me.x, arena.floor(me.x, me.z), me.z], me.rolling > 0), hit = !!t && t.at < long;
      if (hit) { long = t.at; hurt += g.damage; }
      this.bangs.push({ weapon: kind, from, at: [from[0] + dir[0] * long, from[1] + dir[1] * long, from[2] + dir[2] * long], wall: wall && !hit, first: !n, hit });
    }
    // Da lontano fa meno male, e la lamiera della macchina para quasi tutto.
    if (hurt) world.hurt(me, hurt * (1 - 0.4 * clamp(d / SEES, 0, 1)) * (me.inside ? 0.4 : 1));
  }
}
