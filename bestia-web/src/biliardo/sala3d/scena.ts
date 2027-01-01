/** La sala accesa: tavolo, bilie, omini e camera, che seguono la regia fotogramma per fotogramma. */
import * as THREE from "three";
import type { Assets, Look } from "@/components/tavolo3d/characters3d";
import { createPacer } from "@/components/tavolo3d/ritmo";
import { createView } from "@/components/tavolo3d/stage";
import { nameOf, other, type BiliardoState } from "../engine";
import { sightOf } from "../physics";
import { speedOf, type Regia } from "../regia";
import { R, type Point } from "../table";
import type { TableView } from "../vista";
import { createBalls } from "./bilie";
import { LOOP, shootingSpot, spotOf, waitingSpots, wayTo } from "./giro";
import { BED, OUT_X, OUT_Z, toRoom } from "./misure";
import { Omino } from "./omino";
import { createRoom, ROOM_X, ROOM_Z } from "./sala";
import { createTable } from "./tavolo";

/** Dagli occhi di chi tira, o dalla sala. */
export type Seen = "occhi" | "sala";
export interface SceneInput {
  /** Chi sta giocando da questo schermo, adesso: la camera "occhi" è la sua. null: si guarda. */
  me: string | null;
  seen: Seen;
  lookOf: (name: string, seat: number) => Look;
}
interface Events {
  slow: () => void;
  lost: () => void;
}
export interface Scene extends TableView {
  /** Vestiti, montati e pronti da disegnare. */
  ready: Promise<void>;
  sync: (input: SceneInput) => void;
  dispose: () => void;
}

