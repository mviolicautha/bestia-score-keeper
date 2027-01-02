/** La piazza accesa: personaggi, armi, effetti e camera alle spalle di chi gioca. */
import * as THREE from "three";
import type { Assets, Look } from "@/components/tavolo3d/characters3d";
import { createPacer } from "@/components/tavolo3d/ritmo";
import { createView } from "@/components/tavolo3d/stage";
import { HP, TEAMS, type Fighter, type World, type WorldEvent } from "../mondo";
import { STUFF } from "../roba";
import { createArms, type Arms } from "./armi3d";
import { painted } from "./batch";
import type { Lively } from "@/paese/scena";
import type { createTown, Garage } from "./camucia";
import { createCamucia } from "./chinon";
import { createEffects } from "./effetti";
import { edge, fovOf } from "./lente";
import { createSquare } from "./piazza";
import { Shooter } from "./tiratore";

export interface Scene {
  ready: Promise<void>;
  frame: (now: number, dt: number, events: readonly WorldEvent[]) => void;
  dispose: () => void;
}
interface Options { /** Il paese intero, per il giro libero: pesa, e si scarica solo allora. */ town?: typeof createTown; /** Chi ci vive: si accende con il paese. */ life?: (own: { dispose: () => void }[], names: HTMLElement, garage: Garage, arms: Arms) => Lively; world: World; lookOf: (name: string, seat: number) => Look; slow: () => void; lost: () => void }

const { damp, lerp } = THREE.MathUtils;
const v3 = (p: readonly [number, number, number], to = new THREE.Vector3()) => to.set(p[0], p[1], p[2]);
const FRIEND = "#69f0ae", FOE = "#ff6b6b", ME = "#ffd54a";

