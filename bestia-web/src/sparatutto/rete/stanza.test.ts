import { expect, it } from "vitest";
import { MAPS } from "../mappe";
import { still, type Intent, type WorldEvent } from "../mondo";
import type { Msg, Wire } from "./filo";
import { write } from "./pacco";
import { Session, type Rules, type Saved } from "./stanza";

const RULES: Rules = { map: "repubblica", mode: "squadre", size: 4, goal: 50, minutes: 10, skill: "sveglio" };
function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
/** Dei telefoni finti con il tempo finto: i messaggi arrivano in ritardo, e quelli svelti ogni tanto si perdono. */
class Bar {
  now = 1000;
  phones = new Map<string, Phone>();
  mail: { at: number; to: string; from: string; text: string }[] = [];
  random = dice(11);
  private readonly last = new Map<string, number>();
  /** Chi non ha rete. */
  cut = new Set<string>();
  constructor(readonly delay = 40, readonly loss = 0.05, readonly direct = true) {}
  post(from: string, to: string | null, m: Msg, sure: boolean) {
    for (const id of this.phones.keys()) if (id !== from && (to === null || to === id) && !this.cut.has(from) && !this.cut.has(id) && (sure || this.random() > this.loss)) {
      let at = this.now + this.delay * (0.7 + this.random() * 0.8);
      // Quelli sicuri arrivano in ordine, come sul filo vero; quelli svelti possono scavalcarli.
      if (sure) this.last.set(from + id, (at = Math.max(at, this.last.get(from + id) ?? 0)));
      this.mail.push({ at, to: id, from, text: write(m) });
    }
  }
  add(id: string, name: string, o: { founder?: Rules; saved?: Saved | null } = {}) {
    const p = new Phone(this, id, name, o);
    this.phones.set(id, p);
    return p;
  }
  run(seconds: number, each?: () => void) {
    for (const end = this.now + seconds * 1000; this.now < end; ) {
      this.now += 20;
      const due = this.mail.filter((x) => x.at <= this.now);
      this.mail = this.mail.filter((x) => x.at > this.now);
      for (const x of due) this.phones.get(x.to)?.hear(x.from, JSON.parse(x.text));
      for (const p of this.phones.values()) p.tick();
      each?.();
    }
  }
}
class Phone {
  s: Session;
  saved: Saved | null = null;
  seen: WorldEvent[] = [];
  want: Partial<Intent> = {};
  frozen = false;
  hear!: (from: string, m: Msg) => void;
  constructor(readonly bar: Bar, readonly id: string, name: string, o: { founder?: Rules; saved?: Saved | null }) {
    const known = new Set<string>();
    const wire = (hear: (from: string, m: Msg) => void): Wire => {
      this.hear = (from, m) => { if (!this.frozen) { known.add(from); hear(from, m); } };
      const to = (m: Msg, one: string | undefined, sure: boolean) => { for (const k of known) if (one === undefined || one === k) bar.post(id, k, m, sure); };
      return { get up() { return !bar.cut.has(id); }, tell: (m, one) => to(m, one, true), quick: (m) => to(m, undefined, false), shout: (m) => bar.post(id, null, m, true), meet: (x) => void (x !== id && known.add(x)), forget: (x) => void known.delete(x), direct: () => bar.direct, beat() {}, flush() {}, close() {} };
    };
    this.s = new Session({ id, name, wire, ...o, random: dice(id.charCodeAt(0) * 97), clock: () => bar.now, save: (x) => { this.saved = JSON.parse(JSON.stringify(x)); } });
    this.s.setLit(true);
  }
  tick() {
    if (this.frozen) return;
    this.s.beat(this.bar.now);
    const w = this.s.view().world;
    if (w) this.seen.push(...this.s.play(this.bar.now, 0.02, { ...still(w.me.yaw), ...this.want }));
  }
  get v() { return this.s.view(); }
  get w() { return this.v.world!; }
}
const trio = (o?: ConstructorParameters<typeof Bar>) => {
  const bar = new Bar(...(o ?? [])), a = bar.add("a", "Anna", { founder: RULES });
  bar.run(0.5);
  const b = bar.add("b", "Bruno"), c = bar.add("c", "Carla");
  bar.run(3);
  return { bar, a, b, c };
};
const bosses = (...p: Phone[]) => p.map((x) => x.v.boss);

