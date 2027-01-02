/**
 * GTA Camucia: il paese aperto. Attorno al personaggio di chi gioca fa vivere traffico, paesani, piccioni e treno, e tiene il
 * conto di macchine prese, consegne e carte. Chi altro c'è arriva da rete.ts e sta ai posti dopo il primo: ci si vede e ci si
 * incontra, ma tra chi gioca nessuno fa del male a nessuno. Traffico e paesani sono di ogni telefono, e così le sparatorie con
 * loro (difesa.ts); le macchine prese sono di tutti.
 */
import { clamp, turnOf, type Vec } from "@/sparatutto/arena";
import { CAMUCIA, PARKED, PARKED_SOLIDS } from "@/sparatutto/mappe/camucia";
import { NOBODY, World, type Extra, type Fighter, type Intent, type WorldEvent } from "@/sparatutto/mondo";
import { carAt, crash, drive, gapTo, isVan, keepOff, shotAt, sizeOf, speedOf, type Car } from "./auto";
import { CARDS, cardOf } from "./carte";
import { Defence } from "./difesa";
import { People, type Walker } from "./gente";
import { DESKS, loadPurse, offer, rankOf, savePurse, tip, type Desk, type Job, type Purse } from "./lavori";
import { scratch, wareOf, type Ware } from "./negozi";
import { bellAt, trainAt, type Train } from "./treno";
import { Traffic, type Eye, type Rider, type Thing } from "./traffico";
import { Birds } from "./volo";

const { sin, cos, hypot, max, min, floor, PI } = Math;
/** In quanti ci si sta, contando chi gioca. */
export const SEATS = 12;
/** Quello che si dice agli altri con un tocco. */
export const PHRASES = ["Ciao!", "Vieni qua!", "Sali in macchina!", "Andiamo al bar!", "Aspettami!", "Bestia!"] as const;
const FINE = 15, FINE_SHOT = 25;

/** Una macchina che non è più al suo posto. `by`: chi la guida, vuoto se è ferma; `home`: è tornata dov'era. */
export interface Moved { id: string; look: number; x: number; z: number; yaw: number; by: string; at: number; home?: true }
/** Quello che è successo: si sente, e se c'è `text` si legge. */
export type News = { what: "clacson" | "botto" | "porta" | "motore" | "ali" | "soldi" | "lavoro" | "tardi" | "carta" | "multa" | "ahi" | "campana" | "fischio" | "tutte" | "spesa" | "niente" | "sparo" | "doppietta"; x: number; z: number; hard?: number; text?: string; /** L'ha fatto chi gioca. */ mine?: true };
export type Chance = { kind: "sali" | "scendi" | "lavoro" | "parla" | "lascia"; text: string };

/** Il mondo senza nemici, con i posti vuoti per chi arriva. */
export const openWorld = (name: string, random?: () => number) => {
  const w = new World({ mode: "tutti", roam: true, peace: true, goal: Infinity, seconds: Infinity, skill: "scarso", fighters: Array.from({ length: SEATS }, (_, i) => ({ name: i ? "" : name, team: 0 as const, human: true })) }, random, 0, true, CAMUCIA);
  for (const f of w.fighters) if (f.id) { f.out = NOBODY; f.far = true; }
  return w;
};

export class Paese implements Extra {
  readonly traffic: Traffic;
  readonly people: People;
  readonly birds: Birds;
  readonly defence: Defence;
  readonly purse: Purse = loadPurse();
  /** La macchina che si guida, e quelle lasciate in giro. */
  mine: Car | null = null;
  readonly free = new Map<string, Car>();
  /** Le macchine degli altri giocatori, per posto. */
  readonly riders = new Map<number, Car>();
  readonly moved = new Map<string, Moved>();
  job: Job | null = null;
  train: Train | null = null;
  /** Cosa si può fare qui con il tasto E. */
  chance: Chance | null = null;
  /** Cosa si può comprare qui. */
  ware: Ware | null = null;
  /** Nuvolette sopra chi gioca e gli altri, per posto. */
  readonly words = new Map<number, { text: string; left: number }>();
  /** Le macchine in sosta cambiate dall'ultima volta: le guarda chi disegna. */
  readonly swapped = new Set<number>();
  /** Da dire agli altri: macchine prese o lasciate, e frasi. */
  outbox: Moved[] = [];
  private news: News[] = [];
  private honks = 0;
  private look = 0;
  private bell = -1;
  private hum = false;
  private bumps = 0;
  private clock = 0;
  private readonly desks: readonly Desk[];
  private nearDesk: Desk | null = null;
  private offers = new Map<Desk, Job>();

