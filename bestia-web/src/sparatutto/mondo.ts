/**
 * La sfida in piazza, senza disegno: chi c'è, chi spara, chi cade e chi vince. `step` fa passare un pezzetto di tempo
 * e lascia in `events` quello che è successo, per chi deve farlo vedere e sentire.
 *
 * Con più telefoni ognuno ha il suo mondo e comanda il suo personaggio (passi, mira e colpi). Uno solo, l'arbitro, decide
 * il resto: vita, punti, rientri, roba da raccogliere e chi è mosso dal computer. Gli altri hanno comunque tutto, così
 * l'arbitro può cambiare in ogni momento (`promote`, `demote`).
 */
import { clamp, touch, type Arena, type Vec } from "./arena";
import { ARSENAL, HEADSHOT, LOB, WEAPONS, type WeaponId } from "./armi";
import { Brain, type Skill } from "./computer";
import { MAPS, type MapId } from "./mappe";
import { COFFEE, healOf, isGun, STUFF, type Goods } from "./roba";

export type { Goods } from "./roba";

export type Mode = "squadre" | "tutti";
export const TEAMS = [{ name: "Spade", color: "#4f9dff" }, { name: "Coppe", color: "#ff5f57" }] as const;
export type Team = 0 | 1;

export interface Setup {
  mode: Mode;
  /** `human`: lo comanda qualcuno (se no il computer). Da soli il primo è chi gioca da questo schermo. */
  fighters: readonly { name: string; team: Team; human?: boolean }[];
  /** Eliminazioni per vincere, e secondi al massimo. */
  goal: number;
  seconds: number;
  skill: Skill;
  /** In che piazza; se non si dice, quella di Cortona. */
  map?: MapId;
  /** Giro libero: niente punti né tempo, si va per il paese e gli altri stanno sempre nei paraggi di chi gioca. */
  roam?: true;
  /** Nessuno è nemico di nessuno: ci si incontra e basta. */
  peace?: true;
}
/** Quello che in un mondo aperto succede oltre ai personaggi: macchine, paesani, treni. */
export interface Extra {
  /** Chi gioca è al volante: ci pensa lui a muoverlo, e qui dice di sì. */
  drive: (f: Fighter, i: Intent, dt: number) => boolean;
  step: (dt: number) => void;
  /** A che distanza un colpo trova qualcosa che si muove; `who`: è una persona. */
  ray: (from: Vec, dir: Vec, reach: number) => { at: number; who?: number; head?: boolean };
  /** Dove tirare se il mirino passa su una persona, o a meno di `near` radianti. */
  aim: (from: Vec, dir: Vec, reach: number, near: number) => Vec | null;
  /** Chi gioca ha colpito quella persona. `push`: da che parte la spinge. */
  strike: (who: number, amount: number, head: boolean, at: Vec, push: readonly [number, number]) => void;
}
/** Un posto vuoto: chi lo occupava se n'è andato, o non è ancora arrivato nessuno. */
export const NOBODY = Infinity;

/** Quello che uno vuole fare adesso. */
export interface Intent { right: number; ahead: number; yaw: number; pitch: number; fire: boolean; reload: boolean; roll: boolean; swap: WeaponId | null; /** Al volante: freno a mano tirato. */ hand?: boolean }
export const still = (yaw = 0): Intent => ({ right: 0, ahead: 0, yaw, pitch: 0, fire: false, reload: false, roll: false, swap: null });

export interface Fighter {
  id: number; name: string; team: Team;
  x: number; z: number; vx: number; vz: number;
  /** Verso in cui guarda (0 = +z) e quanto in su. */
  yaw: number; pitch: number;
  hp: number;
  /** Secondi al rientro; 0: è in campo. */
  out: number;
  /** Secondi da intoccabile, appena rientrato. */
  safe: number;
  weapon: WeaponId;
  /** Le armi che ha: colpi nel caricatore e di riserva. */
  bag: Partial<Record<WeaponId, { clip: number; rest: number }>>;
  /** Secondi che mancano a finire di ricaricare, e a poter sparare di nuovo. */
  reloading: number; wait: number;
  /** Capriola in corso (secondi che mancano), sua direzione e quanto manca alla prossima. */
  rolling: number; rollX: number; rollZ: number; rest: number;
  /** Secondi dall'ultimo colpo sparato e dall'ultimo preso. */
  fired: number; hurt: number;
  /** Quanto para ancora il giubbotto, secondi che restano del caffè, e da quanto corre dritto. */
  armour: number; fast: number; run: number;
  kills: number; deaths: number; heads: number; shots: number; hits: number; streak: number; best: number;
  brain: Brain | null;
  /** Si muove su un altro telefono: qui si vede soltanto. */
  far: boolean;
  /** È dentro a una macchina: lui non si vede. */
  inside?: boolean;
}
/** Un colpo andato a segno, detto all'arbitro da chi ha sparato. */
export interface Claim { to: number; amount: number; weapon: WeaponId; head: boolean; at: Vec }
export interface Pad { what: Goods; x: number; z: number; /** Secondi prima che torni. */ back: number }
export interface Shell { id: number; by: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number }

