/**
 * I paesani: chi passeggia sui marciapiedi, chi sta a chiacchiera davanti ai bar, chi è seduto in panchina. Scappano dagli spari,
 * si buttano di lato se arriva una macchina e, se li si prende, si rialzano e brontolano. Chi risponde agli spari: difesa.ts.
 */
import { clamp, turnOf, type Flat } from "@/sparatutto/arena";
import { CAMUCIA, SHOPS } from "@/sparatutto/mappe/camucia";
import { BENCHES, SQUARE } from "@/sparatutto/mappe/camucia-vero";
import { sizeOf, type Car } from "./auto";
import { EDGES, exits, footLane, type Lane } from "./strade";
import { unseen, type Eye } from "./traffico";

const { sin, cos, hypot, atan2, max, min, floor, PI, exp } = Math;

export type Type = "uomo" | "donna" | "nonno" | "nonna" | "bimbo";
export type Mood = "va" | "sta" | "siede" | "scappa" | "tuffo" | "steso" | "mira";
export interface Walker {
  id: number; type: Type; /** Da qui vengono pelle, capelli e vestiti. */ look: number; /** Statura. */ size: number;
  x: number; z: number; yaw: number; vx: number; vz: number; pace: number;
  mood: Mood; /** Secondi che mancano alla fine di quello che sta facendo. */ left: number;
  lane: Lane | null; at: number;
  /** Dove sta di solito chi non passeggia. */ post: Post | null;
  says: string; /** Secondi che resta la nuvoletta. */ saying: number;
  /** Secondi senza muoversi, e prima di poter brontolare ancora. */ stuck: number; sore: number;
  /** Quanto regge ancora, e l'arma che ha con sé: quasi nessuno. */
  hp: number; gun: "pistola" | "doppietta" | null;
  /** Mentre risponde: secondi al prossimo colpo e dall'ultimo, da che lato gira, se vede chi gli spara e tra quanto riguarda. */
  wait: number; fired: number; side: number; sees: boolean; peek: number;
}
/** Un posto dove c'è sempre qualcuno. */
export interface Post { x: number; z: number; yaw: number; sits: boolean; old: boolean }

export const LINES = {
  ciao: ["Oh, ciao!", "Buongiorno!", "Te saluto!", "Alò, come va?", "Che si dice?", "Guarda chi si vede!"],
  chiacchiera: ["Una volta qui era tutta campagna.", "Al mercato del giovedì c'era mezzo mondo.", "Stasera bestia al bar: ci sei?", "L'altra sera m'hanno fatto bestia tre volte.", "Ma quando piove?", "Il treno per Arezzo è in ritardo. Anche oggi.", "Hai sentito chi s'è sposato?", "A Cortona ci vado solo a piedi, così smaltisco.", "Dicono che ci sono carte della bestia sparse per tutto il paese.", "Davanti ai bar cercano sempre qualcuno per le consegne.", "M'hanno fregato la macchina un'altra volta.", "Un caffè si prende sempre volentieri."],
  botta: ["Ma guarda dove vai!", "Ahio! La schiena!", "La patente l'hai vinta a bestia?", "Te denuncio!", "Ma sei scemo?", "Le uova! Avevo le uova!"],
  tuffo: ["Ohi ohi ohi!", "Piano!", "Madonnina!", "C'è gente!"],
  spari: ["Sparano!", "Via, via!", "Mamma mia!", "Chiamate i vigili!"],
  colpo: ["Ahio!", "Ma sei matto?!", "Aiuto!", "M'hai preso!", "Oh mamma, che botta!"],
  difesa: ["Ora tocca a me!", "Qui non si spara!", "Giù quell'arma!", "Ho fatto il militare, io!", "Hai sbagliato paese!"],
  vinto: ["E statte bono!", "Così impari!", "E non ti rialzare!"],
  ladro: ["La mi' macchina!", "Al ladro!", "Oh! Dove vai?!", "Riportamela col pieno!"],
} as const;
export type Topic = keyof typeof LINES;

/** Quanti ce n'è attorno a chi gioca. */
export const PEOPLE = 34;
/** Quanto regge uno qualunque, e chi è armato. */
const SOFT = 50, TOUGH = 85;
const NEAR = 85, GONE = 125;
const SIDE: readonly Lane[] = EDGES.flatMap((e) => [footLane(e, true), footLane(e, false)].filter((l) => l !== null));
/** Sul viale e nelle strade del centro passa più gente che in periferia. */
const busy = (l: Lane) => ({ living_street: 5, pedestrian: 5, primary: 2.2, footway: 1.6 } as Record<string, number>)[l.edge.road.kind] ?? 1;