  constructor(readonly world: World, /** Chi è questo telefono, per gli altri. */ readonly id: string, private readonly random: () => number = Math.random, /** L'ora, in secondi: il treno è lo stesso per tutti. */ private readonly now: () => number = () => Date.now() / 1000) {
    this.traffic = new Traffic(random, `t${id}-`);
    this.people = new People(random);
    this.birds = new Birds(random);
    this.defence = new Defence(world, this.people, random, (from, dir, reach) => this.metal(from, dir, reach));
    this.desks = DESKS;
    for (const list of PARKED_SOLIDS) for (const s of list) world.arena.lift(s, false);
    world.extra = this;
    const eye = this.eye();
    this.traffic.fill(eye, [this.thing(world.me)]);
    this.people.fill(eye);
  }
  private eye(): Eye { const { me } = this.world; return { x: me.x, z: me.z, dx: sin(me.yaw), dz: cos(me.yaw) }; }
  private thing(f: Fighter): Thing { return { id: `f${f.id}`, x: f.x, z: f.z, r: 0.35, vx: f.vx, vz: f.vz, alive: true }; }
  private tell(n: News) { this.news.push(n); }
  take(): News[] { const n = this.news; this.news = []; return n; }
  get rank() { return rankOf(this.purse.earned); }
  get speed() { return this.mine ? Math.abs(speedOf(this.mine)) : 0; }

  // --- Macchine prese e lasciate ---
  /** Toglie una macchina dal suo parcheggio, o ce la rimette. */
  private lift(id: string, off: boolean) {
    if (id[0] !== "p") return;
    const i = Number(id.slice(1));
    if (!PARKED_SOLIDS[i]) return;
    for (const s of PARKED_SOLIDS[i]) this.world.arena.lift(s, off);
    this.swapped.add(i);
  }
  isAway(i: number) { const m = this.moved.get(`p${i}`); return !!m && !m.home; }
  private share(m: Moved) { this.settle(m); this.outbox.push(m); }
  private settle(m: Moved) {
    this.moved.set(m.id, m);
    this.lift(m.id, !m.home);
    if (m.by || m.home) this.free.delete(m.id);
    else this.free.set(m.id, carAt(m.id, m.look, m.x, m.z, m.yaw));
  }
  /** Qualcun altro ha preso o lasciato una macchina: vale l'ultima notizia. */
  hear(m: Moved) {
    const was = this.moved.get(m.id);
    if (was && (was.at > m.at || (was.at === m.at && was.by >= m.by))) return;
    // Ci si è saliti in due nello stesso momento: resta a chi l'ha presa dopo, l'altro scende.
    if (this.mine?.id === m.id && m.by !== this.id) { const c = this.mine; this.mine = null; this.stepOut(c); }
    this.settle(m);
  }
  /** Chi se n'è andato lascia lì la macchina che guidava. */
  orphan(by: string, last: Car | undefined) { for (const m of this.moved.values()) if (m.by === by) this.settle({ ...m, by: "", x: last?.x ?? m.x, z: last?.z ?? m.z, yaw: last?.yaw ?? m.yaw }); }

