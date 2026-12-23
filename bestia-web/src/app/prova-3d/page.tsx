"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { catalog } from "@/lib/avatar/catalog";
import { modelsIn, type ModelBody, type ModelFace, type ModelGlasses, type ModelHair, type ModelHat } from "./modelled";
import { AT_TABLE } from "./poses";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { activePlayers, applyEvent, initialState, type GameEvent, type GameState, type HistoryEntry } from "@/engine";
import { SEAT_RADIUS, seatAngle, TableScene, type TableAction } from "./scena";
import { Character3D, CLIPS, isCostume, EXPRESSIONS, type ExprId, loadAssets, TABLE_IDLES, type Assets, type Look } from "./characters3d";

/** Un pulsante per pezzo: premuto di nuovo, lo toglie. */
const options = <T extends string>(o: Record<T, { label: string }>) => Object.entries(o) as [T, { label: string }][];

type Mode = "uno" | "tavolo";
const OUTFITS = Object.entries(modelsIn("outfit", "costume")).map(([id, o]) => ({ label: o.label, body: `body_${id}` as ModelBody }));
const MODELS = {
  hat: options(modelsIn<ModelHat>("hat")),
  face: options(modelsIn<ModelFace>("facial", "mouth")),
  glasses: options(modelsIn<ModelGlasses>("glasses")),
  hair: options(modelsIn<ModelHair>("hair")),
};
/** Gli otto del tavolo. Chi è in costume lo porta intero; niente sfondi né extra, lì ingombrano (scelte del 2026-12-23). */
const PLAYERS: Look[] = ([
  { body: "body_outfit_67", hair: "hair_spettinati", hat: "hat_cerchietto_67" },
  { body: "body_costume_nun" },
  { body: "body_outfit_cameriere", hair: "hair_tirati_indietro", glasses: "glasses_tondi", face: ["facial_pizzetto"] },
  { body: "body_costume_dinosauro" },
  { body: "body_costume_lupo_lucio" },
  { body: "body_costume_gnomo", hair: "hair_short", face: ["facial_beard_short"] },
  { body: "body_outfit_sindaco", hair: "hair_mossi", glasses: "glasses_sun_black", face: ["mouth_sigaro"] },
  { body: "body_outfit_boia", hat: "hat_cappuccio_boia" },
] satisfies (Partial<Look> & Pick<Look, "body">)[]).map((l) => ({
  hair: null, hat: null, glasses: null, hairHex: null, ...l,
}));
const SEATS = PLAYERS.length;
/** Cosa fa l'omino quando al tavolo gli succede qualcosa. */
const REACTIONS: Record<TableAction, readonly string[]> = {
  da_carte: ["gioca_carta"],
  passa: ["Sit_Finger_Wag_No"],
  vince: ["Sit_Cheer_with_Left_Hand", "Seated_Fist_Pump", "Stand_Cheer_and_Sit_Down"],
  bestia: ["Sit_Hands_on_Head_Lean_Back", "Sit_Shout_Hands_on_Mouth"],
};

/** Serata finta con le regole vere del motore: al tavolo 3D arrivano gli stessi dati che avrà la vista TV. */
type HandType = "hand_played" | "hand_passed" | "misdeal";
const HANDS: Record<HandType, { label: string }> = { hand_played: { label: "Mano giocata" }, hand_passed: { label: "Mano passata" }, misdeal: { label: "Carte date male" } };
function demoGame() {
  let state: GameState = initialState();
  let index = 0;
  const apply = (event: GameEvent): HistoryEntry => {
    const r = applyEvent(state, event);
    state = r.state;
    return { index: index++, event, outcome: r.outcome, balances: {} };
  };
  apply({ type: "game_started", baseBetCents: 30 });
  for (let i = 0; i < SEATS; i++) apply({ type: "player_added", playerId: `g${i}`, name: `Giocatore ${i + 1}` });
  return {
    state: () => state,
    seats: () => activePlayers(state).map((p) => p.id),
    hand(type: HandType) {
      if (type !== "hand_played") return apply({ type });
      const ids = activePlayers(state).map((p) => p.id).sort(() => Math.random() - 0.5);
      const alone = Math.random() < 0.4;
      return apply({
        type,
        winners: alone ? [{ playerIds: [ids[0]], tricks: 3 }] : [{ playerIds: [ids[0]], tricks: 2 }, { playerIds: [ids[1]], tricks: 1 }],
        // Nessuna, una o due bestie: come in una serata vera, il piatto sale e poi si svuota.
        losers: ids.slice(2, 2 + Math.floor(Math.random() ** 1.6 * 3)).map((id) => [id]),
      });
    },
  };
}

