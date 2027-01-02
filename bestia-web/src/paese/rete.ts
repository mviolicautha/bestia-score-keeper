/**
 * Il mondo di GTA Camucia è uno solo e sta sempre aperto: un canale con un nome fisso. Nessuno lo comanda. Ognuno muove sé stesso
 * e dice agli altri dov'è, che macchina ha preso e cosa dice; chi arriva riceve da chi c'è le macchine fuori posto.
 * Il filo tra i telefoni è quello dello sparatutto: diretto quando si può, e Supabase come riserva.
 */
import { normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { isPose, poseOf, setPose, type Pose } from "@/sparatutto/rete/pacco";
import { Trail } from "@/sparatutto/rete/scia";
import type { Msg, Wire } from "@/sparatutto/rete/filo";
import { NOBODY, type WorldEvent } from "@/sparatutto/mondo";
import { carAt } from "./auto";
import { SEATS, type Moved, type Paese } from "./paese";

/** Il nome del canale. Cambiandolo chi ha l'app vecchia resta in un altro mondo. */
export const TOWN = "paese-1";
const HELLO = 5000, LOST = 13_000;
export interface Person { id: string; seat: number; name: string; character: CharacterConfig | null }
interface Guest extends Person { heard: number; trail: Trail; here: boolean }

const text = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const real = (...v: unknown[]) => v.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 1e13);
const isMoved = (m: unknown): m is Moved => { const o = m as Moved; return !!o && typeof o.id === "string" && o.id.length < 40 && typeof o.by === "string" && o.by.length < 40 && real(o.look, o.x, o.z, o.yaw, o.at) && Number.isInteger(o.look) && o.look >= 0; };

export class Meeting {
  private readonly wire: Wire;
  private readonly guests = new Map<string, Guest>();
  private said = -1e9;
  private listeners = new Set<() => void>();
  /** Chi c'è, per la pagina: cambia solo quando qualcuno entra o esce. */
  private view: readonly Person[] = [];
  constructor(private readonly paese: Paese, private readonly me: { name: string; character: CharacterConfig | null }, wire: (hear: (from: string, m: Msg) => void) => Wire) {
    this.wire = wire((from, m) => this.hear(from, m));
  }
  get up() { return this.wire.up; }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  people = () => this.view;
  private changed() { this.view = [...this.guests.values()].map(({ id, seat, name, character }) => ({ id, seat, name, character })); this.listeners.forEach((fn) => fn()); }
  private hello(): Msg { return { k: "io", n: this.me.name, c: this.me.character }; }

  /** La pagina sa che faccia ha: adesso può comparire. */
  show(people: readonly Person[]) {
    const { fighters } = this.paese.world;
    for (const p of people) { const g = this.guests.get(p.id); if (!g || g.here) continue; g.here = true; fighters[g.seat].name = g.name; }
  }
  private greet(id: string, m: Msg) {
    const name = text(m.n, 30), g = this.guests.get(id);
    if (!name) return;
    if (g) return;
    const taken = new Set([...this.guests.values()].map((o) => o.seat)), seat = Array.from({ length: SEATS - 1 }, (_, i) => i + 1).find((i) => !taken.has(i));
    if (seat === undefined) return;
    // Due con lo stesso nome si devono distinguere: la faccia si cerca per nome.
    const names = new Set([this.me.name, ...[...this.guests.values()].map((o) => o.name)].map((n) => n.toLocaleLowerCase("it")));
    let own = name;
    for (let n = 2; names.has(own.toLocaleLowerCase("it")); n++) own = `${name} ${n}`;
    let character: CharacterConfig | null = null;
    try { character = m.c ? normalize(m.c as CharacterConfig) : null; } catch { /* un personaggio scritto male: resta quello di tutti */ }
    this.guests.set(id, { id, seat, name: own, character, heard: performance.now(), trail: new Trail(), here: false });
    this.wire.meet(id);
    this.wire.tell(this.hello(), id);
    const list = [...this.paese.moved.values()];
    if (list.length) this.wire.tell({ k: "m", l: list }, id);
    this.changed();
  }
  private hear(from: string, m: Msg) {
    if (m.k === "io") this.greet(from, m);
    const g = this.guests.get(from), { paese } = this;
    if (!g) return;
    g.heard = performance.now();
    if (m.k === "p") { const p = m.p as Pose, n = p?.length - 2; if (Array.isArray(p) && real(m.t, p[n], p[n + 1]) && isPose(p.slice(0, n))) g.trail.push(from, m.t as number, p, g.heard); }
    else if (m.k === "m") { for (const x of Array.isArray(m.l) ? m.l.slice(0, 200) : []) if (isMoved(x)) paese.hear(x); }
    else if (m.k === "s") { const e = m.e as Extract<WorldEvent, { type: "sparo" }>; if (g.here && e?.type === "sparo" && Array.isArray(e.from) && real(...e.from) && Array.isArray(e.ends) && e.ends.every((x) => Array.isArray(x?.at) && real(...x.at)) && (!e.v || (Array.isArray(e.v) && real(...e.v))) && paese.world.fighters[g.seat].bag[e.weapon]) { const shot = { ...e, who: g.seat }; paese.world.hear(shot); } }
    else if (m.k === "d") { if (real(m.w)) paese.speak(g.seat, m.w as number); }
    else if (m.k === "c") { if (g.here) { const f = paese.world.fighters[g.seat]; paese.honk(f.x, f.z); } }
    else if (m.k === "via") this.gone(g);
  }
  private gone(g: Guest) {
    const { paese } = this, f = paese.world.fighters[g.seat];
    paese.orphan(g.id, paese.riders.get(g.seat));
    paese.riders.delete(g.seat);
    Object.assign(f, { out: NOBODY, inside: false, name: "" });
    this.guests.delete(g.id);
    this.wire.forget(g.id);
    this.changed();
  }
  say(n: number) { this.paese.speak(0, n); this.wire.tell({ k: "d", w: n }); }

