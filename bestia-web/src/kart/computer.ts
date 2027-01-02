/** Chi guida gli altri kart: segue la linea buona, derapa in curva, prende casse e strisce, usa gli oggetti quando servono. */
import type { Intent, Kart, World } from "./mondo";
import { clamp, turnOf } from "./pista";

export type Skill = "domenica" | "sveglio" | "bestiale";
export const SKILLS: Record<Skill, { label: string; about: string; /** Quanto vanno, rispetto al massimo. */ pace: number; /** Quanto spesso sfruttano derapate e partenza. */ craft: number }> = {
  domenica: { label: "Della domenica", about: "Guidano piano e si distraggono", pace: 0.88, craft: 0.25 },
  sveglio: { label: "Svegli", about: "Derapano e tirano quello che trovano", pace: 0.955, craft: 0.65 },
  bestiale: { label: "Bestiali", about: "Linea perfetta: un errore e sei dietro", pace: 1.01, craft: 1 },
};
const { abs, atan2, hypot, min, sin } = Math;

export class Brain {
  /** A quanti secondi dal via schiaccia il gas. */
  readonly launch: number;
  private readonly lane: number;
  private readonly mood: number;
  private clock: number;
  private wait = 1;
  private off = 0;
  private drift = false;
  private sly = true;
  private stuck = 0;
  private back = 0;
  constructor(private readonly k: Kart, private readonly skill: Skill, private readonly random: () => number) {
    const { craft } = SKILLS[skill];
    this.launch = random() < craft * 0.6 ? 0.4 + random() * 0.6 : 0.05;
    this.lane = (random() - 0.5) * 2.4;
    this.mood = (random() - 0.5) * 0.035;
    this.clock = random() * 20;
  }
  /** Lo stato da mettere via e da riprendere. */
  save() { const { launch, lane, mood, clock, wait, off, drift, sly, stuck, back } = this; return { launch, lane, mood, clock, wait, off, drift, sly, stuck, back }; }
  load(s: ReturnType<Brain["save"]>) { Object.assign(this, s); }
  /** Quanto va forte adesso: chi è lontano da chi gioca rallenta o si fa sotto, così la gara resta aperta. */
  pace(w: World): number {
    const ahead = this.k.run - w.me.run;
    return w.me.done !== null ? 0.95 : SKILLS[this.skill].pace + this.mood - clamp(ahead / 90, -1, 1) * 0.07;
  }
  think(w: World, dt: number): Intent {
    const { bend, gap, PADS, raceLine, ROUNDS, spotAt, twoWay } = w.track, { k, random } = this, { s, d } = k.spot, { craft } = SKILLS[this.skill];
    this.clock += dt;
    // Incastrato contro qualcosa: un po' di retromarcia.
    this.stuck = k.v < 2 && k.spin <= 0 && w.time > 2 ? this.stuck + dt : 0;
    if (this.stuck > 1) { this.back = 0.7; this.stuck = 0; }
    if (this.back > 0) { this.back -= dt; return { steer: d > 0 ? 1 : -1, gas: false, brake: true, drift: false, use: false }; }

    const look = 6 + k.v * 0.36, line = raceLine(s + look);
    let want = this.lane * 0.7 + sin(this.clock * 0.37) * 0.7;
    // A due sensi ogni tanto uno si allarga nella corsia di chi arriva.
    if (twoWay && sin(this.clock * 0.53) > 0.82 && abs(bend(s, 40)) < 0.4) want -= 3.2;
    const road = spotAt(s + look), inside = (v: number) => clamp(v, -(road.left - 1.6), road.road - 1.6);
    let aim = inside(line + want);
    // Una cassa o una striscia a portata.
    const near = (list: readonly { s: number; d: number; back?: number }[], reach: number) => {
      let best: number | null = null;
      for (const c of list) { const g = gap(s, c.s); if (g > 3 && g < reach && !(c.back! > 0.6) && abs(c.d) < 6 && (best === null || abs(c.d - d - want) < abs(best - d - want))) best = c.d; }
      return best;
    };
    const prize = (!k.item && !k.rolling ? near(w.crates, 24) : null) ?? (craft > 0.5 ? near(PADS, 18) : null);
    if (prize !== null) aim = inside(prize);
    // Alla larga da macchie d'olio e da chi va più piano.
    for (const o of w.slicks) {
      const ox = o.x - k.x, oz = o.z - k.z, far = hypot(ox, oz);
      if (far > 16 || far < 1 || random() > craft + 0.3) continue;
      const side = -ox * k.spot.tz + oz * k.spot.tx;
      if (ox * k.spot.tx + oz * k.spot.tz > 0 && abs(side) < 1.9) { want = d + side + (side > 0 ? -2.6 : 2.6); aim = inside(want); }
    }
    for (const o of w.karts) {
      const g = gap(s, o.spot.s);
      if (o !== k && g > 0.5 && g < 7 && abs(o.spot.d - d) < 1.5 && o.v < k.v + 1) aim = inside(o.spot.d + (o.spot.d > (road.road - road.left) / 2 ? -2.3 : 2.3));
    }
    // Uno che arriva contro: ci si butta a destra, ma chi è distratto se ne accorge tardi.
    if (twoWay) for (const o of w.karts) {
      const ox = o.x - k.x, oz = o.z - k.z, far = ox * k.spot.tx + oz * k.spot.tz, side = -ox * k.spot.tz + oz * k.spot.tx;
      if (o !== k && far > 0 && far < 7 + 16 * craft && abs(side) < 2 && sin(o.yaw) * k.spot.tx + Math.cos(o.yaw) * k.spot.tz < -0.4) aim = inside(d + side + 2.5);
    }
    this.off += (aim - this.off) * min(1, dt * 5);
    let p = spotAt(s + look, this.off);
    // Finito per sbaglio dall'altra parte di una rotatoria: la si gira e basta.
    for (const o of ROUNDS) {
      const c = hypot(k.x - o.x, k.z - o.z);
      if (c < o.out && (twoWay ? -d > k.spot.right + 2 : d > k.spot.left + 2)) { const a = atan2(k.x - o.x, k.z - o.z) + 0.55, r = (o.r + o.out) / 2; p = { ...p, x: o.x + Math.sin(a) * r, z: o.z + Math.cos(a) * r }; }
    }
    const turn = -turnOf(atan2(p.x - k.x, p.z - k.z) - k.yaw);

    // --- Curva in arrivo ---
    const ahead = bend(s + 3, 22), now = bend(s, 13);
    if (!this.drift && abs(ahead) > 0.8 && turn * ahead > 0.1 && k.v > 13 && k.spin <= 0) { this.drift = true; this.sly = random() < craft; }
    if (this.drift && ((abs(now) < 0.3 && abs(turn) < 0.35) || turn * (k.drift || ahead) < -0.45 || k.v < 8)) this.drift = false;
    const steer = clamp(turn * (this.drift ? 2.2 : 2.9), -1, 1), brake = abs(turn) > 1.05 && k.v > 12;
    return { steer, gas: !brake, brake, drift: this.drift && (this.sly || abs(turn) > 0.5), use: this.fire(w, dt, turn) };
  }
  /** Conviene usare adesso quello che ha? */
  private fire(w: World, dt: number, turn: number): boolean {
    const { bend, gap, twoWay } = w.track, { k, random } = this;
    if (!k.item || k.spin > 0) { this.wait = 0.6 + random() * 2.4; return false; }
    if ((this.wait -= dt) > 0) return false;
    const straight = abs(turn) < 0.16 && abs(bend(k.spot.s, 30)) < 0.35, gapTo = (o: Kart) => (twoWay ? gap(k.spot.s, o.spot.s) : o.run - k.run);
    // Uno che arriva contro, sulla stessa linea: una boccia in faccia.
    const facing = (o: Kart) => { const ox = o.x - k.x, oz = o.z - k.z, far = ox * k.spot.tx + oz * k.spot.tz; return twoWay && o !== k && far > 8 && far < 40 && abs(oz * k.spot.tx - ox * k.spot.tz) < 1.6; };
    const go = k.item === "caffe" || k.item === "moka" ? straight && k.boost <= 0
      : k.item === "olio" ? w.karts.some((o) => o !== k && gapTo(o) < -2 && gapTo(o) > -14) || this.wait < -8
      : k.item === "boccia" ? (straight && w.karts.some((o) => facing(o) || (o !== k && gapTo(o) > 3 && gapTo(o) < 28 && abs(o.spot.d - k.spot.d) < 2.2))) || this.wait < -12
      : k.item === "cinghiale" || k.item === "autovelox" ? k.place > 1 || this.wait < -10
      : true;
    if (go) this.wait = 0.8 + random() * 1.5;
    return go;
  }
}