  /** La macchina più vicina in cui si può salire. */
  private door(x: number, z: number): { car: Car; rider?: Rider } | null {
    let best = 1.7, pick: { car: Car; rider?: Rider } | null = null;
    const see = (car: Car, rider?: Rider) => { const d = gapTo(car, x, z); if (d < best) { best = d; pick = { car, rider }; } };
    for (const c of this.free.values()) see(c);
    for (const r of this.traffic.cars) if (hypot(r.vx, r.vz) < 6.5) see(r, r);
    PARKED.forEach((p, i) => { if (Math.abs(p.x - x) < 6 && Math.abs(p.z - z) < 6 && !this.isAway(i)) see(carAt(`p${i}`, p.look, p.x, p.z, p.turn)); });
    return pick;
  }
  private enter({ car, rider }: { car: Car; rider?: Rider }) {
    const { me, view } = this.world;
    if (rider) {
      this.traffic.drop(rider);
      // Chi guidava scende dall'altra parte, e non è contento.
      const k = (me.x - rider.x) * cos(rider.yaw) - (me.z - rider.z) * sin(rider.yaw) > 0 ? -1 : 1, o = { x: rider.x + cos(rider.yaw) * 1.5 * k, z: rider.z - sin(rider.yaw) * 1.5 * k };
      CAMUCIA.push(o, 0.3);
      this.people.evict(o.x, o.z, rider.yaw + (k * PI) / 2);
    }
    this.mine = { ...carAt(car.id, car.look, car.x, car.z, car.yaw), vx: car.vx, vz: car.vz };
    this.share({ id: car.id, look: car.look, x: car.x, z: car.z, yaw: car.yaw, by: this.id, at: Date.now() });
    me.inside = true;
    me.rolling = me.reloading = 0;
    Object.assign(view, { side: 0, up: isVan(car.look) ? 2.1 : 1.4, back: isVan(car.look) ? 8.6 : 7.1 });
    this.tell({ what: "porta", x: me.x, z: me.z });
    this.tell({ what: "motore", x: me.x, z: me.z });
  }
  /** Scende dal lato libero, o da dove può. */
  private stepOut(c: Car) {
    const { me, view } = this.world, { wide, long } = sizeOf(c.look), at = (a: number, b: number) => ({ x: c.x + cos(c.yaw) * a + sin(c.yaw) * b, z: c.z - sin(c.yaw) * a + cos(c.yaw) * b }), side = wide / 2 + 0.55;
    const spot = [at(side, 0.3), at(-side, 0.3), at(side, -1), at(-side, -1), at(0, -long / 2 - 0.6), at(0, long / 2 + 0.6)].find((p) => !CAMUCIA.blocked(p.x, p.z, 0.34)) ?? at(side, 0);
    Object.assign(me, { x: spot.x, z: spot.z, vx: 0, vz: 0, inside: false });
    CAMUCIA.push(me, 0.34);
    Object.assign(view, { side: 0.44, up: 0.2, back: 2.8 });
    this.tell({ what: "porta", x: me.x, z: me.z });
  }
  leave() {
    const c = this.mine;
    if (!c) return;
    this.mine = null;
    this.stepOut(c);
    this.share({ id: c.id, look: c.look, x: c.x, z: c.z, yaw: c.yaw, by: "", at: Date.now() });
    // Di macchine lasciate in giro ne restano poche: la più vecchia torna al suo posto, se nessuno la sta usando.
    const old = [...this.moved.values()].filter((m) => !m.by && !m.home && hypot(m.x - c.x, m.z - c.z) > 60).sort((a, b) => a.at - b.at);
    if (old.length > 9) this.share({ ...old[0], home: true, at: Date.now() });
  }

  // --- Soldi ---
  private gain(n: number) { this.purse.money += n; this.purse.earned += n; savePurse(this.purse); }
  /** Compra quello che vende il locale qui davanti. Si paga solo se serve. */
  buy() {
    const { world: { me }, world, purse, ware } = this, say = (what: News["what"], text: string) => this.tell({ what, x: me.x, z: me.z, text });
    if (!ware || me.out > 0 || this.mine) return;
    if (purse.money < ware.price) return say("niente", `Non ti bastano i soldi: servono ${ware.price} €`);
    if (ware.what !== "gratta" && !world.grab(me, ware.what)) return say("niente", ware.no);
    purse.money -= ware.price;
    savePurse(purse);
    if (ware.what !== "gratta") return say("spesa", ware.says);
    const won = scratch(this.random);
    if (!won) return say("spesa", "Niente: ritenta, sarai più fortunato");
    this.gain(won);
    say("soldi", won === ware.price ? `Hai vinto ${won} €: pari e patta` : `Hai vinto ${won} €!`);
  }

