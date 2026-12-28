/**
 * Il tavolo vero: chi è seduto, cosa succede mano per mano, da dove si guarda. React gli passa i dati (sync) e disegna le
 * etichette; qui si muove tutto il resto.
 */
import * as THREE from "three";
import { activePlayers, type GameState, type HistoryEntry, type PlayerId, type PlayerState } from "@/engine";
import { isFanId, type Fan } from "@/lib/fans";
import { musicBars } from "@/lib/music";
import { createDancer, type Dancer } from "./ballerina";
import { createBand, type Band } from "./band";
import { Character3D, TABLE_IDLES, type Assets, type Look } from "./characters3d";
import { Queue } from "./coda";
import { placeLabels, type Box, type Head, type Offset, type Shot } from "./etichette";
import { plainLook } from "./look";
import { createPlatea, type Platea } from "./platea";
import { createPrize, type Prize } from "./premio";
import { createPacer } from "./ritmo";
import { around, isHand, tableNow, TableScene, type TableAction } from "./scena";
import { castShadows, createStools, createView } from "./stage";
import { isOutside, seatView } from "./vista";

export interface TableInput {
  state: GameState;
  history: HistoryEntry[];
  lookOf: (p: PlayerState) => Look;
  seatOf: PlayerId | null;
  zoom: number;
  paused: boolean;
  band: boolean;
  dancer: boolean;
  prize: boolean;
  /** Chi guarda da fuori, seduto in platea. */
  fans: readonly Fan[];
  lookOfFan: (f: Fan) => Look;
}
/** Quello che le etichette dicono adesso: va di pari passo con la mano che si vede, non con l'ultima arrivata. */
export interface Shown {
  state: GameState;
  dealerId: PlayerId | null;
  /** Netto della mano che si sta vedendo, e il suo numero. */
  net: Record<PlayerId, number>;
  hand: number;
}
export type TableStage = ReturnType<typeof createTable>;

interface Seat {
  id: PlayerId;
  angle: number;
  group: THREE.Group;
  char: Character3D | null;
  /** Aspetto chiesto (quello in scena può essere ancora il precedente, finché si scarica). */
  look: string;
  /** Altezza della testa da fermo: se si alza, l'etichetta sale con lui. */
  restY: number;
  offset?: Offset;
  target?: Offset;
  /** Gesti delle mani ancora da calcolare. */
  todo: string[];
  /** L'ultima reazione mandata dal telefono. */
  reaction?: string;
}

/** Cosa fa l'omino quando al tavolo gli succede qualcosa. */
const ACTIONS: Record<TableAction, readonly string[]> = {
  da_carte: ["gioca_carta"],
  passa: ["Sit_Finger_Wag_No"],
  vince: ["Sit_Cheer_with_Left_Hand", "Seated_Fist_Pump", "Stand_Cheer_and_Sit_Down"],
  bestia: ["Sit_Hands_on_Head_Lean_Back", "Sit_Shout_Hands_on_Mouth"],
};
/** Centro del viso di chi è seduto: altezza, quanto sta più avanti dello sgabello, raggio (metri). */
const FACE = { y: 1.17, forward: 0.07, r: 0.165 };
/** Con la band o la ballerina in scena la camera si allontana appena e guarda un po' più in alto (metri, sul centro del tavolo): il palco sta in fondo. */
const BAND_VIEW = 0.45;
/** Con la moto in esposizione la lampada sale (metri): starebbe proprio davanti. */
const LAMP_UP = 0.95;
/** Le lucine le passano sopra, e si guarda ancora un po' più in alto (metri). */
const LIGHTS_UP = 0.5, PRIZE_VIEW = 0.12;
/** Con la platea le lucine vanno dietro le poltrone (metri): se no passano davanti ai nomi. */
const LIGHTS_BACK = { y: 0.75, z: -3.2 };
/** Giro lento della camera davanti al tavolo (radianti). */
const SWAY = 0.09;
/** Quanto ci si può guardare attorno trascinando (radianti), e dopo quanto si torna al centro (secondi). */
const LOOK_AROUND = 1.25, LOOK_BACK = 3;
const { clamp, damp, degToRad, smoothstep } = THREE.MathUtils;
/** Come damp, ma alla fine arriva. */
const glide = (x: number, to: number, speed: number, dt: number) => (Math.abs(x - to) < 0.004 ? to : damp(x, to, speed, dt));