export type WorldEvent =
  | { type: "sparo"; who: number; weapon: WeaponId; from: Vec; ends: { at: Vec; wall: boolean }[]; /** Come parte la granata. */ v?: Vec }
  | { type: "colpito"; who: number; by: number; amount: number; weapon: WeaponId; head: boolean; at: Vec }
  | { type: "fuori"; who: number; by: number; weapon: WeaponId; head: boolean }
  | { type: "scoppio"; at: Vec; by: number }
  | { type: "entra"; who: number; x: number; z: number }
  | { type: "ricarica" | "vuoto" | "capriola"; who: number }
  /** Uno arrivato dopo prende il posto di uno del computer. */
  | { type: "cambio"; who: number; name: string }
  | { type: "preso"; who: number; what: Goods }
  | { type: "via" | "fine" };

export const HP = 100, RESPAWN = 3, SAFE = 2, ROLL = 0.5, ROLL_REST = 1.6, COUNTDOWN = 3;
const RUN = 4.9, BODY = 0.34, GUN_UP = 1.38, ARMOUR = 100;
/** Nel giro libero: quanto lontano da chi gioca stanno gli altri, e oltre quanto si riportano vicino. */
const NEAR = [40, 110], LOST = 150;
/** Dove si colpisce una persona: altezza e raggio; la prima è la testa. */
const SHAPE = [[1.62, 0.2], [1.22, 0.27], [0.88, 0.26], [0.45, 0.2]] as const;
const ROLLED = [[0.62, 0.2], [0.5, 0.42]] as const;
const { sin, cos, hypot, max, min, exp } = Math;
/** Dove un colpo trova un corpo con i piedi lì. `low`: raggomitolato; `size`: statura; `sunk`: di quanto è più basso, da seduto. */
export function struck(from: Vec, dir: Vec, [x, feet, z]: Vec, low = false, size = 1, sunk = 0): { at: number; head: boolean } | null {
  let at = Infinity, head = false;
  (low ? ROLLED : SHAPE).forEach(([y, r], i) => {
    const t = touch(from, dir, [x, feet + max(r, y * size - sunk), z], r);
    if (t < at) { at = t; head = i === 0; }
  });
  return at < Infinity ? { at, head } : null;
}

/** Entrando si guarda dove c'è più piazza davanti. */
function facing({ cast, floor, inside }: Arena, x: number, z: number): number {
  let best = 0, yaw = 0;
  for (let i = 0; i < 32; i++) {
    const a = (i / 16) * Math.PI, free = cast([x, floor(x, z) + 1, z], [sin(a), 0, cos(a)], 40);
    let far = 0;
    while (far < free && inside(x + sin(a) * far, z + cos(a) * far)) far += 0.5;
    if (far > best) { best = far; yaw = a; }
  }
  return yaw;
}
export const aimOf = (yaw: number, pitch: number): Vec => [sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)];

export class World {
  readonly arena: Arena;
  readonly fighters: Fighter[];
  readonly pads: Pad[];
  shells: Shell[] = [];
  events: WorldEvent[] = [];
  phase: "via" | "gioco" | "fine" = "via";
  /** Secondi al via, poi secondi alla fine. */
  clock = COUNTDOWN;
  /** Camera di chi gioca: di lato, sopra e dietro la testa. Uguale per ogni schermo: da qui dipende cosa si vede oltre gli angoli. */
  view = { side: 0.44, up: 0.2, back: 2.8 };
  /** Quanto la mira di chi gioca si aggancia da sola (radianti): di più con il dito. */
  assist = 0.012;
  private shellId = 0;
  private look = 1;

  extra: Extra | null = null;
  /** I propri colpi a segno, da dire all'arbitro. */
  claims: Claim[] = [];