  // --- Il tasto E ---
  use() {
    const { me } = this.world;
    if (me.out > 0) return;
    if (this.mine) { if (this.speed < 7) this.leave(); return; }
    const c = this.chance;
    if (!c) return;
    if (c.kind === "lavoro" && this.nearDesk) {
      this.job = this.offers.get(this.nearDesk)!;
      this.offers.clear();
      this.tell({ what: "lavoro", x: me.x, z: me.z, text: `Porta ${this.job.what} in ${this.job.where}` });
    } else if (c.kind === "sali") { const d = this.door(me.x, me.z); if (d) this.enter(d); }
    else if (c.kind === "parla") { const w = this.people.near(me.x, me.z); if (w) this.people.greet(w, me.x, me.z); }
    this.look = 0;
  }
  private chances(): Chance | null {
    const { me } = this.world;
    this.ware = null;
    if (me.out > 0) return null;
    if (this.mine) return this.speed < 7 ? { kind: "scendi", text: "Scendi" } : null;
    const desk = this.desks.find((d) => hypot(d.x - me.x, d.z - me.z) < 1.7) ?? null;
    this.ware = desk && wareOf(desk);
    this.nearDesk = this.job ? null : desk;
    if (this.nearDesk) {
      let j = this.offers.get(this.nearDesk);
      if (!j) this.offers.set(this.nearDesk, (j = offer(this.nearDesk, this.random)));
      return { kind: "lavoro", text: `Porta ${j.what} in ${j.where}: ${j.pay} €` };
    }
    const d = this.door(me.x, me.z), w = this.people.near(me.x, me.z);
    if (d && !(w && hypot(w.x - me.x, w.z - me.z) < gapTo(d.car, me.x, me.z))) return { kind: "sali", text: d.rider ? "Fatti dare la macchina" : "Sali in macchina" };
    return w ? { kind: "parla", text: "Scambia due parole" } : null;
  }
  quit() { if (this.job) { this.job = null; this.purse.row = 0; } }

  // --- Il tempo che passa ---
  /** Un fotogramma intero. `want`: quello che vuole fare chi gioca. */
  play(dt: number, want: Intent): WorldEvent[] {
    const steps = max(1, Math.ceil(dt * 60)), { defence } = this;
    defence.bangs = []; defence.blows = [];
    for (let i = 0; i < steps; i++) { this.world.step(dt / steps, want); want.roll = want.reload = false; want.swap = null; }
    const events = this.world.take();
    events.forEach((e) => this.notice(e));
    for (const b of defence.bangs) if (b.first) this.tell({ what: b.weapon === "pistola" ? "sparo" : "doppietta", x: b.from[0], z: b.from[2] });
    return events;
  }
  /** Spari e scoppi mettono in subbuglio chi c'è attorno. */
  notice(e: WorldEvent) {
    if (e.type === "sparo") { this.people.scare(e.from[0], e.from[2], 32); if (this.birds.scare(e.from[0], e.from[2], 45)) this.tell({ what: "ali", x: e.from[0], z: e.from[2] }); }
    else if (e.type === "scoppio") {
      const [x, , z] = e.at;
      if (e.by === this.world.mine) for (const r of this.defence.blast(e.at)) this.reckon(r);
      this.people.scare(x, z, 60);
      this.birds.scare(x, z, 90);
      for (const c of [...this.free.values(), ...this.traffic.cars]) { const d = hypot(c.x - x, c.z - z); if (d > 6) continue; const k = (9 * (1 - d / 6)) / max(0.5, d); c.vx += (c.x - x) * k; c.vz += (c.z - z) * k; if ("dazed" in c) (c as Rider).dazed = 2; }
    }
  }
  drive(f: Fighter, i: Intent, dt: number): boolean {
    const c = this.mine;
    if (!c) return false;
    const hit = drive(c, { right: clamp(i.right, -1, 1), ahead: clamp(i.ahead, -1, 1), hand: !!i.hand }, dt, this.world.arena);
    if (hit > 2.5) this.knock(c, hit);
    Object.assign(f, { x: c.x, z: c.z, vx: c.vx, vz: c.vz, yaw: i.yaw, pitch: clamp(i.pitch, -1.1, 0.9), run: 0 });
    f.fired = max(f.fired, 1);
    this.honks = max(0, this.honks - dt);
    if (i.fire && this.honks <= 0) { this.honks = 0.45; this.tell({ what: "clacson", x: c.x, z: c.z, mine: true }); this.part(c); }
    return true;
  }
  /** Un altro giocatore suona. */
  honk(x: number, z: number) { this.tell({ what: "clacson", x, z }); }
  /** Un colpo di clacson: chi è davanti si scansa. */
  private part(c: Car) { for (const w of this.people.list) { const dx = w.x - c.x, dz = w.z - c.z, a = dx * sin(c.yaw) + dz * cos(c.yaw), s = dx * cos(c.yaw) - dz * sin(c.yaw); if (a > 0 && a < 14 && Math.abs(s) < 2 && (w.mood === "va" || w.mood === "sta")) { w.mood = "scappa"; w.left = 0.8; w.yaw = c.yaw + (s >= 0 ? 1 : -1) * (PI / 2); } } }
  private knock(c: Car, hard: number) {
    if (this.bumps <= 0) { this.tell({ what: "botto", x: c.x, z: c.z, hard: min(1, hard / 16) }); this.bumps = 0.25; }
    if (hard > 10) this.world.hurt(this.world.me, (hard - 10) * 2.5);
  }