/** Chi sta a chiacchiera davanti ai locali, a gruppetti che si guardano, e chi siede sulle panchine. */
export const POSTS: readonly Post[] = (() => {
  const out: Post[] = [];
  // In piazza, dove si arriva: tre capannelli, così il paese è vivo dal primo sguardo.
  const knot = (x: number, z: number, n: number, a0: number, old: boolean) => Array.from({ length: n }, (_, k) => { const a = a0 + (k / n) * PI * 2; return { x: x + sin(a) * 0.72, z: z + cos(a) * 0.72, yaw: turnOf(a + PI), sits: false, old }; });
  for (const [dx, dz, n, old] of [[-2, 12, 3, false], [-9.5, 14, 2, false], [5, 9, 3, true]] as const) out.push(...knot(SQUARE.x + dx, SQUARE.z + dz, n, dx, old).filter((p) => !CAMUCIA.blocked(p.x, p.z, 0.3)));
  SHOPS.forEach((s, i) => {
    if (!["caffe", "gelato", "pizza"].includes(s.sells)) return;
    const n = 2 + (i % 2), side = i % 2 ? 1 : -1;
    for (const far of [2.9, 3.6, 2.2]) {
      const x = s.x + sin(s.turn) * far + cos(s.turn) * side * 1.9, z = s.z + cos(s.turn) * far - sin(s.turn) * side * 1.9;
      const ring = knot(x, z, n, s.turn + 0.6, i % 3 === 0);
      if (ring.every((p) => !CAMUCIA.blocked(p.x, p.z, 0.3))) { out.push(...ring); break; }
    }
  });
  BENCHES.forEach((b, i) => { for (const k of i % 3 === 0 ? [-0.45, 0.45] : i % 3 === 1 ? [0.3] : []) out.push({ x: b.x + cos(b.turn) * k, z: b.z - sin(b.turn) * k, yaw: b.turn, sits: true, old: true }); });
  return out;
})();

export class People {
  list: Walker[] = [];
  private made = 0;
  private chat = 3;
  private readonly free = new Set(POSTS);
  constructor(private readonly random: () => number, private readonly most = PEOPLE) {}
  private pick<T>(list: readonly T[]): T { return list[floor(this.random() * list.length)]; }
  private make(x: number, z: number, yaw: number, o: Partial<Walker>, old = false): Walker {
    // In panchina solo i nonni: seduta, alla nonna la gonna non segue le ginocchia.
    const k = this.random(), type: Type = old ? (k < 0.72 || o.mood === "siede" ? "nonno" : "nonna") : k < 0.36 ? "uomo" : k < 0.72 ? "donna" : k < 0.82 ? "nonno" : k < 0.9 ? "nonna" : "bimbo", slow = type === "nonno" || type === "nonna";
    const w: Walker = { id: this.made++, type, look: floor(this.random() * 1e6), size: type === "bimbo" ? 0.68 + this.random() * 0.1 : (slow || type === "donna" ? 0.93 : 1) * (0.95 + this.random() * 0.1), x, z, yaw, vx: 0, vz: 0, pace: (slow ? 0.75 : type === "bimbo" ? 1.5 : 1.15) + this.random() * 0.35, mood: "va", left: 0, lane: null, at: 0, post: null, says: "", saying: 0, stuck: 0, sore: 0, hp: SOFT, gun: null, wait: 0, fired: 9, side: 1, sees: false, peek: 0, ...o };
    // Due su cinque, mai un bambino. I nonni tengono la doppietta da caccia.
    if (type !== "bimbo" && floor(w.look / 11) % 5 < 2) { w.gun = type === "nonno" ? "doppietta" : "pistola"; w.hp = TOUGH; }
    this.list.push(w);
    return w;
  }
  say(w: Walker, topic: Topic) { w.says = this.pick(LINES[topic]); w.saying = topic === "chiacchiera" ? 3.6 : 2.3; }