interface Stage {
  /** Segna una mano nella serata finta (solo al tavolo). */
  hand: (type: HandType) => void;
  show: (mode: Mode, look: Look) => Promise<void>;
  play: (id: string) => void;
  face: (id: ExprId | null) => void;
  dispose: () => void;
}

function createStage(el: HTMLElement, assets: Assets, onFps: (fps: number) => void): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0f1524");
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Riflessi morbidi su plastica, raso e metallo.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.environmentIntensity = 0.35;
  const sky = new THREE.HemisphereLight("#ffffff", "#8a7f90", 1.9);
  scene.add(sky);
  const sun = new THREE.DirectionalLight("#fff1dd", 1.9);
  sun.position.set(1.5, 3, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
  const props = new THREE.Group();
  scene.add(props);
  const pivot = new THREE.Group();
  scene.add(pivot);

  let chars: Character3D[] = [];
  let mode: Mode = "uno";
  /** Resta scelta anche quando i personaggi si rifanno (altro vestito, o tavolo). */
  let expression: ExprId | null = null;
  let table: TableScene | null = null;
  let game = demoGame();
  let elapsed = 0;

  const mesh = (g: THREE.BufferGeometry, color: string, y: number) => {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.y = y;
    return m;
  };
  const clear = () => {
    chars.forEach((c) => c.dispose());
    chars = [];
    table?.dispose();
    table = null;
    for (const g of [props, pivot]) {
      g.traverse((o) => {
        if (o instanceof THREE.Mesh && o.userData.own) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      g.clear();
    }
  };
  const stool = () => {
    // Sgabello: seduta imbottita, quattro gambe e un anello.
    const s = new THREE.Group();
    const seat = mesh(new THREE.LatheGeometry([[0, 0.455], [0.15, 0.452], [0.185, 0.435], [0.19, 0.41], [0.175, 0.395], [0, 0.39]].map(([x, y]) => new THREE.Vector2(x, y)), 32), "#7a2a24", 0);
    const bar = mesh(new THREE.TorusGeometry(0.155, 0.009, 8, 32).rotateX(Math.PI / 2), "#b98a35", 0.16);
    s.add(seat, bar);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const leg = mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.42, 10), "#4a2d1a", 0.2);
      leg.position.set(Math.cos(a) * 0.15, 0.2, Math.sin(a) * 0.15);
      leg.rotation.set(Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14);
      s.add(leg);
    }
    s.traverse((o) => { o.userData.own = true; o.castShadow = o.receiveShadow = true; });
    return s;
  };

  const frame = () => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    aim();
    camera.updateProjectionMatrix();
  };
  const aim = () => {
    const tall = Math.max(1, 1.5 / camera.aspect);
    if (mode === "uno") {
      camera.position.set(0, 1.3, 3.5);
      camera.lookAt(0, 0.66, 0.1);
    } else {
      // Giro lento attorno al tavolo, avanti e indietro.
      const a = Math.sin(elapsed * 0.13) * 0.2;
      camera.position.set(Math.sin(a) * 5 * tall, (2.25 + Math.sin(elapsed * 0.1) * 0.12) * tall, Math.cos(a) * 5 * tall);
      camera.lookAt(0, 0.78, -0.3);
    }
  };
  const ro = new ResizeObserver(frame);
  ro.observe(el);

  // Trascina per girare.
  let drag: number | null = null;
  const down = (e: PointerEvent) => { drag = e.clientX; };
  const move = (e: PointerEvent) => {
    if (drag === null) return;
    pivot.rotation.y += (e.clientX - drag) * 0.01;
    drag = e.clientX;
  };
  const up = () => { drag = null; };
  renderer.domElement.style.touchAction = "none";
  renderer.domElement.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);

  const clock = new THREE.Clock();
  let frames = 0, since = performance.now(), nextGaze = 1;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, clock.getDelta());
    for (const c of chars) c.update(dt);
    if (mode === "tavolo" && (nextGaze -= dt) < 0) {
      // Ogni tanto qualcuno si volta verso un altro giocatore (o torna a guardare il tavolo).
      nextGaze = 0.8 + Math.random() * 1.5;
      const c = chars[Math.floor(Math.random() * chars.length)];
      if (c) c.gaze = Math.random() < 0.35 ? null : (Math.random() - 0.5) * 1.6;
    }
    if (table) {
      elapsed += dt;
      table.update(dt);
      aim();
    }
    renderer.render(scene, camera);
    frames++;
    const now = performance.now();
    if (now - since > 1000) {
      onFps(Math.round((frames * 1000) / (now - since)));
      frames = 0;
      since = now;
    }
  });

  /** Cresce a ogni `show`: se intanto è arrivata un'altra scelta, quella vecchia non si mostra più. */
  let turn = 0;
  const stage = {
    /** Finché i pezzi si scaricano resta in scena quello di prima. */
    async show(m: Mode, look: Look) {
      const mine = ++turn;
      const looks = m === "uno" ? [look] : PLAYERS;
      await Promise.all(looks.map(assets.ensure));
      if (mine !== turn) return;
      clear();
      mode = m;
      if (m === "uno") {
        const c = new Character3D(assets, look);
        pivot.add(c.root, stool());
        chars = [c];
      } else {
        pivot.rotation.y = 0;
        game = demoGame();
        const { dealerId, potCents, split, baseBetCents } = game.state();
        table = new TableScene(game.seats(), { dealerId, potCents, split, betCents: baseBetCents }, (i, action) => chars[i]?.play(REACTIONS[action][Math.floor(Math.random() * REACTIONS[action].length)]));
        pivot.add(table.group);
        for (let i = 0; i < SEATS; i++) {
          const a = seatAngle(i, SEATS);
          const c = new Character3D(assets, looks[i], TABLE_IDLES[i % TABLE_IDLES.length]);
          const seat = new THREE.Group();
          // Abbastanza vicini da appoggiare le mani sul tavolo.
          seat.position.set(Math.sin(a) * SEAT_RADIUS, 0, -Math.cos(a) * SEAT_RADIUS);
          seat.rotation.y = -a;
          seat.add(c.root, stool());
          pivot.add(seat);
          c.seek(i * 1.3);
          chars.push(c);
        }
      }
      chars.forEach((c) => (c.expression = expression));
      // Al tavolo la luce la fa soprattutto la lampada.
      sky.intensity = m === "uno" ? 1.9 : 0.85;
      sun.intensity = m === "uno" ? 1.9 : 0.7;
      for (const c of chars) c.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = m === "tavolo"; });
      frame();
    },
    hand(type: HandType) { table?.play(game.hand(type)); },
    play(id: string) { chars.forEach((c) => c.play(id)); },
    face(id: ExprId | null) {
      expression = id;
      chars.forEach((c) => (c.expression = id));
    },
    dispose() {
      turn++;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      clear();
      env.dispose();
      renderer.dispose();
      el.replaceChildren();
    },
  };
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __stage: { ...stage, scene, camera, pivot, renderer, chars: () => chars, table: () => table, game: () => game.state(), THREE } });
  return stage;
}