  constructor(readonly setup: Setup, readonly random: () => number = Math.random, readonly mine = 0, public boss = true, /** Un campo che non sta tra le piazze. */ arena?: Arena) {
    this.arena = arena ?? MAPS[setup.map ?? "repubblica"].arena;
    if (setup.roam) this.clock = 0;
    const { bases, pads, spawns } = this.arena, placed = [0, 0];
    this.pads = pads.map(([what, x, z]) => ({ what, x, z, back: what === "bombarda" && !setup.roam ? 10 : 0 }));
    this.fighters = setup.fighters.map(({ name, team, human }, id) => {
      const [x, z] = setup.mode === "squadre" ? bases[team][placed[team]++ % 4] : spawns[id % spawns.length];
      return {
        id, name, team, x, z, vx: 0, vz: 0, yaw: facing(this.arena, x, z), pitch: 0, hp: HP, out: 0, safe: SAFE, weapon: "pistola", bag: { pistola: { clip: WEAPONS.pistola.clip, rest: Infinity } },
        reloading: 0, wait: 0, rolling: 0, rollX: 0, rollZ: 0, rest: 0, fired: 9, hurt: 99, armour: 0, fast: 0, run: 0, kills: 0, deaths: 0, heads: 0, shots: 0, hits: 0, streak: 0, best: 0,
        brain: !boss || human || id === mine ? null : new Brain(this.arena.paths(), setup.skill, random), far: id !== mine && (!boss || !!human),
      };
    });
    if (setup.roam && !setup.peace) for (const f of this.fighters) if (f.id !== mine) { const [x, z] = this.around(f); Object.assign(f, { x, z, yaw: facing(this.arena, x, z) }); }
  }
  /** La testa o il petto di uno, per mirare. */
  chest(f: Fighter, y = 1.15): Vec { return [f.x, this.arena.floor(f.x, f.z) + (f.rolling > 0 ? 0.5 : y), f.z]; }
  get me() { return this.fighters[this.mine]; }
  /** Da adesso decide questo telefono. `here`: chi si muove ancora dal suo; gli altri li prende il computer. */
  promote(here: (id: number) => boolean) {
    this.boss = true;
    this.claims = [];
    for (const f of this.fighters) this.drive(f.id, f.id === this.mine || here(f.id));
  }
  /** Da adesso decide un altro. */
  demote() {
    this.boss = false;
    for (const f of this.fighters) { f.brain = null; f.far = f.id !== this.mine; }
  }
  /** L'arbitro dà un personaggio a chi lo comanda, o al computer. */
  drive(id: number, human: boolean) {
    const f = this.fighters[id];
    f.far = human && id !== this.mine;
    f.brain = human ? null : f.brain ?? new Brain(this.arena.paths(), this.setup.skill, this.random);
  }
  foes(a: Fighter, b: Fighter) { return a !== b && !this.setup.peace && (this.setup.mode === "tutti" || a.team !== b.team); }
  score(team: Team) { return this.fighters.reduce((n, f) => n + (f.team === team ? f.kills : 0), 0); }
  /** Chi è in testa: più di uno se sono pari. */
  leaders(): Fighter[] {
    if (this.setup.mode === "squadre") {
      const [a, b] = [this.score(0), this.score(1)];
      return a === b ? [...this.fighters] : this.fighters.filter((f) => f.team === (a > b ? 0 : 1));
    }
    const top = max(...this.fighters.map((f) => f.kills));
    return this.fighters.filter((f) => f.kills === top);
  }
  setAssist(k: number) { this.assist = k; }
  take() {
    const list = this.events;
    this.events = [];
    return list;
  }

