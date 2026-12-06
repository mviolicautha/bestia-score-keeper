"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { catalog } from "@/lib/avatar/catalog";
import { CARDS, type CardId } from "./proceduralCards";
import { Character3D, CLIPS, DECALS, EXPRESSIONS, type ExprId, ALL_GLASSES, ALL_HAIRS, ALL_HATS, FLOOR, IDLES, loadAssets, SKINS, type Assets, type Look } from "./characters3d";

type Mode = "uno" | "tavolo";
const SEATS = 8;
const OUTFITS: { label: string; body: Look["body"]; skin: Look["skin"] }[] = [
  ...SKINS.map((s) => ({ label: s.label, body: s.body, skin: s.id })),
  { label: "Completo", body: "body_suit", skin: null },
  { label: "Giubbotto", body: "body_giubbotto", skin: null },
  { label: "Muscoli", body: "body_muscoli", skin: null },
  { label: "Tunica", body: "body_tunica", skin: null },
  { label: "Suora", body: "body_suora", skin: null },
  { label: "Grigia", body: "body_base", skin: null },
];
const HEADS: Pick<Look, "hair" | "hat" | "glasses" | "decals" | "back" | "extra">[] = [
  { hair: "hair", hat: "hat_d", glasses: null, decals: ["facial_beard_short"] },
  { hair: "hair_long", hat: "hat", glasses: null, back: "back_dragon_wings" },
  { hair: "hair", hat: null, glasses: "glasses_sun_black", decals: ["facial_mustache_big", "mouth_cigarette"] },
  { hair: null, hat: null, glasses: "glasses_sun_black" },
  { hair: null, hat: "hat_lupo", glasses: null },
  { hair: "hair_long", hat: "hat_straw_hat", glasses: null },
  { hair: "hair", hat: "hat_flat_cap", glasses: null },
  { hair: null, hat: "hat_velo", glasses: null, extra: "extra_pig" },
];
/** Un pulsante per pezzo: premuto di nuovo, lo toglie. */
const options = <T extends string>(o: Record<T, { label: string }>) => Object.entries(o) as [T, { label: string }][];
const SEATED = CLIPS.filter((c) => c.id !== FLOOR);
const GESTURES = SEATED.filter((c) => !IDLES.includes(c.id));

interface Stage {
  show: (mode: Mode, look: Look) => void;
  play: (id: string) => void;
  face: (id: ExprId | null) => void;
  dispose: () => void;
}

function createStage(el: HTMLElement, assets: Assets, onFps: (fps: number) => void): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#141b2b");
  scene.add(new THREE.HemisphereLight("#ffffff", "#8a7f90", 2.3));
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
  let soloStool: THREE.Mesh | null = null;

  const mesh = (g: THREE.BufferGeometry, color: string, y: number) => {
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    m.position.y = y;
    return m;
  };
  const clear = () => {
    chars.forEach((c) => c.dispose());
    chars = [];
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
    const s = mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.45, 24), "#5a3b26", 0.225);
    s.userData.own = true;
    return s;
  };

  const frame = () => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const tall = Math.max(1, 1.5 / camera.aspect);
    if (mode === "uno") {
      camera.position.set(0, 1.3, 3.5);
      camera.lookAt(0, 0.66, 0.1);
    } else {
      camera.position.set(0, 2.3 * tall, 5.2 * tall);
      camera.lookAt(0, 0.6, -0.3);
    }
    camera.updateProjectionMatrix();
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
  let frames = 0, since = performance.now(), nextEvent = 3, nextGaze = 1;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(0.1, clock.getDelta());
    for (const c of chars) c.update(dt);
    if (mode === "uno" && soloStool) soloStool.visible = chars[0]?.playing !== FLOOR;
    if (mode === "tavolo" && (nextGaze -= dt) < 0) {
      // Ogni tanto qualcuno si volta verso un altro giocatore (o torna a guardare il tavolo).
      nextGaze = 0.8 + Math.random() * 1.5;
      const c = chars[Math.floor(Math.random() * chars.length)];
      if (c) c.gaze = Math.random() < 0.35 ? null : (Math.random() - 0.5) * 1.6;
    }
    if (mode === "tavolo" && (nextEvent -= dt) < 0) {
      nextEvent = 2.5;
      chars[Math.floor(Math.random() * chars.length)]?.play(GESTURES[Math.floor(Math.random() * GESTURES.length)].id);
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

  const stage = {
    show(m: Mode, look: Look) {
      clear();
      mode = m;
      if (m === "uno") {
        const c = new Character3D(assets, look);
        soloStool = stool();
        pivot.add(c.root, soloStool);
        chars = [c];
      } else {
        pivot.rotation.y = 0;
        const felt = mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 64), "#17643c", 0.72);
        const rim = mesh(new THREE.CylinderGeometry(1.24, 1.2, 0.07, 64), "#6b4226", 0.7);
        const leg = mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.68, 24), "#4a2d1a", 0.34);
        for (const o of [felt, rim, leg]) { o.userData.own = true; pivot.add(o); }
        for (let i = 0; i < SEATS; i++) {
          const a = ((i / (SEATS - 1)) * 2 - 1) * 1.95;
          const hex = catalog.hairColors[i % catalog.hairColors.length]?.hex ?? null;
          const c = new Character3D(assets, { ...OUTFITS[i % OUTFITS.length], ...HEADS[i % HEADS.length], hairHex: hex }, IDLES[(i >> 1) % IDLES.length]);
          const seat = new THREE.Group();
          seat.position.set(Math.sin(a) * 1.78, 0, -Math.cos(a) * 1.78);
          seat.rotation.y = -a;
          seat.add(c.root, stool());
          pivot.add(seat);
          c.seek(i * 1.3);
          chars.push(c);
        }
      }
      frame();
    },
    play(id: string) { chars.forEach((c) => c.play(id)); },
    face(id: ExprId | null) { chars.forEach((c) => (c.expression = id)); },
    dispose() {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      clear();
      renderer.dispose();
      el.replaceChildren();
    },
  };
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __stage: { ...stage, scene, camera, pivot, renderer, chars: () => chars, THREE } });
  return stage;
}

