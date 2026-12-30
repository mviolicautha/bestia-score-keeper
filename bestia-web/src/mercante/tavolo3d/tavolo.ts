/**
 * La fiera in scena: chi è seduto e come si muove, da dove si guarda, dove stanno i nomi. React gli passa la partita
 * (sync) e disegna le scritte; le carte e i soldi li muove scena.ts.
 */
import * as THREE from "three";
import { Character3D, TABLE_IDLES, type Assets, type Look } from "@/components/tavolo3d/characters3d";
import { placeLabels, type Box, type Head, type Offset, type Shot } from "@/components/tavolo3d/etichette";
import { plainLook } from "@/components/tavolo3d/look";
import { createPacer } from "@/components/tavolo3d/ritmo";
import { around } from "@/components/tavolo3d/scena";
import { brighten } from "@/components/tavolo3d/band";
import { seatView } from "@/components/tavolo3d/vista";
import { castShadows, createStools, createView } from "@/components/tavolo3d/stage";
import { prizesOf, type MercanteEvent, type MercanteState, type Player } from "../engine";
import { sound } from "../musica";
import { createBand, type Band } from "./banda";
import { createFeast } from "./festa";
import { createFair, MERCHANT } from "./fiera";
import { MY_ANGLE, sameThing, type Frame, type Thing } from "./mano";
import { Regia } from "./regia";
import { FairScene, type Feeling, type Shown } from "./scena";
import { createBoards } from "./tabellone";
import type { Owned } from "./tele";

export interface FairInput {
  state: MercanteState;
  events: MercanteEvent[];
  lookOf: (p: Player, seat: number) => Look;
  /** Chi guarda dal suo posto, dal telefono; null = da davanti, sulla TV. Non cambia finché la scena è aperta. */
  me: string | null;
  /** Solo con `me`: da ZOOM.min a ZOOM.max, di partenza 0. */
  zoom: number;
}
/** Cosa indica il dito, e dove sullo schermo. `held`: il dito è ancora giù. */
export interface Pointing { thing: Thing; x: number; y: number; /** Misure dello schermo. */ w: number; h: number; held: boolean }
export type FairStage = ReturnType<typeof createStage>;

interface Seat {
  id: string;
  angle: number;
  group: THREE.Group;
  char: Character3D | null;
  /** Aspetto chiesto (quello in scena può essere ancora il precedente, finché si scarica). */
  look: string;
  /** Altezza della testa da fermo: se si alza, il nome sale con lui. */
  restY: number;
  offset?: Offset;
  target?: Offset;
  /** Gesti ancora da calcolare. */
  todo: string[];
}

/** Cosa fa l'omino quando gli succede qualcosa. */
const GESTURES: Record<Feeling, readonly string[]> = {
  offre: ["Stand_Wave_and_Sit_Down"],
  compra: ["Seated_Fist_Pump", "Sit_Cheer_with_Left_Hand"],
  accordo: ["Sit_Thumbs_Up_Right"],
  eliminato: ["Sit_Finger_Wag_No", "Sit_Shout_Hands_on_Mouth", "Sit_on_Chair_Arms_Crossed"],
  vince: ["Sit_Cheer_with_Left_Hand"],
  vince_tutto: ["Stand_Cheer_and_Sit_Down"],
  tonto: ["Sit_Hands_on_Head_Lean_Back"],
  applaude: ["Sitting_Clap"],
  banditore: ["Sit_Shout_Hands_on_Mouth"],
};
const MERCHANT_LOOK: Look = { body: "body_outfit_vest", hair: "hair_short", hairHex: "#3a2a20", hat: "hat_straw_hat", glasses: null, face: ["facial_mustache_big"] };

/** Centro del viso di chi è seduto: altezza, quanto sta più avanti dello sgabello, raggio (metri). */
const FACE = { y: 1.17, forward: 0.07, r: 0.165 };
/** Da dove si guarda: altezza, distanza, punto guardato, e quanto è largo lo sguardo (gradi). */
const VIEW = { y: 3.15, z: 4.75, at: new THREE.Vector3(0, 1.4, -0.9), fov: 37.5 };
/** Giro lento della camera (radianti). */
const SWAY = 0.06;
/** Quanto durano i fuochi del primo premio (secondi). */
const FIREWORKS = 30;
/** Dal proprio posto: quanto ci si può girare trascinando (radianti), e dopo quanti secondi si torna a guardare avanti. */
const LOOK_AROUND = 1.25, LOOK_BACK = 3;
/** Il dito è largo: se sotto non c'è niente si guarda poco più in là (pixel). */
const NEARBY = [[0, 0], [0, -12], [-12, 0], [12, 0], [0, 12], [-16, -16], [16, -16]] as const;
const { clamp, damp, degToRad } = THREE.MathUtils;
const glide = (x: number, to: number, speed: number, dt: number) => (Math.abs(x - to) < 0.004 ? to : damp(x, to, speed, dt));