  fill(eye: Eye) { this.settle(eye, true); for (let i = 0; i < 300 && this.list.length < this.most; i++) this.arrive(eye, true); }
  /** Chi sta fermo nei posti qui attorno. */
  private settle(eye: Eye, start = false) {
    for (const p of this.free) {
      const d = hypot(p.x - eye.x, p.z - eye.z);
      if (d > NEAR || this.list.length >= this.most * 0.6 || (!start && !unseen(eye, p.x, p.z, 60))) continue;
      this.free.delete(p);
      this.make(p.x, p.z, p.yaw, { mood: p.sits ? "siede" : "sta", post: p }, p.old);
    }
  }
  private arrive(eye: Eye, start: boolean) {
    const l = this.pick(SIDE), at = this.random() * (l.at.length - 1.01), [x, z] = l.at[floor(at)], d = hypot(x - eye.x, z - eye.z);
    if (d > NEAR || this.random() * 5 > busy(l) || (start ? d < 5 : !unseen(eye, x, z, 58)) || this.list.some((w) => hypot(w.x - x, w.z - z) < 1.5)) return;
    const [a, b] = l.at[floor(at) + 1];
    this.make(x, z, atan2(a - x, b - z), { lane: l, at });
  }
  /** Uno che scende dalla macchina che gli hanno portato via. */
  evict(x: number, z: number, yaw: number) { const w = this.make(x, z, yaw, { mood: "scappa", left: 3.5 }); this.say(w, "ladro"); return w; }
  /** Il paesano più vicino a cui si può parlare. */
  near(x: number, z: number, reach = 1.9): Walker | null {
    let best = reach, pick: Walker | null = null;
    for (const w of this.list) { const d = hypot(w.x - x, w.z - z); if (d < best && ["va", "sta", "siede"].includes(w.mood)) { best = d; pick = w; } }
    return pick;
  }
  greet(w: Walker, x: number, z: number) {
    this.say(w, this.random() < 0.3 ? "ciao" : "chiacchiera");
    if (w.mood === "va") { w.mood = "sta"; w.left = 4; }
    if (w.mood === "sta") w.yaw = atan2(x - w.x, z - w.z);
  }
  /** Chi era fermo al suo posto lo lascia. */
  rouse(w: Walker) { if (w.post) { this.free.add(w.post); w.post = null; } w.lane = null; }
  /** Uno sparo o uno scoppio: chi sente corre via. */
  scare(x: number, z: number, reach: number) {
    let shouts = 0;
    for (const w of this.list) {
      const d = hypot(w.x - x, w.z - z);
      if (d > reach || w.mood === "steso" || w.mood === "tuffo" || w.mood === "mira") continue;
      // Chi sta già correndo via da un colpo preso continua per la sua strada.
      if (w.mood === "scappa" && w.left > 4) continue;
      if (w.mood !== "scappa" && shouts < 2 && this.random() < 0.35) { shouts++; this.say(w, "spari"); }
      w.mood = "scappa";
      w.left = 4 + this.random() * 3;
      w.yaw = atan2(w.x - x, w.z - z) + (this.random() - 0.5) * 0.7;
    }
  }

