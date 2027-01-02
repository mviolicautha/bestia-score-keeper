/**
 * La stanza dove ci si trova per giocare, ognuno dal suo telefono. Nessuno è indispensabile: uno fa da arbitro (tiene
 * l'elenco di chi c'è e, in partita, vita e punti), ma tutti hanno tutto. Se l'arbitro sparisce il primo che è ancora qui
 * prende il suo posto da dove si era arrivati, e chi se n'è andato ritrova il suo personaggio quando torna: intanto lo
 * muove il computer.
 */
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { SKILLS, type Skill } from "../computer";
import { MAP_IDS, type MapId } from "../mappe";
import { COUNTDOWN, World, type Claim, type Intent, type Mode, type Team, type WorldEvent } from "../mondo";
import { GOALS, lineup, MAX, MINUTES, sameName, SIZES } from "../partita";
import type { Msg, Wire } from "./filo";
import { dumpOf, isLife, isPose, lifeOf, poseOf, restore, setLife, setPose, type Dump, type Life, type Pose } from "./pacco";
import { Trail } from "./scia";

export interface Seat { id: string; name: string; character: CharacterConfig | null; team?: Team }
export interface Rules { map: MapId; mode: Mode; size: number; goal: number; minutes: number; skill: Skill }
/** Uno in campo; `seat`: chi lo comanda, null per quelli del bar. */
export interface Player { name: string; team: Team; character: CharacterConfig | null; seat: string | null }
export interface Match { n: number; rules: Rules; players: Player[] }
export interface Room { rules: Rules; seats: Seat[]; match: Match | null }
/** Quello che resta su questo telefono, per riprendere se si chiude tutto. */
export interface Saved { term: number; room: Room; dump: Dump | null; /** La partita non è finita. */ live?: boolean }

export interface View {
  /** cerco: si sente se c'è già qualcuno; dentro: si è nella stanza. */
  status: "cerco" | "piena" | "tolto" | "dentro";
  /** Il filo con gli altri c'è. */
  up: boolean;
  room: Room | null;
  /** Chi fa da arbitro, e se sono io. */
  boss: string | null;
  lead: boolean;
  /** Chi è collegato adesso. */
  here: readonly string[];
  /** La partita in corso; null se non c'è o non ci si gioca. */
  world: World | null;
  /** Si aspetta che tutti siano in piazza. */
  holding: boolean;
  /** Il proprio personaggio risponde ai comandi. */
  ready: boolean;
}
interface Peer { /** Millisecondi da quando non si sente, contati solo mentre si è svegli. */ quiet: number; /** Da quando non manda la sua posizione. */ still: number; follows: string | null; /** Fino a quale turno ha comandato, prima di lasciare. */ ceded?: number }
interface Options { id: string; name: string; character?: CharacterConfig | null; wire: (hear: (from: string, m: Msg) => void) => Wire; /** Chi crea la stanza dice come si gioca. */ founder?: Rules; saved?: Saved | null; save?: (s: Saved) => void; random?: () => number; clock?: () => number }

const POSE_MS = 50, WORLD_MS = 66, HERE_MS = 1000, SHOUT_MS = 3000, SAVE_MS = 2000;
/** Dopo quanto silenzio l'arbitro si dà per sparito: con il filo diretto, con la riserva, e fuori dalla partita. */
const LOST = { direct: 2000, relay: 4500, calm: 7000 };
const AWAY = 3000, GONE = 20_000, LEAVE = 45_000, TURN = 900, HOLD = 20_000;
/** Una pausa più lunga di così è un telefono che si è addormentato. */
const NAP = 4000;
const STEP = 1 / 60;