export function createStage(
  el: HTMLElement, overlay: HTMLElement, assets: Assets, first: FairInput,
  on: { show: (s: Shown) => void; slow: () => void; fail: () => void; /** La scheda grafica ha buttato via tutto: si può rifare da capo. */ lost: () => void; point: (p: Pointing | null) => void },
) {
  const { me } = first;
  let input = first, closed = false, running = false, last = 0, elapsed = 0, lost = false;
  const own: Owned = [];
  const view = createView(el, () => { newView(); if (running) render(); });
  const { renderer, scene, camera } = view, canvas = renderer.domElement;
  view.light("bassa");
  const fair = createFair(scene, own, prizesOf(input.state).length), boards = createBoards(own), stools = createStools(), seats = new Map<string, Seat>();
  const regia = new Regia(input.events), calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pick = (f: Feeling) => GESTURES[f][Math.floor(Math.random() * GESTURES[f].length)];

  let lastBang = 0;
  const feast = createFeast(own, camera, me === null ? { heights: [1.3, 2.8], power: 1.3, near: true } : { heights: [1.8, 4.2], power: 1, near: false }, (color) => {
    fair.flash(color);
    if (elapsed - lastBang < 0.6) return;
    lastBang = elapsed;
    sound("botto");
  });
  /** Luci, coriandoli e fuochi seguono quello che si vede. */
  const liven = (before: Shown) => {
    const { moment: m, open, state } = shown, opened = open && (!before.open || before.beat !== shown.beat);
    fair.mood = m?.kind === "premio" && !open ? "attesa" : state.prizes.some((p) => p.prize === "primo") ? "festa" : "sera";
    if (fair.mood !== "festa") feast.stop();
    if (calm.matches) return;
    if (m?.kind === "offerta" ? before.beat !== shown.beat : m?.kind === "vendita" && opened) fair.wave();
    if (m?.kind !== "premio" || !opened) return;
    if (m.results.some((r) => r.prize === "primo")) feast.start(FIREWORKS);
    else feast.toss(45);
  };

  /** Chi si inquadra più da vicino, e quanto ci si è già avvicinati. */
  const close = { id: null as string | null, k: 0, at: new THREE.Vector3() };
  let shown: Shown = { state: input.state, moment: null, open: false, beat: 0 };
  camera.fov = VIEW.fov;
  const table = new FairScene(own, input.state, camera, {
    act: (id, feeling) => (feeling === "banditore" ? merchant.char : seats.get(id)?.char)?.play(pick(feeling)),
    focus: (id) => {
      close.id = id;
      const seat = id && seats.get(id);
      if (seat) close.at.copy(seat.group.position).setY(VIEW.at.y);
    },
    show: (s) => {
      if (me === null) boards.show(s.state);
      const before = shown;
      on.show((shown = s));
      liven(before);
    },
  }, me);
  scene.add(table.group, feast.group);
  if (me === null) scene.add(boards.group);
  fair.widen(table.seating.extra);

  // ---- Giocatori e mercante

  const dress = async (seat: Seat, want: Look, n: number) => {
    const key = JSON.stringify(want);
    if (seat.look === key) return;
    seat.look = key;
    let ready = await assets.fit(want);
    if (ready.body === "body_base") ready = { ...ready, body: (await assets.fit(plainLook(n))).body };
    if (closed || seat.look !== key) return;
    const char = new Character3D(assets, ready, TABLE_IDLES[n % TABLE_IDLES.length]);
    seat.char?.dispose();
    seat.char = char;
    seat.todo = seat === merchant ? [...GESTURES.banditore] : Object.values(GESTURES).flat();
    char.seek(n * 1.3);
    seat.group.add(castShadows(char.root));
    char.update(0);
    char.root.updateWorldMatrix(true, true);
    seat.restY = char.headY;
    relabel = true;
    pacer.ignore(performance.now(), 1500);
  };
  const newSeat = (id: string, angle: number): Seat => {
    const seat: Seat = { id, angle, group: new THREE.Group(), char: null, look: "", restY: 0, todo: [] };
    seat.group.rotation.y = -angle;
    scene.add(seat.group);
    return seat;
  };
  const merchant = newSeat("mercante", 0);
  merchant.group.position.set(0, MERCHANT.y, MERCHANT.z);
  const sitDown = () => {
    const { angles, radius } = table.seating;
    return Promise.all(input.state.players.map((p, i) => {
      let seat = seats.get(p.id);
      if (!seat) {
        seat = newSeat(p.id, angles[i]);
        seat.group.add(stools.make());
        seat.group.position.copy(around(angles[i], radius, 0));
        seats.set(p.id, seat);
      }
      return dress(seat, input.lookOf(p, i), i);
    }));
  };

  // ---- La banda, che arriva quando è pronta: la partita non l'aspetta

  let band: Band | null = null;
  const strikeUp = async () => {
    const made = await createBand(assets, scene.environment, () => stools.make(), me !== null);
    if (closed) return made.dispose();
    band = made;
    scene.add(band.group);
    pacer.ignore(performance.now(), 1500);
  };

  // ---- Quello che succede

  /** La partita già confrontata con quella che si vede. */
  let agreed: MercanteState | null = null;
  const advance = () => {
    table.speed = 1 + 0.6 * regia.length;
    if (table.busy) return;
    const step = regia.next();
    if (step) {
      agreed = null;
      release();
    }
    if (step === "salta") table.set(input.state);
    else if (step) table.play(step);
    // Niente più in attesa: quello che si vede è la partita com'è adesso.
    else if (agreed !== input.state) {
      agreed = input.state;
      if (JSON.stringify(shown.state) !== JSON.stringify(input.state)) table.set(input.state);
    }
  };

  let nextGesture = 2;
  /** A tavolo fermo si preparano i gesti, uno ogni tanto: calcolati tutti insieme, la prima scena andrebbe a scatti. */
  const prepare = (dt: number) => {
    if (table.busy || (nextGesture -= dt) > 0) return;
    nextGesture = 0.4;
    const seat = [merchant, ...seats.values()].find((s) => s.todo.length);
    seat?.char?.prepare(seat.todo.pop()!);
  };
  let nextGaze = 1;
  /** Ogni tanto qualcuno guarda un altro, o torna al tavolo; se si parla di qualcuno, è lui che si guarda. */
  const glance = (dt: number) => {
    if ((nextGaze -= dt) > 0) return;
    nextGaze = 0.6 + Math.random() * 1.2;
    const all = [...seats.values()], one = all[Math.floor(Math.random() * all.length)];
    if (!one?.char) return;
    const star = seats.get(close.id ?? shown.state.bids[0]?.playerId ?? ""), others = all.filter((s) => s !== one);
    const at = star && star !== one && Math.random() < 0.75 ? star : others[Math.floor(Math.random() * others.length)];
    if (!at || (at !== star && Math.random() < 0.4)) return void (one.char.gaze = null);
    const p = one.group.worldToLocal(at.group.position.clone());
    one.char.gaze = clamp(Math.atan2(p.x, p.z), -0.9, 0.9);
  };
  /** A partita finita chi ha vinto festeggia, e gli altri con lui. */
  let nextParty = 5;
  const party = (dt: number) => {
    if (shown.state.phase !== "fine" || table.busy || (nextParty -= dt) > 0) return;
    nextParty = 3.5 + Math.random() * 3;
    const first = shown.state.prizes.find((p) => p.prize === "primo")?.playerId, all = [...seats.values()], one = all[Math.floor(Math.random() * all.length)];
    if (first && Math.random() < 0.6) seats.get(first)?.char?.play(pick(Math.random() < 0.5 ? "vince" : "vince_tutto"));
    else if (one && one.id !== first) one.char?.play(pick("applaude"));
  };

  // ---- Camera

  const target = new THREE.Vector3();
  /** In un riquadro stretto ci si allontana per tenere dentro tutti; in pochi ci si avvicina. */
  const farOf = () => Math.max(1, 1.5 / camera.aspect) * (seats.size > 7 ? 1 + table.seating.extra / 3 : 0.97);
  /** Dal proprio posto: dove si guarda trascinando (`at` è dove si è, `to` dove si va) e lo zoom di adesso. */
  const look = { at: 0, to: 0, idle: 0 };
  let zoom = input.zoom;
  const riseOf = (s: Seat) => Math.max(0, (s.char?.headY ?? 0) - s.restY - 0.04);
  const fromSeat = () => {
    const seat = seats.get(me!);
    const { position, pitch, yaw, fov } = seatView({ angle: MY_ANGLE, radius: table.seating.radius, rise: seat ? riseOf(seat) : 0, look: look.at, zoom, aspect: camera.aspect });
    camera.fov = fov;
    camera.position.copy(position);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  const aim = (sway: number) => {
    if (me !== null) return fromSeat();
    const far = farOf(), k = THREE.MathUtils.smoothstep(close.k, 0, 1);
    camera.fov = VIEW.fov - 1.5 * k;
    camera.position.set(Math.sin(sway) * VIEW.z * far, VIEW.y * far, Math.cos(sway) * VIEW.z * far);
    camera.lookAt(target.copy(VIEW.at).lerp(close.at, 0.28 * k));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  // ---- Il dito: su una carta la indica, altrove gira la vista

  const finger = { id: null as number | null, x: 0, turning: false, thing: null as Thing | null };
  const caster = new THREE.Raycaster(), spot = new THREE.Vector2();
  const under = (e: { clientX: number; clientY: number }) => {
    const b = canvas.getBoundingClientRect();
    for (const [dx, dy] of NEARBY) {
      caster.setFromCamera(spot.set(((e.clientX + dx - b.left) / b.width) * 2 - 1, 1 - ((e.clientY + dy - b.top) / b.height) * 2), camera);
      const hit = table.pick(caster);
      if (hit) return hit;
    }
    return null;
  };
  const tell = (e: PointerEvent, held: boolean) => {
    const b = canvas.getBoundingClientRect();
    on.point(finger.thing && { thing: finger.thing, x: e.clientX - b.left, y: e.clientY - b.top, w: b.width, h: b.height, held });
  };
  /** Non si indica più niente. */
  const release = () => {
    table.point(null);
    if (finger.thing) on.point(null);
    finger.thing = null;
  };
  const down = (e: PointerEvent) => {
    if (finger.id !== null) return; // il secondo dito non conta
    const hit = under(e);
    release();
    Object.assign(finger, { id: e.pointerId, x: e.clientX, turning: !hit, thing: hit?.thing ?? null });
    canvas.setPointerCapture(e.pointerId);
    table.point(hit?.at ?? null);
    if (hit) tell(e, true);
  };
  const move = (e: PointerEvent) => {
    if (finger.id !== e.pointerId) return;
    if (finger.turning) {
      // La scena segue il dito.
      const wide = 2 * Math.atan(Math.tan(degToRad(camera.fov / 2)) * camera.aspect);
      look.to = clamp(look.to + ((e.clientX - finger.x) / canvas.clientWidth) * wide, -LOOK_AROUND, LOOK_AROUND);
      finger.x = e.clientX;
      return;
    }
    const hit = under(e);
    // Nel vuoto tra due carte resta accesa l'ultima, che se no lampeggia.
    if (!hit && finger.thing) return;
    if (hit) {
      table.point(hit.at);
      if (!sameThing(finger.thing, hit.thing)) navigator.vibrate?.(5);
      finger.thing = hit.thing;
    }
    tell(e, true);
  };
  const up = (e: PointerEvent) => {
    if (finger.id !== e.pointerId) return;
    finger.id = null;
    look.idle = 0;
    if (finger.thing) tell(e, false);
  };
  if (me !== null) {
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }

  // ---- Nomi

  let relabel = true;
  /** Con che visuale sono stati messi l'ultima volta, e quanti secondi fa. */
  const laid = { look: 0, zoom: 0, ago: 0 };
  /** Inquadratura cambiata di colpo: i nomi vanno subito al posto nuovo, senza passare davanti ai volti. */
  const newView = () => {
    relabel = true;
    for (const s of seats?.values() ?? []) s.offset = undefined;
  };
  const v = new THREE.Vector3();
  const project = (p: THREE.Vector3) => {
    v.copy(p).project(camera);
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  };
  /** null se è dietro a chi guarda. */
  const headOf = (s: Seat): Head | null => {
    const p = around(s.angle, table.seating.radius - FACE.forward, FACE.y);
    if (v.copy(p).applyMatrix4(camera.matrixWorldInverse).z > -0.2) return null;
    const scale = el.clientHeight / 2 / Math.tan(degToRad(camera.fov / 2)) / p.distanceTo(camera.position);
    return { ...project(p), r: FACE.r * scale, tall: (s.char?.tall ?? 0.2) * scale };
  };
  const labels = () => [...(overlay.children as HTMLCollectionOf<HTMLElement>)].flatMap((node) => {
    const seat = seats.get(node.dataset.player ?? "");
    return seat ? [{ node, seat }] : [];
  });
  /** Le zone dello schermo già occupate dalle scritte. */
  const taken = (): Box[] => {
    const o = el.getBoundingClientRect();
    return [...(overlay.parentElement?.querySelectorAll("[data-taken]") ?? [])].map((n) => {
      const b = n.getBoundingClientRect();
      return { x0: b.left - o.left, y0: b.top - o.top, x1: b.right - o.left, y1: b.bottom - o.top };
    });
  };
  /** Le zone segnate `data-frame` nella pagina, dal centro dello schermo in mezze altezze: lì vanno primi piani e carte in mano. */
  const measure = () => {
    const o = el.getBoundingClientRect(), half = o.height / 2;
    const frame = (name: string): Frame | null => {
      const b = overlay.parentElement?.querySelector(`[data-frame="${name}"]`)?.getBoundingClientRect();
      return b && b.height > 0 && half > 0 ? { x: ((b.left + b.right) / 2 - (o.left + o.right) / 2) / half, y: ((o.top + o.bottom) / 2 - (b.top + b.bottom) / 2) / half, w: b.width / half, h: b.height / half } : null;
    };
    table.frames = { close: frame("primo piano") ?? table.frames.close, hand: frame("mano") ?? table.frames.hand };
  };
  const layout = () => {
    relabel = false;
    Object.assign(laid, { look: look.at, zoom, ago: 0 });
    if (me !== null) {
      measure();
      aim(0);
      const all = labels(), sizes = all.map(({ node }) => ({ w: node.offsetWidth, h: node.offsetHeight })), nowhere = { x0: -9, y0: -9, x1: -8, y1: -8 };
      placeLabels([{ heads: all.map(({ seat }) => headOf(seat)), sign: nowhere }], sizes, { w: el.clientWidth, h: el.clientHeight }, all.map(({ seat }) => seat.target), taken())
        .forEach((o, i) => { all[i].seat.target = o ?? undefined; });
      return;
    }
    const all = labels(), { k } = close;
    close.k = 0;
    aim(0);
    boards.place(camera, farOf());
    const busy = [...taken(), ...boards.boxes(project)];
    // Il lotto in mezzo non va coperto.
    const shots = (calm.matches ? [0] : [0, -SWAY, SWAY]).map((sway): Shot => {
      aim(sway);
      const { x, y } = project(new THREE.Vector3(0, 1.05, 0.1)), h = el.clientHeight;
      return { heads: all.map(({ seat }) => headOf(seat)), sign: { x0: x - h * 0.11, x1: x + h * 0.11, y0: y - h * 0.12, y1: y + h * 0.1 } };
    });
    close.k = k;
    const sizes = all.map(({ node }) => ({ w: node.offsetWidth, h: node.offsetHeight }));
    placeLabels(shots, sizes, { w: el.clientWidth, h: el.clientHeight }, all.map(({ seat }) => seat.target), busy).forEach((o, i) => { all[i].seat.target = o ?? undefined; });
  };
  const follow = (dt: number) => {
    for (const { node, seat } of labels()) {
      const head = headOf(seat), seen = head && seat.target && head.x > -head.r && head.x < el.clientWidth + head.r;
      node.style.visibility = seen ? "visible" : "hidden";
      if (!seen || !seat.target) continue;
      const o = (seat.offset ??= { ...seat.target }), { dx, dy } = seat.target;
      o.dx = damp(o.dx, dx, 6, dt);
      o.dy = damp(o.dy, dy, 6, dt);
      const rise = Math.max(0, (seat.char?.headY ?? 0) - seat.restY - 0.04) * (head.r / FACE.r);
      // Con le ultime carte in fila in basso, chi siede davanti non ci deve finire sopra con il nome.
      const lowest = me === null && shown.state.phase === "premi" ? el.clientHeight * 0.665 - node.offsetHeight / 2 : Infinity, y = Math.min(head.y + o.dy - rise, lowest);
      node.style.transform = `translate(${(head.x + o.dx).toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  };

  // ---- Fluidità e ciclo

  const pacer = createPacer(() => {
    if (view.sharpness > 0.75) {
      view.sharpness = Math.max(0.75, renderer.getPixelRatio() * 0.7);
      view.resize();
    } else if (fair.shadows) fair.shadows = false;
    else if (band) {
      band.dispose();
      band = null;
    }
    else return false;
    return true;
  }, on.slow);
  const render = () => renderer.render(scene, camera);
  const step = (dt: number) => {
    elapsed += dt;
    advance();
    glance(dt);
    prepare(dt);
    party(dt);
    fair.still = calm.matches;
    fair.update(dt);
    band?.update(dt);
    for (const s of [merchant, ...seats.values()]) s.char?.update(dt);
    if (me !== null) {
      if (finger.id === null && (look.idle += dt) > LOOK_BACK) look.to = glide(look.to, 0, 2, dt);
      look.at = glide(look.at, look.to, 14, dt);
      zoom = calm.matches ? input.zoom : glide(zoom, input.zoom, 5, dt);
      // Ci si vede solo da ben dietro: da vicino la propria testa coprirebbe il tavolo, e le mani le carte.
      const self = seats.get(me);
      if (self) self.group.visible = zoom < -1.5;
      // Mentre la vista si muove i nomi si rimettono a posto ogni tanto, e un'ultima volta quando si ferma.
      laid.ago += dt;
      const still = zoom === input.zoom && look.at === look.to && (look.to === 0 || look.idle <= LOOK_BACK);
      if ((laid.look !== look.at || laid.zoom !== zoom) && (still || laid.ago > 0.12)) relabel = true;
    }
    if (relabel) layout();
    close.k = calm.matches ? 0 : clamp(close.k + (close.id ? dt : -dt) / 1.1, 0, 1);
    // I tabelloni restano ai bordi anche quando ci si avvicina a qualcuno.
    if (me === null) {
      aim(0);
      boards.place(camera, farOf());
    }
    aim(calm.matches ? 0 : Math.sin(elapsed * 0.13) * SWAY);
    table.update(dt);
    feast.update(dt);
    follow(dt);
  };
  const tick = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    try {
      step(dt);
      render();
    } catch (e) {
      // Meglio tornare alla vista normale che restare con un'immagine ferma.
      console.error(e);
      stop();
      on.fail();
      return;
    }
    pacer.frame(now);
  };
  const stop = () => {
    running = false;
    renderer.setAnimationLoop(null);
  };
  /** Con la scheda nascosta non si disegna niente. */
  const wake = () => {
    if (closed || lost || document.hidden) return stop();
    if (running) return;
    running = true;
    last = performance.now();
    pacer.ignore(last, 2500);
    renderer.setAnimationLoop(tick);
  };
  const contextLost = () => {
    lost = true;
    stop();
    on.lost();
  };
  canvas.addEventListener("webglcontextlost", contextLost);

  view.resize();
  if (me === null) boards.show(input.state);
  const dressed = Promise.all([sitDown(), table.ready, dress(merchant, MERCHANT_LOOK, 1).then(() => merchant.char && brighten(merchant.char.root, scene.environment, own))]);
  void dressed.then(() => (closed ? undefined : strikeUp())).catch((e) => console.error("La banda non arriva", e));
  const stage = {
    /** Tutti vestiti e carte disegnate (o quasi: quello che è lento da scaricare arriva dopo). */
    ready: Promise.race([dressed, new Promise((r) => setTimeout(r, 12000))]),
    start() {
      document.addEventListener("visibilitychange", wake);
      wake();
    },
    sync(next: FairInput) {
      input = next;
      if (!regia.sync(next.events)) {
        release();
        table.set(next.state);
      }
      // Personaggio cambiato durante la serata: si riveste solo lui.
      void sitDown();
    },
    /** Chiuso il riquadro della carta indicata. */
    release,
    /** I nomi o le scritte attorno hanno cambiato misura. */
    measure() { relabel = true; },
    dispose() {
      closed = true;
      stop();
      document.removeEventListener("visibilitychange", wake);
      canvas.removeEventListener("webglcontextlost", contextLost);
      for (const s of [merchant, ...seats.values()]) s.char?.dispose();
      band?.dispose();
      for (const x of own) x.dispose();
      stools.dispose();
      assets.release();
      view.dispose();
    },
  };
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __fiera: { stage, view, table, seats, regia, feast, band: () => band, VIEW, look, camera, project, stop, step(dt: number, draw = true) { step(dt); if (draw) render(); } } });
  return stage;
}