  /** `cars`: tutte quelle per strada. `hit`: una ne ha steso uno. */
  step(dt: number, eye: Eye, cars: readonly Car[], people: readonly { x: number; z: number }[], hit: (w: Walker, c: Car) => void) {
    this.list = this.list.filter((w) => { const keep = hypot(w.x - eye.x, w.z - eye.z) < GONE && !(w.stuck > 5 && unseen(eye, w.x, w.z, 50)); if (!keep && w.post) this.free.add(w.post); return keep; });
    this.settle(eye);
    if (this.list.length < this.most) for (let i = 0; i < 3; i++) this.arrive(eye, false);
    // Ogni tanto qualcuno di quelli fermi dice la sua.
    if ((this.chat -= dt) <= 0) {
      this.chat = 2.5 + this.random() * 3;
      const near = this.list.filter((w) => (w.mood === "sta" || w.mood === "siede") && w.saying <= 0 && hypot(w.x - eye.x, w.z - eye.z) < 16);
      if (near.length) this.say(this.pick(near), "chiacchiera");
    }
    for (const w of this.list) this.move(w, dt, cars, people, hit);
  }
  private move(w: Walker, dt: number, cars: readonly Car[], people: readonly { x: number; z: number }[], hit: (w: Walker, c: Car) => void) {
    w.saying = max(0, w.saying - dt);
    w.sore = max(0, w.sore - dt);
    w.left = max(0, w.left - dt);
    if (w.mood !== "steso") for (const c of cars) {
      const v = hypot(c.vx, c.vz);
      if (v < 2.5) continue;
      const dx = w.x - c.x, dz = w.z - c.z;
      if (dx * dx + dz * dz > 24 * 24) continue;
      const { long, wide } = sizeOf(c.look), ux = c.vx / v, uz = c.vz / v, a = dx * ux + dz * uz, s = dx * uz - dz * ux, half = wide / 2 + 0.3;
      if (Math.abs(s) < half && Math.abs(a) < long / 2 + 0.25) {
        w.mood = "steso"; w.left = 2.4; w.vx = c.vx * 0.55 + uz * s * 2; w.vz = c.vz * 0.55 - ux * s * 2; w.yaw = atan2(-ux, -uz);
        this.say(w, "botta");
        hit(w, c);
        break;
      }
      // Se ne accorge un attimo prima: un tuffo di lato.
      if (w.mood !== "tuffo" && v > 5 && a > 0 && a < long / 2 + v * 0.62 && Math.abs(s) < half + 0.5 && this.random() < dt * 9) {
        const k = s >= 0 ? 1 : -1;
        w.mood = "tuffo"; w.left = 0.95; w.vx = uz * k * 5.4; w.vz = -ux * k * 5.4; w.yaw = atan2(w.vx, w.vz);
        if (w.sore <= 0) { this.say(w, "tuffo"); w.sore = 5; }
      }
    }
    if (w.mood === "steso" || w.mood === "tuffo") {
      const k = exp(-(w.mood === "steso" ? 2.6 : 2.2) * dt);
      w.vx *= k; w.vz *= k;
      if (w.left <= 0) {
        this.rouse(w);
        w.mood = "va";
        // Chi era andato giù per i colpi si rialza e se la dà a gambe.
        if (w.hp <= 0) { w.hp = w.gun ? TOUGH : SOFT; w.mood = "scappa"; w.left = 5; }
      }
    } else if (w.mood === "siede") { w.vx = w.vz = 0; return; }
    else if (w.mood === "sta") {
      w.vx = w.vz = 0;
      if (!w.post && w.left <= 0) w.mood = "va";
      return;
    } else if (w.mood === "scappa") {
      if (w.post) { this.free.add(w.post); w.post = null; }
      w.vx = sin(w.yaw) * 4.3; w.vz = cos(w.yaw) * 4.3;
      if (w.left <= 0) { w.mood = "va"; w.lane = null; }
    } else if (w.mood === "mira") { if (w.left <= 0) { w.mood = "va"; w.lane = null; } }
    else this.stroll(w, dt, people);
    const x = w.x, z = w.z;
    w.x += w.vx * dt; w.z += w.vz * dt;
    if (CAMUCIA.push(w, 0.3) && w.mood === "scappa") w.yaw += (w.id % 2 ? 1 : -1) * dt * 5;
    w.stuck = w.mood === "va" && hypot(w.x - x, w.z - z) < 0.25 * w.pace * dt ? w.stuck + dt : 0;
    if (w.stuck > 2.2) w.lane = null;
  }
  /** Va per la sua strada; all'incrocio ne sceglie un'altra, di solito quella che ha più vicina. */
  private stroll(w: Walker, dt: number, people: readonly { x: number; z: number }[]) {
    if (!w.lane) {
      let best = 40, pick: Lane | null = null, at = 0;
      for (const l of SIDE) for (let i = 0; i < l.at.length - 1; i += 2) { const d = hypot(l.at[i][0] - w.x, l.at[i][1] - w.z) + this.random() * 2; if (d < best) { best = d; pick = l; at = i; } }
      if (!pick) { w.stuck = 9; w.vx = w.vz = 0; return; }
      w.lane = pick; w.at = at; w.stuck = 0;
    }
    const to = w.lane.at[min(w.lane.at.length - 1, floor(w.at) + 1)];
    if (hypot(to[0] - w.x, to[1] - w.z) < 0.9) {
      w.at++;
      if (w.at >= w.lane.at.length - 1) {
        const end = w.lane.at[w.lane.at.length - 1], far = ({ at: [[x, z]] }: Lane) => hypot(x - end[0], z - end[1]), list = exits(w.lane, footLane).filter((l) => far(l) < 26), turn = footLane(w.lane.edge, w.lane.from !== w.lane.edge.a);
        w.lane = list.length ? list.reduce((a, b) => (far(a) * (0.5 + this.random()) < far(b) * (0.5 + this.random()) ? a : b)) : turn && far(turn) < 26 ? turn : null;
        w.at = -1;
        return;
      }
    }
    let wx = to[0] - w.x, wz = to[1] - w.z;
    const l = hypot(wx, wz) || 1;
    wx /= l; wz /= l;
    // Scansa chi gli viene addosso, tenendo la destra.
    let slow = 1;
    for (const p of people) { const dx = p.x - w.x, dz = p.z - w.z, d = hypot(dx, dz); if (d < 1.5 && d > 0.01 && (dx * wx + dz * wz) / d > 0.3) { wx -= wz * 0.8; wz += wx * 0.8; slow = d < 0.7 ? 0.2 : 0.7; } }
    const off = turnOf(atan2(wx, wz) - w.yaw);
    w.yaw = turnOf(w.yaw + clamp(off, -4.5 * dt, 4.5 * dt));
    const v = w.pace * slow * max(0.25, cos(off));
    w.vx = sin(w.yaw) * v; w.vz = cos(w.yaw) * v;
  }
}
/** Solo per i conti di chi prova. */
export const SIDEWALKS: readonly { at: readonly Flat[] }[] = SIDE;
