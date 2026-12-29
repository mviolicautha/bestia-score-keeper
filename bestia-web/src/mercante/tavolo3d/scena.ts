/**
 * Quello che si muove sul tavolo della fiera: carte, lotto all'asta, monete, martelletto, premi sulla bancarella e carte
 * in primo piano. Anima solo le cose successe davvero (vedi regia.ts) e alla fine di ognuna rimette tutto dove deve stare.
 */
import * as THREE from "three";
import { box, Kit, rod, spot } from "@/components/tavolo3d/kit";
import { around, potCoins, seating, type Seating } from "@/components/tavolo3d/scena";
import { cardsLeft, PRIZES, type MercanteState, type Prize } from "../engine";
import { prizeMark } from "../parts";
import { BigCard, createCards } from "./carte";
import { PRIZE_SPOTS, TOP } from "./fiera";
import { CARD, placesOf, roomFor, SHOWN_SIZE, type Place } from "./posti";
import type { Moment, Step } from "./regia";
import { canvasTexture, type Owned } from "./tele";

/** Cosa si vede adesso: la partita, e la scena in corso. `open`: la sorpresa è già svelata. */
export interface Shown { state: MercanteState; moment: Moment | null; open: boolean; beat: number }
export type Feeling = "offre" | "compra" | "accordo" | "eliminato" | "vince" | "vince_tutto" | "tonto" | "applaude" | "banditore";
interface Hooks {
  act: (id: string, feeling: Feeling) => void;
  /** Chi inquadrare un po' più da vicino. */
  focus: (id: string | null) => void;
  show: (s: Shown) => void;
}

interface Pose { p: THREE.Vector3; q: THREE.Quaternion; s: number }
/** Una posa che segue qualcosa che si muove (la camera, il tempo). */
type Target = Pose | (() => Pose);
interface Tween { from: Pose; to: Target; t: number; dur: number; arc: number; hide: boolean; back: boolean }

/** Un punto dello schermo per una carta in primo piano: `x` e `y` dal centro in mezze altezze, `h` parte dell'altezza. */
export interface Slot { x: number; y: number; h: number }
/** Dove si vede la carta di cui si parla. */
export const CLOSE_UP: Slot = { x: 0, y: 0.13, h: 0.5 };
/** Le ultime carte in gioco: in fila in basso, e quando restano in due grandi una accanto all'altra. */
export const lastSlots = (n: number): Slot[] =>
  Array.from({ length: n }, (_, i) => (n <= 2 ? { x: (i - (n - 1) / 2) * 1.04, y: 0.1, h: 0.5 } : { x: (i - (n - 1) / 2) * 0.4, y: -0.66, h: 0.27 }));
/** Primo premio e tonto mentre si scoprono, e sotto le due carte che se li giocano. */
export const PAIR = lastSlots(2);
const WAITING: Slot[] = [-1, 1].map((s) => ({ x: s * 0.17, y: -0.6, h: 0.17 }));
/** Più carte mostrate insieme. */
const shownSlots = (n: number): Slot[] => {
  const h = n < 4 ? 0.46 : 0.32, step = n < 4 ? 0.68 : 0.46;
  return Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * step, y: 0.13, h }));
};
/** Se ne mostrano tante si vedono da vicino solo le prime. */
export const MAX_CLOSE = 6;

/** Quanto sta davanti alla camera un primo piano (metri). */
const NEAR = 1.3;
const LOT_AT = new THREE.Vector3(0, TOP + 0.11, 0.24);
const RED_DECK = new THREE.Vector3(-0.3, TOP, 0.5), BLUE_DECK = new THREE.Vector3(-0.1, TOP, 0.56), DISH = new THREE.Vector3(0.36, TOP, 0.48);
const LAYER = 0.0024, COINS = 34;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const turn = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);
const FACE_DOWN = turn(Z, Math.PI), STAND = turn(X, Math.PI / 2);
const jitter = (i: number) => ((i * 0.618) % 1) - 0.5;
const flat = (yaw: number, up: boolean) => (up ? turn(Y, yaw) : turn(Y, yaw).multiply(FACE_DOWN));
const pose = (p: THREE.Vector3, q = new THREE.Quaternion(), s = 1): Pose => ({ p, q, s });