  /** Da dove guarda chi gioca: la camera sta dietro alla spalla destra, e si avvicina se ha un muro alle spalle. */
  eye(f: Fighter, { yaw, pitch }: { yaw: number; pitch: number } = f): { at: Vec; dir: Vec; pivot: Vec } {
    const { side, up, back } = this.view, dir = aimOf(yaw, pitch), head: Vec = [f.x, this.arena.floor(f.x, f.z) + 1.62, f.z];
    const go = (from: Vec, d: Vec, long: number): Vec => {
      const free = max(0, this.arena.cast(from, d, long + 0.2) - 0.2);
      const k = min(long, free);
      return [from[0] + d[0] * k, from[1] + d[1] * k, from[2] + d[2] * k];
    };
    const out = hypot(side, up), pivot = go(head, [(-cos(yaw) * side) / out, up / out, (sin(yaw) * side) / out], out);
    return { at: go(pivot, [-dir[0], -dir[1], -dir[2]], back), dir, pivot };
  }
  /** Su chi è puntato il mirino di chi gioca. */
  target: Fighter | null = null;
  /** Il mirino è su una persona del paese. */
  onFolk = false;
  /** Il punto sotto il mirino: la mira si aggancia un filo a chi ci passa vicino. */
  private sight(f: Fighter): Vec {
    const { pivot, dir } = this.eye(f), reach = WEAPONS[f.weapon].reach;
    let long = this.arena.cast(pivot, dir, reach), best = this.assist, pull: Vec | null = null;
    this.target = null;
    this.onFolk = false;
    for (const o of this.fighters) {
      if (!this.foes(f, o) || o.out > 0) continue;
      const t = this.meets(o, pivot, dir);
      if (t && t.at < long) { long = t.at; this.target = o; }
    }
    if (!this.target)
      for (const o of this.fighters) {
        if (!this.foes(f, o) || o.out > 0) continue;
        const c = this.chest(o), v: Vec = [c[0] - pivot[0], c[1] - pivot[1], c[2] - pivot[2]], d = hypot(...v), off = Math.acos(clamp((v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]) / d, -1, 1)) - 0.28 / d;
        if (off < best && d < reach && this.arena.clear(pivot, c)) { best = off; pull = c; this.target = o; }
      }
    if (!this.target && this.extra && f === this.me) { pull = this.extra.aim(pivot, dir, long, best); this.onFolk = !!pull; }
    return pull ?? [pivot[0] + dir[0] * long, pivot[1] + dir[1] * long, pivot[2] + dir[2] * long];
  }
  private meets(o: Fighter, from: Vec, dir: Vec): { at: number; head: boolean } | null {
    return struck(from, dir, [o.x, this.arena.floor(o.x, o.z), o.z], o.rolling > 0);
  }

  step(dt: number, mine: Intent) {
    if (this.phase === "fine") return;
    this.clock -= dt;
    if (this.phase === "via") {
      const me = this.me;
      me.yaw = mine.yaw;
      me.pitch = mine.pitch;
      if (this.clock > 0) return;
      this.begin();
    }
    for (const f of this.fighters) {
      if (f.out > 0) {
        f.out -= dt;
        // Un ospite aspetta che glielo dica l'arbitro.
        if (f.out <= 0) { if (this.boss) this.enter(f); else f.out = 1e-3; }
        continue;
      }
      if (f.far) { this.age(f, dt); continue; }
      if (f === this.me && this.extra?.drive(f, mine, dt)) { this.age(f, dt); continue; }
      this.act(f, f.brain ? f.brain.think(this, f, dt) : mine, dt);
      if (this.over()) return;
    }
    // Nessuno sta dentro a un altro.
    this.extra?.step(dt);
    const on = this.fighters.filter((f) => f.out <= 0 && !f.inside);
    on.forEach((a, i) => on.slice(i + 1).forEach((b) => {
      const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz), gap = BODY * 2 - d;
      if (gap <= 0) return;
      const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
      // Chi sta su un altro telefono si scosta da solo.
      if (a.far && b.far) return;
      const k = a.far ? 0 : b.far ? 1 : 0.5;
      a.x -= nx * gap * k; a.z -= nz * gap * k;
      b.x += nx * gap * (1 - k); b.z += nz * gap * (1 - k);
      if (!a.far) this.arena.push(a, BODY);
      if (!b.far) this.arena.push(b, BODY);
    }));
    this.fly(dt);
    if (this.setup.roam && !this.setup.peace && (this.look -= dt) <= 0) { this.look = 1; this.gather(); }
    for (const p of this.pads) {
      p.back = max(0, p.back - dt);
      if (p.back > 0 || !this.boss) continue;
      const f = on.find((o) => o.out <= 0 && hypot(o.x - p.x, o.z - p.z) < 0.9 && this.grab(o, p.what));
      if (!f) continue;
      p.back = STUFF[p.what].back;
      this.events.push({ type: "preso", who: f.id, what: p.what });
    }
    this.sight(this.me);
    if (!this.over() && this.clock <= 0) { if (this.boss) this.finish(); else this.clock = 0; }
  }
  private begin() {
    this.phase = "gioco";
    this.clock = this.setup.seconds;
    this.events.push({ type: "via" });
  }

  private over() {
    if (this.phase === "fine") return true;
    if (!this.boss) return false;
    const best = this.setup.mode === "squadre" ? max(this.score(0), this.score(1)) : max(...this.fighters.map((f) => f.kills));
    if (best < this.setup.goal) return false;
    this.finish();
    return true;
  }
  private finish() {
    this.phase = "fine";
    this.clock = max(0, this.clock);
    this.events.push({ type: "fine" });
  }

  /** Raccoglie: dice di no se non gli serve. */
  grab(f: Fighter, what: Goods): boolean {
    if (what === "giubbotto") {
      if (f.armour >= ARMOUR) return false;
      f.armour = ARMOUR;
      return true;
    }
    if (what === "colpi") {
      let any = false;
      for (const id of ARSENAL) { const b = f.bag[id], { most, start } = WEAPONS[id]; if (b && b.rest < most) { b.rest = min(most, b.rest + start); any = true; } }
      return any;
    }
    if (!isGun(what)) {
      // Il caffè si prende anche da sani: fa andare più forte.
      const awake = what === "caffe" && f.fast < COFFEE / 2;
      if (f.hp >= HP && !awake) return false;
      if (awake) f.fast = COFFEE;
      f.hp = min(HP, f.hp + healOf(what));
      return true;
    }
    const w = WEAPONS[what], has = f.bag[what];
    if (has) {
      if (has.rest >= w.most) return false;
      has.rest = min(w.most, has.rest + w.start);
      return true;
    }
    f.bag[what] = { clip: w.clip, rest: w.start };
    this.draw(f, what);
    return true;
  }
  private draw(f: Fighter, id: WeaponId) {
    if (f.weapon === id || !f.bag[id]) return;
    f.weapon = id;
    f.reloading = 0;
    f.wait = 0.25;
  }

  private age(f: Fighter, dt: number) {
    f.fired += dt;
    f.hurt += dt;
    f.safe = max(0, f.safe - dt);
    f.fast = max(0, f.fast - dt);
    // Chi non viene colpito per un po' si riprende.
    if (f.hurt > 6) f.hp = min(HP, f.hp + 9 * dt);
  }
  private act(f: Fighter, i: Intent, dt: number) {
    f.yaw = i.yaw;
    f.pitch = clamp(i.pitch, -1.1, 0.9);
    this.age(f, dt);
    f.wait = max(0, f.wait - dt);
    f.rest = max(0, f.rest - dt);

    // Passi: avanti e a destra di dove guarda.
    const size = hypot(i.right, i.ahead), k = size > 1 ? 1 / size : 1, r = i.right * k, a = i.ahead * k;
    const wx = -cos(f.yaw) * r + sin(f.yaw) * a, wz = sin(f.yaw) * r + cos(f.yaw) * a;
    if (i.roll && f.rolling <= 0 && f.rest <= 0) {
      const long = hypot(wx, wz);
      f.rollX = long > 0.2 ? wx / long : sin(f.yaw);
      f.rollZ = long > 0.2 ? wz / long : cos(f.yaw);
      f.rolling = ROLL;
      f.rest = ROLL + ROLL_REST;
      f.reloading = 0;
      this.events.push({ type: "capriola", who: f.id });
    }
    if (f.rolling > 0) {
      f.rolling = max(0, f.rolling - dt);
      f.vx = f.rollX * 7.6;
      f.vz = f.rollZ * 7.6;
    } else {
      // In giro per il paese, chi va dritto senza sparare dopo un po' si mette a correre.
      f.run = this.setup.roam && a > 0.75 && f.fired > 0.6 && hypot(f.vx, f.vz) > 2.5 ? f.run + dt : 0;
      const fast = RUN * (f.fired < 0.3 ? 0.8 : 1) * (a < -0.3 ? 0.85 : 1) * (f.fast > 0 ? 1.25 : 1) * (1 + 0.45 * clamp(f.run - 0.7, 0, 1)), ease = 1 - exp(-dt * 12);
      f.vx += (wx * fast - f.vx) * ease;
      f.vz += (wz * fast - f.vz) * ease;
    }
    f.x += f.vx * dt;
    f.z += f.vz * dt;
    this.arena.push(f, BODY);

    // Armi.
    if (i.swap) this.draw(f, i.swap);
    const w = WEAPONS[f.weapon], load = f.bag[f.weapon]!;
    if (f.reloading > 0) {
      f.reloading -= dt;
      if (f.reloading <= 0) {
        const n = min(w.clip - load.clip, load.rest);
        load.clip += n;
        load.rest -= n;
        f.reloading = 0;
      }
    }
    if (f.rolling > 0) return;
    if (f.reloading === 0 && load.rest > 0 && load.clip < w.clip && (i.reload || load.clip === 0) && f.wait === 0) {
      f.reloading = w.reload;
      this.events.push({ type: "ricarica", who: f.id });
    }
    if (!i.fire || f.wait > 0 || f.reloading > 0) return;
    if (load.clip === 0) {
      // Finiti tutti i colpi: si torna a quella migliore che ne ha ancora.
      this.events.push({ type: "vuoto", who: f.id });
      this.draw(f, [...ARSENAL].reverse().find((id) => f.bag[id] && f.bag[id].clip + f.bag[id].rest > 0) ?? "pistola");
      return;
    }
    load.clip--;
    f.wait = w.every;
    f.fired = f.safe = 0;
    this.shoot(f, w.blast ? 1 : w.pellets);
  }

  private shoot(f: Fighter, pellets: number) {
    const w = WEAPONS[f.weapon], out: Vec = aimOf(f.yaw, f.pitch), from: Vec = [f.x - cos(f.yaw) * 0.16, this.arena.floor(f.x, f.z) + GUN_UP, f.z + sin(f.yaw) * 0.16];
    let dir = out;
    if (!f.brain) {
      // Il colpo parte dall'arma ma va dove guarda il mirino.
      const p = this.sight(f), v: Vec = [p[0] - from[0], p[1] - from[1], p[2] - from[2]], d = hypot(...v);
      if (d > 0.9 && (v[0] * out[0] + v[1] * out[1] + v[2] * out[2]) / d > 0.5) dir = [v[0] / d, v[1] / d, v[2] / d];
    }
    f.shots++;
    if (w.blast) {
      const s = LOB.speed;
      const v: Vec = [dir[0] * s, dir[1] * s + 1.6, dir[2] * s];
      this.lob(f.id, from, v);
      this.events.push({ type: "sparo", who: f.id, weapon: f.weapon, from, ends: [], v });
      return;
    }
    const ends: { at: Vec; wall: boolean }[] = [], hurt = new Map<Fighter | number, { amount: number; head: boolean; at: Vec }>();
    const yaw = Math.atan2(dir[0], dir[2]), pitch = Math.asin(clamp(dir[1], -1, 1));
    for (let n = 0; n < pellets; n++) {
      const turn = this.random() * Math.PI * 2, wide = Math.sqrt(this.random()) * w.spread, d = aimOf(yaw + cos(turn) * wide, pitch + sin(turn) * wide);
      let long = this.arena.cast(from, d, w.reach), hit: { o: Fighter | number; head: boolean } | null = null;
      const met = this.extra?.ray(from, d, long);
      if (met && met.at < long) { long = met.at; if (met.who !== undefined) hit = { o: met.who, head: !!met.head }; }
      const wall = long < w.reach;
      for (const o of this.fighters) {
        if (!this.foes(f, o) || o.out > 0) continue;
        const t = this.meets(o, from, d);
        if (t && t.at < long) { long = t.at; hit = { o, head: t.head }; }
      }
      const at: Vec = [from[0] + d[0] * long, from[1] + d[1] * long, from[2] + d[2] * long];
      ends.push({ at, wall: wall && !hit });
      if (!hit) continue;
      const sum = hurt.get(hit.o) ?? { amount: 0, head: false, at };
      // Da lontano i colpi perdono forza.
      const fade = 1 - 0.5 * clamp((long - w.reach * 0.35) / (w.reach * 0.65), 0, 1);
      sum.amount += w.damage * fade * (hit.head ? HEADSHOT : 1);
      sum.head ||= hit.head;
      hurt.set(hit.o, sum);
    }
    this.events.push({ type: "sparo", who: f.id, weapon: f.weapon, from, ends });
    if (hurt.size) f.hits++;
    for (const [o, h] of hurt) if (typeof o === "number") this.extra?.strike(o, h.amount, h.head, h.at, [sin(f.yaw), cos(f.yaw)]); else this.harm(o, f, h.amount, f.weapon, h.head, h.at);
  }

  private lob(by: number, [x, y, z]: Vec, [vx, vy, vz]: Vec) { this.shells.push({ id: this.shellId++, by, x, y, z, vx, vy, vz, age: 0 }); }
  private fly(dt: number) {
    const left: Shell[] = [];
    for (const s of this.shells) {
      s.age += dt;
      s.vy -= LOB.gravity * dt;
      const v = hypot(s.vx, s.vy, s.vz), long = v * dt, from: Vec = [s.x, s.y, s.z], dir: Vec = [s.vx / v, s.vy / v, s.vz / v], by = this.fighters[s.by];
      let go = this.arena.cast(from, dir, long), stop = go < long || s.age > 4;
      for (const o of this.fighters) {
        if (o.out > 0 || !this.foes(by, o)) continue;
        const t = this.meets(o, from, dir);
        if (t && t.at < go) { go = t.at; stop = true; }
      }
      const met = this.extra?.ray(from, dir, go);
      if (met && met.at < go) { go = met.at; stop = true; }
      const k = stop ? max(0, go - 0.05) : go;
      s.x += dir[0] * k; s.y += dir[1] * k; s.z += dir[2] * k;
      if (stop) this.blow(by, [s.x, max(0.05, s.y), s.z]);
      else left.push(s);
    }
    this.shells = left;
  }
  private blow(by: Fighter, at: Vec) {
    const w = WEAPONS.bombarda, wide = w.blast!;
    this.events.push({ type: "scoppio", at, by: by.id });
    // La granata la vedono volare tutti, ma i danni li fa solo l'arbitro.
    if (!this.boss) return;
    let any = false;
    for (const o of this.fighters) {
      if (o.out > 0 || (o !== by && !this.foes(by, o))) continue;
      const c = this.chest(o, 0.95), d = hypot(c[0] - at[0], c[1] - at[1], c[2] - at[2]);
      if (d > wide || !this.arena.clear([at[0], at[1] + 0.1, at[2]], c)) continue;
      if (o !== by) any = true;
      this.harm(o, by, w.damage * (1 - 0.75 * clamp((d - 0.8) / (wide - 0.8), 0, 1)) * (o === by ? 0.45 : 1), "bombarda", false, c);
    }
    if (any) by.hits++;
  }

  private harm(o: Fighter, by: Fighter, amount: number, weapon: WeaponId, head: boolean, at: Vec) {
    if (o.out > 0 || o.safe > 0 || this.phase !== "gioco") return;
    o.hurt = 0;
    this.events.push({ type: "colpito", who: o.id, by: by.id, amount, weapon, head, at });
    // Chi ha sparato lo vede subito; quanto fa male lo decide l'arbitro.
    if (!this.boss) { this.claims.push({ to: o.id, amount, weapon, head, at }); return; }
    // Il giubbotto si prende più di metà del colpo, finché regge.
    const held = min(o.armour, amount * 0.6);
    o.armour -= held;
    o.hp -= amount - held;
    o.brain?.feel(by);
    if (o.hp <= 0) this.fall(o, by, weapon, head);
  }
  /** Si fa male senza che gli abbia sparato nessuno: una macchina, il treno. */
  hurt(o: Fighter, amount: number) { this.harm(o, o, amount, o.weapon, false, this.chest(o)); }
  private fall(o: Fighter, by: Fighter, weapon: WeaponId, head: boolean) {
    o.hp = 0;
    o.out = RESPAWN;
    o.deaths++;
    o.streak = 0;
    o.vx = o.vz = o.rolling = o.reloading = 0;
    if (by !== o) {
      by.kills++;
      if (head) by.heads++;
      by.streak++;
      by.best = max(by.best, by.streak);
    }
    this.events.push({ type: "fuori", who: o.id, by: by.id, weapon, head });
  }

  /** Rientra dove gli avversari sono più lontani, meglio se non lo vedono. */
  private enter(f: Fighter) {
    if (this.setup.roam) return this.place(f, ...this.around(f));
    const foes = this.fighters.filter((o) => o.out <= 0 && this.foes(f, o));
    let best = -Infinity, at = this.arena.spawns[0];
    for (const s of this.arena.spawns) {
      const near = min(30, ...foes.map((o) => hypot(o.x - s[0], o.z - s[1]))), seen = foes.some((o) => this.arena.clear(this.chest(o, 1.5), [s[0], this.arena.floor(...s) + 1.2, s[1]]));
      const busy = this.fighters.some((o) => o !== f && o.out <= 0 && hypot(o.x - s[0], o.z - s[1]) < 1.2);
      const worth = near - (seen ? 9 : 0) - (busy ? 40 : 0) + this.random() * 6;
      if (worth > best) { best = worth; at = s; }
    }
    this.place(f, at[0], at[1]);
  }
  /** Nel giro libero si entra a due passi da dove sta chi gioca, girato l'angolo; lui riparte vicino a dove è caduto. */
  private around(f: Fighter): readonly [number, number] {
    const { me } = this, mine = f === me, [from, to] = mine ? [15, 70] : NEAR;
    let best = -Infinity, at: readonly [number, number] = this.arena.spawns[0];
    for (const s of this.arena.spawns) {
      const d = hypot(s[0] - me.x, s[1] - me.z), off = max(0, from - d, d - to), worth = -off * 3 + this.random() * 30;
      // Si guarda se c'è qualcuno solo per i posti che possono vincere: i conti costano.
      if (worth <= best) continue;
      const spot: Vec = [s[0], this.arena.floor(...s) + 1.2, s[1]], seen = this.fighters.some((o) => o !== f && o.out <= 0 && (hypot(o.x - s[0], o.z - s[1]) < 4 || ((mine || o === me) && hypot(o.x - s[0], o.z - s[1]) < 90 && this.arena.clear(this.chest(o, 1.5), spot))));
      const value = worth - (seen ? 60 : 0);
      if (value > best) { best = value; at = s; }
    }
    return at;
  }
  /** Chi è rimasto indietro si riporta vicino a chi gioca, quando lui non lo vede. */
  private gather() {
    const { me } = this, eye = this.chest(me, 1.6);
    for (const f of this.fighters) if (f !== me && f.out <= 0 && hypot(f.x - me.x, f.z - me.z) > LOST && !this.arena.clear(eye, this.chest(f))) return this.place(f, ...this.around(f));
  }
  private place(f: Fighter, x: number, z: number) {
    Object.assign(f, {
      x, z, vx: 0, vz: 0, yaw: facing(this.arena, x, z), pitch: 0, hp: HP, out: 0, safe: SAFE, hurt: 99, fired: 9, wait: 0, reloading: 0, rest: 0, rolling: 0, armour: 0, fast: 0, run: 0,
      // Nel giro libero chi gioca si tiene le armi che ha trovato.
      ...(this.setup.roam && f === this.me ? {} : { weapon: "pistola" as const, bag: { pistola: { clip: WEAPONS.pistola.clip, rest: Infinity } } }),
    } satisfies Partial<Fighter>);
    f.brain?.reset();
    this.events.push({ type: "entra", who: f.id, x, z });
  }

  // --- Quello che arriva dagli altri telefoni ---
  /** Uno dice di aver colpito: l'arbitro gli crede. */
  claim(by: number, c: Claim) {
    if (this.boss && this.fighters[c.to] && this.foes(this.fighters[by], this.fighters[c.to])) this.harm(this.fighters[c.to], this.fighters[by], c.amount, c.weapon, c.head, c.at);
  }
  /** È successo altrove: succede anche qui. */
  hear(e: WorldEvent) {
    const f = "who" in e ? this.fighters[e.who] : null;
    if (e.type === "sparo") {
      f!.fired = f!.safe = 0;
      if (e.v) this.lob(e.who, e.from, e.v);
    } else if (e.type === "colpito") {
      // I propri colpi si sono già visti quando sono partiti.
      if (e.by === this.mine && e.who !== e.by && e.weapon !== "bombarda") return;
      f!.hurt = 0;
      f!.hp = max(0, f!.hp - e.amount);
    } else if (e.type === "fuori") {
      if (f!.out <= 0) this.fall(f!, this.fighters[e.by], e.weapon, e.head);
      return;
    } else if (e.type === "entra") return this.place(f!, e.x, e.z);
    else if (e.type === "preso") {
      const pad = this.pads.filter((p) => p.what === e.what).sort((a, b) => hypot(a.x - f!.x, a.z - f!.z) - hypot(b.x - f!.x, b.z - f!.z))[0];
      pad.back = STUFF[e.what].back;
      if (e.who === this.mine || healOf(e.what)) this.grab(f!, e.what);
    } else if (e.type === "cambio") f!.name = e.name;
    else if (e.type === "via") { if (this.phase === "via") this.begin(); return; }
    else if (e.type === "fine") { if (this.phase !== "fine") this.finish(); return; }
    this.events.push(e);
  }
  /** Uno arrivato dopo prende il posto di uno mosso dal computer. */
  rename(id: number, name: string) {
    this.fighters[id].name = name;
    this.events.push({ type: "cambio", who: id, name });
  }
}
