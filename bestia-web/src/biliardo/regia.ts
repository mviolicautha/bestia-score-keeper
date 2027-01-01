/**
 * La regia: trasforma gli eventi della partita in quello che si vede adesso. Le due viste (sala 3D e dall'alto) leggono da
 * qui dove sono bilie e stecca, quindi si può cambiare vista anche mentre le bilie corrono.
 *
 * I tiri arrivano già decisi: si rifanno con la fisica per mostrarli, e alla fine vale il risultato scritto nell'evento.
 */
import { placed, replay, sameEvent, targetsOf, type BiliardoEvent, type BiliardoState, type ShotEvent } from "./engine";
import { FIELDS, FRAME, MAX_SPEED, MIN_SPEED, strike, type Knock, type Shot } from "./physics";
import { FOOT, type Balls, type Point } from "./table";

/** La mira di chi è di turno. */
export interface Aim {
  dir: Point;
  /** Quanto è tirata indietro la stecca, da 0 a 1. */
  pull: number;
  spin: Point;
  /** Dove sta mettendo la bianca, con la bilia in mano. */
  place?: Point;
}
/** Chi mira · va al suo posto e prende la mira · la stecca parte · le bilie corrono · si guarda com'è andata. */
export type Phase = "mira" | "prepara" | "colpo" | "bilie" | "esito";

export interface BallView { x: number; y: number; wx: number; wy: number; wz: number; /** Da quanto cade, e in quale buca. */ drop: { since: number; pocket: number; /** La velocità con cui ci è arrivata. */ v: Point } | null }

export interface Showing {
  /** Lo stato prima del tiro che si sta vedendo, o quello di adesso. */
  state: BiliardoState;
  phase: Phase;
  /** Bilie cadute finora nel tiro in corso. */
  fallen: readonly number[];
}

/** Dalla posizione del cursore (0-1) alla velocità: in basso si regola fine. */
export const speedOf = (pull: number) => MIN_SPEED + (MAX_SPEED - MIN_SPEED) * pull * pull * (0.55 + 0.45 * pull);
export function pullOf(speed: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (speedOf(mid) < speed) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Con la mira presa si fa scorrere la stecca due volte, per prova. */
const WARM = 1.15;
const PREPARE = 0.9, PREPARE_MAX = 3.2, DRAW = 0.55, HIT = 0.075, AFTER = 0.75;
const norm = ([x, y]: Point): Point => { const d = Math.hypot(x, y) || 1; return [x / d, y / d]; };
const ease = (x: number) => x * x * (3 - 2 * x);
/** Da un verso all'altro per la strada più corta. */
export function turnTo(a: Point, b: Point, k: number): Point {
  const from = Math.atan2(a[1], a[0]), gap = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), to = from + gap * k;
  return [Math.cos(to), Math.sin(to)];
}

/** La mira da cui si parte: verso la bilia buona più vicina, o il triangolo. */
export function firstAim(s: BiliardoState): Aim {
  const [x, y] = s.balls[0], list = s.breaking ? [FOOT] : targetsOf(s, s.turn.side).map((n) => s.balls[n]).filter(Boolean);
  const near = [...list].sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0] ?? FOOT;
  return { dir: norm([near[0] - x, near[1] - y]), pull: 0, spin: [0, 0] };
}

export class Regia {
  aim: Aim;
  readonly balls = new Map<number, BallView>();
  /** Quello che la sala deve sapere subito: urti, e com'è finito un tiro. */
  onKnock: ((k: Knock) => void) | null = null;
  onEnd: ((s: BiliardoState) => void) | null = null;
  onStrike: ((force: number) => void) | null = null;
  /** Chi tira è arrivato al suo posto? La sala 3D lo fa aspettare; dall'alto è sempre pronto. */
  ready: () => boolean = () => true;

  private events: readonly BiliardoEvent[];
  /** Quanti eventi si sono già visti. */
  private seen: number;
  private showing: Showing;
  private listeners = new Set<() => void>();
  private shot: Shot | null = null;
  private event: ShotEvent | null = null;
  private clock = 0;
  private knocked = 0;
  /** Da quanto chi tira prova il colpo; negativo se non è ancora pronto. */
  private warm = -1;
  private from: Aim;
  /** Il tiro l'ho fatto io qui: la mira è già quella giusta. */
  private own = false;