export class FairScene {
  readonly group = new THREE.Group();
  readonly ready: Promise<unknown>;
  seating: Seating;
  /** Va più veloce quando altre cose aspettano. */
  speed = 1;
  private readonly cards: THREE.Mesh[];
  /** Sulla bancarella, nell'ordine di PRIZES. */
  private readonly prizes: BigCard[];
  private readonly close: BigCard[];
  /** Le ultime in gioco, in vista per tutti. */
  private last: BigCard[] = [];
  private readonly blueTop: BigCard;
  private readonly blueSide: THREE.Mesh;
  private readonly coins: THREE.Mesh[];
  private readonly gavel = new THREE.Group();
  private readonly veil: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private dark = 0;
  private readonly tweens = new Map<THREE.Object3D, Tween>();
  private readonly pinned = new Map<THREE.Object3D, () => Pose>();
  private plan: { at: number; run: () => void }[] = [];
  private clock = 0;
  private time = 0;
  private after: MercanteState | null = null;
  private view: Shown;

  constructor(own: Owned, private now: MercanteState, private readonly camera: THREE.PerspectiveCamera, private readonly on: Hooks) {
    this.seating = seating(now.players.length, false);
    this.view = { state: now, moment: null, open: false, beat: 0 };
    const { meshes, ready } = createCards(own);
    this.cards = meshes;
    this.ready = ready;
    this.prizes = PRIZES.map((p) => new BigCard(own, "blu", prizeMark(p)));
    this.close = Array.from({ length: MAX_CLOSE }, () => new BigCard(own));
    this.blueTop = new BigCard(own);
    this.blueTop.light = 0.62;
    const paper = canvasTexture(8, 64, (g) => { for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? "#e6d8b8" : "#b9a883"; g.fillRect(0, i, 8, 1); } });
    const paperMat = new THREE.MeshStandardMaterial({ map: paper, roughness: 0.8 }), block = box(CARD.w * 0.99, 1, CARD.h * 0.99).translate(0, 0.5, 0);
    this.blueSide = new THREE.Mesh(block, paperMat);
    this.blueSide.castShadow = true;
    own.push(paper, paperMat, block);