it("si entra con il codice, tutti vedono la stessa stanza, e si gioca ognuno con il suo", () => {
  const { bar, a, b, c } = trio();
  for (const p of [a, b, c]) {
    expect(p.v.room!.seats.map((s) => s.name)).toEqual(["Anna", "Bruno", "Carla"]);
    expect(p.v.here).toHaveLength(3);
  }
  b.s.setTeam(0);
  bar.run(0.5);
  expect(c.v.room!.seats[1].team).toBe(0);
  a.s.begin();
  bar.run(6);
  expect([a, b, c].map((p) => p.w.me.name)).toEqual(["Anna", "Bruno", "Carla"]);
  expect([a, b, c].map((p) => p.w.phase)).toEqual(["gioco", "gioco", "gioco"]);
  // Bruno cammina: lo vede subito lui, e poco dopo gli altri nello stesso punto.
  const from = { x: b.w.me.x, z: b.w.me.z };
  b.want = { ahead: 1 };
  bar.run(1);
  b.want = {};
  bar.run(1);
  for (const p of [a, c]) {
    const f = p.w.fighters[b.w.mine];
    if (f.out > 0) continue;
    expect(Math.hypot(f.x - from.x, f.z - from.z)).toBeGreaterThan(1);
    expect(Math.hypot(f.x - b.w.me.x, f.z - b.w.me.z)).toBeLessThan(0.4);
  }
});

it("i colpi di chi non è l'arbitro contano, e i punti sono uguali per tutti", () => {
  const { bar, a, b, c } = trio();
  a.s.setRules({ mode: "tutti", size: 4 });
  a.s.begin();
  bar.run(4.5);
  for (const p of [b, c]) p.want = { fire: true };
  bar.run(60, () => {
    // Bruno e Carla mirano sempre al più vicino.
    for (const p of [b, c]) {
      const w = p.w, me = w.me, foe = w.fighters.filter((f) => f !== me && f.out <= 0).sort((x, y) => Math.hypot(x.x - me.x, x.z - me.z) - Math.hypot(y.x - me.x, y.z - me.z))[0];
      if (foe) { const { pivot } = w.eye(me); p.want = { fire: bar.now % 400 < 100, yaw: Math.atan2(foe.x - pivot[0], foe.z - pivot[2]), pitch: Math.atan2(1.1 - pivot[1], Math.hypot(foe.x - pivot[0], foe.z - pivot[2])), ahead: 0.6 }; }
    }
  });
  bar.run(0.01);
  for (const p of [b, c]) p.want = {};
  const score = (p: Phone) => p.w.fighters.map((f) => f.kills);
  expect(score(a)[1] + score(a)[2]).toBeGreaterThan(0);
  const sum = (k: number[]) => k.reduce((x, y) => x + y, 0);
  for (const p of [b, c]) expect(Math.abs(sum(score(p)) - sum(score(a)))).toBeLessThanOrEqual(1);
});

it("la piazza la sceglie uno, e tutti giocano in quella", () => {
  const { bar, a, b, c } = trio();
  b.s.setRules({ map: "chinon" });
  bar.run(0.5);
  c.s.begin();
  bar.run(6);
  for (const p of [a, b, c]) {
    expect(p.w.arena).toBe(MAPS.chinon.arena);
    expect(p.w.phase).toBe("gioco");
  }
});

it("l'arbitro va in crash: la partita continua da dov'era, lui torna e ritrova il suo personaggio", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(30);
  const clock = b.w.clock, kills = b.w.fighters.map((f) => f.kills), world = b.w;
  bar.phones.delete("a");
  bar.run(3);
  expect(bosses(b, c)).toEqual(["b", "b"]);
  expect(b.w).toBe(world);
  expect(b.w.clock).toBeCloseTo(clock - 3, 0);
  b.w.fighters.forEach((f, i) => expect(f.kills).toBeGreaterThanOrEqual(kills[i]));
  // Anna intanto la muove il computer, e quelli del bar non si sono fermati.
  expect(b.w.fighters[a.w.mine].brain).not.toBeNull();
  const was = c.w.fighters.map((f) => [f.x, f.z]);
  bar.run(3);
  expect(c.w.fighters.filter((f, i) => f.name !== "Carla" && f.name !== "Bruno" && Math.hypot(f.x - was[i][0], f.z - was[i][1]) > 0.5)).toHaveLength(2);
  const back = bar.add("z", "Anna");
  bar.run(4);
  expect(bosses(back, b, c)).toEqual(["b", "b", "b"]);
  expect(back.w.me.name).toBe("Anna");
  expect(back.v.ready).toBe(true);
  expect(back.w.clock).toBeCloseTo(b.w.clock, 0);
  expect(b.w.fighters[back.w.mine].brain).toBeNull();
});