  /** Una ventina di volte al secondo, anche in pausa: gli altri vanno avanti. */
  beat(now: number) {
    const { wire, paese } = this, { me } = paese.world;
    if (now - this.said > HELLO && wire.up) { this.said = now; wire.shout(this.hello()); }
    for (const g of [...this.guests.values()]) if (now - g.heard > LOST) this.gone(g);
    if (this.guests.size) {
      const c = paese.mine, pose = poseOf(me);
      // Al volante conta dov'è girata la macchina, non dove si guarda.
      if (c) pose[4] = c.yaw;
      wire.quick({ k: "p", t: now, p: [...pose, c ? c.look : -1, c ? c.steer : 0] });
      for (const m of paese.outbox.splice(0)) wire.tell({ k: "m", l: [m] });
    } else paese.outbox = [];
    wire.beat(now);
  }
  /** I propri spari e clacson, da far sentire. */
  send(events: readonly WorldEvent[], horn: boolean) {
    if (!this.guests.size) return;
    for (const e of events) if (e.type === "sparo" && e.who === 0) this.wire.quick({ k: "s", e });
    if (horn) this.wire.quick({ k: "c" });
  }
  /** Mette gli altri dove sono adesso: a ogni fotogramma, prima di far passare il tempo. */
  place(now: number) {
    const { paese } = this;
    for (const g of this.guests.values()) {
      const p = g.here ? g.trail.at(now) : null, f = paese.world.fighters[g.seat];
      if (!p) continue;
      const n = p.length - 2, look = Math.round(p[n]);
      setPose(f, p.slice(0, n));
      f.out = 0;
      f.inside = look >= 0;
      if (!f.inside) { paese.riders.delete(g.seat); continue; }
      let c = paese.riders.get(g.seat);
      if (!c || c.look !== look) paese.riders.set(g.seat, (c = carAt(`r${g.seat}`, look, f.x, f.z, f.yaw)));
      Object.assign(c, { x: f.x, z: f.z, yaw: f.yaw, vx: f.vx, vz: f.vz, steer: p[n + 1] });
    }
  }
  /** Si esce: la macchina resta lì per gli altri. Se la pagina poi si riapre, il saluto dopo fa rientrare. */
  bye() {
    const c = this.paese.mine;
    if (c) this.wire.tell({ k: "m", l: [{ id: c.id, look: c.look, x: c.x, z: c.z, yaw: c.yaw, by: "", at: Date.now() }] });
    this.wire.tell({ k: "via" });
    this.wire.shout({ k: "via" });
    this.wire.flush();
    this.said = -1e9;
  }
  close() { this.bye(); this.wire.close(); }
}
