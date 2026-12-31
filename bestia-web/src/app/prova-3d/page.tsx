"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { activePlayers, EngineError, maxSplitHands, replay, type GameEvent, type GameState } from "@/engine";
import { catalog, randomCharacter, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import type { Fan } from "@/lib/fans";
import { REACTIONS } from "@/lib/reactions";
import { Table3D, type Table3DHandle } from "@/components/tavolo3d";
import { Character3D, CLIPS, isCostume, EXPRESSIONS, type ExprId, loadAssets, type Assets, type Look } from "@/components/tavolo3d/characters3d";
import { modelsIn, type ModelBody, type ModelFace, type ModelGlasses, type ModelHair, type ModelHat } from "@/components/tavolo3d/modelled";
import { AT_TABLE } from "@/components/tavolo3d/poses";
import { createStools, createView } from "@/components/tavolo3d/stage";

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

/** I personaggi del tavolo di prova, uno per nome; chi non ne ha uno porta i vestiti di riserva. */
const PEOPLE: Record<string, CharacterConfig> = {
  Marco: { outfit: "outfit_67", hair: "hair_spettinati", hat: "hat_cerchietto_67" },
  Giulia: { costume: "costume_nun" },
  Tommaso: { outfit: "outfit_cameriere", hair: "hair_tirati_indietro", glasses: "glasses_tondi", facial: "facial_pizzetto" },
  Francesca: { costume: "costume_dinosauro" },
  Leo: { costume: "costume_lupo_lucio" },
  Pietro: { costume: "costume_gnomo", hair: "hair_short", facial: "facial_beard_short" },
  Ale: { outfit: "outfit_sindaco", hair: "hair_mossi", glasses: "glasses_sun_black", mouth: "mouth_sigaro" },
  Nico: { outfit: "outfit_boia", hat: "hat_cappuccio_boia" },
};
const NAMES = [...Object.keys(PEOPLE), "Bartolomeo Colleoni", "Sara"];
const CHARACTERS = Object.fromEntries(Object.entries(PEOPLE).map(([name, c]) => [characterKey(name), c]));
/** Chi guarda dalla platea, un nome per poltrona. */
const FANS: Fan[] = ["Zia Pina", "Beppe", "Lucia", "Il cugino di Bergamo", "Gianni", "Teresa", "Rocco", "Marta", "Ugo", "Silvia", "Dino", "Carmela"].map((name, i) => ({
  id: `platea:${i}`, name, since: i * 7, character: i % 3 === 2 ? null : (Object.values(PEOPLE)[i % 8] ?? null),
}));
const sit = (n: number): GameEvent => ({ type: "player_added", playerId: `g${n}`, name: NAMES[n] });

/** Serata finta con le regole vere del motore: al tavolo 3D arrivano gli stessi dati della vista TV. */
const START: GameEvent[] = [{ type: "game_started", baseBetCents: 30 }, ...Array.from({ length: 8 }, (_, i) => sit(i))];
function randomHand(state: GameState): GameEvent {
  const ids = activePlayers(state).map((p) => p.id).sort(() => Math.random() - 0.5), alone = Math.random() < 0.4;
  return {
    type: "hand_played",
    winners: alone ? [{ playerIds: [ids[0]], tricks: 3 }] : [{ playerIds: [ids[0]], tricks: 2 }, { playerIds: [ids[1]], tricks: 1 }],
    // Nessuna, una o due bestie: come in una serata vera, il piatto sale e poi si svuota.
    losers: ids.slice(2, 2 + Math.floor(Math.random() ** 1.6 * 3)).map((id) => [id]),
  };
}

const btn = (on: boolean) => `rounded-full px-3.5 py-2 text-sm font-bold ${on ? "bg-gold-400 text-black" : "bg-white/10 text-white"}`;
const act = "rounded-full bg-felt-600 px-3.5 py-2 text-sm font-bold text-white disabled:opacity-40";

/** Un personaggio da solo: si trascina per girarlo. */
interface Solo {
  show: (look: Look) => Promise<void>;
  play: (id: string) => void;
  face: (id: ExprId | null) => void;
  dispose: () => void;
}

function createSolo(el: HTMLElement, assets: Assets): Solo {
  const view = createView(el, () => {
    view.camera.position.set(0, 1.3, 3.5);
    view.camera.lookAt(0, 0.66, 0.1);
  });
  const { renderer, scene, camera } = view, stools = createStools(), pivot = new THREE.Group();
  pivot.add(stools.make());
  scene.add(pivot);
  let char: Character3D | null = null;
  /** Resta scelta anche quando il personaggio si rifà con un altro vestito. */
  let expression: ExprId | null = null;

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
  renderer.setAnimationLoop(() => {
    char?.update(Math.min(0.1, clock.getDelta()));
    renderer.render(scene, camera);
  });

  /** Cresce a ogni `show`: se intanto è arrivata un'altra scelta, quella vecchia non si mostra più. */
  let turn = 0;
  const stage: Solo = {
    /** Finché i pezzi si scaricano resta in scena quello di prima. */
    async show(look) {
      const mine = ++turn;
      await assets.ensure(look);
      if (mine !== turn) return;
      char?.dispose();
      char = new Character3D(assets, look);
      char.expression = expression;
      pivot.add(char.root);
    },
    play(id) { char?.play(id); },
    face(id) {
      expression = id;
      if (char) char.expression = id;
    },
    dispose() {
      turn++;
      renderer.setAnimationLoop(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      char?.dispose();
      stools.dispose();
      assets.release();
      view.dispose();
    },
  };
  if (process.env.NODE_ENV !== "production") Object.assign(window, { __stage: { ...stage, scene, camera, pivot, renderer, chars: () => (char ? [char] : []), THREE } });
  return stage;
}

/** Fotogrammi al secondo della pagina, contati una volta al secondo. */
function useFps() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let frames = 0, since = performance.now(), id = requestAnimationFrame(function tick(now) {
      frames++;
      if (now - since > 1000) {
        setFps(Math.round((frames * 1000) / (now - since)));
        frames = 0;
        since = now;
      }
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return fps;
}

export default function Prova3D() {
  const [mode, setMode] = useState<Mode>("uno");
  const [look, setLook] = useState<Look>({ body: "body_outfit_67", hair: "hair_mossi", hat: null, glasses: null, hairHex: null });
  const fps = useFps();
  const modes = (
    <div className="flex flex-wrap gap-2">
      <button className={btn(mode === "uno")} onClick={() => setMode("uno")}>Personaggio</button>
      <button className={btn(mode === "tavolo")} onClick={() => setMode("tavolo")}>Tavolo</button>
    </div>
  );
  return (
    <main className="fixed inset-0 z-40 flex flex-col bg-night-900 text-white">
      {mode === "uno" ? <OnePlayer look={look} setLook={setLook}>{modes}</OnePlayer> : <WholeTable>{modes}</WholeTable>}
      <p className="tabular absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-black/50 px-3 py-1 text-sm">{fps} fps</p>
    </main>
  );
}

/** I pulsanti sono tanti: scorrono qui dentro, così la scena resta sempre in vista. */
const Panel = ({ children }: { children: React.ReactNode }) => (
  <div className="max-h-[45%] shrink-0 space-y-2 overflow-y-auto overscroll-contain p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{children}</div>
);
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap items-center gap-2">{children}</div>;

function WholeTable({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState(START);
  const { state, history } = useMemo(() => replay(events), [events]);
  const [handle, setHandle] = useState<Table3DHandle | null>(null);
  const [people, setPeople] = useState(CHARACTERS);
  const [seatOf, setSeatOf] = useState("");
  const [note, setNote] = useState("");
  const [band, setBand] = useState(false), [dancer, setDancer] = useState(false), [prize, setPrize] = useState(false), [fans, setFans] = useState(0);
  const players = activePlayers(state), split = maxSplitHands(state);
  /** Aggiunge un evento; se il motore non lo accetta dice perché. */
  const add = (event: GameEvent) => {
    try {
      replay([...events, event]);
      setEvents([...events, event]);
      setNote("");
    } catch (e) {
      if (!(e instanceof EngineError)) throw e;
      setNote(e.message);
    }
  };
  const free = NAMES.findIndex((_, i) => !players.some((p) => p.id === `g${i}`));
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __serata: { state, history, handle, replay, setEvents, setSeatOf, setPeople } });
  }, [state, history, handle]);

  return (
    <CharacterOverrides value={people}>
      <div className="min-h-0 flex-1">
        <Table3D state={state} history={history} seatOf={seatOf || null} band={band} dancer={dancer} prize={prize} fans={FANS.slice(0, fans)} onReady={setHandle} onFail={() => setNote("Il 3D non parte su questo dispositivo.")} onSlow={() => setNote("Su questo dispositivo il 3D va a scatti.")} />
      </div>
      <Panel>
        {children}
        {note && <p className="text-sm" role="alert">{note}</p>}
        <Row>
          <button className={act} onClick={() => add(randomHand(state))}>Mano giocata</button>
          <button className={act} onClick={() => add({ type: "hand_passed" })}>Mano passata</button>
          <button className={act} onClick={() => add({ type: "round_passed" })}>Giro passato</button>
          <button className={act} onClick={() => add({ type: "misdeal" })}>Carte date male</button>
          <button className={act} disabled={!split} onClick={() => add({ type: "pot_split", hands: 2 })}>Dividi il piatto</button>
          <button className={act} disabled={events.length < 2} onClick={() => setEvents(events.slice(0, -1))}>Annulla</button>
          <button className={act} disabled={free < 0} onClick={() => add(sit(free))}>Entra uno</button>
          <button className={act} disabled={!players.length} onClick={() => add({ type: "player_left", playerId: players.at(-1)!.id })}>Esce uno</button>
          <button className={act} onClick={() => setPeople(Object.fromEntries(NAMES.map((name) => [characterKey(name), randomCharacter()])))}>Vestiti a caso</button>
        </Row>
        <Row>
          <label className="text-sm font-bold">
            Guarda{" "}
            <select className="rounded-full bg-white/10 px-3 py-2 text-white [&>option]:text-black" value={seatOf} onChange={(e) => setSeatOf(e.target.value)}>
              <option value="">da davanti</option>
              {players.map((p) => <option key={p.id} value={p.id}>dal posto di {p.name}</option>)}
            </select>
          </label>
          <button className={btn(band)} aria-pressed={band} onClick={() => setBand(!band)}>🎷 Band</button>
          <button className={btn(dancer)} aria-pressed={dancer} onClick={() => setDancer(!dancer)}>💃 Ballerina</button>
          <button className={btn(prize)} aria-pressed={prize} onClick={() => setPrize(!prize)}>🏍️ Moto in palio</button>
          <button className={btn(fans > 0)} onClick={() => setFans((fans + 1) % (FANS.length + 1))}>👀 Platea: {fans}</button>
          {REACTIONS.map((r) => (
            <button key={r.id} className={btn(false)} disabled={!handle} onClick={() => [...players, ...FANS].forEach((p) => handle?.react(p.id, r.id))}>{r.emoji} {r.label}</button>
          ))}
        </Row>
      </Panel>
    </CharacterOverrides>
  );
}