it("un messaggio svelto di prima che arriva dopo il passaggio di mano non conta", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(8);
  const old = { k: "io", b: "a", term: 1, n: 2 };
  a.s.hide(true);
  a.frozen = true;
  bar.run(0.2);
  b.hear("a", old);
  c.hear("a", old);
  bar.run(0.2);
  expect(bosses(b, c)).toEqual(["b", "b"]);
  expect(b.v.ready).toBe(true);
});
it("l'arbitro blocca il telefono: passa la mano subito, e al ritorno non si riprende la partita", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(8);
  a.s.hide(true);
  a.frozen = true;
  bar.run(0.3);
  expect(bosses(b, c)).toEqual(["b", "b"]);
  bar.run(40);
  const clock = b.w.clock;
  a.frozen = false;
  a.s.hide(false);
  bar.run(4);
  expect(bosses(a, b, c)).toEqual(["b", "b", "b"]);
  expect(a.w.clock).toBeCloseTo(b.w.clock, 0);
  expect(b.w.clock).toBeLessThan(clock);
  expect(a.v.ready).toBe(true);
});

it("l'arbitro si addormenta senza dirlo: al risveglio segue chi ha preso il suo posto", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(8);
  a.frozen = true;
  bar.run(60);
  expect(bosses(b, c)).toEqual(["b", "b"]);
  const clock = b.w.clock;
  a.frozen = false;
  bar.run(4);
  expect(bosses(a, b, c)).toEqual(["b", "b", "b"]);
  expect(b.w.clock).toBeCloseTo(clock - 4, 0);
  expect(a.w.clock).toBeCloseTo(b.w.clock, 0);
});

it("chi resta senza rete non si porta via la partita degli altri", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(8);
  bar.cut.add("c");
  bar.run(15);
  expect(bosses(a, b, c)).toEqual(["a", "a", "c"]);
  bar.cut.clear();
  bar.run(5);
  expect(bosses(a, b, c)).toEqual(["a", "a", "a"]);
  expect(c.v.ready).toBe(true);
  expect(c.w.clock).toBeCloseTo(a.w.clock, 0);
});

it("anche con la riserva lenta l'arbitro cambia senza litigi", () => {
  const { bar, a, b, c } = trio([220, 0.3, false]);
  a.s.begin();
  bar.run(10);
  expect(bosses(a, b, c)).toEqual(["a", "a", "a"]);
  bar.phones.delete("a");
  bar.run(9);
  expect(bosses(b, c)).toEqual(["b", "b"]);
});

it("chi arriva a partita cominciata prende il posto di uno del bar", () => {
  const { bar, a, b } = trio();
  a.s.begin();
  bar.run(8);
  const d = bar.add("d", "Dario");
  bar.run(4);
  expect(d.v.ready).toBe(true);
  for (const p of [a, b, d]) expect(p.w.fighters.map((f) => f.name).sort()).toEqual(["Anna", "Bruno", "Carla", "Dario"]);
});

it("se escono tutti si riapre da dove si era; una stanza vuota la apre chi arriva", () => {
  const { bar, a } = trio();
  a.s.begin();
  bar.run(12);
  bar.phones.clear();
  bar.run(5);
  const saved = a.saved!, back = bar.add("k", "Anna", { saved });
  bar.run(6);
  expect(back.v.lead).toBe(true);
  expect(back.w.me.name).toBe("Anna");
  expect(back.w.clock).toBeLessThan(saved.dump!.clock);
  const other = new Bar(), x = other.add("x", "Ugo");
  other.run(6);
  expect(x.v).toMatchObject({ status: "dentro", lead: true });
  const y = other.add("y", "Ugo");
  other.run(3);
  expect(y.v.room!.seats.map((s) => s.name)).toEqual(["Ugo", "Ugo 2"]);
});

it("fine: tutti vedono lo stesso risultato, e si rigioca anche se l'arbitro se ne va", () => {
  const { bar, a, b, c } = trio();
  a.s.begin();
  bar.run(8);
  a.w.clock = 1;
  bar.run(2);
  for (const p of [a, b, c]) { expect(p.w.phase).toBe("fine"); expect(p.seen.filter((e) => e.type === "fine")).toHaveLength(1); }
  a.s.leave();
  bar.phones.delete("a");
  bar.run(1);
  expect(b.v.lead).toBe(true);
  b.s.begin();
  bar.run(6);
  expect([b, c].map((p) => p.w.phase)).toEqual(["gioco", "gioco"]);
});