  constructor(events: readonly BiliardoEvent[]) {
    this.events = events;
    this.seen = events.length;
    const state = replay(events);
    this.showing = { state, phase: "mira", fallen: [] };
    this.aim = this.from = firstAim(state);
    this.lay(state.balls);
  }

  /** Cambia la mira di adesso. */
  point(change: Partial<Aim>) {
    this.aim = { ...this.aim, ...change };
  }
  /** Chi fa i suoni: colpo di stecca e urti. */
  hear(strike: ((force: number) => void) | null, knock: ((k: Knock) => void) | null) {
    this.onStrike = strike;
    this.onKnock = knock;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.showing;
  private show(next: Partial<Showing>) {
    this.showing = { ...this.showing, ...next };
    this.listeners.forEach((fn) => fn());
  }

  get state() { return this.showing.state; }
  get phase() { return this.showing.phase; }
  /** Secondi nella fase di adesso. */
  get time() { return this.clock; }
  /** Dove sta la bianca (o dove la si sta mettendo). */
  get cue(): Point {
    const b = this.balls.get(0);
    return this.phase === "mira" || this.phase === "prepara" ? (this.aim.place ?? this.state.balls[0]) : b ? [b.x, b.y] : this.state.balls[0];
  }
  /** Quanto la punta della stecca è lontana dalla bianca: + indietro, − dopo averla colpita. */
  get draw(): number {
    if (this.phase === "colpo" && this.clock > this.drawing) return this.aim.pull * 0.26 * (1 - (this.clock - this.drawing) / HIT);
    if (this.phase === "bilie") return -Math.min(0.14, this.clock * 1.5) * Math.min(1, 0.35 + this.aim.pull);
    return 0.012 + this.aim.pull * 0.26;
  }
  private get drawing() { return this.own ? 0 : DRAW; }

  /** Gli eventi di adesso. Quelli nuovi si vedono in ordine; se sono tanti, solo l'ultimo tiro. */
  sync(events: readonly BiliardoEvent[], own = false) {
    if (events === this.events) return;
    const before = this.events;
    this.events = events;
    const same = events.length >= this.seen && sameEvent(events[this.seen - 1], before[this.seen - 1]);
    // Il tiro che si sta vedendo non c'è più: non si era salvato, si rimettono le bilie dov'erano.
    const lost = this.event !== null && !(events.length > this.seen && sameEvent(events[this.seen], this.event));
    if (!same || lost) return this.jump(events.length);
    if (own) this.own = true;
    if (this.phase === "mira") this.advance();
  }

  /** Qualcosa è andato storto mentre si mostrava un tiro: si va dritti a com'è adesso la partita. */
  recover() {
    this.jump(this.events.length);
  }

  /** Si va dritti a un punto della partita, senza far vedere come ci si è arrivati. */
  private jump(to: number) {
    this.seen = to;
    this.shot = this.event = null;
    this.clock = 0;
    this.own = false;
    const state = replay(this.events.slice(0, to));
    this.lay(state.balls);
    this.aim = firstAim(state);
    this.show({ state, phase: "mira", fallen: [] });
  }

  private advance(): void {
    const waiting = this.events.slice(this.seen), shots = waiting.filter((e) => e.type === "shot").length;
    if (waiting.length === 0) return;
    if (shots > 2) this.jump(this.events.lastIndexOf(waiting.filter((e) => e.type === "shot").at(-1)!));
    const e = this.events[this.seen];
    const next = replay(this.events.slice(0, this.seen + 1));
    // Un tiro che il motore ignora non si vede.
    if (e.type !== "shot" || next.last === this.state.last || JSON.stringify(next) === JSON.stringify(this.state)) {
      const own = this.own;
      this.jump(this.seen + 1);
      this.own = own && this.seen < this.events.length;
      return this.advance();
    }
    this.event = e;
    this.shot = strike(placed(this.state.balls, e.place), e);
    this.from = { ...this.aim };
    this.clock = 0;
    this.knocked = 0;
    this.warm = -1;
    if (this.own) this.take(e);
    this.show({ phase: this.own ? "colpo" : "prepara", fallen: [] });
  }

  private take(e: ShotEvent) {
    this.aim = { dir: e.dir, spin: e.spin, pull: pullOf(e.speed), ...(e.place && { place: e.place }) };
  }

  /** Mette le bilie dove dice lo stato. */
  private lay(balls: Balls) {
    this.balls.clear();
    for (const [n, [x, y]] of Object.entries(balls)) this.balls.set(Number(n), { x, y, wx: 0, wy: 0, wz: 0, drop: null });
  }

  /** Un passo avanti di `dt` secondi. */
  tick(dt: number) {
    this.clock += dt;
    if (this.phase === "mira") {
      const cue = this.balls.get(0), at = this.aim.place;
      if (cue && at) [cue.x, cue.y] = at;
      return;
    }
    const e = this.event!;
    if (this.phase === "prepara") {
      const k = ease(Math.min(1, this.clock / PREPARE)), cue = this.balls.get(0);
      this.aim = { dir: turnTo(this.from.dir, e.dir, k), spin: e.spin, pull: this.from.pull * (1 - k), ...(e.place && { place: e.place }) };
      if (cue && e.place) [cue.x, cue.y] = e.place;
      if (this.warm < 0 && this.clock > PREPARE && (this.ready() || this.clock > PREPARE_MAX)) this.warm = 0;
      else if (this.warm >= 0) this.warm += dt;
      if (this.warm > 0) this.aim = { ...this.aim, pull: 0.3 * Math.sin((Math.PI * 2 * Math.min(this.warm, WARM)) / WARM) ** 2 };
      if (this.warm >= WARM) {
        this.aim = { ...this.aim, dir: e.dir, pull: 0 };
        this.step("colpo");
      }
    } else if (this.phase === "colpo") {
      if (!this.own) this.aim = { ...this.aim, pull: pullOf(e.speed) * ease(Math.min(1, this.clock / DRAW)) };
      if (this.clock >= this.drawing + HIT) {
        this.onStrike?.(e.speed);
        this.step("bilie");
      }
    } else if (this.phase === "bilie") this.roll();
    else if (this.clock > AFTER) {
      this.seen++;
      this.own = false;
      this.shot = this.event = null;
      const state = replay(this.events.slice(0, this.seen));
      this.lay(state.balls);
      this.aim = firstAim(state);
      this.clock = 0;
      this.show({ state, phase: "mira", fallen: [] });
      this.advance();
    }
  }
  private step(phase: Phase) {
    this.clock = 0;
    this.show({ phase });
  }

  private roll() {
    const s = this.shot!, at = Math.min(s.count - 1, this.clock / FRAME), i = Math.floor(at), f = at - i, j = Math.min(i + 1, s.count - 1);
    const row = s.numbers.length * FIELDS;
    s.numbers.forEach((n, k) => {
      const b = this.balls.get(n)!, a = i * row + k * FIELDS, z = j * row + k * FIELDS, mix = (o: number) => s.frames[a + o] + (s.frames[z + o] - s.frames[a + o]) * f;
      const fall = s.drops.get(n);
      b.drop = fall && this.clock >= fall.t ? { since: this.clock - fall.t, pocket: fall.pocket, v: fall.v } : null;
      [b.x, b.y, b.wx, b.wy, b.wz] = [mix(0), mix(1), mix(2), mix(3), mix(4)];
    });
    while (this.knocked < s.knocks.length && s.knocks[this.knocked].t <= this.clock) {
      const k = s.knocks[this.knocked++];
      if (k.kind === "buca") this.show({ fallen: [...this.showing.fallen, k.ball] });
      this.onKnock?.(k);
    }
    if (this.clock < s.seconds) return;
    for (const b of this.balls.values()) b.wx = b.wy = b.wz = 0;
    this.onEnd?.(replay(this.events.slice(0, this.seen + 1)));
    this.step("esito");
  }
}