function OnePlayer({ look, setLook, children }: { look: Look; setLook: (look: Look) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useRef<Solo | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [missing, setMissing] = useState(false);
  const [face, setFace] = useState<ExprId | null>(null);

  useEffect(() => {
    let alive = true;
    loadAssets()
      .then((a) => {
        if (!alive || !ref.current) return;
        stage.current = createSolo(ref.current, a);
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
    stage.current?.show(look).then(
      () => { if (alive) setMissing(false); },
      (e) => { console.error(e); if (alive) setMissing(true); },
    );
    return () => { alive = false; };
  }, [status, look]);

  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div ref={ref} className="absolute inset-0" />
        {status !== "ready" && (
          <p className="absolute inset-0 grid place-items-center px-6 text-center" role="status">
            {status === "loading" ? "Carico i personaggi…" : "Il 3D non parte su questo dispositivo."}
          </p>
        )}
        {missing && <p className="absolute inset-x-0 bottom-3 text-center text-sm" role="alert">Un pezzo non si è scaricato. Riprova a sceglierlo.</p>}
      </div>
      <Panel>
        {children}
        <Row>
          {OUTFITS.map((o) => {
            const on = look.body === o.body;
            return (
              <button key={o.label} className={btn(on)} aria-pressed={on} onClick={() => setLook({ ...look, body: o.body, hat: isCostume(o.body) ? null : look.hat })}>{o.label}</button>
            );
          })}
        </Row>
        <Row>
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
        </Row>
        <Row>
          <button className={btn(face === null)} onClick={() => { setFace(null); stage.current?.face(null); }}>Faccia normale</button>
          {options(EXPRESSIONS).map(([id, o]) => (
            <button key={id} className={btn(face === id)} aria-pressed={face === id} onClick={() => { setFace(id); stage.current?.face(id); }}>{o.label}</button>
          ))}
        </Row>
        <Row>
          {CLIPS.filter((c) => !AT_TABLE.has(c.id)).map((c) => (
            <button key={c.id} className={btn(false)} onClick={() => stage.current?.play(c.id)}>{c.label}</button>
          ))}
        </Row>
      </Panel>
    </>
  );
}