const UP = new THREE.Vector3(0, 1, 0), slant = new THREE.Vector3();
export function createScene(el: HTMLElement, names: HTMLElement, assets: Assets, { world, lookOf, slow, lost, town, life }: Options): Scene {
  const { cast, clear, floor } = world.arena;
  /** Cambiando misura la tela si svuota: in pausa nessuno la ridisegnerebbe. */
  let redraw = () => {};
  const own: { dispose: () => void }[] = [];
  const shape = () => {
    camera.fov = fovOf(camera.aspect);
    camera.updateProjectionMatrix();
    redraw();
  };
  const view = createView(el, () => shape()), { scene, camera, renderer } = view;
  view.light("bassa");
  const whole = town?.(own), square = whole ?? (world.setup.map === "chinon" ? createCamucia(own) : createSquare(own)), { fog, far, env } = square.air;
  camera.near = 0.08;
  camera.far = far;
  scene.background = null;
  scene.fog = new THREE.Fog(fog[0], fog[1], fog[2]);
  scene.environmentIntensity = env;
  if ("mirror" in square) scene.environment = square.mirror(renderer);
  const arms = createArms(own), effects = createEffects(own, floor);
  const lively = whole && life?.(own, names, whole.garage, arms);
  scene.add(square.group, effects.group);
  if (lively) scene.add(lively.group);

  // Un cerchio ai piedi dice subito da che parte sta.
  const halo = new THREE.RingGeometry(0.36, 0.44, 36).rotateX(-Math.PI / 2);
  own.push(halo);
  const friend = (f: Fighter) => f === world.me || !world.foes(world.me, f);
  const inkOf = (f: Fighter) => (world.setup.mode === "squadre" ? TEAMS[f.team].color : f === world.me ? ME : FOE);
  const people = world.fighters.map((f) => {
    const s = new Shooter(arms, floor, !!world.setup.peace), m = new THREE.MeshBasicMaterial({ color: world.setup.peace && f !== world.me ? FRIEND : inkOf(f), transparent: true, opacity: 0.75, depthWrite: false }), ring = new THREE.Mesh(halo, m);
    own.push(m);
    ring.position.y = 0.02;
    scene.add(s.group, ring);
    return { f, s, ring, gone: false, name: f.name };
  });

  // Dove si raccolgono armi e panini.
  const glow = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,.55)");
    g.addColorStop(0.8, "rgba(255,255,255,.14)");
    g.addColorStop(0.9, "rgba(255,255,255,.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }, own);
  const disc = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);
  own.push(disc);
  const pads = world.pads.map((p) => {
    const m = new THREE.MeshBasicMaterial({ map: glow, color: STUFF[p.what].color, transparent: true, depthWrite: false }), base = new THREE.Mesh(disc, m), goods = arms.goods(p.what);
    own.push(m);
    const ground = floor(p.x, p.z);
    base.position.set(p.x, ground + 0.05, p.z);
    goods.position.set(p.x, ground + 0.75, p.z);
    scene.add(base, goods);
    return { p, m, goods, base, ground, size: 1 };
  });
  const round = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), new THREE.MeshStandardMaterial({ color: "#22201e", emissive: "#ff6a1f", emissiveIntensity: 0.7 }));
  own.push(round.geometry, round.material);
  const shells = Array.from({ length: 8 }, () => { const m = round.clone(); m.visible = false; scene.add(m); return m; });

  // --- Nomi sopra le teste: i compagni sempre, gli altri quando ci si mira sopra ---
  const tags = world.fighters.map((f) => {
    const t = document.createElement("div");
    t.className = "absolute left-0 top-0 flex flex-col items-center opacity-0 transition-opacity duration-150";
    const name = document.createElement("span"), bar = document.createElement("span"), fill = document.createElement("span");
    name.className = "whitespace-nowrap rounded-full bg-night-950/70 px-2 py-0.5 text-xs font-bold";
    name.style.color = friend(f) ? FRIEND : "#fff";
    name.textContent = f.name;
    bar.className = "mt-0.5 h-1.5 w-12 overflow-hidden rounded-full bg-black/60";
    fill.className = "block h-full rounded-full";
    fill.style.background = friend(f) ? FRIEND : FOE;
    bar.append(fill);
    // Dove nessuno si fa male, la vita degli altri non interessa.
    t.append(name, ...(world.setup.peace ? [] : [bar]));
    // Chi è fuori dallo schermo ma nell'altro verso si vedrebbe: una freccia sul bordo.
    const arrow = document.createElement("span");
    arrow.className = "absolute -left-3 -top-3 h-6 w-6 opacity-0 drop-shadow-[0_0_2px_rgba(0,0,0,.9)] transition-opacity duration-150 [clip-path:polygon(50%_0,100%_100%,50%_72%,0_100%)]";
    arrow.style.background = FOE;
    arrow.dataset.freccia = f.name;
    names.append(t, arrow);
    return { t, arrow, name, fill, shown: 0 };
  });
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const label = (dt: number) => {
    const wide = el.clientWidth, high = el.clientHeight;
    people.forEach(({ f, s }, i) => {
      const tag = tags[i];
      const side = world.phase !== "fine" && world.me.out <= 0 && f.out <= 0 && world.foes(world.me, f) ? edge(v3(world.chest(f), v).applyMatrix4(camera.matrixWorldInverse), camera.aspect) : null;
      const near = side && clear(camera.position.toArray(), world.chest(f));
      tag.arrow.style.opacity = near ? "0.9" : "0";
      if (near) tag.arrow.style.transform = `translate(${wide / 2 + side[0] * (wide / 2 - 20)}px, ${high / 2 - side[1] * (high / 2 - 20)}px) rotate(${Math.abs(side[0]) < 1 ? (side[1] > 0 ? 0 : 180) : side[0] > 0 ? 90 : -90}deg)`;
      tag.shown = world.target === f ? 0.7 : Math.max(0, tag.shown - dt);
      const on = f !== world.me && f.out <= 0 && world.phase !== "fine" && (friend(f) || tag.shown > 0);
      if (on) (f.inside ? v.set(f.x, floor(f.x, f.z) + 1.9, f.z) : s.face(v).setY(v.y + 0.34)).project(camera);
      const seen = on && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05;
      tag.t.style.opacity = seen ? "1" : "0";
      if (!seen) return;
      tag.t.style.transform = `translate(${((v.x + 1) / 2) * wide}px, ${((1 - v.y) / 2) * high}px) translate(-50%, -100%)`;
      tag.fill.style.width = `${(f.hp / HP) * 100}%`;
    });
    lively?.label(camera, wide, high);
  };

  // --- Camera ---
  const at = new THREE.Vector3(), dir = new THREE.Vector3(), lookTo = new THREE.Vector3();
  let shake = 0, kick = 0, clock = 0, ended = 0, slack = 0, front = 0, star: Fighter | null = null;
  const shoot = (dt: number) => {
    const me = world.me;
    shake = damp(shake, 0, 6, dt);
    kick = damp(kick, 0, 14, dt);
    if (world.phase === "fine") {
      // Si gira davanti a chi ha vinto.
      star ??= world.leaders().includes(me) ? me : world.leaders().reduce((a, b) => (b.kills > a.kills ? b : a));
      const far = camera.aspect < 1 ? 3.6 : 3.4, { x, z, yaw } = star;
      // Di fronte, o dal primo lato senza un muro in mezzo.
      if (!ended) front = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI].map((d) => yaw + d).find((d) => [-0.5, 0, 0.5].every((k) => cast([x, floor(x, z) + 1.4, z], [Math.sin(d + k), 0, Math.cos(d + k)], far + 0.3) > far + 0.2)) ?? yaw;
      ended += dt;
      const a = front + Math.sin(ended * 0.35) * 0.5;
      const feet = floor(star.x, star.z);
      w.set(star.x + Math.sin(a) * far, feet + 1.75, star.z + Math.cos(a) * far);
      const k = 1 - Math.exp(-dt * 2.6);
      camera.position.lerp(w, k);
      // In orizzontale a destra c'è il tabellone: chi ha vinto sta a sinistra.
      const off = camera.aspect < 1 ? 0 : 0.95;
      lookTo.lerp(v.set(star.x + Math.cos(a) * off, feet + (camera.aspect < 1 ? -0.5 : 0.95), star.z - Math.sin(a) * off), k);
      camera.lookAt(lookTo);
      return;
    }
    slack = damp(slack, me.out > 0 ? 1 : 0, 5, dt);
    const { side, up, back } = world.view;
    // Fuori gioco: si sale e ci si allontana.
    Object.assign(world.view, { back: lerp(back, back + 1.8, slack) });
    const eye = world.eye(me, { yaw: me.yaw, pitch: me.pitch - slack * 0.35 });
    Object.assign(world.view, { side, up, back });
    v3(eye.at, at);
    v3(eye.dir, dir);
    at.y = Math.max(floor(at.x, at.z) + 0.25, at.y);
    camera.position.copy(at);
    if (shake > 0.002) camera.position.add(w.set(Math.sin(clock * 71), Math.sin(clock * 83), Math.sin(clock * 97)).multiplyScalar(shake * 0.06));
    camera.lookAt(lookTo.copy(camera.position).add(dir).setY(camera.position.y + dir.y + kick * 0.02));
    // Con le spalle al muro la camera finirebbe dentro alla testa.
    people[world.mine].s.group.visible &&= !!me.inside || at.distanceTo(w.set(me.x, floor(me.x, me.z) + 1.6, me.z)) > 0.75;
  };

  const react = (e: WorldEvent) => {
    const who = "who" in e ? people[e.who] : null;
    if (e.type === "sparo") {
      const mine = e.who === world.mine, tip = who!.s.muzzle();
      who!.s.shot(e.weapon);
      effects.shot(tip, e.weapon !== "pistola" && e.weapon !== "mitra", mine);
      for (const x of e.ends) {
        v3(x.at, v);
        effects.trace(tip, v);
        if (x.wall && (e.weapon !== "doppietta" || Math.random() < 0.5)) effects.spark(v);
      }
      if (mine) { kick = 1; shake = Math.max(shake, e.weapon === "doppietta" || e.weapon === "bombarda" ? 0.5 : 0.1); }
    } else if (e.type === "colpito") {
      who!.s.ouch();
      effects.hit(v3(e.at, v), e.head);
      if (e.who === world.mine) shake = Math.max(shake, 0.45);
    } else if (e.type === "fuori") {
      effects.out(v.set(who!.f.x, floor(who!.f.x, who!.f.z) + 1.1, who!.f.z), inkOf(who!.f));
      who!.gone = true;
    } else if (e.type === "scoppio") {
      effects.blow(v3(e.at, v));
      shake = Math.max(shake, Math.min(1.6, 9 / (2 + v.distanceTo(camera.position))));
    }
  };

  const pacer = createPacer(() => {
    if (view.sharpness > 0.8) {
      view.sharpness = Math.max(0.8, renderer.getPixelRatio() * 0.7);
      view.resize();
    } else if (square.sun.shadow.autoUpdate) {
      square.sun.shadow.autoUpdate = false;
      square.sun.shadow.intensity = 0;
    } else return false;
    return true;
  }, slow);
  let alive = true;
  const contextLost = (e: Event) => { e.preventDefault(); if (alive) lost(); };
  renderer.domElement.addEventListener("webglcontextlost", contextLost);

  const lens = new THREE.Frustum(), sees = new THREE.Matrix4(), near = new THREE.Sphere(new THREE.Vector3(), 2.4);
  const update = (dt: number, all = false) => {
    clock += dt;
    if (world.phase === "fine") {
      const won = world.leaders();
      for (const p of people) p.s.ending ??= won.includes(p.f) ? "vinto" : "perso";
    }
    lens.setFromProjectionMatrix(sees.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const p of people) {
      const { f, s, ring } = p;
      if (p.name !== f.name) {
        // Uno arrivato adesso ha preso il posto di uno del bar.
        p.name = tags[f.id].name.textContent = f.name;
        if (f.name) void assets.fit(lookOf(f.name, f.id)).then((look) => { if (alive && p.name === f.name) s.dress(assets, look); });
      }
      // Largo: anche l'ombra di chi è appena fuori si deve vedere.
      const feet = floor(f.x, f.z);
      near.center.set(f.x, feet + 1, f.z);
      s.update(f, dt, all || lens.intersectsSphere(near));
      s.shade(near.center.distanceTo(camera.position) < 14);
      if (p.gone && !s.group.visible) { p.gone = false; effects.vanish(v.set(f.x, feet + 0.2, f.z)); }
      ring.visible = f.out <= 0 && s.group.visible;
      ring.position.set(f.x, feet + 0.06, f.z);
      // Sui gradini e in pendenza il cerchio si appoggia al suolo.
      ring.quaternion.setFromUnitVectors(UP, slant.set(floor(f.x - 0.3, f.z) - floor(f.x + 0.3, f.z), 0.6, floor(f.x, f.z - 0.3) - floor(f.x, f.z + 0.3)).normalize());
      // Intoccabile: il cerchio pulsa.
      ring.scale.setScalar(f.safe > 0 ? 1.25 + 0.2 * Math.sin(clock * 12) : 1);
    }
    pads.forEach((x, i) => {
      const on = x.p.back <= 0;
      x.size = damp(x.size, on ? 1 : 0, 9, dt);
      // In un paese intero sono tanti: quelli lontani non si disegnano.
      const close = !town || Math.hypot(x.p.x - world.me.x, x.p.z - world.me.z) < 85;
      x.base.visible = close;
      x.goods.visible = close && x.size > 0.02;
      if (!close) return;
      x.goods.scale.setScalar(Math.max(0.01, x.size));
      x.goods.rotation.y = clock * 1.5 + i;
      x.goods.position.y = x.ground + 0.78 + Math.sin(clock * 2.2 + i) * 0.07;
      x.m.opacity = 0.2 + 0.55 * x.size;
    });
    shells.forEach((m, i) => {
      const s = world.shells[i];
      m.visible = !!s;
      if (s) m.position.set(s.x, s.y, s.z);
    });
    lively?.update(dt, camera, effects);
    effects.update(dt);
    square.update(v.set(world.me.x, 0, world.me.z), camera);
  };

  view.resize();
  shape();
  const ready = (async () => {
    // I posti vuoti si vestono quando arriva qualcuno.
    await Promise.all(people.filter(({ f }) => f.name).map(async ({ f, s }) => {
      const fitted = await assets.fit(lookOf(f.name, f.id));
      if (alive) s.dress(assets, fitted);
    }));
    if (!alive) return;
    whole?.begin(world.me.x, world.me.z);
    shoot(0.016);
    camera.updateMatrixWorld();
    update(0.016, true);
    // Tutti in scena anche se fuori dall'inquadratura: così i materiali si preparano adesso e non al primo incontro.
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    pacer.ignore(performance.now(), 2500);
    redraw = () => {
      shoot(0);
      camera.updateMatrixWorld();
      label(0);
      renderer.render(scene, camera);
    };
  })();

  return {
    ready,
    frame(now, dt, events) {
      update(dt);
      events.forEach(react);
      shoot(dt);
      label(dt);
      // Prima del disegno: se abbassa la qualità la tela si svuota.
      pacer.frame(now);
      renderer.render(scene, camera);
    },
    dispose() {
      alive = false;
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      lively?.dispose();
      for (const p of people) p.s.dispose();
      for (const t of tags) { t.t.remove(); t.arrow.remove(); }
      for (const x of own) x.dispose();
      assets.release();
      view.dispose();
    },
  };
}