    // ---- Piatto di rame con le monete
    const dish = new THREE.LatheGeometry([[0, 0.004], [0.11, 0.006], [0.145, 0.02], [0.16, 0.034], [0.165, 0.033], [0.15, 0.014], [0.11, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
    const copper = new THREE.MeshStandardMaterial({ color: "#c0703a", roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide }), plate = new THREE.Mesh(dish, copper);
    plate.position.copy(DISH);
    plate.castShadow = plate.receiveShadow = true;
    const coin = rod(0.031, 0.007, 0.031, 24), gold = new THREE.MeshStandardMaterial({ color: "#f0b429", roughness: 0.3, metalness: 0.75 }), silver = new THREE.MeshStandardMaterial({ color: "#cfd3da", roughness: 0.3, metalness: 0.75 });
    own.push(dish, copper, coin, gold, silver);
    this.coins = Array.from({ length: COINS }, (_, i) => {
      const c = new THREE.Mesh(coin, i % 4 === 3 ? silver : gold);
      c.castShadow = c.receiveShadow = true;
      return c;
    });

    // ---- Martelletto del banditore
    const kit = new Kit({ legno: { color: "#5a2f18", roughness: 0.45 }, ottone: { color: "#d2a03a", roughness: 0.3, metalness: 0.8 } });
    kit.add("legno", rod(0.011, 0.25, 0.008, 12), spot(0.13, 0, 0, 0, 0, Math.PI / 2));
    kit.add("legno", rod(0.036, 0.12, 0.036, 24));
    for (const s of [-1, 1]) kit.add("ottone", rod(0.038, 0.012, 0.038, 24), spot(0, s * 0.045, 0));
    this.gavel.add(...kit.build(own));
    this.gavel.traverse((o) => { o.castShadow = true; });

    // Scurisce tutto quello che sta dietro ai primi piani.
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#050816", transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false }));
    this.veil.renderOrder = 5;
    own.push(this.veil.geometry, this.veil.material);
    this.group.add(...this.cards, ...[...this.prizes, ...this.close, this.blueTop].map((b) => b.mesh), this.blueSide, plate, ...this.coins, this.gavel, this.veil);
    this.set(now);
  }

  get busy() {
    return this.after !== null;
  }

  /** Tutto al suo posto, subito. */
  set(state: MercanteState) {
    this.now = state;
    this.after = null;
    this.plan = [];
    this.tweens.clear();
    this.pinned.clear();
    this.dark = 0;
    this.last = [];
    for (const b of this.close) b.mesh.visible = false;
    this.layOut(state, true);
    this.on.focus(null);
    this.show({ state, moment: null, open: false });
  }

  private show(s: Partial<Shown>) {
    this.on.show((this.view = { ...this.view, ...s, beat: this.view.beat + (s.moment === undefined ? 0 : 1) }));
  }

  // ---- Pose

  private seat(id: string) {
    return this.now.players.findIndex((p) => p.id === id);
  }
  /** Un punto davanti a un giocatore: `r` è la distanza dal centro del tavolo normale. */
  private before(seat: number, r: number, y: number) {
    return around(this.seating.angles[seat], r + this.seating.extra, TOP + y);
  }
  private spotOf(at: Place): Target {
    if (at.zone === "mazzo") return pose(RED_DECK.clone().setY(TOP + 0.003 + at.i * LAYER), flat(0.16 + jitter(at.i) * 0.06, false));
    if (at.zone === "lotto") return () => this.lotPose(at.i, at.n);
    if (at.zone === "scarti") {
      const r = 0.29 * Math.sqrt(((at.i * 7) % 35) / 35), a = at.i * 2.4;
      return pose(new THREE.Vector3(Math.cos(a) * r, TOP + 0.004 + at.i * 0.0016, Math.sin(a) * r * 0.8 - 0.06), flat(jitter(at.i * 3) * 1.1, true));
    }
    const a = this.seating.angles[at.seat];
    if (!at.up) {
      const r = 0.95 + this.seating.extra, u = a + at.x / r;
      return pose(around(u, r, TOP + 0.003 + at.i * LAYER), flat(Math.PI - u, false));
    }
    // Quelle mostrate stanno un po' alzate e girate verso chi guarda: si devono riconoscere da lontano.
    const u = THREE.MathUtils.clamp(a, -0.75, 0.75), p = this.before(at.seat, 0.66, 0);
    p.add(new THREE.Vector3(Math.cos(u) * at.x, 0, Math.sin(u) * at.x));
    const tilt = 0.6;
    p.y = TOP + 0.006 + Math.sin(tilt) * (CARD.h / 2) * SHOWN_SIZE + at.i * 0.0008;
    return pose(p, turn(Y, -a * 0.12).multiply(turn(X, tilt)), SHOWN_SIZE);
  }
  /** Il lotto sta sospeso in mezzo, a ventaglio, con i dorsi verso chi guarda. */
  private lotPose(i: number, n: number): Pose {
    const s = 1.65, fan = (n === 1 ? 0 : i - (n - 1) / 2) * -0.24, q = turn(X, 1.05).multiply(turn(Y, fan));
    const p = new THREE.Vector3(0, 0, -(CARD.h / 2 + 0.05) * s).applyQuaternion(q).add(LOT_AT).add(new THREE.Vector3(0, Math.sin(this.time * 1.6) * 0.012, 0));
    return pose(p.add(new THREE.Vector3(0, -0.4, 0.7).multiplyScalar(-0.006 * i)), q.multiply(FACE_DOWN), s);
  }
  /** Una carta in primo piano, che segue la camera. */
  private closeUp(slot: Slot, up: boolean) {
    return () => {
      const { camera } = this, half = NEAR * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const p = camera.localToWorld(new THREE.Vector3(slot.x * half, slot.y * half, -NEAR)), q = camera.quaternion.clone().multiply(STAND);
      return pose(p, up ? q : q.multiply(FACE_DOWN), (slot.h * 2 * half) / CARD.h);
    };
  }
  private prizePose(i: number, up: boolean) {
    return pose(PRIZE_SPOTS[i], up ? STAND.clone() : STAND.clone().multiply(FACE_DOWN), 2.35);
  }
  private coinPose(i: number) {
    const layer = i < 13 ? 0 : i < 23 ? 1 : i < 30 ? 2 : 3, k = [0, 13, 23, 30][layer], n = [13, 10, 7, 4][layer];
    const a = ((i - k) / n) * Math.PI * 2 * 1.62 + layer, r = [0.1, 0.075, 0.05, 0.022][layer] * Math.sqrt(0.25 + (0.75 * (i - k + 1)) / n);
    return pose(new THREE.Vector3(DISH.x + Math.cos(a) * r, TOP + 0.014 + layer * 0.009 + ((i - k) % 3) * 0.002, DISH.z + Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(jitter(i) * 0.16, i * 2.4, jitter(i + 7) * 0.16)));
  }
  private get gavelRest() {
    return pose(new THREE.Vector3(0.12, TOP + 0.038, 0.62), turn(Y, -0.35).multiply(turn(X, Math.PI / 2)));
  }

  // ---- Movimenti

  private put(o: THREE.Object3D, { p, q, s }: Pose) {
    o.position.copy(p);
    o.quaternion.copy(q);
    o.scale.setScalar(s);
  }
  private poseOf(o: THREE.Object3D): Pose {
    return pose(o.position.clone(), o.quaternion.clone(), o.scale.x);
  }
  private move(o: THREE.Object3D, to: Target, dur: number, { arc = 0, hide = false, back = false } = {}) {
    this.pinned.delete(o);
    this.tweens.set(o, { from: this.poseOf(o), to, t: 0, dur, arc, hide, back });
  }
  /** Subito in posa; se la posa segue qualcosa, ci resta attaccato. */
  private pin(o: THREE.Object3D, to: Target) {
    this.tweens.delete(o);
    this.pinned.delete(o);
    if (typeof to === "function") this.pinned.set(o, to);
    this.put(o, typeof to === "function" ? to() : to);
  }
  private at(t: number, run: () => void) {
    this.plan.push({ at: this.clock + t, run });
  }

  /** Ogni cosa va dove deve stare con questa partita: subito, o muovendosi solo se è altrove. */
  private layOut(state: MercanteState, now = false) {
    const go = (o: THREE.Object3D, to: Target, arc = 0.08) => {
      if (now) return this.pin(o, to);
      const a = typeof to === "function" ? to() : to, b = this.poseOf(o);
      if (a.p.distanceTo(b.p) < 0.004 && a.q.angleTo(b.q) < 0.02 && Math.abs(a.s - b.s) < 0.01) this.pin(o, to);
      else this.move(o, to, 0.55, { arc });
    };
    const { angles, extra } = this.seating, gap = angles.length < 2 ? 1 : Math.abs(angles[0] - angles[1]) || 1;
    const gaps = angles.length < 2 ? 1 : Math.min(...angles.flatMap((a, i) => angles.slice(i + 1).map((b) => Math.abs(a - b))), gap);
    placesOf(state, { down: roomFor(gaps, 0.95 + extra), up: roomFor(gaps, 0.8 + extra) }).forEach((at, c) => go(this.cards[c - 1], this.spotOf(at)));
    // Secondo mazzo: compare finita l'asta, e cala.
    const left = state.phase === "conta" ? state.callsLeft : 0, h = Math.max(0.0001, left * LAYER);
    this.blueSide.visible = this.blueTop.mesh.visible = left > 0;
    this.blueSide.position.copy(BLUE_DECK);
    this.blueSide.scale.set(1, h, 1);
    this.pin(this.blueTop.mesh, pose(BLUE_DECK.clone().setY(TOP + h + 0.002), flat(0, false)));
    // Premi sulla bancarella
    this.prizes.forEach((b, i) => {
      const r = state.prizes.find((x) => x.prize === PRIZES[i]);
      if (r) b.show(r.card);
      b.light = r ? 0.95 : 0.8;
      go(b.mesh, this.prizePose(i, !!r));
    });
    // Le ultime in gioco si vedono tutte, grandi.
    if (state.phase === "premi") this.showLast(cardsLeft(state), now);
    else this.last.splice(0).forEach((b) => { b.mesh.visible = false; });
    this.fillDish(potCoins(state.phase === "fine" ? 0 : state.potCents, Math.max(100, state.entryCents)));
    this.pin(this.gavel, this.gavelRest);
    this.gavel.visible = state.phase === "asta";
  }

  private showLast(cards: number[], now: boolean) {
    const slots = lastSlots(cards.length), old = this.last;
    this.last = cards.map((c, i) => {
      let b = old.find((x) => x.card === c);
      if (!b) {
        b = this.close.find((x) => !old.includes(x) && !x.mesh.visible)!;
        b.show(c);
        b.light = 1;
        b.mesh.visible = true;
        this.pin(b.mesh, this.closeUp({ ...slots[i], y: -1.6 }, true));
        old.push(b);
      }
      if (now) this.pin(b.mesh, this.closeUp(slots[i], true));
      else this.move(b.mesh, this.closeUp(slots[i], true), 0.7);
      return b;
    });
    for (const b of old) if (!this.last.includes(b)) b.mesh.visible = false;
  }

  /** Quante monete ci sono nel piatto si vede e basta. */
  private fillDish(n: number) {
    this.coins.forEach((c, i) => {
      if (this.tweens.has(c)) return;
      c.visible = i < n;
      this.put(c, this.coinPose(i));
    });
    this.inDish = n;
  }
  private inDish = 0;
  /** Le monete di un giocatore volano nel piatto. */
  private pay(seat: number, to: number) {
    const fresh = Math.max(3, to - this.inDish), first = Math.max(0, Math.min(to, COINS) - fresh);
    for (let i = 0; i < fresh && first + i < COINS; i++)
      this.at(i * 0.05, () => {
        const c = this.coins[first + i];
        this.put(c, pose(this.before(seat, 1.05, 0.12)));
        c.visible = true;
        this.move(c, this.coinPose(first + i), 0.6, { arc: 0.3 });
      });
    this.inDish = Math.max(this.inDish, to);
  }
  /** E dal piatto tornano a chi vince: una parte di quelle che c'erano. */
  private payOut(seat: number, part: number, of: number) {
    const n = Math.min(this.inDish, Math.max(1, Math.round(of * part)));
    for (let i = 0; i < n; i++) {
      const c = this.coins[--this.inDish];
      this.at(i * 0.04, () => this.move(c, pose(this.before(seat, 0.98, 0.02).add(new THREE.Vector3(jitter(i) * 0.2, 0, jitter(i + 5) * 0.12))), 0.7, { arc: 0.35, hide: true }));
    }
  }

  /** Una carta da primo piano che parte da dov'è quella sul tavolo. */
  private lift(from: Pose, card: number | null, slot: Slot, deck: "rosso" | "blu", dur = 0.75) {
    const b = this.close.find((x) => !x.mesh.visible) ?? this.close[0];
    if (card !== null) b.show(card);
    b.turnBack(deck, "M");
    b.light = 1;
    b.mesh.visible = true;
    this.pin(b.mesh, from);
    this.move(b.mesh, this.closeUp(slot, false), dur, { arc: 0.1 });
    return b;
  }

  // ---- Scene

  /** Fa vedere una cosa successa; una alla volta: vedi `busy`. */
  play({ moment: m, state: after }: Step) {
    this.after = after;
    const before = this.now, { act } = this.on;
    const reveal = () => this.show({ state: after, open: true });
    switch (m.kind) {
      case "offerta":
        this.show({ state: after, moment: m, open: true });
        act(m.playerId, "offre");
        return this.at(0.9, () => {});
      case "vendita": return this.sell(m, after, reveal);
      case "invenduto":
        this.show({ moment: m, open: true });
        this.lot(before).forEach((c, i) => this.move(this.cards[c - 1], this.spotOf({ zone: "mazzo", i }), 0.55, { arc: 0.05 }));
        return this.at(1.5, () => {});
      case "mostrate": {
        this.show({ moment: m, open: false });
        this.on.focus(m.playerId);
        const cards = m.cards.slice(0, MAX_CLOSE), slots = shownSlots(cards.length);
        this.dark = 0.55;
        const big = cards.map((c, i) => {
          const o = this.cards[c - 1], b = this.lift(this.poseOf(o), c, slots[i], "rosso");
          o.visible = false;
          this.at(0.85 + i * 0.12, () => this.move(b.mesh, this.closeUp(slots[i], true), 0.45));
          return b;
        });
        this.at(1.05, () => { reveal(); act(m.playerId, "accordo"); });
        const end = 3.4 + cards.length * 0.25;
        return this.at(end, () => {
          this.dark = 0;
          this.on.focus(null);
          const places = placesOf(after, { down: 0.4, up: 0.4 });
          big.forEach((b, i) => this.land(b, cards[i], this.spotOf(places.get(cards[i])!)));
        });
      }
      case "scambio": {
        const { trade: t } = m;
        this.show({ state: after, moment: m, open: true });
        for (const id of [t.playerId, t.to]) act(id, "accordo");
        const fly = (cards: number[], to: string, delay: number) =>
          cards.forEach((c, i) => this.at(delay + i * 0.16, () => this.move(this.cards[c - 1], pose(this.before(this.seat(to), 0.8, 0.02), flat(-this.seating.angles[this.seat(to)], false)), 0.85, { arc: 0.4 })));
        fly(t.give, t.to, 0.6);
        fly(t.take, t.playerId, 0.85);
        return this.at(2.6 + Math.max(t.give.length, t.take.length) * 0.16, () => {});
      }
      case "uscita": {
        this.show({ moment: m, open: false });
        this.dark = 0.5;
        const b = this.lift(this.poseOf(this.blueTop.mesh), m.card, CLOSE_UP, "blu", 0.8);
        this.at(1.1, () => this.move(b.mesh, this.closeUp(CLOSE_UP, true), 0.5));
        this.at(1.4, () => { reveal(); act(m.playerId, "eliminato"); });
        this.at(3.1, () => {
          this.dark = 0;
          const heap = this.spotOf({ zone: "scarti", i: after.called.length - 1 });
          this.move(this.cards[m.card - 1], heap, 0.75, { arc: 0.3 });
          this.move(b.mesh, heap, 0.75, { arc: 0.12, hide: true });
        });
        return this.at(3.9, () => {});
      }
      case "salto": {
        this.show({ moment: m, open: true });
        const step = Math.min(0.1, 2 / m.cards.length), first = after.called.length - m.cards.length;
        m.cards.forEach((c, i) => this.at(0.3 + i * step, () => this.move(this.cards[c - 1], this.spotOf({ zone: "scarti", i: first + i }), 0.6, { arc: 0.3 })));
        return this.at(1.6 + m.cards.length * step, () => this.show({ state: after }));
      }
      case "premio": return this.award(m, after, reveal);
      case "altro": this.show({ state: after, moment: null, open: false });
    }
  }

  /** Le carte del ventaglio in mezzo. */
  private lot(s: MercanteState) {
    return [...placesOf(s, { down: 1, up: 1 })].filter(([, p]) => p.zone === "lotto").map(([c]) => c);
  }

  private sell(m: Extract<Moment, { kind: "vendita" }>, after: MercanteState, reveal: () => void) {
    const { sale } = m, seat = this.seat(sale.playerId), lot = this.lot(this.now);
    this.show({ moment: m, open: false });
    this.on.focus(sale.playerId);
    this.on.act("", "banditore");
    // Tre colpi di martelletto, l'ultimo più forte.
    const up = (h: number) => pose(new THREE.Vector3(0.1, TOP + 0.07 + h, 0.5), turn(Y, -0.35).multiply(turn(Z, 0.55)));
    const down = pose(new THREE.Vector3(0.1, TOP + 0.065, 0.5), turn(Y, -0.35));
    [0.12, 0.16, 0.26].forEach((h, i) => {
      this.at(i * 0.36, () => this.move(this.gavel, up(h), 0.2));
      this.at(i * 0.36 + 0.21, () => this.move(this.gavel, down, 0.1));
    });
    this.at(1.3, () => {
      // I dorsi sono tutti uguali: quelle vendute prendono il posto di altrettante del ventaglio, e solo ora si vede quante sono.
      const spare = lot.filter((c) => !sale.cards.includes(c));
      for (const c of sale.cards) {
        if (lot.includes(c)) continue;
        const a = this.cards[c - 1], b = this.cards[spare.pop()! - 1], was = this.poseOf(a);
        this.pin(a, this.poseOf(b));
        this.pin(b, was);
      }
      reveal();
      this.on.act(sale.playerId, "compra");
      if (sale.cents > 0) this.pay(seat, potCoins(after.potCents, Math.max(100, after.entryCents)));
      const n = sale.cards.length;
      sale.cards.forEach((c, i) => {
        const o = this.cards[c - 1], held = this.lotPose(1, 3);
        // Prima si aprono, che si contino bene, poi vanno da chi le ha comprate.
        this.move(o, pose(held.p.clone().add(new THREE.Vector3((i - (n - 1) / 2) * 0.27, 0.06, 0.08)), held.q, held.s), 0.4);
        this.at(1.2 + i * 0.18, () => this.move(o, pose(this.before(seat, 0.86, 0.02), flat(Math.PI - this.seating.angles[seat], false)), 0.7, { arc: 0.22 }));
      });
      spare.forEach((c, i) => this.move(this.cards[c - 1], this.spotOf({ zone: "mazzo", i: after.toSell - 1 - i }), 0.5, { arc: 0.05 }));
    });
    this.at(3.5 + sale.cards.length * 0.18, () => this.on.focus(null));
  }

  private award(m: Extract<Moment, { kind: "premio" }>, after: MercanteState, reveal: () => void) {
    const { act } = this.on, both = m.results.length > 1, coins = this.inDish, pot = Math.max(1, after.potCents);
    this.show({ moment: m, open: false });
    this.dark = 0.5;
    const flying = m.results.map((r, i) => {
      const b = this.prizes[PRIZES.indexOf(r.prize)], twin = this.last.find((x) => x.card === r.card), slot = both ? PAIR[i] : CLOSE_UP;
      b.show(r.card);
      b.light = 1;
      this.move(b.mesh, this.closeUp(slot, false), 1.1);
      return { r, b, slot, twin };
    });
    // Alle ultime due il posto grande lo prendono i premi ancora coperti: primo e tonto stanno sempre dalla stessa parte,
    // così dove vanno non dice niente. Le due carte aspettano piccole in basso, nell'ordine in cui erano.
    if (both) this.last.forEach((b, i) => this.move(b.mesh, this.closeUp(WAITING[i], true), 0.8));
    const flip = both ? 2.6 : 1.8;
    this.at(flip - 0.25, () => flying.forEach(({ b, slot }) => this.move(b.mesh, this.closeUp(slot, true), 0.55)));
    this.at(flip, () => {
      reveal();
      for (const { r, twin } of flying) {
        if (twin) twin.mesh.visible = false;
        act(r.playerId, feelingOf(r.prize, m.results));
        this.payOut(this.seat(r.playerId), r.cents / pot, coins);
      }
      if (both) for (const p of after.players) if (!m.results.some((r) => r.playerId === p.id)) act(p.id, "applaude");
    });
    this.at(flip + (both ? 4.4 : 2.9), () => {
      this.dark = 0;
      for (const { r, b } of flying) this.move(b.mesh, this.prizePose(PRIZES.indexOf(r.prize), true), 0.9);
      this.last = this.last.filter((x) => x.mesh.visible);
    });
    this.at(flip + (both ? 5.3 : 3.8), () => {});
  }

  /** La carta in primo piano torna sul tavolo, e da lì in poi è di nuovo quella piccola. */
  private land(b: BigCard, card: number, to: Target) {
    const o = this.cards[card - 1];
    this.move(b.mesh, to, 0.7, { hide: true });
    this.at(0.7, () => {
      this.pin(o, to);
      o.visible = true;
    });
  }

  update(dt: number) {
    this.time += dt;
    const { camera } = this, near = NEAR + 0.25, half = near * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    dt *= this.speed;
    this.clock += dt;
    this.plan.sort((a, b) => a.at - b.at);
    while (this.plan.length && this.plan[0].at <= this.clock) {
      this.plan.shift()!.run();
      this.plan.sort((a, b) => a.at - b.at);
    }
    for (const [o, w] of this.tweens) {
      w.t = Math.min(1, w.t + dt / w.dur);
      const k = w.t < 0.5 ? 2 * w.t * w.t : 1 - (2 - 2 * w.t) ** 2 / 2, to = typeof w.to === "function" ? w.to() : w.to;
      o.position.lerpVectors(w.from.p, to.p, k);
      o.position.y += Math.sin(Math.PI * k) * w.arc;
      o.quaternion.slerpQuaternions(w.from.q, to.q, k);
      o.scale.setScalar(THREE.MathUtils.lerp(w.from.s, to.s, k));
      if (w.t < 1) continue;
      this.tweens.delete(o);
      if (w.hide) o.visible = false;
      if (typeof w.to === "function") this.pinned.set(o, w.to);
    }
    for (const [o, to] of this.pinned) this.put(o, to());
    if (this.after && !this.plan.length && !this.tweens.size) {
      if (this.now !== this.after) {
        // Finita la scena, quello che non è ancora al suo posto ci va.
        this.now = this.after;
        for (const c of this.cards) c.visible = true;
        this.layOut(this.now);
        this.show({ state: this.now, moment: null, open: false });
      } else this.after = null;
    }
    const { material } = this.veil;
    material.opacity = THREE.MathUtils.damp(material.opacity, this.dark, 6, dt);
    this.veil.visible = material.opacity > 0.01;
    camera.localToWorld(this.veil.position.set(0, 0, -near));
    this.veil.quaternion.copy(camera.quaternion);
    this.veil.scale.set(half * 2.1 * camera.aspect, half * 2.1, 1);
  }
}

/** Come la prende chi ha la carta di un premio. Chi ha tutte e due le ultime ha comunque vinto. */
const feelingOf = (prize: Prize, all: { prize: Prize; playerId: string }[]): Feeling =>
  prize === "primo" || all.filter((r) => r.playerId === all[0].playerId).length > 1 ? "vince_tutto" : prize === "tonto" ? "tonto" : "vince";
