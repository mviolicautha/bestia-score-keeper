/** La gara accesa: kart, piloti, oggetti, effetti e la camera che insegue chi gioca. */
import * as THREE from "three";
import type { Assets, Look } from "@/components/tavolo3d/characters3d";
import { createPacer } from "@/components/tavolo3d/ritmo";
import { castShadows, createView } from "@/components/tavolo3d/stage";
import { SPARK_INK } from "../colori";
import { framing } from "../inquadratura";
import { sparkOf, type World, type WorldEvent } from "../mondo";
import { clamp, turnOf } from "../pista";
import { createTown, type Place } from "./citta";
import { createThings } from "./cose3d";
import { createEffects } from "./effetti";
import { createGarage } from "./garage";
import { Driver } from "./pilota";

/** `giro`: la camera gira attorno alla griglia, prima di cominciare. */
export type Shot = "giro" | "gara";
export interface Scene {
  ready: Promise<void>;
  /** Con `dt` a zero ridisegna e basta: in pausa lo schermo si può girare. */
  frame: (now: number, dt: number, events: readonly WorldEvent[], shot: Shot) => void;
  dispose: () => void;
}
interface Options { world: World; place: Place; lookOf: (name: string, seat: number) => Look; slow: () => void; lost: () => void }

const { damp, lerp, smoothstep } = THREE.MathUtils;
const { PI, abs, atan2, cos, hypot, max, min, sin } = Math;
/** Quanto dura il passaggio dal giro attorno alla griglia alla camera di gara (secondi). */
const SWOOP = 1.5;