export default function Prova3D() {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [fps, setFps] = useState(0);
  const [mode, setMode] = useState<Mode>("uno");
  const [face, setFace] = useState<ExprId | null>(null);
  const [look, setLook] = useState<Look>({ body: "body_base", skin: "palermo", hair: "hair", hat: null, glasses: null, hairHex: null });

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
    if (status === "ready") stage.current?.show(mode, look);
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
        <p className="tabular absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-black/50 px-3 py-1 text-sm">{fps} fps</p>
      </div>
      <div className="space-y-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex flex-wrap gap-2">
          <button className={btn(mode === "uno")} onClick={() => setMode("uno")}>Personaggio</button>
          <button className={btn(mode === "tavolo")} onClick={() => setMode("tavolo")}>Tavolo da {SEATS}</button>
        </div>
        {mode === "uno" && (
          <div className="flex flex-wrap items-center gap-2">
            {OUTFITS.map((o) => {
              const on = look.body === o.body && look.skin === o.skin;
              return (
                <button key={o.label} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, body: o.body, skin: o.skin })}>{o.label}</button>
              );
            })}
          </div>
        )}
        {mode === "uno" && (
          <div className="flex flex-wrap items-center gap-2">
            {options(ALL_HATS).map(([id, o]) => (
              <button key={id} className={btn(look.hat === id)} aria-pressed={look.hat === id} onClick={() => setLook({ ...look, hat: look.hat === id ? null : id })}>{o.label}</button>
            ))}
            {options(CARDS).map(([id, o]) => {
              const slot = id.startsWith("back_") ? "back" : "extra";
              const on = look[slot] === id;
              return (
                <button key={id} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, [slot]: on ? null : (id as CardId) })}>{o.label}</button>
              );
            })}
            {options(DECALS).map(([id, o]) => {
              const on = look.decals?.includes(id) ?? false;
              return (
                <button key={id} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, decals: on ? look.decals!.filter((d) => d !== id) : [...(look.decals ?? []), id] })}>{o.label}</button>
              );
            })}
            {options(ALL_GLASSES).map(([id, o]) => (
              <button key={id} className={btn(look.glasses === id)} aria-pressed={look.glasses === id} onClick={() => setLook({ ...look, glasses: look.glasses === id ? null : id })}>{o.label}</button>
            ))}
            {options(ALL_HAIRS).map(([id, o]) => (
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
          {(mode === "uno" ? CLIPS : SEATED).map((c) => (
            <button key={c.id} className={btn(false)} onClick={() => stage.current?.play(c.id)}>{c.label}</button>
          ))}
        </div>
      </div>
    </main>
  );
}
