/** Chi è mosso dal computer: cerca qualcuno, si arma, si ripara quando è messo male e spara con la mira che ha. */
import { clamp, turnOf, type Routes } from "./arena";
import { LOB, WEAPONS, type WeaponId } from "./armi";
import { healOf, isGun } from "./roba";
import { still, type Fighter, type Intent, type Pad, type World } from "./mondo";

export type Skill = "scarso" | "sveglio" | "cecchino";
export const SKILLS: Record<Skill, { label: string; about: string; /** Secondi per accorgersi, errore di mira (radianti), giri al secondo della mira (rad/s). */ react: number; miss: number; turn: number; /** Quanto spesso schiva. */ dodge: number }> = {
  scarso: { label: "Scarsi", about: "Ci mettono un po' a vederti e sbagliano tanto", react: 0.75, miss: 0.085, turn: 3.2, dodge: 0.12 },
  sveglio: { label: "Svegli", about: "Si armano, si riparano e ogni tanto fanno la capriola", react: 0.42, miss: 0.045, turn: 5.5, dodge: 0.4 },
  cecchino: { label: "Cecchini", about: "Se ti fermi sei fuori", react: 0.2, miss: 0.02, turn: 9, dodge: 0.8 },
};
/** Da che distanza conviene usare ogni arma. */
const RANGE: Record<WeaponId, number> = { pistola: 9, doppietta: 4, mitra: 10, bombarda: 11 };
const { hypot, atan2, max, min, sign, exp } = Math;

export class Brain {
  private foe: Fighter | null = null;
  /** Da quanto lo vede, e da quanto no. */
  private seen = 0;
  private lost = 9;
  private look = 0;
  private plan = 0;
  private pad: Pad | null = null;
  private side = 1;
  private flip = 0;
  private missX = 0;
  private missY = 0;
  private wobble = 0;
  private dodge = false;
  private stuck = 0;
  private pitch = 0;
  constructor(private readonly paths: Routes, private readonly skill: Skill, private readonly random: () => number) {
    this.look = random() * 0.3;
  }
  reset() {
    this.foe = this.pad = null;
    this.seen = this.plan = this.pitch = this.stuck = 0;
    this.lost = 9;
    this.dodge = false;
  }
  /** Lo hanno colpito: si gira verso chi è stato. */
  feel(by: Fighter) {
    if (!this.foe || this.lost > 0.4) { this.foe = by; this.lost = 0.5; }
    if (this.random() < SKILLS[this.skill].dodge * 0.35) this.dodge = true;
  }

  private choose(w: World, f: Fighter) {
    let best = Infinity, pick: Fighter | null = null;
    for (const o of w.fighters) {
      if (o.out > 0 || !w.foes(f, o)) continue;
      const d = hypot(o.x - f.x, o.z - f.z), off = Math.abs(turnOf(atan2(o.x - f.x, o.z - f.z) - f.yaw));
      if (d > 4 && off > 1.25 && o !== this.foe) continue;
      // Chi è già nel mirino resta un po' preferito.
      const worth = d * (0.7 + o.hp / 300) * (o === this.foe ? 0.75 : 1);
      if (worth < best && w.arena.clear(w.chest(f, 1.5), w.chest(o, 1.3))) { best = worth; pick = o; }
    }
    if (pick) {
      if (pick !== this.foe || this.lost > 0.6) this.seen = 0;
      this.foe = pick;
      this.lost = 0;
    }
  }
  /** Dove andare quando non c'è nessuno davanti (o quando si è messi male). */
  private decide(w: World, f: Fighter) {
    this.plan = 0.4 + this.random() * 0.3;
    const weak = f.hp < 45, armed = f.weapon !== "pistola";
    let best = Infinity;
    this.pad = null;
    for (const p of w.pads) {
      if (p.back > 1.5) continue;
      const d = hypot(p.x - f.x, p.z - f.z), want = healOf(p.what) ? (weak ? 0.5 : f.hp < 80 ? 1.6 : Infinity) : !isGun(p.what) || armed || f.bag[p.what] ? Infinity : 1;
      if (d * want < best && d * want < 22) { best = d * want; this.pad = p; }
    }
    if (this.pad) return this.paths.aim([this.pad], f);
    const foes = w.fighters.filter((o) => o.out <= 0 && w.foes(f, o));
    if (this.foe && this.foe.out <= 0 && this.lost < 5) this.paths.aim([this.foe], f);
    else if (foes.length) this.paths.aim(foes, f);
  }

