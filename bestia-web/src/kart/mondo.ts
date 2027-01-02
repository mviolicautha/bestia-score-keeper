/** La gara, senza disegno: come si guida, come si sbatte, cosa fanno gli oggetti, chi è davanti. Secondi, metri, radianti. */
import { Brain, type Skill } from "./computer";
import { draw, ITEMS, type ItemId } from "./oggetti";
import { clamp, PAD, turnOf, type Mark, type Spot, type Track } from "./pista";
import { TRACKS, type TrackId } from "./piste";

export type Engine = "50" | "100" | "150";
/** Le cilindrate: quanto si va forte (metri al secondo). */
export const ENGINES: Record<Engine, { label: string; top: number }> = { "50": { label: "50cc", top: 18.5 }, "100": { label: "100cc", top: 22 }, "150": { label: "150cc", top: 25.5 } };
export interface Setup { track: TrackId; /** Il primo è chi gioca. */ racers: readonly { name: string }[]; laps: number; engine: Engine; skill: Skill }
/** Quello che chi guida sta facendo. `steer` va da -1 (sinistra) a 1. */
export interface Intent { steer: number; gas: boolean; brake: boolean; drift: boolean; use: boolean }
export const IDLE: Intent = { steer: 0, gas: false, brake: false, drift: false, use: false };

export const R = 0.78;
/** Conto alla rovescia, e da quando a quando conviene aver schiacciato il gas per partire a razzo. */
export const COUNT = 3.4, ROCKET = [0.25, 1.15] as const;
const GRAVITY = 21, TURN = 1.62, SPIN = 1.15, SAFE = 1.6, ROULETTE = 1.5, CRATE_BACK = 4;
/**
 * La derapata. In radianti al secondo: l'arco che fa da sola, quanto si stringe col volante dentro, quanto si allarga a
 * controsterzo; `ease` è in quanto entra. Il resto tiene lontani dal muro interno: a che distanza ci si raddrizza, quanto si può
 * puntare dentro per ogni metro libero, quanto osa di più chi sterza a fondo, con che forza corregge.
 */
const DRIFT = { arc: 1.1, tighter: 0.7, wider: 0.95, ease: 0.25, room: 2.1, dare: 0.06, open: 0.11, hold: 6 } as const;
/** Da quanta derapata scatta ogni turbo, e quanto dura. */
export const SPARKS = [{ from: 0.85, boost: 0.65 }, { from: 1.8, boost: 1.15 }, { from: 3, boost: 1.8 }] as const;
export const sparkOf = (charge: number) => SPARKS.filter((s) => charge >= s.from).length;
const { abs, atan2, cos, exp, hypot, max, min, sign, sin } = Math;

export interface Kart {
  readonly id: number; readonly name: string;
  x: number; y: number; z: number; yaw: number;
  /** Velocità in avanti, e verticale quando è per aria. */
  v: number; vy: number; air: boolean;
  /** Spinta di lato di chi ti ha urtato. */
  px: number; pz: number;
  /** Il volante adesso. */
  wheel: number;
  drift: -1 | 0 | 1; /** Da 0 a 1, quanto è entrata la derapata. */ slide: number; charge: number; /** Tiene il tasto da prima. */ held: boolean;
  boost: number;
  /** Girato su sé stesso: tempo che manca, e quanto è al riparo dopo. */
  spin: number; safe: number;
  star: number; fined: number;
  item: ItemId | null; uses: number; /** La cassa sta ancora scegliendo. */ rolling: number;
  /** In volo ha fatto l'acrobazia: atterrando scatta. */
  trick: boolean; jumped: boolean; airtime: number;
  spot: Spot;
  /** A quanti metri dal traguardo di tutti è la sua partenza, che è anche il suo arrivo. */
  readonly start: number;
  /** Metri fatti in tutto dalla sua partenza: sotto zero prima del traguardo la prima volta. */
  run: number; lap: number; place: number;
  lapAt: number; laps: number[]; /** Quando ha finito. */ done: number | null;
  wrong: number; revs: number | null; pad: number;
}
export interface Ball { id: number; kind: "boccia" | "cinghiale"; by: number; x: number; y: number; z: number; yaw: number; near: number; life: number; bounces: number; goal: number | null; d: number }
export interface Slick { id: number; by: number; x: number; y: number; z: number; age: number }
export type WorldEvent =
  | { type: "via" } | { type: "fine" }
  | { type: "giro"; who: number; lap: number; time: number; best: boolean } | { type: "arrivo"; who: number; place: number }
  | { type: "cassa"; who: number; at: readonly [number, number, number] } | { type: "pronto"; who: number; item: ItemId } | { type: "usa"; who: number; item: ItemId }
  | { type: "turbo"; who: number; why: "partenza" | "derapata" | "salto" | "striscia" | "oggetto"; level: number }
  | { type: "saltello"; who: number } | { type: "volo"; who: number } | { type: "acrobazia"; who: number } | { type: "atterra"; who: number; hard: number }
  | { type: "botto"; who: number; hard: number; at: readonly [number, number, number] } | { type: "frontale"; who: number; other: number; hard: number } | { type: "urto"; who: number; other: number }
  | { type: "colpito"; who: number; by: number; what: ItemId } | { type: "multa"; who: number; by: number } | { type: "rotto"; at: readonly [number, number, number]; kind: Ball["kind"] };