export function createScene(el: HTMLElement, names: HTMLElement, assets: Assets, { world, place: where, lookOf, slow, lost }: Options): Scene {
  const { ground, locate, spotAt, surface } = world.track;
  const own: { dispose: () => void }[] = [];
  let frame = framing(1), zoom = 0;
  const view = createView(el, () => { frame = framing(camera.aspect); lens(); }), { scene, camera, renderer } = view;
  const lens = () => {
    // Il turbo allarga il campo, della stessa parte in verticale e in orizzontale.
    camera.fov = (Math.atan(Math.tan((frame.fov * PI) / 360) * (1 + zoom * 0.16)) * 360) / PI;
    camera.updateProjectionMatrix();
  };
  view.light("bassa");
  camera.near = 0.2;
  camera.far = 9000;
  scene.background = null;
  scene.fog = new THREE.FogExp2("#f0cfa4", 0.00022);
  scene.environmentIntensity = 0.45;
  const town = createTown(own, world.track, where), garage = createGarage(own), things = createThings(own), effects = createEffects(own);
  scene.add(town.group, effects.group);
  const inks = SPARK_INK.map((c) => new THREE.Color(c)), hot = new THREE.Color("#ffb13a"), blue = new THREE.Color("#7fd4ff");

  const racers = world.karts.map((k) => {
    const car = garage(k.id), d = new Driver(), lean = new THREE.Group();
    castShadows(car.group);
    // Chi guida si piega con il telaio.
    car.body.add(d.group);
    lean.add(car.group);
    scene.add(lean);
    return { k, car, d, lean, rolled: 0, slip: 0, roll: 0, pitch: 0, squash: 0, flip: 0, up: new THREE.Vector3(0, 1, 0), puff: 0, flash: 0 };
  });
  type Racer = (typeof racers)[number];

  const crates = world.crates.map((c) => { const m = things.crate(); m.position.set(c.x, c.y + 0.85, c.z); scene.add(m); return { c, m, size: 1 }; });
  const slicks = Array.from({ length: 24 }, () => { const m = things.slick(); m.visible = false; scene.add(m); return m; });
  const bocce = Array.from({ length: 5 }, () => { const m = things.boccia(); m.visible = false; scene.add(m); return m; });
  const boars = Array.from({ length: 5 }, () => { const b = things.boar(); b.group.visible = false; scene.add(b.group); return b; });

  // --- Nomi e posizioni sopra chi corre lì vicino ---
  const tags = world.karts.map((k) => {
    const t = document.createElement("div");
    t.className = "absolute left-0 top-0 whitespace-nowrap rounded-full bg-night-950/70 px-2 py-0.5 text-xs font-bold opacity-0 transition-opacity duration-150";
    names.append(t);
    return { t, k, text: "" };
  });
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const label = (on: boolean) => {
    const wide = el.clientWidth, high = el.clientHeight, me = world.me;
    for (const { k, d } of racers) {
      const tag = tags[k.id], live = on && k !== me && world.phase !== "fine", far = live ? d.face(v).distanceTo(camera.position) : 99, back = me.run - k.run;
      const seen = far < 46 && (v.setY(v.y + 0.42).project(camera), v.z < 1 && abs(v.x) < 1 && abs(v.y) < 1);
      // Chi sta attaccato dietro e non si vede ha il nome in fondo allo schermo, dal suo lato: quanto si vede dietro dipende da com'è girato lo schermo.
      const behind = live && !seen && world.phase === "gara" && back > 0.5 && back < 12;
      tag.t.style.opacity = seen || behind ? "1" : "0";
      if (!seen && !behind) continue;
      const text = `${behind ? "▾ " : ""}${k.place}° ${k.name}`;
      if (text !== tag.text) tag.t.textContent = tag.text = text;
      if (behind) tag.t.style.transform = `translate(${wide / 2 + clamp(k.spot.d - me.spot.d, -4, 4) * 22}px, ${high - 10}px) translate(-50%, -100%)`;
      else tag.t.style.transform = `translate(${((v.x + 1) / 2) * wide}px, ${((1 - v.y) / 2) * high}px) translate(-50%, -100%) scale(${clamp(1.15 - far / 90, 0.7, 1)})`;
    }
  };

  // --- Camera ---
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), lookTo = new THREE.Vector3();
  let clock = 0, shake = 0, yaw = world.me.yaw, height = world.me.y, swoop = 0, ended = 0, side = 0, rise = 0;
  /** Tiene la camera dentro alla strada: le case non si attraversano. */
  const wall = Math.min(0.5, where.walk.wide - 0.3), keepIn = (p: THREE.Vector3, near: number) => {
    const s = locate(p.x, p.z, near), by = max(0, s.d - s.right - wall) - max(0, -s.d - s.left - wall);
    p.x += s.tz * by; p.z -= s.tx * by;
    p.y = max(p.y, ground(p.x, p.z) + 0.7);
  };
  const chase = (dt: number, to: THREE.Vector3, at: THREE.Vector3) => {
    const me = world.me;
    // La camera segue la curva con un attimo di ritardo, e in derapata resta un po' più dritta.
    yaw += turnOf(me.yaw - yaw) * (1 - Math.exp(-dt * (me.air ? 4 : 6.5)));
    height = damp(height, me.y, me.air ? 5 : 11, dt);
    side = damp(side, me.drift * 0.9, 3, dt);
    const fx = sin(yaw), fz = cos(yaw), back = frame.back - zoom * 0.5;
    to.set(me.x - fx * back + fz * side, height + frame.up, me.z - fz * back - fx * side);
    keepIn(to, me.spot.i);
    const ahead = ground(me.x + fx * 10, me.z + fz * 10) - ground(me.x, me.z);
    at.set(me.x + fx * frame.aim, height + 1.05 + ahead * 0.5, me.z + fz * frame.aim);
  };
  const shoot = (dt: number, shot: Shot) => {
    const me = world.me;
    shake = damp(shake, 0, 6, dt);
    zoom = damp(zoom, world.phase !== "fine" && me.boost > 0 ? 1 : 0, me.boost > 0 ? 7 : 2.5, dt);
    lens();
    if (shot === "giro" || (swoop < SWOOP && world.phase === "via")) {
      // Un giro largo attorno alla griglia, e al via si scende dietro al proprio kart.
      const p = spotAt(-14), a = PI * 0.78 + sin(clock * 0.16) * 0.75, far = camera.aspect < 1 ? 20 : 15;
      eye.set(p.x + sin(p.yaw + a) * 6, ground(p.x, p.z) + 4.6 + sin(clock * 0.23) * 1.2, p.z + cos(p.yaw + a) * 6).addScaledVector(v.set(-p.tx, 0, -p.tz), far * 0.5);
      keepIn(eye, locate(eye.x, eye.z).i);
      look.set(p.x + p.tx * 9, ground(p.x, p.z) + (camera.aspect < 1 ? -0.6 : 1.4), p.z + p.tz * 9);
      if (shot === "giro") swoop = 0;
      else {
        swoop += dt;
        const k = smoothstep(swoop / SWOOP, 0, 1);
        chase(dt, v, lookTo);
        eye.lerp(v, k); look.lerp(lookTo, k);
      }
      camera.position.copy(eye);
    } else if (world.phase === "fine") {
      // Davanti a chi gioca, che continua a guidare salutando: si parte da dov'era la camera e si gira attorno al kart.
      ended += dt;
      chase(dt, v, lookTo);
      const k = smoothstep(ended / 2.4, 0, 1), tall = camera.aspect < 1, dx = v.x - me.x, dz = v.z - me.z, a = atan2(dx, dz) + k * (PI * 0.86 + sin(ended * 0.3) * 0.5), far = lerp(hypot(dx, dz), tall ? 6.6 : 4.4, k), off = tall ? 0 : 1.15 * k;
      eye.set(me.x + sin(a) * far, lerp(v.y, height + 1.75, k), me.z + cos(a) * far);
      keepIn(eye, me.spot.i);
      // Le rampe che passano sotto si scavalcano, alzandosi per tempo.
      const e = locate(eye.x, eye.z, me.spot.i);
      rise = damp(rise, max(...[-4, -2, 0, 2, 4, 6].map((m) => surface(eye.x, eye.z, { s: e.s + m, d: e.d }))) - ground(eye.x, eye.z), 5, dt);
      eye.y += rise * 1.3 * k;
      // In orizzontale a destra c'è la classifica, in verticale sta sotto.
      look.set(me.x + cos(a) * off, height + (tall ? -2.3 : 0.95), me.z - sin(a) * off).lerp(lookTo, 1 - k);
      camera.position.copy(eye);
    } else { chase(dt, camera.position, look); }
    if (shake > 0.002) camera.position.add(w.set(sin(clock * 71), sin(clock * 83), sin(clock * 97)).multiplyScalar(shake * 0.09));
    camera.lookAt(look);
  };

  const react = (e: WorldEvent) => {
    const r = "who" in e ? racers[e.who] : null, mine = r?.k === world.me, near = r ? r.lean.position.distanceTo(camera.position) < 60 : true;
    if (e.type === "botto" && near) { effects.crash(...e.at, e.hard); if (mine) shake = max(shake, 0.5 + e.hard); if (r) r.squash = -0.25 * e.hard; }
    else if (e.type === "urto" && near && r) { const o = racers[e.other].k; effects.crash((r.k.x + o.x) / 2, r.k.y + 0.4, (r.k.z + o.z) / 2, 0.2); if (mine || o === world.me) shake = max(shake, 0.4); }
    else if (e.type === "frontale" && near && r) {
      const o = racers[e.other];
      effects.crash((r.k.x + o.k.x) / 2, r.k.y + 0.5, (r.k.z + o.k.z) / 2, e.hard); r.squash = o.squash = -0.35 * e.hard;
      if (mine || o.k === world.me) shake = 1.3;
    }
    else if (e.type === "atterra" && r) { if (near) effects.land(r.k.x, r.k.y, r.k.z, 0.5 + e.hard); r.squash = -0.35 * e.hard - 0.1; if (mine) shake = max(shake, e.hard * 0.7); }
    else if (e.type === "saltello" && r) r.squash = 0.12;
    else if (e.type === "acrobazia" && r) { r.flip = 1; r.d.cheer(); }
    else if (e.type === "turbo" && r) { r.flash = e.level; r.squash = 0.14; if (e.why !== "striscia") r.d.cheer(); }
    else if (e.type === "cassa") effects.crate(...e.at);
    else if (e.type === "colpito" && r) { if (near && e.what !== "asso" && e.what !== "boccia") effects.splash(r.k.x, r.k.y, r.k.z, e.what === "olio" ? "olio" : "cinghiale"); if (mine) shake = 1.1; }
    else if (e.type === "rotto") effects.splash(...e.at, e.kind);
    else if (e.type === "multa" && r) effects.fire(r.k.x, r.k.y + 2, r.k.z, inks[0], 0, 0);
    else if (e.type === "arrivo" && r) { const p = spotAt(r.k.start + 4); if (near || r.k === world.me) for (const o of [-3, 3]) effects.confetti(p.x + p.tz * o, ground(p.x, p.z), p.z - p.tx * o); }
  };

  const Y = new THREE.Vector3(0, 1, 0), tilt = new THREE.Vector3(), lay = new THREE.Quaternion(), turned = new THREE.Quaternion();
  const place = (r: Racer, dt: number, seen: boolean) => {
    const { k, car, lean } = r, drift = k.drift;
    r.slip = damp(r.slip, drift * 0.36, 9, dt);
    r.roll = damp(r.roll, k.air ? 0 : (drift ? drift * 0.1 : k.wheel * 0.055) * min(1, k.v / 12), 8, dt);
    r.squash = damp(r.squash, 0, 9, dt);
    r.flip = max(0, r.flip - dt * 2.1);
    r.flash = max(0, r.flash - dt * 3);
    r.rolled += k.v * dt;
    lean.position.set(k.x, k.y, k.z);
    // A terra ci si appoggia alla pendenza, rampe comprese; per aria si resta dritti e il muso segue il volo.
    const fx = sin(k.yaw), fz = cos(k.yaw), g = (x: number, z: number) => ground(k.x + x, k.z + z);
    if (!k.air) tilt.set(g(-0.8, 0) - g(0.8, 0), 1.6, g(0, -0.8) - g(0, 0.8)).normalize(); else tilt.set(0, 1, 0);
    r.up.lerp(tilt, 1 - Math.exp(-dt * 10)).normalize();
    const climb = k.air ? clamp(-k.vy * 0.035, -0.28, 0.3) : clamp(-(k.vy / max(6, k.v) - (g(fx, fz) - g(-fx, -fz)) / 2) * 1.0, -0.4, 0.15);
    r.pitch = damp(r.pitch, climb, k.air ? 5 : 16, dt);
    const spun = k.spin > 0 ? (1 - (k.spin / 1.15) ** 1.6) * PI * 4 : 0, f = r.flip > 0 ? smoothstep(1 - r.flip, 0, 1) * PI * 2 : 0;
    lay.setFromUnitVectors(Y, r.up);
    lean.quaternion.copy(lay).multiply(turned.setFromEuler(new THREE.Euler(r.pitch, k.yaw - r.slip + spun + f, 0, "YXZ")));
    car.body.rotation.set((k.boost > 0 ? -0.06 : 0) + (k.spin > 0 ? sin(clock * 22) * 0.05 : 0), 0, r.roll);
    car.body.position.y = (k.v > 1 && !k.air ? abs(sin(clock * 31 + k.id)) * 0.012 : sin(clock * 38 + k.id) * 0.004) + max(-0.06, r.squash * 0.2);
    car.body.scale.set(1 - r.squash * 0.4, 1 + r.squash, 1 - r.squash * 0.3);
    car.turn(k.drift ? k.wheel * 0.5 - drift * 0.5 : k.wheel, r.rolled);
    const level = k.drift ? sparkOf(k.charge) : 0;
    car.fire(k.boost > 0 ? 0.6 + min(0.6, k.boost) : 0, k.boost > 0 && r.flash > 1 ? blue : hot);
    car.shine(k.star > 0 ? 1 : 0, clock);
    lean.visible = seen;
    if (!seen) return;
    r.d.ending = world.phase === "fine" && k.done !== null ? (k.place <= 3 || world.karts.length === 1 ? "vinto" : "perso") : null;
    r.d.update(k, dt);
    r.d.settle();
    if (!dt) return;
    // --- Quello che lasciano le gomme ---
    r.puff += dt;
    const out = (x: number, z: number): [number, number, number] => { v.set(x, 0, z).applyQuaternion(lean.quaternion).add(lean.position); return [v.x, v.y, v.z]; };
    const slide = !k.air && (k.drift !== 0 || (k.spin > 0 && k.v > 4) || (world.phase === "gara" && world.time < 0.35 && k.v > 1));
    for (const [i, x] of [-0.57, 0.57].entries()) { const p = out(x, -0.62); effects.mark(k.id * 2 + i, ...p, slide); if (slide && r.puff > 0.03) { if (k.drift) { if (level) effects.spark(...p, inks[level], level); } effects.smoke(...p, 0.8); } }
    if (k.boost > 0 && r.puff > 0.03) for (const x of [-0.27, 0.27]) { const p = out(x, -1.5); effects.fire(p[0], p[1] + 0.38, p[2], r.flash > 1 ? blue : hot, fx * k.v * 0.8, fz * k.v * 0.8); }
    if (k.star > 0 && r.puff > 0.03) effects.glitter(k.x, k.y, k.z, clock * 1.4);
    if (k.fined > 0 && r.puff > 0.03) effects.smoke(k.x - fx, k.y + 0.3, k.z - fz, 1);
    if (r.puff > 0.03) r.puff = 0;
  };

  const pacer = createPacer(() => {
    if (view.sharpness > 0.8) {
      view.sharpness = max(0.8, renderer.getPixelRatio() * 0.7);
      view.resize();
    } else if (town.sun.castShadow && town.sun.shadow.autoUpdate) {
      town.sun.shadow.autoUpdate = false;
      town.sun.shadow.intensity = 0;
    } else return false;
    return true;
  }, slow);
  let alive = true;
  /** La foto dell'arrivo: se il telefono spegne la scena sotto alla classifica, al posto del nero resta lei. */
  const photo = document.createElement("canvas");
  photo.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none";
  el.append(photo);
  let photos = 0;
  const snap = () => {
    const { width, height } = renderer.domElement, k = min(1, 720 / max(width, height));
    photo.width = width * k; photo.height = height * k;
    photo.getContext("2d")?.drawImage(renderer.domElement, 0, 0, photo.width, photo.height);
    photos++;
  };
  const contextLost = (e: Event) => { e.preventDefault(); if (!alive) return; if (photos) photo.style.display = "block"; lost(); };
  renderer.domElement.addEventListener("webglcontextlost", contextLost);

  const sees = new THREE.Frustum(), matrix = new THREE.Matrix4(), around = new THREE.Sphere(new THREE.Vector3(), 2.6);
  const update = (dt: number, all = false) => {
    clock += dt;
    sees.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const r of racers) { around.center.set(r.k.x, r.k.y + 0.8, r.k.z); place(r, dt, all || r.k === world.me || (sees.intersectsSphere(around) && around.center.distanceTo(camera.position) < 190 && !(world.phase === "fine" && around.center.distanceTo(camera.position) < 2.1))); }
    for (const [i, x] of crates.entries()) {
      x.size = damp(x.size, x.c.back > 0 || world.phase === "fine" ? 0 : 1, 10, dt);   // finita la gara la camera viaggia all'indietro: non deve finirci dentro
      x.m.visible = x.size > 0.02 && (all || hypot(x.c.x - camera.position.x, x.c.z - camera.position.z) < 150);
      x.m.scale.setScalar(max(0.01, x.size));
      x.m.rotation.set(0.35 + sin(clock * 1.1 + i) * 0.1, clock * 1.3 + i, 0.3);
      x.m.position.y = x.c.y + 0.95 + sin(clock * 2 + i) * 0.1;
    }
    slicks.forEach((m, i) => { const o = world.slicks[i]; m.visible = !!o || all; if (o) { m.position.set(o.x, o.y, o.z); m.rotation.y = o.id; m.scale.setScalar(min(1, 0.3 + o.age * 3)); } });
    const balls = world.balls.filter((b) => b.kind === "boccia"), hogs = world.balls.filter((b) => b.kind === "cinghiale");
    bocce.forEach((m, i) => { const o = balls[i]; m.visible = !!o || all; if (o) { m.position.set(o.x, o.y + 0.46, o.z); m.rotation.set(clock * 24, o.yaw, 0, "YXZ"); } });
    boars.forEach((b, i) => { const o = hogs[i]; b.group.visible = !!o || all; if (o) { b.group.position.set(o.x, o.y, o.z); b.group.rotation.set(0, o.yaw, 0, "YXZ"); b.run(clock); if (dt && Math.random() < 0.3) effects.smoke(o.x, o.y, o.z, 0.9); } });
    effects.update(dt, renderer.domElement.height / (2 * Math.tan((camera.fov * PI) / 360)));
  };
  const light = () => town.update(v.set(lerp(camera.position.x, world.me.x, 0.6), camera.position.y, lerp(camera.position.z, world.me.z, 0.6)), clock, world.phase === "via" ? world.clock : world.time < 4 ? 0 : null);

  view.resize();
  const ready = (async () => {
    await Promise.all(racers.map(async ({ k, d }) => {
      const fitted = await assets.fit(lookOf(k.name, k.id));
      if (alive) d.dress(assets, fitted);
    }));
    if (!alive) return;
    update(0.016, true);
    shoot(0.016, "giro");
    light();
    await renderer.compileAsync(scene, camera);
    if (!alive) return;
    // Tutti i disegni subito alla scheda grafica, uno alla volta: ognuno libera il suo foglio, e in gara non si aspetta.
    for (const x of own) if (x instanceof THREE.Texture) renderer.initTexture(x);
    renderer.render(scene, camera);
    pacer.ignore(performance.now(), 2500);
  })();

  return {
    ready,
    frame(now, dt, events, shot) {
      update(dt);
      events.forEach(react);
      shoot(dt, shot);
      camera.updateMatrixWorld();
      light();
      label(shot === "gara");
      if (dt) pacer.frame(now);
      renderer.render(scene, camera);
      // Una appena si arriva, una con la camera già davanti al kart.
      if (world.phase === "fine" && photos < (ended > 2.6 ? 2 : 1)) snap();
    },
    dispose() {
      alive = false;
      photo.remove();
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      for (const r of racers) r.d.dispose();
      for (const t of tags) t.t.remove();
      for (const x of own) x.dispose();
      assets.release();
      view.dispose();
    },
  };
}