const one = <T,>(list: readonly T[], v: unknown, or: T) => (list.includes(v as T) ? (v as T) : or);
const nameIn = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 30) : "");
const faceIn = (v: unknown) => { const c = normalize(v as CharacterConfig); return isEmpty(c) ? null : c; };
const teamIn = (v: unknown): { team?: Team } => (v === 0 || v === 1 ? { team: v } : {});
export function rulesIn(v: unknown): Rules {
  const r = (v ?? {}) as Partial<Rules>, mode: Mode = r.mode === "tutti" ? "tutti" : "squadre";
  return { map: one(MAP_IDS, r.map, "repubblica"), mode, size: one(SIZES, r.size, 6), goal: one(GOALS[mode], r.goal, GOALS[mode][1]), minutes: one(MINUTES, r.minutes, 5), skill: one(Object.keys(SKILLS) as Skill[], r.skill, "sveglio") };
}
/** La stanza come arriva da fuori, rimessa in ordine; null se non si capisce. */
export function roomIn(v: unknown): Room | null {
  const r = v as Partial<Room> | null;
  if (!r || !Array.isArray(r.seats)) return null;
  const seats = r.seats.filter((s) => typeof s?.id === "string" && nameIn(s.name)).slice(0, MAX).map((s): Seat => ({ id: s.id, name: nameIn(s.name), character: faceIn(s.character), ...teamIn(s.team) }));
  const m = r.match, players = Array.isArray(m?.players) ? m.players.slice(0, MAX).map((p): Player => ({ name: nameIn(p?.name) || "?", team: p?.team === 1 ? 1 : 0, character: faceIn(p?.character), seat: typeof p?.seat === "string" ? p.seat : null })) : [];
  return { rules: rulesIn(r.rules), seats, match: m && Number.isFinite(m.n) && players.length > 1 ? { n: m.n, rules: rulesIn(m.rules), players } : null };
}

export class Session {
  readonly id: string;
  private readonly wire: Wire;
  private readonly random: () => number;
  private readonly clock: () => number;
  private readonly peers = new Map<string, Peer>();
  private status: View["status"] = "cerco";
  private room: Room | null = null;
  private boss: string | null = null;
  /** Cresce a ogni cambio di arbitro. */
  private term = 0;
  /** Quanti seguono l'arbitro che si segue. */
  private crowd = 0;
  private world: World | null = null;
  private playing = 0;
  private ready = false;
  private lit = false;
  /** Al risveglio, prima di tornare a fare da arbitro si sente se intanto lo fa un altro (millisecondi che mancano). */
  private doubt = 0;
  private asleep = false;
  /** L'arbitro è cambiato e la stanza com'è per lui non è ancora arrivata. */
  private unsure = false;
  private held = 0;
  private hold = false;
  private trails: Trail[] = [];
  private odd: number[] = [];
  private inbox: WorldEvent[] = [];
  /** Quello che è successo fuori dal gioco e gli altri non sanno ancora. */
  private news: WorldEvent[] = [];
  private hits: { by: number; c: Claim }[] = [];
  private searching = 0;
  private last: number;
  private readonly at: Record<"ciao" | "here" | "shout" | "save" | "pose" | "world" | "ask", number> = { ciao: -1e9, here: -1e9, shout: -1e9, save: -1e9, pose: -1e9, world: -1e9, ask: -1e9 };
  private readonly listeners = new Set<() => void>();
  private shown = "";
  private seen!: View;
  private rev = 0;

  constructor(private readonly o: Options) {
    this.id = o.id;
    this.random = o.random ?? Math.random;
    this.clock = o.clock ?? (() => performance.now());
    this.last = this.clock();
    this.wire = o.wire((from, m) => this.hear(from, m));
    if (o.founder && !o.saved) {
      this.room = { rules: o.founder, seats: [this.seat()], match: null };
      this.status = "dentro";
      this.boss = this.id;
      this.term = 1;
    }
    this.refresh();
  }
  private seat(): Seat { return { id: this.id, name: this.o.name, character: this.o.character ?? null }; }

  // --- Per lo schermo ---
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  view = () => this.seen;
  get lead() { return this.boss === this.id && this.doubt <= 0; }
  private alive(id: string) { return id === this.id || (this.peers.get(id)?.quiet ?? Infinity) < AWAY; }
  private refresh() {
    const here = (this.room?.seats ?? []).map((s) => s.id).filter((id) => this.alive(id));
    const key = JSON.stringify([this.status, this.wire.up, this.rev, this.boss, this.lead, here, this.playing, !!this.world, this.hold, this.ready]);
    if (key === this.shown) return;
    this.shown = key;
    this.seen = { status: this.status, up: this.wire.up, room: this.room, boss: this.boss, lead: this.lead, here, world: this.world, holding: this.hold, ready: this.ready };
    this.listeners.forEach((fn) => fn());
  }