export function createTable(
  el: HTMLElement, overlay: HTMLElement, assets: Assets, first: TableInput,
  on: { show: (s: Shown) => void; slow: () => void; fail: () => void; /** La scheda grafica ha buttato via tutto: si può rifare da capo. */ lost: () => void },
) {
  let input = first, closed = false, running = false, last = 0, elapsed = 0, lost = false;
  const view = createView(el, () => { newView(); if (running) render(); });
  const { renderer, scene, camera } = view, canvas = renderer.domElement;
  view.light("bassa");
  const stools = createStools();
  const seats = new Map<PlayerId, Seat>();
  const queue = new Queue(input.history);
  let shown: Shown = { state: input.state, dealerId: null, net: {}, hand: 0 };
  const show = (s: Partial<Shown>) => on.show((shown = { ...shown, ...s }));
  const table = new TableScene(
    tableNow(input.state, input.seatOf),
    (id, action) => {
      const seat = seats.get(id);
      // Quello che uno ha scelto dal telefono vince sul gesto della mano.
      if (seat?.reaction && seat.reaction === seat.char?.playing) return;
      seat?.char?.play(ACTIONS[action][Math.floor(Math.random() * ACTIONS[action].length)]);
    },
    (dealerId) => show({ dealerId }),
  );
  scene.add(table.group);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---- Giocatori

  /** Veste (o riveste) un giocatore: finché i pezzi si scaricano resta com'era. */
  const dress = async (seat: Seat, p: PlayerState) => {
    const look = input.lookOf(p), key = JSON.stringify(look);
    if (seat.look === key) return;
    seat.look = key;
    let ready = await assets.fit(look);
    if (ready.body === "body_base") ready = { ...ready, body: (await assets.fit(plainLook(p.joinOrder))).body };
    if (closed || seat.look !== key || seats.get(p.id) !== seat) return;
    const char = new Character3D(assets, ready, TABLE_IDLES[p.joinOrder % TABLE_IDLES.length]);
    seat.char?.dispose();
    seat.char = char;
    seat.todo = Object.values(ACTIONS).flat();
    char.seek(p.joinOrder * 1.3);
    seat.group.add(castShadows(char.root));
    char.update(0);
    char.root.updateWorldMatrix(true, true);
    seat.restY = char.headY;
    relabel = true;
    pacer.ignore(performance.now(), 1500);
  };

  /** Mette a sedere chi c'è in `state`, ognuno al suo posto. */
  const arrange = (state: GameState) => {
    const players = activePlayers(state), { angles, radius } = table.seating;
    for (const seat of seats.values())
      if (!players.some((p) => p.id === seat.id)) {
        seat.char?.dispose();
        seat.group.removeFromParent();
        seats.delete(seat.id);
      }
    relabel = true;
    return Promise.all(players.map((p, i) => {
      let seat = seats.get(p.id);
      if (!seat) {
        seat = { id: p.id, angle: 0, group: new THREE.Group(), char: null, look: "", restY: 0, todo: [] };
        seat.group.add(stools.make());
        scene.add(seat.group);
        seats.set(p.id, seat);
      }
      seat.angle = angles[i];
      seat.group.position.copy(around(angles[i], radius, 0));
      seat.group.rotation.y = -angles[i];
      return dress(seat, p);
    }));
  };

  // ---- Platea o band, ballerina e moto in palio

  /** Uno spettacolo sul fondo: arriva quando lo si vuole e se ne va quando non serve; se non si scarica si gioca senza. */
  const act = <T extends Band | Dancer | Prize | Platea>(wanted: () => boolean, make: () => Promise<T>) => {
    let calling = false;
    const it = {
      on: null as T | null,
      async call() {
        if (!wanted()) {
          it.on?.dispose();
          it.on = null;
          return;
        }
        if (it.on || calling) return;
        calling = true;
        try {
          const ready = await make();
          if (closed || !wanted()) return ready.dispose();
          it.on = ready;
          ready.update(0);
          scene.add(ready.group);
          pacer.ignore(performance.now(), 2500);
        } catch (e) {
          console.error(e);
        } finally {
          calling = false;
        }
      },
    };
    return it;
  };
  const band = act(() => input.band && !input.seatOf && !input.fans.length, () => createBand(assets, scene.environment, { bars: musicBars }));
  const dancer = act(() => input.dancer && !input.seatOf, () => createDancer(assets, scene.environment, { bars: musicBars }));
  const prize = act(() => input.prize && !input.seatOf, async () => createPrize(scene.environment));
  /** La platea c'è anche per chi gioca dal telefono: la vede dall'altra parte del tavolo. */
  const platea = act(() => input.fans.length > 0, async () => {
    const it = createPlatea(assets, scene.environment);
    seatFans(it);
    return it;
  });
  /** Dal proprio posto se ne vedono meno: un telefono ha già tutto il tavolo da muovere. */
  const seatFans = (it: Platea) => it.sit(input.fans.slice(0, input.seatOf ? 4 : undefined), input.lookOfFan);
  const acts = [platea, band, dancer, prize];
  const callActs = () => {
    for (const a of acts) void a.call();
    if (platea.on) seatFans(platea.on);
  };
  /** Quanto la camera si è già alzata verso il palco, da 0 a 1. */
  let bandIn = 0;
  /** Quanto la lampada si è già alzata per lasciar vedere la moto, da 0 a 1. */
  let prizeIn = 0;
  /** Quanto le lucine si sono già spostate dietro la platea, da 0 a 1. */
  let plateaIn = 0;


  // ---- Quello che succede

  /** Il tavolo com'è in `state`, senza animare mani. */
  const apply = (state: GameState, count = false) => {
    const now = tableNow(state, input.seatOf);
    table.set(now, count);
    show({ state, dealerId: now.dealerId, net: {} });
    return arrange(state);
  };

  const advance = (now: number) => {
    table.speed = 1 + 1.5 * queue.length;
    if (table.busy) return;
    const step = queue.next(now, input.paused);
    if (step === "salta") void apply(input.state);
    else if (step && !isHand(step.entry)) void apply(step.state, true);
    else if (step) {
      table.play(step.entry, tableNow(step.state, input.seatOf));
      show({ state: step.state, net: step.entry.outcome.net, hand: shown.hand + 1 });
    } else if (!queue.length && shown.state !== input.state) {
      // Niente più in attesa: quello che si vede deve essere la partita com'è adesso.
      if (table.is(tableNow(input.state, input.seatOf))) show({ state: input.state });
      else void apply(input.state);
    }
  };

  /** Reazioni arrivate mentre sopra c'era una scenetta: si vedono appena finisce (l'ultima di ognuno). */
  const held = new Map<string, { clip: string; emoji: string }>();
  const react = (id: string, clip: string, emoji: string) => {
    if (isFanId(id)) return platea.on?.gesture(id, clip, emoji);
    const seat = seats.get(id);
    if (!seat?.char) return;
    seat.reaction = clip;
    seat.char.play(clip);
  };

  let nextGesture = 2;
  /** A tavolo fermo si preparano i gesti, uno ogni tanto: calcolati tutti insieme, la prima mano andrebbe a scatti. */
  const prepare = (dt: number) => {
    if (table.busy || (nextGesture -= dt) > 0) return;
    nextGesture = 0.4;
    const seat = [...seats.values()].find((s) => s.todo.length);
    seat?.char?.prepare(seat.todo.pop()!);
  };

  // ---- Sguardi

  let nextGaze = 1;
  /** Ogni tanto qualcuno si volta verso un altro giocatore (più spesso verso chi guarda dal telefono), o torna al tavolo. */
  const glance = (dt: number) => {
    if ((nextGaze -= dt) > 0) return;
    nextGaze = 0.8 + Math.random() * 1.5;
    const all = [...seats.values()], one = all[Math.floor(Math.random() * all.length)];
    if (!one?.char) return;
    const others = all.filter((s) => s !== one), me = others.find((s) => s.id === input.seatOf);
    const at = me && Math.random() < 0.45 ? me : others[Math.floor(Math.random() * others.length)];
    if (!at || Math.random() < 0.35) one.char.gaze = null;
    else {
      const p = one.group.worldToLocal(at.group.position.clone());
      one.char.gaze = clamp(Math.atan2(p.x, p.z), -0.9, 0.9);
    }
  };

  // ---- Camera

  const me = () => (input.seatOf ? seats.get(input.seatOf) : undefined);
  /** Di quanto si è alzata la testa rispetto a quando sta seduto (metri); il respiro non conta. */
  const riseOf = (s: Seat) => Math.max(0, (s.char?.headY ?? 0) - s.restY - 0.04);
  /** Dove si guarda trascinando: `at` è dove si è, `to` dove si va. */
  const look = { at: 0, to: 0, drag: null as { finger: number; x: number } | null, idle: 0 };
  /** Zoom di adesso: segue `input.zoom` piano piano. */
  let zoom = input.zoom;
  /** Dove appendere la lampada per chi guarda da altezza `y` e distanza `z`: sopra la linea che va ai cappelli di chi siede in fondo. */
  const lampOver = (y: number, z: number) => 1.6 + ((y - 1.6) / (z + table.seating.radius)) * (table.seating.radius + 0.365);
  /**
   * Camera davanti al tavolo, spostata di lato di `sway`: abbastanza in alto da vedere i volti di chi sta dietro a un
   * altro. In un riquadro stretto si allontana per tenere dentro tutti.
   */
  const fromFront = (sway: number) => {
    const { extra } = table.seating, k = smoothstep(bandIn, 0, 1), up = smoothstep(prizeIn, 0, 1), far = Math.max(1, 1.45 / camera.aspect) * (1 + extra / 3) * (1 + 0.06 * k);
    camera.fov = 30;
    const y = (3.5 + 2 * extra) * far, z = 4.75 * far;
    camera.position.set(Math.sin(sway) * z, y, Math.cos(sway) * z);
    camera.lookAt(0, 0.75 + (BAND_VIEW * k + PRIZE_VIEW * up) * far, -0.2);
    for (const a of acts) a.on?.place(y, z, Math.tan(degToRad(camera.fov / 2)) * camera.aspect);
    table.hangLamp(lampOver(y, z) + LAMP_UP * up);
    table.signSize = Math.min(1.35, far);
    table.lights.rotation.y = 0;
    const behind = smoothstep(plateaIn, 0, 1);
    table.lights.position.set(0, Math.max(LIGHTS_UP * up, LIGHTS_BACK.y * behind), LIGHTS_BACK.z * behind);
  };
  const fromSeat = (seat: Seat) => {
    const { position, pitch, yaw, fov, signSize, room, back, r, y } = seatView({
      angle: seat.angle, radius: table.seating.radius, rise: riseOf(seat), look: look.at, zoom, aspect: camera.aspect,
    });
    camera.fov = fov;
    camera.position.copy(position);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    table.hangLamp(back * lampOver(y, r));
    table.signSize = signSize;
    table.lights.rotation.y = room;
    platea.on?.face(room);
    // Qui girano con la stanza: "dietro" è dalla parte opposta a chi guarda.
    const behind = platea.on ? LIGHTS_BACK.z : 0;
    table.lights.position.set(Math.sin(room) * behind, platea.on ? LIGHTS_BACK.y : 0, Math.cos(room) * behind);
  };
  const aim = (sway: number) => {
    const seat = me();
    if (seat) fromSeat(seat);
    else fromFront(sway);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  const down = (e: PointerEvent) => {
    if (!me() || look.drag) return; // il secondo dito non conta
    look.drag = { finger: e.pointerId, x: e.clientX };
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (look.drag?.finger !== e.pointerId) return;
    // La scena segue il dito.
    const wide = 2 * Math.atan(Math.tan(degToRad(camera.fov / 2)) * camera.aspect);
    look.to = clamp(look.to + ((e.clientX - look.drag.x) / canvas.clientWidth) * wide, -LOOK_AROUND, LOOK_AROUND);
    look.drag.x = e.clientX;
  };
  const up = (e: PointerEvent) => {
    if (look.drag?.finger !== e.pointerId) return;
    look.drag = null;
    look.idle = 0;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  /** Passa alla visuale di `input.seatOf`, o a quella davanti. */
  const sit = () => {
    look.at = look.to = 0;
    look.drag = null;
    zoom = input.zoom;
    for (const s of seats.values()) if (s.char) s.char.headless = false;
    // Lo scorrimento della pagina resta al dito che va su e giù.
    canvas.style.touchAction = "pan-y";
    newView();
  };

  // ---- Etichette

  let relabel = true;
  /** Con che visuale sono state messe l'ultima volta, e quanti secondi fa. */
  const laid = { look: 0, zoom: 0, ago: 0 };
  /** Inquadratura cambiata di colpo: le etichette vanno subito al posto nuovo, senza passare davanti ai volti. */
  const newView = () => {
    relabel = true;
    for (const s of seats.values()) s.offset = undefined;
  };
  const v = new THREE.Vector3();
  const project = (p: THREE.Vector3) => {
    const deep = p.distanceTo(camera.position), behind = v.copy(p).applyMatrix4(camera.matrixWorldInverse).z > -0.2;
    v.copy(p).project(camera);
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight, scale: el.clientHeight / 2 / Math.tan(degToRad(camera.fov / 2)) / deep, behind };
  };
  const headOf = (s: Seat): Head | null => {
    if (s.id === input.seatOf && !isOutside(zoom)) return null;
    const { x, y, scale, behind } = project(around(s.angle, table.seating.radius - FACE.forward, FACE.y));
    const r = FACE.r * scale;
    return behind ? null : { x, y, r, tall: (s.char?.tall ?? 0.2) * scale };
  };
  const labels = () => [...(overlay.children as HTMLCollectionOf<HTMLElement>)].flatMap((node) => {
    const seat = seats.get(node.dataset.player ?? "");
    return seat ? [{ node, seat }] : [];
  });
  /** Dal proprio posto gli angoli sono occupati: in alto la propria etichetta e lo schermo intero, in basso lo zoom e le reazioni. */
  const taken = (all: ReturnType<typeof labels>): Box[] => {
    const w = el.clientWidth, h = el.clientHeight, mine = all.find(({ seat }) => seat.id === input.seatOf)?.node;
    if (!mine) return [];
    const corners = [{ x0: w - 60, y0: 0, x1: w, y1: 60 }, { x0: 0, y0: h - 64, x1: 112, y1: h }, { x0: w - 150, y0: h - 64, x1: w, y1: h }];
    return isOutside(zoom) ? corners : [{ x0: 0, y0: 0, x1: mine.offsetWidth + 12, y1: mine.offsetHeight + 12 }, ...corners];
  };
  /** Sceglie dove stanno le etichette, guardando il tavolo da tutto il giro che fa la camera. */
  const layout = () => {
    relabel = false;
    Object.assign(laid, { look: look.at, zoom, ago: 0 });
    const all = labels(), swing = me() || calm.matches ? [0] : [0, -SWAY, SWAY];
    const shots = swing.map((sway): Shot => {
      aim(sway);
      return { heads: all.map(({ seat }) => headOf(seat)), sign: signBox() };
    });
    const sizes = all.map(({ node }) => ({ w: node.offsetWidth, h: node.offsetHeight }));
    placeLabels(shots, sizes, { w: el.clientWidth, h: el.clientHeight }, all.map(({ seat }) => seat.target), taken(all)).forEach((o, i) => {
      all[i].seat.target = o ?? undefined;
    });
  };
  const signBox = () => {
    const { w, h, y: base } = table.signArea, { x, y, scale } = project(new THREE.Vector3(0, base, 0));
    return { x0: x - (w / 2) * scale, x1: x + (w / 2) * scale, y0: y - h * scale, y1: y };
  };
  const follow = (dt: number) => {
    for (const { node, seat } of labels()) {
      const head = headOf(seat);
      const mine = seat.id === input.seatOf && !isOutside(zoom), hidden = !mine && (!head || !seat.target || head.x < -head.r || head.x > el.clientWidth + head.r);
      node.style.visibility = hidden ? "hidden" : "visible";
      if (hidden) continue;
      // La sua, per chi guarda dai suoi occhi, sta nell'angolo in alto: in basso ci sono le sue carte e i pulsanti.
      let x = node.offsetWidth / 2 + 8, y = node.offsetHeight / 2 + 8;
      if (head && seat.target) {
        const o = (seat.offset ??= { ...seat.target }), { dx, dy } = seat.target;
        o.dx = damp(o.dx, dx, 6, dt);
        o.dy = damp(o.dy, dy, 6, dt);
        x = head.x + o.dx;
        y = head.y + o.dy - riseOf(seat) * (head.r / FACE.r);
      }
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  };

  // ---- Fluidità

  const pacer = createPacer(() => {
    if (view.sharpness > 0.75) {
      view.sharpness = Math.max(0.75, renderer.getPixelRatio() * 0.7);
      view.resize();
    } else if (table.shadows) table.shadows = false;
    else return false;
    return true;
  }, on.slow);

  // ---- Ciclo

  const render = () => renderer.render(scene, camera);
  const step = (dt: number, now: number) => {
    elapsed += dt;
    advance(now);
    table.update(dt);
    for (const s of seats.values()) s.char?.update(dt);
    for (const a of acts) a.on?.update(dt);
    const goal = acts.some((a) => a.on) ? 1 : 0;
    if (bandIn !== goal) {
      bandIn = calm.matches ? goal : clamp(bandIn + Math.sign(goal - bandIn) * (dt / 1.6), 0, 1);
      if (bandIn === goal) relabel = true;
    }
    const move = (x: number, to: number) => (calm.matches || x === to ? to : clamp(x + Math.sign(to - x) * (dt / 1.6), 0, 1));
    prizeIn = move(prizeIn, prize.on ? 1 : 0);
    plateaIn = move(plateaIn, platea.on ? 1 : 0);
    glance(dt);
    prepare(dt);
    if (!look.drag && (look.idle += dt) > LOOK_BACK) look.to = glide(look.to, 0, 2, dt);
    look.at = glide(look.at, look.to, 14, dt);
    zoom = calm.matches ? input.zoom : glide(zoom, input.zoom, 5, dt);
    const self = me()?.char;
    if (self) self.headless = !isOutside(zoom);
    // Mentre la visuale si muove le etichette si rimettono a posto ogni tanto, e un'ultima volta quando si ferma.
    laid.ago += dt;
    const still = zoom === input.zoom && look.at === look.to && (look.to === 0 || look.idle <= LOOK_BACK);
    if (relabel || ((laid.look !== look.at || laid.zoom !== zoom) && (still || laid.ago > 0.12))) layout();
    aim(calm.matches ? 0 : Math.sin(elapsed * 0.13) * SWAY);
    follow(dt);
  };
  const tick = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    try {
      step(dt, now);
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

  sit();
  view.resize();
  const dressed = apply(input.state);
  callActs();
  const stage = {
    /** Tutti vestiti (o quasi: chi ha un pezzo lento da scaricare arriva dopo). */
    ready: Promise.race([dressed, new Promise((r) => setTimeout(r, 12000))]),
    start() {
      document.addEventListener("visibilitychange", wake);
      wake();
    },
    sync(next: TableInput) {
      const before = input;
      input = next;
      callActs();
      if (!next.paused && held.size) {
        held.forEach(({ clip, emoji }, id) => react(id, clip, emoji));
        held.clear();
      }
      if (!queue.sync(next.history, next.state, performance.now())) void apply(next.state);
      // Personaggio cambiato durante la serata: si riveste solo lui.
      for (const p of activePlayers(shown.state)) {
        const seat = seats.get(p.id);
        if (seat) void dress(seat, p);
      }
      if (before.seatOf !== next.seatOf) {
        sit();
        void apply(shown.state);
      }
    },
    /** Le etichette hanno cambiato scritte o misure. */
    measure() { relabel = true; },
    gesture(id: string, clip: string, emoji: string) {
      if (input.paused) held.set(id, { clip, emoji });
      else react(id, clip, emoji);
    },
    dispose() {
      closed = true;
      stop();
      document.removeEventListener("visibilitychange", wake);
      canvas.removeEventListener("webglcontextlost", contextLost);
      for (const s of seats.values()) s.char?.dispose();
      for (const a of acts) a.on?.dispose();
      table.dispose();
      stools.dispose();
      assets.release();
      view.dispose();
    },
  };
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __stage: { ...stage, view, renderer, scene, camera, table, seats, queue, platea: () => platea.on, band: () => band.on, dancer: () => dancer.on, prize: () => prize.on, shown: () => shown, step(dt: number) { step(dt, performance.now()); render(); } } });
  return stage;
}