  think(w: World, f: Fighter, dt: number): Intent {
    const s = SKILLS[this.skill], go = still(f.yaw);
    this.lost += dt;
    if ((this.look -= dt) <= 0) { this.look = 0.12; this.choose(w, f); }
    if (this.foe && (this.foe.out > 0 || this.lost > 6)) { this.foe = null; this.seen = 0; }
    if ((this.plan -= dt) <= 0) this.decide(w, f);
    if ((this.wobble -= dt) <= 0) {
      this.wobble = 0.25 + this.random() * 0.35;
      this.missX = (this.random() - 0.5) * 2;
      this.missY = (this.random() - 0.5) * 1.2;
    }
    if ((this.flip -= dt) <= 0) { this.flip = 0.5 + this.random() * 1.1; this.side = -this.side; }

    const foe = this.foe, sees = !!foe && this.lost < 0.3;
    if (sees) this.seen += dt;
    let wx = 0, wz = 0, face = f.yaw, tilt = 0;
    const path = this.paths.next(f), toPad = this.pad && w.arena.walkable(f, this.pad, 0.36);
    if (this.pad && toPad) { wx = this.pad.x - f.x; wz = this.pad.z - f.z; }
    else if (path) [wx, wz] = path;
    const far = hypot(wx, wz) || 1;
    wx /= far; wz /= far;
    if (path || toPad) face = atan2(wx, wz);

    if (sees) {
      const dx = foe.x - f.x, dz = foe.z - f.z, d = hypot(dx, dz) || 1, lob = f.weapon === "bombarda";
      face = atan2(dx, dz);
      // Con la granata si mira ai piedi, un po' più su per quanto cade.
      const drop = lob ? (LOB.gravity * (d / LOB.speed) ** 2) / 2 - 1.6 * (d / LOB.speed) : 0;
      tilt = atan2((lob ? 0.3 : 1.2) + drop - 1.38 + w.arena.floor(foe.x, foe.z) - w.arena.floor(f.x, f.z), d);
      // All'inizio la mira balla, poi si assesta.
      const loose = s.miss * (1 + 1.6 * exp(-this.seen * 1.5)) * (hypot(foe.vx, foe.vz) > 2 ? 1.35 : 1);
      face += this.missX * loose;
      tilt += this.missY * loose;
      if (!this.pad || f.hp > 60) {
        const want = RANGE[f.weapon], near = clamp((d - want) / 3, -1, 1), ux = dx / d, uz = dz / d;
        wx = ux * near - uz * this.side * 0.9;
        wz = uz * near + ux * this.side * 0.9;
      }
      const off = Math.abs(turnOf(face - f.yaw));
      go.fire = this.seen > s.react && off < max(0.05, 0.3 / d) + (f.weapon === "doppietta" ? 0.05 : 0) && !(lob && d < 4.5) && d < WEAPONS[f.weapon].reach * 0.9;
      if (lob && d < 4.5) go.swap = "pistola";
    } else if (foe && this.lost < 1.2) face = atan2(foe.x - f.x, foe.z - f.z);

    // Contro un riparo: si cambia lato.
    if (hypot(wx, wz) > 0.3 && hypot(f.vx, f.vz) < 0.8) this.stuck += dt;
    else this.stuck = 0;
    if (this.stuck > 0.35) { this.side = -this.side; this.flip = 0.9; this.stuck = 0; }

    go.yaw = f.yaw + sign(turnOf(face - f.yaw)) * min(Math.abs(turnOf(face - f.yaw)), s.turn * dt);
    this.pitch += clamp(tilt - this.pitch, -s.turn * dt, s.turn * dt);
    go.pitch = this.pitch;
    const size = max(1, hypot(wx, wz));
    wx /= size; wz /= size;
    go.right = -Math.cos(go.yaw) * wx + Math.sin(go.yaw) * wz;
    go.ahead = Math.sin(go.yaw) * wx + Math.cos(go.yaw) * wz;
    go.roll = this.dodge;
    this.dodge = false;
    const load = f.bag[f.weapon]!;
    go.reload = !sees && load.clip < WEAPONS[f.weapon].clip * 0.6;
    return go;
  }
}