const { clamp, degToRad, radToDeg, lerp } = THREE.MathUtils;
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function createScene(el: HTMLElement, names: HTMLElement, assets: Assets, regia: Regia, first: SceneInput, on: Events): Scene {
  const own: { dispose: () => void }[] = [];
  const view = createView(el, () => {}), { scene, camera, renderer } = view;
  view.light("bassa");
  scene.background = new THREE.Color("#0b0808");
  scene.environmentIntensity = 0.28;
  camera.near = 0.03;
  const room = createRoom(own), table = createTable(own), balls = createBalls(own);
  scene.add(room.group, table, balls.group);

  // La guida: dove va la bianca, dove tocca, e da che parte parte la bilia.
  const guide = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false });
  const strip = new THREE.PlaneGeometry(1, 0.004).rotateX(-Math.PI / 2).translate(0.5, 0, 0), ring = new THREE.RingGeometry(R * 0.86, R, 32).rotateX(-Math.PI / 2);
  own.push(white, strip, ring);
  const [path, ghost, out, place] = [new THREE.Mesh(strip, white), new THREE.Mesh(ring, white), new THREE.Mesh(strip, white), new THREE.Mesh(ring, white)];
  place.scale.setScalar(1.7);
  guide.add(path, ghost, out);
  scene.add(guide, place);
  const draw = (m: THREE.Mesh, [x, y]: Point, [dx, dy]: Point, long: number) => {
    m.position.set(x, BED + 0.0016, -y);
    m.rotation.y = Math.atan2(dy, dx);
    m.scale.x = Math.max(0.001, long);
    m.visible = long > 0.005;
  };

  let input = first, alive = true, state: BiliardoState = regia.state;
  const people = new Map<string, Omino>(), order = [...state.teams[0].flatMap((id, i) => [id, state.teams[1][i]]), ...state.teams[1].slice(state.teams[0].length)].filter(Boolean);
  order.forEach((id, i) => {
    const o = new Omino(i, { u: ((i + 0.5) / order.length) * LOOP, off: 0.62 });
    people.set(id, o);
    scene.add(o.group);
  });
  const looks = new Map<string, string>();
  const dress = () => order.forEach((id, i) => {
    const look = input.lookOf(nameOf(state, id), i), key = JSON.stringify(look);
    if (looks.get(id) === key) return;
    looks.set(id, key);
    void assets.fit(look).then((fitted) => alive && looks.get(id) === key && people.get(id)!.dress(assets, fitted));
  });
  const shooter = () => people.get(state.turn.playerId)!;
  const playing = () => state.phase === "gioco";
  const mine = () => playing() && input.seen === "occhi" && input.me === state.turn.playerId;
  /** Finita la partita: la squadra che ha vinto. */
  const winners = () => state.teams[state.winner ?? (state.last?.black === "persa" ? other(state.last.side) : state.last?.side ?? 0)];

  // --- Camera ---
  const orbit = { az: 0, /** Dove sta andando a mettersi. */ to: 0, el: 0.6, far: 1, touched: -10 };
  /** Da quando la partita è finita: finché non si tocca niente, si inquadra chi ha vinto. */
  let over = 0;
  /** Quanto si sta alti a mirare, da 0 a 1. */
  let head = 0.42, clock = 0;
  const at = new THREE.Vector3(0, 2.2, 3), to = new THREE.Vector3(0, BED, 0), wantAt = new THREE.Vector3(), wantTo = new THREE.Vector3();
  let fov = 45, settle = 0, swing = 0, lastMine = false;
  const upright = () => camera.aspect < 1;
  /** In verticale si guarda per il lungo del tavolo, in orizzontale per il largo. */
  const home = () => { orbit.az = orbit.to = upright() ? -Math.PI / 2 : 0; orbit.el = upright() ? 0.72 : 0.52; };
  let was = upright();
  const shotFrom = { cue: regia.cue, dir: regia.aim.dir };

  const desire = () => {
    const wide = (deg: number) => Math.max(40, Math.min(76, radToDeg(2 * Math.atan(Math.tan(degToRad(deg / 2)) / camera.aspect))));
    if (mine()) {
      const aiming = regia.phase === "mira" || regia.phase === "colpo" || regia.phase === "prepara";
      if (aiming) Object.assign(shotFrom, { cue: regia.cue, dir: regia.aim.dir });
      const { cue, dir } = shotFrom, back = aiming ? lerp(0.5, 0.62, head) : 1.25, up = aiming ? lerp(0.26, 0.72, head) : 0.85, ahead = aiming ? lerp(0.95, 0.5, head) * (upright() ? 0.85 : 0.68) : 0.55;
      wantAt.copy(toRoom([cue[0] - dir[0] * back, cue[1] - dir[1] * back], up));
      wantTo.copy(toRoom([cue[0] + dir[0] * ahead, cue[1] + dir[1] * ahead], 0));
      return wide(40);
    }
    if (!playing() && orbit.touched < over) {
      // Sta in alto nell'inquadratura: sotto c'è il riquadro con com'è andata.
      const { x, z } = people.get(winners()[0])!.group.position, far = Math.hypot(x, z) || 1, near = upright() ? 2.5 : 2.3;
      wantTo.set(x, upright() ? 0.95 : 1.12, z);
      wantAt.set(x * (1 - near / far), 1.75, z * (1 - near / far));
      return upright() ? 52 : 46;
    }
    const f = upright() ? wide(50) : Math.max(47, wide(50)), h = 2 * Math.atan(Math.tan(degToRad(f / 2)) * camera.aspect);
    // Ci deve stare il tavolo per intero, visto da lì.
    const side = Math.abs(Math.cos(orbit.az)) * (OUT_X + 0.14) + Math.abs(Math.sin(orbit.az)) * (OUT_Z + 0.14), deep = Math.abs(Math.cos(orbit.az)) * OUT_Z + Math.abs(Math.sin(orbit.az)) * OUT_X;
    // Sugli schermi bassi il segnapunti si mangia di più: si sta un po' più lontani e si guarda più in alto.
    const low = upright() ? 0 : clamp((620 - el.clientHeight) / 250, 0, 1);
    const far = clamp((side / Math.tan(h / 2) + deep * 0.6) * orbit.far * (1 + 0.1 * low), 1.5, 4.9);
    wantTo.set(0, BED + (upright() ? -0.12 : 0.3 + 0.1 * low), 0);
    wantAt.set(Math.sin(orbit.az) * Math.cos(orbit.el), Math.sin(orbit.el), Math.cos(orbit.az) * Math.cos(orbit.el)).multiplyScalar(far).add(wantTo);
    wantAt.set(clamp(wantAt.x, -ROOM_X + 0.15, ROOM_X - 0.15), clamp(wantAt.y, 1, 2.98), clamp(wantAt.z, -ROOM_Z + 1.3, ROOM_Z - 0.15));
    return f;
  };
  const shoot = (dt: number) => {
    if (was !== upright()) { was = upright(); home(); }
    const close = mine();
    if (close !== lastMine) { lastMine = close; settle = 0; }
    settle += dt;
    // Se cambia lato gira attorno al tavolo: piano all'inizio e alla fine.
    const turn = angle(orbit.to - orbit.az);
    swing = lerp(swing, clamp(turn * 2.4, -2.1, 2.1), 1 - Math.exp(-5 * Math.min(dt, 1)));
    orbit.az = Math.abs(turn) < 0.002 ? orbit.to : angle(orbit.az + swing * Math.min(dt, 0.1));
    // Mentre si cambia punto di vista si va piano, poi la camera sta dietro alla mira.
    const rate = regia.phase === "bilie" || regia.phase === "esito" ? 2.6 : lerp(3, close ? 16 : 7, clamp((settle - 0.5) / 0.9, 0, 1)), k = dt > 5 ? 1 : 1 - Math.exp(-rate * dt);
    fov += (desire() - fov) * k;
    at.lerp(wantAt, k);
    to.lerp(wantTo, k);
    camera.position.copy(at);
    camera.lookAt(to);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    room.lamp.visible = playing() && at.y < 1.72;
  };

  // --- Omini ---
  let seats: { shooter: number; az: number } | null = null;
  /** Chi non tira si mette dove non dà fastidio, e si sposta solo se serve. */
  const arrange = () => {
    const goal = regia.phase === "mira" || regia.phase === "prepara" ? shootingSpot(regia.cue, regia.aim.dir).u : shooter().u, free = clock - orbit.touched > 0.8;
    const eye = spotOf([Math.sin(orbit.to) * 3, -Math.cos(orbit.to) * 3]).u, close = mine();
    // Chi tira non deve coprire il tavolo: la camera passa dall'altra parte.
    if (!close && free && regia.phase !== "colpo" && regia.phase !== "bilie" && Math.abs(wayTo(goal, eye)) < (upright() ? 0.75 : 1.1)) orbit.to = angle(orbit.to + Math.PI);
    if (seats && Math.abs(wayTo(seats.shooter, goal)) < 0.9 && (close || Math.abs(angle(seats.az - orbit.to)) < 1)) return;
    seats = { shooter: goal, az: orbit.to };
    const rest = order.filter((id) => id !== state.turn.playerId), spots = waitingSpots(rest.length, goal, close ? null : eye);
    // Ognuno va al posto libero più vicino.
    for (const id of rest) {
      const o = people.get(id)!;
      spots.sort((a, b) => Math.abs(wayTo(o.u, a.u)) - Math.abs(wayTo(o.u, b.u)));
      o.wait(spots.shift()!);
    }
  };
  const watch = new THREE.Vector3(), ahead = new THREE.Vector3();
  const move = (dt: number) => {
    if (regia.state !== state) {
      const turned = regia.state.turn.playerId !== state.turn.playerId;
      const was = playing();
      state = regia.state;
      if (turned) seats = null;
      if (was && !playing()) {
        over = clock;
        const won = winners();
        for (const [id, o] of people) o.play(won.includes(id) ? "esulta" : "sconfitto");
      }
    }
    if (playing()) arrange();
    const who = shooter(), close = mine(), { phase } = regia;
    if (state.phase === "gioco" && (phase === "mira" || phase === "prepara" || phase === "colpo" || (phase === "bilie" && regia.time < 0.55)))
      who.aim({ cue: phase === "bilie" ? shotFrom.cue : regia.cue, dir: regia.aim.dir, draw: regia.draw, spin: regia.aim.spin });
    else who.rise();
    if (phase === "mira" || phase === "prepara") shotFrom.cue = regia.cue;
    // Tutti guardano la bilia che corre di più.
    let best = -1;
    for (const b of regia.balls.values()) {
      const v = Math.hypot(b.wx, b.wy);
      if (v > best && !b.drop) { best = v; watch.copy(toRoom([b.x, b.y])); }
    }
    for (const [id, o] of people) {
      const me = id === state.turn.playerId;
      o.walks = !(me && close);
      o.lookAt = !playing() && winners().includes(id) ? at : me && phase === "mira" && !o.settled ? toRoom(regia.cue) : watch;
      if (me && phase === "colpo" && !o.settled) o.snap();
      o.update(dt);
      const hide = me && close && lastMine;
      o.headless = hide;
      if (hide) o.clear(at, camera.getWorldDirection(ahead));
      else o.whole();
      o.group.visible = hide ? phase === "mira" || phase === "colpo" || phase === "prepara" || regia.time < 0.25 : Math.hypot(o.group.position.x - at.x, o.group.position.z - at.z) > 0.75;
    }
  };
  regia.ready = () => shooter().settled;

  /** Com'è andato il tiro: si vede dalle facce. */
  const react = (next: BiliardoState) => {
    const r = next.last;
    if (!r || next.phase !== "gioco") return;
    for (const [id, o] of people) {
      const same = next.teams[r.side].includes(id), me = id === r.playerId;
      if (me) { if (r.foul) o.play("rabbia"); else if (r.potted.length > 1 && r.again) o.play("esulta"); else if (r.again) o.play("pugno"); else if (!r.breaking) o.play("mannaggia"); }
      else if (r.again && (same || r.potted.length > 1)) o.play("applauso");
      else if (r.foul === "bianca" && !same) o.play("pugno");
    }
  };

  // --- Nomi sopra le teste ---
  const tags = new Map<string, HTMLElement>(), v = new THREE.Vector3();
  for (const id of order) {
    const t = document.createElement("span");
    t.className = "absolute left-0 top-0 whitespace-nowrap rounded-full bg-night-950/70 px-2.5 py-0.5 text-[0.8em] font-bold text-white/85 ring-1 ring-white/15 transition-opacity data-[turn=true]:bg-gold-400 data-[turn=true]:text-night-950";
    t.textContent = nameOf(state, id);
    names.append(t);
    tags.set(id, t);
  }
  const label = () => {
    const w = el.clientWidth, h = el.clientHeight;
    for (const [id, o] of people) {
      const t = tags.get(id)!, show = o.group.visible && !(mine() && id === state.turn.playerId);
      o.face(v);
      v.y += 0.3;
      v.project(camera);
      const on = show && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      t.style.opacity = on ? "1" : "0";
      if (on) t.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -100%)`;
      t.dataset.turn = String(id === state.turn.playerId && state.phase === "gioco");
    }
  };

  const aimLine = () => {
    const show = regia.phase === "mira" && state.phase === "gioco" && input.me === state.turn.playerId, cue = regia.cue, { dir } = regia.aim;
    guide.visible = show;
    place.visible = show && !!state.hand;
    place.position.set(cue[0], BED + 0.0018, -cue[1]);
    if (!show) return;
    const { pull, spin } = regia.aim;
    // Finché la stecca è ferma si pensa a un tiro medio.
    const s = sightOf({ ...state.balls, 0: cue }, dir, { speed: speedOf(pull || 0.45), spin }), long = Math.hypot(s.at[0] - cue[0], s.at[1] - cue[1]);
    const start: Point = [cue[0] + dir[0] * R * 1.3, cue[1] + dir[1] * R * 1.3];
    if (!state.aid) {
      draw(path, start, dir, Math.min(0.35, long - R * 2.3));
      ghost.visible = out.visible = false;
      return;
    }
    draw(path, start, dir, long - R * 2.3);
    ghost.visible = true;
    ghost.position.set(s.at[0], BED + 0.0017, -s.at[1]);
    out.visible = false;
    if (s.ball !== null && s.out) {
      const [x, y] = state.balls[s.ball];
      // Di taglio la bilia parte piano: la linea si accorcia.
      draw(out, [x + s.out[0] * R * 1.2, y + s.out[1] * R * 1.2], s.out, 0.22 * Math.max(0.15, s.out[0] * dir[0] + s.out[1] * dir[1]));
    }
  };

  const pacer = createPacer(() => {
    if (view.sharpness > 0.8) {
      view.sharpness = Math.max(0.8, renderer.getPixelRatio() * 0.7);
      view.resize();
    } else if (room.beam.shadow.autoUpdate) {
      // Ombre spente senza toccare `castShadow`: quello farebbe rifare tutti i materiali, e l'immagine si fermerebbe proprio a chi va già piano.
      room.beam.shadow.autoUpdate = false;
      room.beam.shadow.intensity = 0;
    } else return false;
    return true;
  }, on.slow);
  const contextLost = (e: Event) => {
    e.preventDefault();
    if (alive) on.lost();
  };
  renderer.domElement.addEventListener("webglcontextlost", contextLost);

  view.resize();
  home();
  was = upright();
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BED + R)), hit = new THREE.Vector3(), mouse = new THREE.Vector2();
  const ready = (async () => {
    await Promise.all(order.map(async (id, i) => {
      const look = input.lookOf(nameOf(state, id), i);
      looks.set(id, JSON.stringify(look));
      const fitted = await assets.fit(look);
      if (alive) people.get(id)!.dress(assets, fitted);
    }));
    if (!alive) return;
    // Ognuno parte già al suo posto.
    for (let i = 0; i < 90; i++) { clock += 0.05; desire(); move(0.05); orbit.az = orbit.to; }
    shoot(10);
    balls.update(regia.balls, 0);
    regia.onEnd = react;
    await renderer.compileAsync(scene, camera);
    pacer.ignore(performance.now(), 2500);
  })();

  return {
    ready,
    sync(next) {
      input = next;
      dress();
    },
    frame(now, dt) {
      clock += dt;
      move(dt);
      shoot(dt);
      balls.update(regia.balls, dt);
      aimLine();
      label();
      renderer.render(scene, camera);
      pacer.frame(now);
    },
    pick(x, y) {
      const box = el.getBoundingClientRect();
      ray.setFromCamera(mouse.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return Math.abs(hit.x) < OUT_X && Math.abs(hit.z) < OUT_Z ? [hit.x, -hit.z] : null;
    },
    orbit(dx, dy) {
      if (mine()) { head = clamp(head + dy * 1.6, 0, 1); return; }
      orbit.touched = clock;
      orbit.az = orbit.to = angle(orbit.az - dx * 3.2);
      orbit.el = clamp(orbit.el + dy * 1.8, 0.22, 1.1);
    },
    zoom(k) {
      if (mine()) { head = clamp(head + (k - 1) * 0.8, 0, 1); return; }
      orbit.touched = clock;
      orbit.far = clamp(orbit.far * k, 0.45, 1.25);
    },
    sweep: () => 2 * Math.atan(Math.tan(degToRad(camera.fov / 2)) * camera.aspect) * 0.55,
    dispose() {
      alive = false;
      regia.ready = () => true;
      regia.onEnd = null;
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      for (const o of people.values()) o.dispose();
      for (const t of tags.values()) t.remove();
      for (const x of own) x.dispose();
      assets.release();
      view.dispose();
    },
  };
}