export type Saved = ReturnType<World["save"]>;
export class World {
  phase: "via" | "gara" | "fine" = "via";
  clock = COUNT;
  /** Secondi di gara. */
  time = 0;
  readonly karts: Kart[];
  readonly mine = 0;
  readonly track: Track;
  readonly crates: (Mark & { x: number; y: number; z: number; /** Tra quanto torna. */ back: number })[];
  readonly pads: (Mark & { x: number; z: number; tx: number; tz: number })[];
  balls: Ball[] = [];
  slicks: Slick[] = [];
  private readonly brains: Brain[];
  private events: WorldEvent[] = [];
  private next = 1;
  constructor(readonly setup: Setup, readonly random: () => number = Math.random) {
    const { CRATES, gap, gridAt, locate, PADS, spotAt, surface } = (this.track = TRACKS[setup.track].track), n = setup.racers.length;
    this.crates = CRATES.map((c) => { const p = spotAt(c.s, c.d); return { ...c, x: p.x, z: p.z, y: surface(p.x, p.z, c), back: 0 }; });
    this.pads = PADS.map((c) => { const p = spotAt(c.s, c.d); return { ...c, x: p.x, z: p.z, tx: p.tx, tz: p.tz }; });
    this.karts = setup.racers.map(({ name }, id): Kart => {
      // Chi gioca parte dal fondo: così ha qualcuno da passare.
      const slot = id ? id - 1 : n - 1, p = gridAt(slot, n), spot = locate(p.x, p.z, p.i);
      return {
        id, name, x: p.x, z: p.z, y: surface(p.x, p.z, spot), yaw: p.yaw, v: 0, vy: 0, air: false, px: 0, pz: 0, wheel: 0, drift: 0, slide: 0, charge: 0, held: false, boost: 0, spin: 0, safe: 0, star: 0, fined: 0,
        item: null, uses: 0, rolling: 0, trick: false, jumped: false, airtime: 0, spot, start: p.start, run: gap(p.start, spot.s), lap: 1, place: slot + 1, lapAt: 0, laps: [], done: null, wrong: 0, revs: null, pad: 0,
      };
    });
    this.brains = this.karts.map((k) => new Brain(k, setup.skill, random));
  }
  /** La gara com'è adesso, da riprendere se la pagina si ricarica. */
  save() {
    const { setup, phase, clock, time, karts, balls, slicks, next } = this;
    return { setup, phase, clock, time, karts, balls, slicks, next, crates: this.crates.map((c) => c.back), brains: this.brains.map((b) => b.save()) };
  }
  static from({ setup, karts, crates, brains, ...rest }: Saved, random?: () => number) {
    const w = new World(setup, random);
    Object.assign(w, rest);
    karts.forEach((k, i) => Object.assign(w.karts[i], k));
    crates.forEach((back, i) => { w.crates[i].back = back; });
    brains.forEach((b, i) => w.brains[i].load(b));
    return w;
  }
  get me() { return this.karts[this.mine]; }
  get top() { return ENGINES[this.setup.engine].top; }
  take() { const e = this.events; this.events = []; return e; }
  /** Dal primo all'ultimo. */
  order() { return [...this.karts].sort((a, b) => a.place - b.place); }