  step(dt: number) {
    const { world } = this, { me } = world, eye = this.eye(), here = world.fighters.filter((f) => f.out <= 0);
    this.clock += dt;
    this.bumps = max(0, this.bumps - dt);
    if (me.out > 0 && this.mine) this.leave();
    for (const [k, w] of this.words) if ((w.left -= dt) <= 0) this.words.delete(k);

    const mine = this.mine ? [this.mine] : [], still = [...this.free.values()], others = [...this.riders.values()], all: Car[] = [...this.traffic.cars, ...still, ...others, ...mine];
    const things: Thing[] = [...all.map((c): Thing => ({ id: c.id, x: c.x, z: c.z, r: sizeOf(c.look).wide / 2 + 0.25, vx: c.vx, vz: c.vz, alive: false })), ...here.filter((f) => !f.inside).map((f) => this.thing(f)), ...this.people.list.map((w): Thing => ({ id: `w${w.id}`, x: w.x, z: w.z, r: 0.3, vx: w.vx, vz: w.vz, alive: true }))];
    this.traffic.step(dt, eye, things, (r) => this.tell({ what: "clacson", x: r.x, z: r.z }));
    // Quelle lasciate, se le si urta, scivolano un po' e si fermano.
    for (const c of still) if (hypot(c.vx, c.vz) > 0.05) drive(c, { right: 0, ahead: 0, hand: true }, dt, world.arena);
    if (this.mine) for (const c of all) {
      if (c === this.mine) continue;
      // Chi è di un altro telefono si sposta da solo: qui si sposta solo la propria.
      const hit = crash(this.mine, c, others.includes(c) ? 1 : 0.5);
      if (hit <= 0) continue;
      if ("dazed" in c && hit > 1.5) { (c as Rider).dazed = 1.4; (c as Rider).horn = 0; if (hit > 3) this.tell({ what: "clacson", x: c.x, z: c.z }); }
      if (hit > 2.5) this.knock(this.mine, hit);
      Object.assign(me, { x: this.mine.x, z: this.mine.z });
    }
    if (!this.mine && me.out <= 0) for (const c of all) {
      const v = hypot(c.vx, c.vz);
      if (!keepOff(me, c, 0.32)) continue;
      if (v > 4.5 && me.safe <= 0) { world.hurt(me, v * 2.6); me.safe = 1; this.tell({ what: "ahi", x: me.x, z: me.z }); }
      world.arena.push(me, 0.34);
    }

    this.defence.step(dt);
    this.people.step(dt, eye, all, here, (w, c) => this.ranOver(w, c));
    const v = this.speed, movers = [{ x: me.x, z: me.z, v: this.mine ? v : hypot(me.vx, me.vz) }, ...here.filter((f) => f !== me).map((f) => ({ x: f.x, z: f.z, v: hypot(f.vx, f.vz) }))];
    const up = this.birds.step(dt, movers);
    if (up) this.tell({ what: "ali", x: up.x, z: up.z });

    if (me.out <= 0) this.errands(dt);
    if ((this.look -= dt) <= 0) {
      this.look = 0.12;
      this.chance = this.chances();
      const t = this.now();
      this.train = trainAt(t);
      const coming = !!this.train && this.train.away > 0 && this.train.away < 14, toll = bellAt(t);
      if (coming && !this.hum) this.tell({ what: "fischio", x: -962, z: 30 });
      this.hum = coming;
      if (toll >= 0 && toll !== this.bell) this.tell({ what: "campana", x: -517, z: -38 });
      this.bell = toll;
    } else if (this.train) this.train = trainAt(this.now());
  }
  private ranOver(w: Walker, c: Car) {
    this.tell({ what: "ahi", x: w.x, z: w.z });
    if (c === this.mine) this.fine(FINE, "Piano, c'è gente!");
  }
  /** `broke`: cosa si dice a chi non ha un soldo. */
  private fine(most: number, broke: string) {
    const { me } = this.world, fine = min(most, this.purse.money);
    this.purse.money -= fine;
    savePurse(this.purse);
    this.tell({ what: "multa", x: me.x, z: me.z, text: fine ? `Multa dei vigili: −${fine} €` : broke });
  }
  /** Chi gioca ha colpito un paesano. Stendere chi non c'entra costa; chi rispondeva al fuoco lascia qualcosa. */
  strike(who: number, amount: number, head: boolean, at: Vec, push: readonly [number, number]) { this.reckon(this.defence.strike(who, amount, head, at, push)); }
  private reckon({ down, fought }: { down: boolean; fought: boolean }) {
    if (!down) return;
    if (!fought) return this.fine(FINE_SHOT, "I vigili ti tengono d'occhio!");
    const { me } = this.world, won = 10 + 5 * floor(this.random() * 5);
    this.gain(won);
    this.tell({ what: "soldi", x: me.x, z: me.z, text: `Duello vinto: +${won} €` });
  }
  /** Consegne e carte. */
  private errands(dt: number) {
    const { me } = this.world, { job, purse } = this;
    if (job) {
      job.left -= dt;
      const d = hypot(job.to[0] - me.x, job.to[1] - me.z);
      if (d < (this.mine ? 6 : 2.6) && this.speed < 3) {
        const pay = tip(job, purse.row);
        purse.jobs++; purse.row++; purse.best = max(purse.best, purse.row);
        this.job = null;
        this.gain(pay);
        this.tell({ what: "soldi", x: me.x, z: me.z, text: `Consegnato: +${pay} €${purse.row > 1 ? ` · ${purse.row} di fila` : ""}` });
      } else if (job.left <= 0) {
        this.job = null;
        purse.row = 0;
        this.tell({ what: "tardi", x: me.x, z: me.z, text: `${job.cold}: niente paga` });
      }
    }
    CARDS.forEach(([x, z], i) => {
      if (Math.abs(x - me.x) > 3 || Math.abs(z - me.z) > 3 || purse.cards.includes(i) || hypot(x - me.x, z - me.z) > (this.mine ? 2.6 : 1.4)) return;
      purse.cards.push(i);
      const all = purse.cards.length === CARDS.length;
      this.gain(all ? 1000 : 10);
      this.tell({ what: all ? "tutte" : "carta", x, z, text: all ? "Hai rifatto il mazzo intero: +1000 €" : `${cardOf(i).name} · ${purse.cards.length} su ${CARDS.length}` });
    });
  }
  ray(from: Vec, dir: Vec, reach: number) { const at = this.metal(from, dir, reach); return this.defence.ray(from, dir, at) ?? { at }; }
  aim(from: Vec, dir: Vec, reach: number, near: number) { return this.defence.aim(from, dir, this.metal(from, dir, reach), near); }
  /** Dove un colpo trova una macchina. */
  private metal(from: Vec, dir: Vec, reach: number): number {
    let best = reach;
    for (const c of [...this.traffic.cars, ...this.free.values(), ...this.riders.values()]) if (hypot(c.x - from[0], c.z - from[2]) < reach + 3) best = min(best, shotAt(c, this.world.arena.floor(c.x, c.z), from, dir));
    return best;
  }
  /** Una frase detta da chi sta a quel posto. */
  speak(seat: number, n: number) { const text = PHRASES[floor(n)]; if (text) this.words.set(seat, { text, left: 3.2 }); }
  /** Da che parte guarda la camera quando si guida. */
  get heading(): number | null { return this.mine ? turnOf(this.mine.yaw) : null; }
}