export default function Prova3D() {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [fps, setFps] = useState(0);
  const [missing, setMissing] = useState(false);
  const [mode, setMode] = useState<Mode>("uno");
  const [face, setFace] = useState<ExprId | null>(null);
  const [look, setLook] = useState<Look>({ body: "body_outfit_67", hair: "hair_mossi", hat: null, glasses: null, hairHex: null });

  useEffect(() => {
    let alive = true;
    loadAssets()
      .then((a) => {
        if (!alive || !ref.current) return;
        stage.current = createStage(ref.current, a, setFps);
        setStatus("ready");
      })
      .catch((e) => {
        console.error(e);
        if (alive) setStatus("error");
      });
    return () => {
      alive = false;
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    let alive = true;
    stage.current?.show(mode, look).then(
      () => { if (alive) setMissing(false); },
      (e) => { console.error(e); if (alive) setMissing(true); },
    );
    return () => { alive = false; };
  }, [status, mode, look]);

  const btn = (on: boolean) => `rounded-full px-3.5 py-2 text-sm font-bold ${on ? "bg-gold-400 text-black" : "bg-white/10 text-white"}`;
  return (
    <main className="fixed inset-0 z-40 flex flex-col bg-night-900 text-white">
      <div className="relative min-h-0 flex-1">
        <div ref={ref} className="absolute inset-0" />
        {status !== "ready" && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center" role="status">
            {status === "loading" ? "Carico i personaggi…" : "Il 3D non parte su questo dispositivo."}
          </p>
        )}
        {missing && <p className="absolute inset-x-0 bottom-3 text-center text-sm" role="alert">Un pezzo non si è scaricato. Riprova a sceglierlo.</p>}
        <p className="tabular absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-black/50 px-3 py-1 text-sm">{fps} fps</p>
      </div>
      {/* I pezzi sono tanti: scorrono qui dentro, così il personaggio resta sempre in vista. */}
      <div className="max-h-[45%] shrink-0 space-y-2 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap gap-2">
          <button className={btn(mode === "uno")} onClick={() => setMode("uno")}>Personaggio</button>
          <button className={btn(mode === "tavolo")} onClick={() => { setMode("tavolo"); setLook((l) => ({ ...l })); }}>Tavolo da {SEATS}</button>
        </div>
        {mode === "tavolo" && (
          <div className="flex flex-wrap gap-2">
            {options(HANDS).map(([id, o]) => (
              <button key={id} className="rounded-full bg-felt-600 px-3.5 py-2 text-sm font-bold text-white" onClick={() => stage.current?.hand(id)}>{o.label}</button>
            ))}
          </div>
        )}
        {mode === "uno" && (
          <div className="flex flex-wrap items-center gap-2">
            {OUTFITS.map((o) => {
              const on = look.body === o.body;
              return (
                <button key={o.label} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, body: o.body, hat: isCostume(o.body) ? null : look.hat })}>{o.label}</button>
              );
            })}
          </div>
        )}
        {mode === "uno" && (
          <div className="flex flex-wrap items-center gap-2">
            {MODELS.hat.map(([id, o]) => (
              <button key={id} className={btn(look.hat === id)} aria-pressed={look.hat === id} onClick={() => setLook({ ...look, ...(isCostume(look.body) ? { body: "body_outfit_67" } : null), hat: look.hat === id ? null : id })}>{o.label}</button>
            ))}
            {MODELS.face.map(([id, o]) => {
              const on = look.face?.includes(id) ?? false;
              return (
                <button key={id} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, face: on ? look.face!.filter((d) => d !== id) : [...(look.face ?? []), id] })}>{o.label}</button>
              );
            })}
            {MODELS.glasses.map(([id, o]) => (
              <button key={id} className={btn(look.glasses === id)} aria-pressed={look.glasses === id} onClick={() => setLook({ ...look, glasses: look.glasses === id ? null : id })}>{o.label}</button>
            ))}
            {MODELS.hair.map(([id, o]) => (
              <button key={id} className={btn(look.hair === id)} aria-pressed={look.hair === id} onClick={() => setLook({ ...look, hair: look.hair === id ? null : id })}>{o.label}</button>
            ))}
            {look.hair && catalog.hairColors.map((c) => (
              <button key={c.id} aria-label={c.label} aria-pressed={look.hairHex === c.hex} onClick={() => setLook({ ...look, hairHex: c.hex })}
                className={`h-8 w-8 rounded-full ring-2 ${look.hairHex === c.hex ? "ring-gold-400" : "ring-white/20"}`} style={{ background: c.hex ?? "#7a4a33" }} />
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className={btn(face === null)} onClick={() => { setFace(null); stage.current?.face(null); }}>Faccia normale</button>
          {options(EXPRESSIONS).map(([id, o]) => (
            <button key={id} className={btn(face === id)} aria-pressed={face === id} onClick={() => { setFace(id); stage.current?.face(id); }}>{o.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {(mode === "uno" ? CLIPS.filter((c) => !AT_TABLE.has(c.id)) : CLIPS).map((c) => (
            <button key={c.id} className={btn(false)} onClick={() => stage.current?.play(c.id)}>{c.label}</button>
          ))}
        </div>
      </div>
    </main>
  );
}