  step(dt: number, want: Intent) {
    if (this.phase === "via") {
      this.clock -= dt;
      for (const k of this.karts) {
        const gas = k === this.me ? want.gas : this.clock < this.brains[k.id].launch;
        k.revs = gas ? (k.revs ?? this.clock) : null;
        k.held = k === this.me && want.drift;
      }
      if (this.clock > 0) return;
      this.phase = "gara";
      this.events.push({ type: "via" });
      for (const k of this.karts) if (k.revs !== null && k.revs >= ROCKET[0] && k.revs <= ROCKET[1]) this.push(k, 1.1, "partenza", 2);
      return;
    }
    this.time += dt;
    for (const c of this.crates) c.back = max(0, c.back - dt);
    for (const k of this.karts) this.drive(k, k === this.me && k.done === null ? want : this.brains[k.id].think(this, dt), dt);
    this.bump();
    this.roll(dt);
    this.slide(dt);
    this.rank();
    if (this.phase === "gara" && this.me.done !== null) { this.phase = "fine"; this.events.push({ type: "fine" }); }
  }

  /** Dà una spinta: quella più lunga vince. */
  private push(k: Kart, seconds: number, why: Extract<WorldEvent, { type: "turbo" }>["why"], level = 1) {
    k.boost = max(k.boost, seconds);
    this.events.push({ type: "turbo", who: k.id, why, level });
  }
  private drive(k: Kart, want: Intent, dt: number) {
    const { bend, fence, gap, LAP, locate, surface } = this.track, spinning = k.spin > 0;
    k.spin = max(0, k.spin - dt); k.safe = max(0, k.safe - dt); k.star = max(0, k.star - dt); k.fined = max(0, k.fined - dt); k.boost = max(0, k.boost - dt); k.pad = max(0, k.pad - dt);
    if (k.rolling > 0 && (k.rolling -= dt) <= 0) {
      k.rolling = 0;
      const n = this.karts.length;
      k.item = draw(n > 1 ? (k.place - 1) / (n - 1) : 1, this.random, n === 1);
      k.uses = ITEMS[k.item].uses;
      this.events.push({ type: "pronto", who: k.id, item: k.item });
    }
    if (want.use && k.item && !spinning && k.done === null) this.use(k);

    // --- Volante e derapata ---
    const steer = spinning ? 0 : clamp(want.steer, -1, 1), press = want.drift && !k.held;
    k.held = want.drift;
    k.wheel += (steer - k.wheel) * (1 - exp(-dt * 13));
    if (press && !spinning) {
      if (!k.air) { k.vy = 2.7; k.air = true; k.airtime = 0; k.jumped = false; this.events.push({ type: "saltello", who: k.id }); }
      else if (k.jumped && !k.trick) { k.trick = true; this.events.push({ type: "acrobazia", who: k.id }); }
    }
    if (!k.drift && want.drift && !k.air && !spinning && k.v > 9 && abs(steer) > 0.25) { k.drift = sign(steer) as 1 | -1; k.charge = 0; }
    if (k.drift) {
      if (!want.drift || spinning || k.v < 7) {
        const level = want.drift || spinning ? 0 : sparkOf(k.charge);
        if (level) this.push(k, SPARKS[level - 1].boost, "derapata", level);
        k.drift = 0; k.charge = 0;
      } else if (!k.air) k.charge += dt * (0.72 + 0.55 * max(0, steer * k.drift));
    }
    const grip = clamp(k.v / 7, -1, 1) * (k.air ? 0.45 : 1) * (1 - 0.22 * clamp(k.v / this.top - 0.75, 0, 0.6));
    k.slide = k.drift ? min(1, k.slide + dt / DRIFT.ease) : 0;
    // Derapando si segue la curva: quanto si può puntare dentro dipende da quanto è lontano il muro interno, e vicino al muro ci si riallarga da soli.
    let arc = 0;
    if (k.drift) {
      const inner = k.wheel * k.drift, space = k.drift > 0 ? k.spot.right - k.spot.d : k.spot.left + k.spot.d, dive = turnOf(atan2(k.spot.tx, k.spot.tz) - k.yaw) * k.drift;
      const limit = (bend(k.spot.s + 1, 6) / 6) * k.v * k.drift + (clamp((space - DRIFT.room) * DRIFT.open, -0.15, 0.55) + DRIFT.dare * inner - dive) * DRIFT.hold;
      arc = k.drift * max(-0.6, min(DRIFT.arc + (inner > 0 ? DRIFT.tighter : DRIFT.wider) * inner, limit));
    }
    k.yaw = turnOf(k.yaw - (k.wheel * TURN * (1 - k.slide) + arc * k.slide) * grip * dt);

    // --- Gas ---
    const fx = sin(k.yaw), fz = cos(k.yaw), hill = (surface(k.x + fx * 2, k.z + fz * 2, { s: -99, d: 99 }) - surface(k.x - fx * 2, k.z - fz * 2, { s: -99, d: 99 })) / 4;
    const pace = k === this.me && k.done === null ? 1 : this.brains[k.id].pace(this);
    const top = this.top * pace * (1 - clamp(hill, -0.24, 0.24) * 0.9) * (k.boost > 0 ? 1.36 : k.star > 0 ? 1.18 : 1) * (k.fined > 0 && k.star <= 0 ? 0.58 : 1) * (k.done === null ? 1 : 0.75);
    if (spinning) k.v *= exp(-dt * 2.6);
    else if (k.boost > 0 && !want.brake) k.v += min(max(0, top - k.v), 46 * dt) - max(0, k.v - top) * dt;
    else if (want.brake) k.v = k.v > 0 ? max(0, k.v - 30 * dt) : max(-5.5, k.v - 9 * dt);
    else if (want.gas) k.v = k.v < top ? min(top, k.v + (17 * (1 - 0.72 * max(0, k.v / top))) * dt) : max(top, k.v - 11 * dt);
    else k.v -= sign(k.v) * min(abs(k.v), 7 * dt);
    if (!spinning && !k.air && abs(k.wheel) > 0.5 && !k.drift && k.v > this.top * 0.8) k.v -= 3.2 * (abs(k.wheel) - 0.5) * dt;

    // --- Si va ---
    k.px *= exp(-dt * 5); k.pz *= exp(-dt * 5);
    k.x += (fx * k.v + k.px) * dt; k.z += (fz * k.v + k.pz) * dt;
    const last = k.spot, hit = fence(k, R, last.i);
    k.spot = hit?.spot ?? locate(k.x, k.z, last.i);
    if (hit) {
      const into = fx * hit.nx + fz * hit.nz;
      if (into > 0 && k.v > 0) {
        // Si scivola lungo il muro: più ci si va dritti, più si perde.
        const hard = into * k.v;
        k.yaw = atan2(fx - hit.nx * into * 1.12, fz - hit.nz * into * 1.12);
        k.v *= 1 - 0.62 * into;
        if (hard > 2.5) this.events.push({ type: "botto", who: k.id, hard: min(1, hard / 14), at: [k.x + hit.nx * R, k.y + 0.4, k.z + hit.nz * R] });
        if (hard > 7) { k.drift = 0; k.charge = 0; }
      } else if (k.v < 0) k.v *= 0.5;
      k.v -= sign(k.v) * min(abs(k.v), 5 * dt);
      const out = k.px * hit.nx + k.pz * hit.nz;
      if (out > 0) { k.px -= hit.nx * out * 1.4; k.pz -= hit.nz * out * 1.4; }
    }

    // --- Su e giù ---
    const g = surface(k.x, k.z, k.spot);
    if (k.air) {
      k.airtime += dt;
      k.vy -= GRAVITY * dt;
      k.y += k.vy * dt;
      if (k.y <= g && (k.vy <= 0 || k.y < g - 0.05)) {
        if (k.airtime > 0.3) this.events.push({ type: "atterra", who: k.id, hard: clamp(-k.vy / 9, 0.1, 1) });
        k.y = g; k.air = false; k.vy = 0;
        if (k.trick) this.push(k, 0.8, "salto", 1);
        k.trick = k.jumped = false;
      }
    } else {
      const climb = (g - k.y) / dt;
      // Il suolo scappa da sotto (o si passa la cima di un dosso): si vola con la spinta che si aveva.
      if ((k.vy > 3 && climb < k.vy * 0.5) || g < k.y - 0.12 - max(0, -k.vy) * dt) {
        k.air = true; k.airtime = 0; k.jumped = true; k.vy = clamp(k.vy, 0, 7.5);
        this.events.push({ type: "volo", who: k.id });
      } else { k.vy = clamp(climb, -6, 9); k.y = g; }
    }

    // --- Giri ---
    k.run += gap(last.s, k.spot.s);
    const facing = fx * k.spot.tx + fz * k.spot.tz;
    k.wrong = facing < -0.35 && k.v > 1 ? k.wrong + dt : 0;
    if (k.done === null && k.run >= k.lap * LAP) {
      const time = this.time - k.lapAt, best = k.laps.every((t) => time < t);
      k.laps.push(time);
      k.lapAt = this.time;
      this.events.push({ type: "giro", who: k.id, lap: k.lap, time, best });
      if (k.lap >= this.setup.laps) { k.done = this.time; k.item = null; k.rolling = 0; this.events.push({ type: "arrivo", who: k.id, place: this.karts.filter((o) => o.done !== null).length }); }
      else k.lap++;
    }

    // --- Cose per terra ---
    if (!k.air || k.y - g < 0.5) {
      if (k.pad <= 0) for (const p of this.pads) {
        const dx = k.x - p.x, dz = k.z - p.z;
        if (fx * p.tx + fz * p.tz > 0 && abs(dx * p.tx + dz * p.tz) < PAD.long / 2 + 0.4 && abs(-dx * p.tz + dz * p.tx) < PAD.half + 0.4) { k.pad = 0.9; this.push(k, 0.95, "striscia", 2); }
      }
      for (const o of this.slicks) if ((o.by !== k.id || o.age > 1.2) && hypot(k.x - o.x, k.z - o.z) < 1.35) { o.age = 999; this.hurt(k, o.by, "olio"); }
    }
    for (const c of this.crates) {
      if (c.back > 0 || abs(k.x - c.x) > 1.5 || abs(k.z - c.z) > 1.5 || hypot(k.x - c.x, k.z - c.z) > 1.45 || k.y > c.y + 1.6) continue;
      c.back = CRATE_BACK;
      this.events.push({ type: "cassa", who: k.id, at: [c.x, c.y + 0.8, c.z] });
      if (!k.item && !k.rolling && k.done === null) k.rolling = ROULETTE;
    }
  }