  // --- Chi fa da arbitro ---
  private get followers() { return [...this.peers.values()].filter((p) => p.follows === this.id && p.quiet < AWAY).length; }
  /** Conta chi ne ha di più con sé, poi chi è arrivato dopo: uno rimasto solo senza rete non si porta via la partita. */
  private static stronger(a: [number, number, string], b: [number, number, string]) { return a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] < b[2]; }
  /** Parla uno che dice di essere l'arbitro: true se lo si segue. */
  private obey(from: string, m: Msg): boolean {
    const term = Number(m.term), n = Number(m.n);
    // Ha già passato la mano: questo l'aveva detto prima, ed è arrivato in ritardo.
    if (!Number.isFinite(term) || !Number.isFinite(n) || term <= (this.peers.get(from)?.ceded ?? 0)) return false;
    if (from === this.boss) {
      if (term < this.term) return false;
      this.term = term;
      this.crowd = n;
      return true;
    }
    if (this.boss === this.id && this.doubt <= 0) {
      if (!Session.stronger([n, term, from], [this.followers, this.term, this.id])) return false;
    } else if (this.boss && this.boss !== this.id && (this.peers.get(this.boss)?.quiet ?? Infinity) < 1000 && !Session.stronger([n, term, from], [this.crowd, this.term, this.boss])) return false;
    this.follow(from, term, n);
    return true;
  }
  private follow(id: string, term: number, n: number) {
    if (this.boss === this.id) { this.world?.demote(); this.ready = false; }
    this.boss = id;
    this.term = term;
    this.crowd = n;
    this.doubt = 0;
    this.at.ciao = this.at.ask = -1e9;
    this.hold = false;
    this.unsure = true;
  }
  private claim(term: number) {
    // Quello di prima non c'è: il suo personaggio passa subito al computer.
    const old = this.boss === this.id ? undefined : this.peers.get(this.boss ?? "");
    if (old) old.quiet = Math.max(old.quiet, AWAY);
    this.boss = this.id;
    this.term = term;
    this.doubt = 0;
    this.unsure = false;
    this.status = "dentro";
    // Una partita di cui non si sa abbastanza non si può portare avanti.
    if (this.match && !(this.world && (this.ready || (this.o.saved?.dump && restore(this.world, this.o.saved.dump))))) { this.room = { ...this.room!, match: null }; this.enter(); }
    for (const p of this.peers.values()) p.still = Math.min(p.still, AWAY / 2);
    if (this.world) {
      this.world.promote((i) => { const s = this.match!.players[i].seat; return !!s && this.alive(s); });
      this.ready = true;
      this.hold = this.world.phase === "via" && this.world.clock > COUNTDOWN - 0.1;
      this.held = 0;
      this.trails.forEach((t, i) => { if (this.world!.fighters[i].brain) t.clear(); });
    }
    this.share();
    this.announce();
  }
  private get match() { return this.room?.match ?? null; }
  /** Il prossimo in fila tra chi è sveglio. */
  private heirs() { return [...new Set([...(this.match?.players ?? []).flatMap((p) => p.seat ?? []), ...(this.room?.seats ?? []).map((s) => s.id)])].filter((id) => id !== this.boss && (id === this.id || (this.peers.get(id)?.quiet ?? Infinity) < AWAY)); }
  private stamp() { return { term: this.term, n: this.followers }; }
  private announce() {
    this.at.here = this.last;
    this.wire.quick({ k: "io", b: this.doubt > 0 ? null : this.boss, ...(this.lead && this.stamp()) });
  }
  /** L'arbitro dice a tutti com'è la stanza. */
  private share() {
    this.rev++;
    this.wire.tell({ k: "stanza", ...this.stamp(), room: this.room });
  }

  // --- Il tempo che passa, anche quando la piazza non si disegna ---
  beat(now: number) {
    const gap = now - this.last;
    this.last = now;
    if (gap > NAP || (this.asleep && !this.hidden)) this.wake();
    this.asleep = this.hidden;
    if (this.hidden) this.pass();
    const dt = Math.min(gap, 250), { at } = this;
    for (const [id, p] of this.peers) {
      p.quiet += dt;
      p.still += dt;
      if (p.quiet > LEAVE) this.peers.delete(id);
      else if (p.quiet > GONE) this.wire.forget(id);
    }
    if (this.status !== "dentro") this.search(now, dt);
    else if (this.doubt > 0) {
      this.doubt -= dt;
      if (this.doubt <= 0) { this.hail(now); this.claim(this.term); }
      else if (now - at.ciao > 700) this.hail(now);
    } else if (this.boss === this.id) this.rule(now, dt);
    else if (!this.hidden) {
      const quiet = this.peers.get(this.boss!)?.quiet ?? Infinity, limit = this.world && this.world.phase === "gioco" ? (this.wire.direct(this.boss!) ? LOST.direct : LOST.relay) : LOST.calm;
      const rank = this.heirs().indexOf(this.id);
      if (quiet > limit + Math.max(0, rank) * TURN + (this.match && !this.ready ? 8000 : 0) && this.room) this.claim(this.term + 1);
      // Non risulto nella stanza: mi presento (di nuovo).
      else if (now - at.ciao > 1500 && (this.unsure || !this.room?.seats.some((s) => s.id === this.id))) this.hail(now);
      else if (this.world && this.lit && !this.ready && now - at.ask > 700) { at.ask = now; this.wire.tell({ k: "dammi", m: this.playing }, this.boss!); }
    }
    if (now - at.here > HERE_MS && (!this.hidden || this.boss === this.id)) this.announce();
    if (this.status === "dentro" && this.room && now - at.save > SAVE_MS) {
      at.save = now;
      const live = !!this.world && this.world.phase !== "fine";
      this.o.save?.({ term: this.term, room: this.room, live, dump: live && this.ready ? dumpOf(this.world!) : null });
    }
    this.wire.beat(now);
    this.refresh();
  }
  private hail(now: number) {
    this.at.ciao = now;
    this.wire.shout({ k: "ciao", name: this.o.name, character: this.o.character ?? null });
  }
  private search(now: number, dt: number) {
    if (!this.wire.up || this.hidden || this.status === "tolto") return;
    if (now - this.at.ciao > 1000) this.hail(now);
    this.searching += dt;
    if (this.searching < 4000 || this.status === "piena") return;
    // Non risponde nessuno: la stanza la si apre da qui, da dove si era rimasti se si sa. Chi torna ci si ritrova.
    const { saved } = this.o, room = saved?.room, mine = <T extends string | null>(s: T, name: string) => (s && sameName(name, this.o.name) ? this.id : s);
    const seats = (room?.seats ?? []).map((s) => ({ ...s, id: mine(s.id, s.name) }));
    this.room = {
      rules: room?.rules ?? rulesIn(null), seats: seats.some((s) => s.id === this.id) ? seats : [this.seat()],
      match: saved?.dump && room?.match ? { ...room.match, players: room.match.players.map((p) => ({ ...p, seat: mine(p.seat, p.name) })) } : null,
    };
    this.enter();
    this.claim((saved?.term ?? 0) + 1);
  }
  private rule(now: number, dt: number) {
    if (now - this.at.shout > SHOUT_MS) { this.at.shout = now; this.wire.shout({ k: "io", b: this.id, ...this.stamp() }); }
    const room = this.room!, w = this.world;
    if (!this.match) {
      const left = room.seats.filter((s) => s.id === this.id || (this.peers.get(s.id)?.quiet ?? Infinity) < LEAVE);
      if (left.length < room.seats.length) { this.room = { ...room, seats: left }; this.share(); }
      return;
    }
    if (!w) return;
    this.match.players.forEach((p, i) => {
      if (!p.seat || p.seat === this.id || !w.fighters[i].far) return;
      const q = this.peers.get(p.seat);
      // Chi non si sente più lo muove il computer; prima del via si ha pazienza.
      if (w.phase === "gioco" && (!q || q.still > AWAY)) { w.drive(i, false); this.trails[i].clear(); }
    });
    if (w.phase === "via" && this.hold) {
      this.held += dt;
      const missing = this.match.players.some((p) => p.seat && p.seat !== this.id && this.alive(p.seat) && !this.arrived.has(p.seat));
      if (this.lit && (!missing || this.held > HOLD)) { this.hold = false; this.match.players.forEach((p, i) => { if (p.seat && p.seat !== this.id && !this.arrived.has(p.seat)) w.drive(i, false); }); }
    }
  }
  private readonly arrived = new Set<string>();

  // --- Il telefono si blocca, si passa a un'altra app, si chiude ---
  private hidden = false;
  /** Se è l'arbitro lascia subito il posto a un altro, senza aspettare che se ne accorgano. */
  hide(on: boolean) {
    if (on === this.hidden) return;
    this.hidden = on;
    if (!on) return this.beat(this.clock());
    if (this.status !== "dentro") return;
    this.pass();
    if (this.boss !== this.id) this.ready = false;
    this.wire.tell({ k: "dormo" });
    this.wire.flush();
  }
  private pass() {
    const heir = this.lead ? this.heirs().find((id) => id !== this.id) : undefined;
    if (!heir) return;
    this.wire.tell({ k: "passo", to: heir, ...this.stamp() });
    this.follow(heir, this.term + 1, this.crowd);
  }
  /** Nella stanza, di persone, ci sono solo io. */
  get alone() { return (this.room?.seats ?? []).every((s) => s.id === this.id || !this.alive(s.id)); }
  /** Se ne va e non torna. */
  leave() {
    this.hide(true);
    this.wire.tell({ k: "esco" });
    this.wire.flush();
  }
  close() { this.wire.close(); }
  private wake() {
    for (const p of this.peers.values()) p.quiet = Math.min(p.quiet, 0);
    if (this.status !== "dentro") return;
    if (this.boss === this.id) { if (this.peers.size) this.doubt = 2500; }
    else this.ready = false;
    this.at.ciao = this.at.ask = -1e9;
  }

  // --- Quello che si fa dalla stanza ---
  // Comandano tutti allo stesso modo: chi non è l'arbitro glielo chiede.
  private ask(what: string, more: Record<string, unknown> = {}) { if (this.boss) this.wire.tell({ k: "chiedo", what, ...more }, this.boss); }
  setRules(r: Partial<Rules>) { if (!this.lead) this.ask("regole", { r }); else if (this.room && !this.match) { this.room = { ...this.room, rules: rulesIn({ ...this.room.rules, ...r }) }; this.share(); this.refresh(); } }
  /** Ognuno sceglie la sua squadra; l'arbitro può spostare tutti. */
  setTeam(team: Team, id = this.id) {
    if (!this.lead) return this.ask("squadra", { team });
    if (!this.room || this.match) return;
    // Gli altri restano dove si vedono adesso, se no si rimescolano.
    const now = lineup({ people: this.room.seats, size: this.room.rules.size, mode: "squadre" });
    this.room = { ...this.room, seats: this.room.seats.map((s, i) => ({ ...s, team: s.id === id ? team : now[i].team })) };
    this.share();
    this.refresh();
  }
  kick(id: string) {
    if (!this.lead || !this.room || this.match || id === this.id) return;
    this.wire.tell({ k: "fuori" }, id);
    this.room = { ...this.room, seats: this.room.seats.filter((s) => s.id !== id) };
    this.share();
    this.refresh();
  }
  begin() {
    if (!this.lead) return this.ask("via");
    // In due hanno toccato «Via» insieme: una partita basta.
    if (!this.room || (this.world && this.world.phase !== "fine")) return;
    const { rules } = this.room, seats = this.room.seats.filter((s) => this.alive(s.id));
    const players = lineup({ people: seats, size: rules.size, mode: rules.mode }).map(({ name, team, character }, i): Player => ({ name, team, character, seat: seats[i]?.id ?? null }));
    this.room = { rules, seats, match: { n: Math.floor(this.random() * 1e9) + 1, rules, players } };
    this.enter();
    this.share();
    this.refresh();
  }
  /** Finita (o interrotta): si torna tutti nella stanza. */
  end() {
    if (this.boss !== this.id) return this.ask("basta");
    if (!this.room) return;
    this.room = { ...this.room, match: null };
    this.enter();
    this.share();
    this.refresh();
  }
  /** La piazza si vede: si può cominciare. */
  setLit(on: boolean) { this.lit = on; if (!on && this.boss !== this.id) this.ready = false; }

  /** Il mondo della partita che c'è adesso. */
  private enter() {
    const m = this.match;
    if (this.playing === (m?.n ?? 0)) return;
    this.playing = m?.n ?? 0;
    this.world = null;
    this.ready = false;
    this.inbox = [];
    this.news = [];
    this.hits = [];
    this.arrived.clear();
    const mine = m?.players.findIndex((p) => p.seat === this.id) ?? -1;
    if (!m || mine < 0) return;
    const lead = this.boss === this.id, { map, mode, goal, minutes, skill } = m.rules;
    this.world = new World({ map, mode, goal, seconds: minutes * 60, skill, fighters: m.players.map((p) => ({ name: p.name, team: p.team, human: !!p.seat })) }, this.random, mine, lead);
    this.trails = m.players.map(() => new Trail());
    this.odd = m.players.map(() => 0);
    this.ready = lead;
    this.hold = lead;
    this.held = 0;
  }

  // --- Quello che arriva ---
  private hear(from: string, m: Msg) {
    const p = this.peers.get(from) ?? { quiet: 0, still: Infinity, follows: null };
    this.peers.set(from, p);
    p.quiet = 0;
    const w = this.world, mine = Number(m.m) === this.playing, seat = this.match?.players.findIndex((x) => x.seat === from) ?? -1, boss = from === this.boss;
    switch (m.k) {
      case "io":
        p.follows = typeof m.b === "string" ? m.b : null;
        if (p.follows === from) this.obey(from, m);
        if (w && mine && seat >= 0 && isPose(m.p) && w.fighters[seat].far) { p.still = 0; this.arrived.add(from); this.trails[seat].push(from, Number(m.t), m.p, this.clock()); }
        return;
      case "ciao": return this.welcome(from, m);
      case "stanza": {
        const room = roomIn(m.room);
        if (!room || !this.obey(from, m)) return;
        this.room = room;
        this.rev++;
        this.unsure = false;
        for (const s of room.seats) this.wire.meet(s.id);
        // Mi sono presentato ma non risulto ancora: aspetto la prossima.
        if (room.seats.some((s) => s.id === this.id)) this.status = "dentro";
        this.enter();
        return this.refresh();
      }
      case "piena": if (this.status === "cerco") this.status = "piena"; return;
      case "fuori": if (boss) { this.status = "tolto"; this.room = null; this.enter(); this.refresh(); } return;
      case "mondo": if (this.obey(from, m) && w && mine) this.update(from, m, w); return;
      case "fatti": {
        if (!w || !mine || seat < 0) return;
        const list = (Array.isArray(m.e) ? m.e : []) as WorldEvent[];
        // Ognuno dice solo i colpi che spara lui; il resto lo dice l'arbitro.
        for (const e of list) if (e && (!("who" in e) || w.fighters[e.who]) && (!("by" in e) || w.fighters[e.by]) && (boss || (e.type === "sparo" && e.who === seat))) this.inbox.push(e);
        if (this.lead) for (const c of (Array.isArray(m.c) ? m.c : []) as Claim[]) if (Number.isFinite(c?.amount)) this.hits.push({ by: seat, c });
        return;
      }
      case "dammi":
        if (!this.lead || !w || !mine || seat < 0) return;
        w.drive(seat, true);
        this.trails[seat].clear();
        this.arrived.add(from);
        p.still = 0;
        return this.wire.tell({ k: "tutto", m: this.playing, dump: dumpOf(w) }, from);
      case "tutto":
        if (!boss || !w || !mine) return;
        // Il proprio personaggio, se lo si stava già muovendo, non torna indietro.
        if (restore(w, m.dump as Dump, this.ready)) { this.ready = true; this.odd.fill(0); this.trails.forEach((t) => t.clear()); }
        return this.refresh();
      case "chiedo":
        if (!this.lead) return;
        if (m.what === "squadra" && teamIn(m.team).team !== undefined) this.setTeam(m.team as Team, from);
        else if (m.what === "regole" && m.r && typeof m.r === "object") this.setRules(m.r as Partial<Rules>);
        else if (m.what === "via") this.begin();
        else if (m.what === "basta" && (!w || w.phase === "fine")) this.end();
        return;
      case "passo":
        p.ceded = Number(m.term) || 0;
        if (!boss || typeof m.to !== "string") return;
        if (m.to === this.id) { if (!this.hidden && this.room && (!this.world || this.ready)) this.claim(this.term + 1); }
        else { this.follow(m.to, this.term + 1, this.crowd); if (this.peers.has(m.to)) this.peers.get(m.to)!.quiet = 0; }
        return;
      case "dormo":
        p.quiet = Math.max(p.quiet, AWAY);
        p.still = Infinity;
        return this.refresh();
      case "esco":
        this.peers.delete(from);
        if (this.lead && this.room && !this.match) this.kick(from);
        return this.refresh();
    }
  }
  /** Si presenta uno: l'arbitro gli dà un posto, o gli ridà il suo. */
  private welcome(from: string, m: Msg) {
    if (!this.lead || !this.room) return;
    const name = nameIn(m.name);
    if (!name) return;
    let { seats, match } = this.room;
    const character = faceIn(m.character), old = seats.find((s) => s.id === from) ?? seats.find((s) => s.id !== this.id && sameName(s.name, name) && !this.alive(s.id));
    if (old) {
      // È lui che torna, magari con la pagina riaperta.
      if (old.id !== from) this.peers.delete(old.id);
      seats = seats.map((s) => (s === old ? { ...s, id: from, character } : s));
      if (match) match = { ...match, players: match.players.map((p) => (p.seat === old.id ? { ...p, seat: from } : p)) };
    } else {
      if (seats.length >= MAX) return this.wire.tell({ k: "piena" }, from);
      let free = name;
      for (let i = 2; seats.some((s) => sameName(s.name, free)); i++) free = `${name} ${i}`;
      seats = [...seats, { id: from, name: free, character }];
    }
    const seat = seats.find((s) => s.id === from)!;
    if (match && this.world && this.world.phase !== "fine" && !match.players.some((p) => p.seat === from)) {
      // Partita cominciata: prende il posto di uno del bar, dove ci sono meno amici.
      const { players } = match, pals = (t: Team) => players.filter((p) => p.team === t && p.seat).length;
      const spot = players.map((p, i) => ({ p, i })).filter(({ p }) => !p.seat).sort((a, b) => pals(a.p.team) - pals(b.p.team))[0];
      if (spot) {
        match = { ...match, players: players.map((p, i) => (i === spot.i ? { name: seat.name, team: p.team, character, seat: from } : p)) };
        this.world.rename(spot.i, seat.name);
        this.news.push(...this.world.take());
      }
    }
    this.room = { ...this.room, seats, match };
    this.wire.meet(from);
    this.share();
    this.refresh();
  }
  /** Com'è messo il mondo secondo l'arbitro. */
  private update(from: string, m: Msg, w: World) {
    const lives = m.f as Life[], pads = m.g as number[], poses = (m.p ?? {}) as Record<string, Pose>, clock = Number(m.ck);
    if (!Array.isArray(lives) || lives.length !== w.fighters.length || !lives.every(isLife) || !Number.isFinite(clock)) return;
    this.hold = m.h === 1;
    if (m.ph === "gioco" && w.phase === "via") this.inbox.push({ type: "via" });
    if (m.ph === "fine" && w.phase !== "fine") this.inbox.push({ type: "fine" });
    if (Math.abs(w.clock - clock) > (w.phase === "via" ? 0.15 : 0.5)) w.clock = clock;
    lives.forEach((l, i) => {
      const f = w.fighters[i], away = l[0] > 0;
      if (away !== f.out > 0) {
        // «Fuori» e «entra» arrivano da soli: se dopo un secondo non torna, ci si è persi qualcosa.
        if (++this.odd[i] < 15) return;
        this.odd[i] = 0;
        if (f === w.me) { this.ready = false; return; }
        setLife(f, l);
        this.trails[i].clear();
        return;
      }
      this.odd[i] = 0;
      const old = lifeOf(f);
      // I punti non tornano indietro: un messaggio vecchio può arrivare dopo.
      setLife(f, [f.out, l[1], f === w.me && f.fired < 0.5 ? 0 : l[2], ...[3, 4, 5].map((k) => Math.max(l[k], old[k])), old[6], Math.max(l[7], old[7])]);
    });
    w.pads.forEach((p, i) => { const b = pads?.[i]; if (Number.isFinite(b) && Math.abs(b - p.back) > 1) p.back = b; });
    const now = this.clock();
    for (const [i, p] of Object.entries(poses)) if (isPose(p) && this.trails[+i]) {
      // Mi muove il computer: ero via, o non mi si sentiva più.
      if (+i === w.mine) this.ready = false;
      this.trails[+i].push(from, Number(m.t), p, now);
    }
  }

  // --- La partita, a ogni fotogramma ---
  play(now: number, dt: number, want: Intent): WorldEvent[] {
    const w = this.world;
    if (!w) return [];
    if (this.doubt > 0) return w.take();
    const lead = this.lead, me = w.me;
    w.fighters.forEach((f) => { if (!lead) f.far = f !== me || !this.ready; });
    for (const e of this.inbox.splice(0)) {
      try { w.hear(e); } catch (x) { console.error(x); } // un messaggio fatto male non ferma la partita
      if (e.type === "entra") this.trails[e.who].clear();
    }
    const heard = w.take();
    for (const { by, c } of this.hits.splice(0)) w.claim(by, c);
    w.fighters.forEach((f, i) => {
      if (!f.far || f.out > 0) return;
      const p = this.trails[i].at(now);
      if (p) setPose(f, p);
    });
    if (w.phase === "via" && (this.hold || !lead)) {
      // Si conta tutti insieme: il via lo dà l'arbitro.
      if (this.hold) w.clock = COUNTDOWN;
      else w.clock = Math.max(0.01, w.clock - dt);
      me.yaw = want.yaw;
      me.pitch = want.pitch;
    } else {
      const steps = Math.max(1, Math.ceil(dt / STEP));
      for (let i = 0; i < steps; i++) {
        w.step(dt / steps, want);
        want.roll = want.reload = false;
        want.swap = null;
      }
    }
    const own = [...this.news.splice(0), ...w.take()], claims = w.claims.splice(0), tell = own.filter((e) => e.type !== "scoppio" && e.type !== "ricarica" && e.type !== "vuoto" && e.type !== "capriola" && (lead || (e.type === "sparo" && e.who === w.mine)));
    if (tell.length || claims.length) this.wire.tell({ k: "fatti", m: this.playing, e: tell, ...(claims.length && { c: claims }) });
    if (now - this.at.pose >= POSE_MS) {
      this.at.pose = this.at.here = now;
      this.wire.quick({ k: "io", b: this.boss, m: this.playing, t: now, ...(lead && this.stamp()), ...(this.ready && { p: poseOf(me) }) });
    }
    if (lead && now - this.at.world >= WORLD_MS) {
      this.at.world = now;
      this.wire.quick({
        k: "mondo", ...this.stamp(), m: this.playing, t: now, ck: w.clock, ph: w.phase, ...(this.hold && { h: 1 }), f: w.fighters.map(lifeOf), g: w.pads.map((p) => p.back),
        p: Object.fromEntries(w.fighters.filter((f) => f.brain && f.out <= 0).map((f) => [f.id, poseOf(f)])),
      });
    }
    return [...heard, ...own];
  }
}