  /** Lo hanno preso: gira su sé stesso. */
  private hurt(k: Kart, by: number, what: ItemId) {
    if (k.safe > 0 || k.star > 0 || k.spin > 0 || k.done !== null) return false;
    k.spin = SPIN; k.safe = SPIN + SAFE; k.boost = 0; k.drift = 0; k.charge = 0;
    this.events.push({ type: "colpito", who: k.id, by, what });
    return true;
  }
  private use(k: Kart) {
    const { fence, locate, surface } = this.track, item = k.item!, fx = sin(k.yaw), fz = cos(k.yaw);
    if (--k.uses <= 0) k.item = null;
    this.events.push({ type: "usa", who: k.id, item });
    if (item === "caffe" || item === "moka") this.push(k, 1.25, "oggetto", 3);
    else if (item === "asso") k.star = 7;
    else if (item === "olio") {
      const p = { x: k.x - fx * 2, z: k.z - fz * 2 }, at = fence(p, 0.5, k.spot.i)?.spot ?? locate(p.x, p.z, k.spot.i);
      this.slicks.push({ id: this.next++, by: k.id, ...p, y: surface(p.x, p.z, at), age: 0 });
      if (this.slicks.length > 24) this.slicks.shift();
    } else if (item === "autovelox") {
      for (const o of this.karts) if (o.place < k.place && o.done === null && o.star <= 0) { o.fined = 2.6; o.boost = 0; this.events.push({ type: "multa", who: o.id, by: k.id }); }
    } else {
      // Quello prima in classifica; se si corre nei due versi può essere dall'altra parte del viale, e allora chi si ha davanti sulla strada.
      const { gap, twoWay } = this.track, away = (o: Kart) => { const g = gap(k.spot.s, o.spot.s); return g > 0 ? g : Infinity; };
      const ahead = item !== "cinghiale" ? null : twoWay ? this.karts.filter((o) => o !== k && o.done === null && away(o) < 400).sort((a, b) => away(a) - away(b))[0] : this.karts.find((o) => o.place === k.place - 1 && o.done === null);
      this.balls.push({ id: this.next++, kind: item, by: k.id, x: k.x + fx * 1.9, z: k.z + fz * 1.9, y: k.y, yaw: k.yaw, near: k.spot.i, life: item === "boccia" ? 7 : 14, bounces: 0, goal: ahead?.id ?? null, d: k.spot.d });
    }
  }
  /** Bocce e cinghiali. */
  private roll(dt: number) {
    const { fence, gap, locate, raceLine, spotAt, surface } = this.track;
    for (const b of this.balls) {
      b.life -= dt;
      const fast = (b.kind === "boccia" ? 1.75 : 1.5) * this.top;
      if (b.kind === "cinghiale") {
        const at = locate(b.x, b.z, b.near), goal = b.goal === null ? null : this.karts[b.goal], left = goal ? gap(at.s, goal.spot.s) : Infinity;
        // Segue la strada; quando è vicino punta chi deve prendere, a meno che sia dall'altra parte della rotatoria.
        const close = goal && left > -3 && left < 16 && abs(goal.spot.d - at.d) < 9;
        const way = close ? atan2(goal.x - b.x, goal.z - b.z) : (() => { const p = spotAt(at.s + 9, raceLine(at.s + 9)); return atan2(p.x - b.x, p.z - b.z); })();
        b.yaw = turnOf(b.yaw + clamp(turnOf(way - b.yaw), -5.5 * dt, 5.5 * dt));
      }
      b.x += sin(b.yaw) * fast * dt; b.z += cos(b.yaw) * fast * dt;
      const hit = fence(b, 0.4, b.near), at = hit?.spot ?? locate(b.x, b.z, b.near);
      b.near = at.i;
      b.y = max(surface(b.x, b.z, at), b.y - 9 * dt);
      if (hit) {
        const fx = sin(b.yaw), fz = cos(b.yaw), into = fx * hit.nx + fz * hit.nz;
        if (into > 0) { b.yaw = atan2(fx - 2 * into * hit.nx, fz - 2 * into * hit.nz); if (b.kind === "boccia" && ++b.bounces > 5) b.life = 0; }
      }
      for (const k of this.karts) {
        if (b.life <= 0 || (k.id === b.by && b.life > (b.kind === "boccia" ? 6.4 : 13)) || hypot(k.x - b.x, k.z - b.z) > 1.25 || abs(k.y - b.y) > 1.3) continue;
        b.life = 0;
        this.hurt(k, b.by, b.kind);
      }
      if (b.life <= 0) this.events.push({ type: "rotto", at: [b.x, b.y + 0.4, b.z], kind: b.kind });
    }
    this.balls = this.balls.filter((b) => b.life > 0);
  }
  private slide(dt: number) {
    for (const o of this.slicks) o.age += dt;
    this.slicks = this.slicks.filter((o) => o.age < 45);
  }
  /** I kart si spingono. */
  private bump() {
    const { karts } = this;
    for (let i = 0; i < karts.length; i++) for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j], dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 1e-6, want = R * 2;
      if (d >= want || abs(a.y - b.y) > 1) continue;
      const nx = dx / d, nz = dz / d, by = (want - d) / 2;
      if (a.star > 0 !== b.star > 0) this.hurt(a.star > 0 ? b : a, a.star > 0 ? a.id : b.id, "asso");
      a.x -= nx * by; a.z -= nz * by; b.x += nx * by; b.z += nz * by;
      const close = (sin(a.yaw) * a.v - sin(b.yaw) * b.v) * nx + (cos(a.yaw) * a.v - cos(b.yaw) * b.v) * nz;
      if (close <= 0) continue;
      const p = min(7, 1.2 + close * 0.45);
      a.px -= nx * p; a.pz -= nz * p; b.px += nx * p; b.pz += nz * p;
      // Uno va e l'altro viene: più ci si prende in pieno, più ci si ferma. Si rimbalza, ognuno verso la sua destra, così poi si passa.
      const into = (k: Kart, way: number) => (sin(k.yaw) * nx + cos(k.yaw) * nz) * way * sign(k.v);
      if (cos(a.yaw - b.yaw) < -0.3 && into(a, 1) > 0.2 && into(b, -1) > 0.2 && close > 12) {
        const hard = min(1, close / 42);
        for (const [k, way] of [[a, 1], [b, -1]] as const) {
          if (k.star > 0) continue;
          const full = into(k, way);
          k.v = k.v * (1 - full) - sign(k.v) * full * 5 * hard;
          k.boost = 0; k.drift = 0; k.charge = 0;
          k.px -= cos(k.yaw) * 6 * hard; k.pz += sin(k.yaw) * 6 * hard;
        }
        this.events.push({ type: "frontale", who: a.id, other: b.id, hard });
        continue;
      }
      if (close > 1.5) this.events.push({ type: "urto", who: a.id, other: b.id });
    }
  }
  private rank() {
    const far = (k: Kart) => (k.done === null ? k.run : 1e9 - k.done);
    [...this.karts].sort((a, b) => far(b) - far(a)).forEach((k, i) => { k.place = i + 1; });
  }
  /** Quanto ci mette, per chi non è ancora arrivato: si conta dal passo che ha tenuto. */
  timeOf(k: Kart): number { return k.done ?? (this.time * this.setup.laps * this.track.LAP) / max(1, k.run); }
}

