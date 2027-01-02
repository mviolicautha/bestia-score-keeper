"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/Sheet";
import { haptic } from "@/components/ui";
import { usePref } from "@/lib/prefs";
import { unlock } from "@/lib/sounds";
import { Controls, SPEEDS, type Speed } from "./comandi";
import { TEAMS, World, type Setup, type WorldEvent } from "./mondo";
import { resultOf, saveResult } from "./partita";
import { WEAPONS } from "./armi";
import { isGun, STUFF } from "./roba";
import { Ammo, Board, Extras, Feed, hudOf, Life, Score, Sight, type Hud, type Note } from "./Schermo";
import { Square3D } from "./scena3d";
import type { Scene } from "./scena3d/scena";
import type { Session } from "./rete/stanza";
import { sounds, type Place } from "./suoni";
import { TouchControls } from "./Tocchi";
import { HoldPick } from "./Regole";
import { insets, turned, useHold, useTurn, type Turn } from "./verso";

const coarse = "(pointer: coarse)";
const watchTouch = (fn: () => void) => {
  const m = window.matchMedia(coarse);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
const never = () => () => {};
const nothing = () => null;
const STREAKS: Record<number, string> = { 2: "Due di fila!", 3: "Tripletta!", 5: "Inarrestabile!", 8: "Bestiale!", 12: "Leggenda della piazza!" };
/** Il mondo avanza a passi di al massimo così tanto (secondi). */
const STEP = 1 / 60;
type Mark = { id: number; kind: "corpo" | "testa" | "fuori" };

/** Chi fa da guida nel giro libero: dove ci si trova, e la mappa. */
export interface GuideProps { world: World; touch: boolean; /** Quanto è girato lo schermo. */ turn: Turn }

/**
 * La partita a tutto schermo. Cambiando `setup` va rifatta da capo (chiave nuova). Con `net` il mondo è quello della stanza:
 * il tempo passa anche per gli altri, quindi la pausa lascia solo i comandi. Con `guide` è il giro libero: niente punti, e al loro posto la guida.
 */
export function Gioco({ exit, onExit, onAgain, ...from }: { exit: string; /** Si esce apposta. */ onExit?: () => void; onAgain: () => void } & ({ setup: Setup } | { net: Session; world: World } | { world: World; guide: ComponentType<GuideProps> })) {
  const net = "net" in from ? from.net : null;
  const [world] = useState(() => ("world" in from ? from.world : new World(from.setup))), Guide = "guide" in from ? from.guide : null, roam = !!world.setup.roam;
  const { setup } = world;
  const link = useSyncExternalStore(net?.subscribe ?? never, net?.view ?? nothing, nothing);
  const [controls] = useState(() => new Controls(world));
  const scene = useRef<Scene | null>(null);
  const [lit, setLit] = useState(false);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  /** Si gioca; se no è in pausa (o non si è ancora partiti). */
  const [going, setGoing] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<Hud>(() => hudOf(world));
  const [notes, setNotes] = useState<Note[]>([]);
  const [mark, setMark] = useState<Mark | null>(null);
  const [caption, setCaption] = useState<{ id: number; text: string } | null>(null);
  const [killer, setKiller] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [audio, setAudio] = usePref("sparatutto-suoni", "on", ["on", "off"] as const);
  const [speed, setSpeed] = usePref<Speed>("sparatutto-mira", "media", Object.keys(SPEEDS) as Speed[]);
  const touch = useSyncExternalStore(watchTouch, () => window.matchMedia(coarse).matches, () => false);
  const [hold] = useHold(), turn = useTurn(hold, touch);
  const area = useRef<HTMLDivElement>(null), hurts = useRef<HTMLDivElement>(null), red = useRef<HTMLDivElement>(null);
  const next = useRef(0);
  const over = hud.phase === "fine";

  useEffect(() => {
    controls.setSpeed(SPEEDS[speed]);
    world.setAssist(touch ? 0.05 : 0.012);
  }, [controls, world, speed, touch]);

  const place = (x: number, z: number): Place => {
    const { me } = world, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    return { near: 1 / (1 + (d / 7) ** 2), side: d < 0.5 ? 0 : (-dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw)) / d };
  };
  /** Da che parte è arrivato il colpo: un arco rosso attorno al mirino. */
  const ouch = (by: number) => {
    const box = hurts.current, { me } = world, f = world.fighters[by];
    red.current?.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 450, easing: "ease-out" });
    if (!box || by === me.id) return;
    const arc = document.createElement("span");
    const turn = me.yaw - Math.atan2(f.x - me.x, f.z - me.z);
    arc.className = "absolute -left-24 -top-24 h-48 w-48 rounded-full border-[7px] border-transparent border-t-red-500";
    arc.style.transform = `rotate(${turn}rad)`;
    box.append(arc);
    arc.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 900, easing: "ease-in" }).onfinish = () => arc.remove();
  };
  const react = (e: WorldEvent) => {
    const on = audio === "on", mine = "who" in e && e.who === world.mine, f = "who" in e ? world.fighters[e.who] : null;
    if (e.type === "sparo") { if (on) sounds.shot(e.weapon, mine ? { near: 0.8, side: 0 } : place(f!.x, f!.z)); }
    else if (e.type === "scoppio") { if (on) sounds.boom(place(e.at[0], e.at[2])); }
    else if (e.type === "colpito") {
      if (mine) { if (on) sounds.ouch(); haptic(25); ouch(e.by); }
      else if (e.by === world.mine) { if (on) sounds.hit(e.head); setMark({ id: next.current++, kind: e.head ? "testa" : "corpo" }); }
    } else if (e.type === "fuori") {
      const note: Note = { id: next.current++, by: e.by === e.who ? null : world.fighters[e.by].name, who: f!.name, weapon: e.weapon, head: e.head, mine: mine || e.by === world.mine };
      setNotes((list) => [...list.slice(-3), note]);
      if (mine) { if (on) sounds.out(); haptic(80); setKiller(note.by); }
      else if (e.by === world.mine) {
        if (on) sounds.kill();
        setMark({ id: next.current++, kind: "fuori" });
        setCaption({ id: next.current++, text: STREAKS[world.me.streak] ?? `${f!.name} è fuori${e.head ? ": in testa!" : ""}` });
      }
    } else if (e.type === "entra") { if (mine) { controls.face(f!.yaw); setKiller(null); } }
    else if (e.type === "preso") {
      if (!mine) return;
      if (on) sounds.pick(!isGun(e.what) && e.what !== "colpi" && e.what !== "giubbotto");
      setCaption({ id: next.current++, text: STUFF[e.what].says });
    } else if (e.type === "via") { if (on) sounds.go(); setCaption({ id: next.current++, text: roam ? "Buon giro!" : "Via!" }); }
    else if (e.type === "fine") {
      saveResult(world);
      const r = resultOf(world);
      if (on) sounds[r === "persa" ? "lose" : "win"]();
      controls.release();
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (mine && on) {
      if (e.type === "ricarica") sounds.reload(WEAPONS[f!.weapon].reload);
      else if (e.type === "vuoto") sounds.empty();
      else if (e.type === "capriola") sounds.roll();
    }
  };

  // --- Il tempo che passa ---
  const shown = useRef("");
  const tick = useEffectEvent((now: number, dt: number) => {
    const live = (going || !!net) && !failed, before = Math.ceil(world.clock), events: WorldEvent[] = [];
    if (live && net) events.push(...net.play(now, dt, controls.intent()));
    else if (live && world.phase !== "fine") {
      const steps = Math.max(1, Math.ceil(dt / STEP)), want = controls.intent();
      for (let i = 0; i < steps; i++) {
        world.step(dt / steps, want);
        // Capriola, ricarica e cambio arma valgono solo per il primo passo.
        want.roll = want.reload = false;
        want.swap = null;
      }
      events.push(...world.take());
    }
    if (live && world.phase === "via" && Math.ceil(world.clock) !== before && audio === "on") sounds.tick();
    events.forEach(react);
    if (live || world.phase === "fine") scene.current?.frame(now, dt, events);
    const h = hudOf(world), key = JSON.stringify(h);
    if (key !== shown.current) { shown.current = key; setHud(h); }
  });
  const broken = useEffectEvent(() => setFailed(true));
  useEffect(() => {
    let id = 0, last = performance.now();
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      try {
        tick(now, dt);
      } catch (e) {
        console.error(e);
        cancelAnimationFrame(id);
        broken();
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setNotes((n) => n.slice(1)), 4200);
    return () => clearTimeout(t);
  }, [notes]);
  useEffect(() => {
    const t = setTimeout(() => setCaption(null), 1500);
    return () => clearTimeout(t);
  }, [caption]);

  useEffect(() => {
    if (slow !== "ora") return;
    const t = setTimeout(() => setSlow("già detto"), 7000);
    return () => clearTimeout(t);
  }, [slow]);

  // --- Mouse e tastiera ---
  const pause = useEffectEvent(() => {
    controls.release();
    setGoing(false);
  });
  // --- Con gli altri ---
  const lights = (s: Scene | null) => {
    scene.current = s;
    setLit(!!s);
    net?.setLit(!!s);
    // Dal telefono si è già toccato «Via»: si parte senza chiedere altro. Con il mouse serve un clic per prenderlo.
    if (s && net && touch && !started) { setStarted(true); setGoing(true); }
  };
  const mineNow = link?.ready ?? true;
  useEffect(() => { if (net && mineNow) controls.face(world.me.yaw); }, [net, mineNow, controls, world]);
  const away = (link?.room?.match?.players ?? []).filter((p) => p.seat && !link!.here.includes(p.seat)).map((p) => p.name).join(", ");
  const say = !link ? "" : link.holding ? "Aspettiamo che siano tutti in piazza…" : !mineNow ? "Riprendo il tuo personaggio…" : !link.up && link.here.length < 2 ? "Senza rete: mi ricollego…" : away && `${away}: per ora gioca il computer`;
  const resume = () => {
    void unlock();
    setStarted(true);
    setGoing(true);
    setCount((n) => n + 1);
    // Il mouse resta nella piazza; dove il browser non vuole si gioca lo stesso, finché il puntatore sta sullo schermo.
    if (!touch) void Promise.resolve(area.current?.requestPointerLock?.()).catch(() => {});
  };
  useEffect(() => {
    if (!going || over) return;
    let locked = document.pointerLockElement !== null;
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (on && (e.code === "Escape" || e.code === "KeyP")) return pause();
      if (controls.key(e.code, on && !e.repeat) || (on && e.code === "Tab")) e.preventDefault();
    };
    const [down, up] = [key(true), key(false)];
    const move = (e: PointerEvent) => { if (e.pointerType === "mouse") controls.look(...turned(turn, e.movementX, e.movementY), false); };
    const press = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button === 0 && area.current?.contains(e.target as Node)) controls.trigger(true); };
    const release = (e: PointerEvent) => { if (e.pointerType === "mouse") controls.trigger(false); };
    const wheel = (e: WheelEvent) => controls.cycle(e.deltaY > 0 ? 1 : -1);
    // Uscire dal blocco del mouse (Esc) è la pausa.
    const lock = () => { if (document.pointerLockElement) locked = true; else if (locked) pause(); };
    const hide = () => { if (document.hidden) pause(); };
    const blur = () => pause();
    const list: [EventTarget, string, EventListener][] = [
      [window, "keydown", down as EventListener], [window, "keyup", up as EventListener], [window, "pointermove", move as EventListener], [window, "pointerdown", press as EventListener],
      [window, "pointerup", release as EventListener], [window, "wheel", wheel as EventListener], [window, "blur", blur], [document, "pointerlockchange", lock], [document, "visibilitychange", hide],
    ];
    for (const [on, type, fn] of list) on.addEventListener(type, fn, type === "wheel" ? { passive: true } : undefined);
    return () => { for (const [on, type, fn] of list) on.removeEventListener(type, fn); };
  }, [going, over, controls, turn]);

  const mode = setup.mode, playing = going && !over, result = over ? resultOf(world) : null;
  return (
    // Girato, sta sopra alla fascia dell'orologio: lì c'è un fianco della piazza.
    <main className={`fixed inset-0 select-none overflow-hidden bg-night-950 text-white [container-type:size] [-webkit-touch-callout:none] ${turn ? "z-[46]" : "z-40"}`} onContextMenu={(e) => e.preventDefault()}>
      <div data-giro={turn} className={`absolute [container:piazza/size] ${turn ? "left-1/2 top-1/2 h-[100cqw] w-[100cqh]" : "inset-0"}`} style={{ ...insets(turn), transform: turn ? `translate(-50%, -50%) rotate(${turn}deg)` : undefined }}>
      <div ref={area} className={`absolute inset-0 ${playing && !touch ? "cursor-none" : ""}`}>
        {!failed && <Square3D world={world} onScene={lights} onFail={() => setFailed(true)} onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))} />}
      </div>
      <div ref={red} aria-hidden className="pointer-events-none absolute inset-0 opacity-0 shadow-[inset_0_0_140px_40px_rgba(220,20,20,.85)]" />

      {lit && started && !over && (
        <>
          {playing && touch && <TouchControls controls={controls} rest={hud.tired} turn={turn} />}
          {hud.out <= 0 && <Sight hud={hud} mark={mark} />}
          <div ref={hurts} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2" />
          <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-1.5 p-2 pt-[max(0.5rem,var(--st))]">
            {Guide ? <Guide world={world} touch={touch} turn={turn} /> : <Score hud={hud} mode={mode} goal={setup.goal} />}
            {/* Largo c'è posto: la vita di fianco alla pausa, le armi in basso tra i due pollici. */}
            {touch && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 wide:contents">
                <div className="flex flex-wrap items-center gap-1.5 wide:absolute wide:left-[calc(max(0.5rem,var(--sl))+3.25rem)] wide:top-[calc(max(0.5rem,var(--st))+0.2rem)]"><Life hp={hud.hp} slim /><Extras hud={hud} /></div>
                <div className="wide:fixed wide:bottom-[max(0.5rem,var(--sb))] wide:left-[calc(max(1.5rem,var(--sl))+7.5rem)] wide:right-[calc(max(1.25rem,var(--sr))+11.5rem)] wide:flex wide:justify-center"><Ammo hud={hud} onPick={(id) => controls.swap(id)} /></div>
              </div>
            )}
          </header>
          <button type="button" aria-label={net ? "Menu" : "Pausa"} onClick={() => { controls.release(); if (document.pointerLockElement) document.exitPointerLock(); setGoing(false); }} className="absolute left-[max(0.5rem,var(--sl))] top-[max(0.5rem,var(--st))] grid h-11 w-11 place-items-center rounded-2xl bg-night-950/70 ring-1 ring-white/10 outline-none focus-visible:ring-4 focus-visible:ring-gold-400">
            <Pause size={20} />
          </button>
          <div className={`pointer-events-none absolute right-[max(0.5rem,var(--sr))] ${touch ? (roam ? "top-[max(13.5rem,calc(var(--st)+13rem))] wide:top-[max(8.25rem,calc(var(--st)+7.75rem))]" : "top-[max(6.75rem,calc(var(--st)+6.25rem))] wide:top-[max(0.5rem,var(--st))]") : roam ? "top-52" : "top-3"}`}><Feed notes={notes} /></div>
          {!touch && (
            <footer className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between">
              <div className="flex items-center gap-1.5"><Life hp={hud.hp} /><Extras hud={hud} /></div>
              <Ammo hud={hud} onPick={(id) => controls.swap(id)} />
            </footer>
          )}
          {hud.phase === "via" && playing && !roam && (
            <div className="pointer-events-none absolute inset-x-0 top-[24%] text-center wide:top-[16%]">
              <p className="mx-auto w-fit rounded-full bg-night-950/60 px-3 py-0.5 text-sm font-bold text-white/85">{mode === "squadre" ? <>Sei con le <b style={{ color: TEAMS[world.me.team].color }}>{TEAMS[world.me.team].name}</b></> : "Tutti contro tutti"} · si vince a {setup.goal}</p>
              <p key={hud.clock} className="animate-pop-in text-7xl font-black text-gold-400 wide:text-5xl drop-shadow-lg motion-reduce:animate-none">{hud.clock}</p>
            </div>
          )}
          {say && !over && <p role="status" className="pointer-events-none absolute inset-x-4 top-[20%] mx-auto w-fit rounded-full bg-night-950/75 px-4 py-1.5 text-center text-sm font-bold">{say}</p>}
          {caption && hud.out <= 0 && <p key={caption.id} role="status" className="pointer-events-none absolute inset-x-4 top-[27%] animate-pop-in text-center text-xl font-black drop-shadow-[0_2px_4px_rgba(0,0,0,.8)] motion-reduce:animate-none">{caption.text}</p>}
          {hud.out > 0 && (
            <div className="pointer-events-none absolute inset-x-4 top-[26%] mx-auto w-fit rounded-2xl bg-night-950/75 px-6 py-3 text-center ring-1 ring-loss/40">
              <p className="text-lg font-black">{killer ? `Ti ha fatto fuori ${killer}` : "Ti sei fatto fuori da solo"}</p>
              <p className="text-sm text-white/70">Rientri tra {hud.out}…</p>
            </div>
          )}
          {slow === "ora" && playing && (
            <div role="status" className="absolute inset-x-2 top-32 z-10 mx-auto flex max-w-sm items-center gap-1 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-sm ring-1 ring-white/15">
              <span className="flex-1">{roam ? "Va a scatti: con meno gente in giro va meglio." : "Va a scatti: con meno giocatori va meglio."}</span>
              <button type="button" onClick={() => setSlow("già detto")} className="min-h-11 rounded-full px-3 font-bold text-gold-400">Ho capito</button>
            </div>
          )}
        </>
      )}

      {lit && !going && !over && (
        <section aria-label={started ? (net ? "Menu" : "Pausa") : "Si comincia"} className="absolute inset-0 grid place-items-center overflow-y-auto bg-black/55 py-[max(1rem,var(--st),var(--sb))] pl-[max(1rem,var(--sl))] pr-[max(1rem,var(--sr))]">
          <div className="w-full max-w-md rounded-3xl bg-night-900/95 p-5 shadow-2xl ring-1 ring-white/10 wide:grid wide:max-w-3xl wide:p-4 wide:grid-cols-2 wide:items-start wide:gap-x-6">
           <div>
            <h1 className="text-center text-2xl font-black">{started ? (net ? "Sei fermo" : "Pausa") : roam ? "In giro per Camucia" : mode === "squadre" ? "Spade contro Coppe" : "Tutti contro tutti"}</h1>
            <Button autoFocus className="mt-4 flex w-full items-center justify-center gap-2 py-4 text-lg wide:mt-3 wide:py-3" onClick={resume}><Play size={20} /> {started ? "Riprendi" : roam ? "Si parte!" : "In piazza!"}</Button>
            {net && <p className="mt-3 text-center text-sm text-white/60">{started ? "Gli altri vanno avanti: se ti trovano ti fanno fuori." : "Gli altri sono già in piazza."}</p>}
            <fieldset className="mt-4">
              <legend className="text-sm text-white/60">Velocità della mira</legend>
              <div className="mt-1 grid grid-cols-3 gap-2">
                {(Object.keys(SPEEDS) as Speed[]).map((id) => <button key={id} type="button" aria-pressed={speed === id} onClick={() => setSpeed(id)} className={`rounded-xl py-2.5 text-sm font-bold capitalize ${speed === id ? "bg-gold-400 text-night-950" : "bg-night-700"}`}>{id}</button>)}
              </div>
            </fieldset>
            {touch && <HoldPick className="mt-4" />}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={audio === "on"} onClick={() => setAudio(audio === "on" ? "off" : "on")} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-night-700 px-3 text-sm font-bold">{audio === "on" ? <Volume2 size={18} /> : <VolumeX size={18} />} {audio === "on" ? "Suoni accesi" : "Suoni spenti"}</button>
              <Link href={exit} onClick={onExit} className="grid min-h-12 place-items-center rounded-2xl bg-night-700 px-3 text-sm font-bold">{!started ? "Indietro" : link && link.here.length > 1 ? "Abbandona" : "Termina"}</Link>
            </div>
           </div>
           <div>
            {started && count > 0 && world.fighters.length > 1 ? <div className="mt-4 wide:mt-0"><Board hud={hud} mode={mode} /></div> : null}
            <Help touch={touch} roam={roam} />
           </div>
          </div>
        </section>
      )}

      {over && (
        <section aria-label="Fine della partita" className="absolute inset-x-3 bottom-[max(0.75rem,var(--sb))] mx-auto flex max-h-[62cqh] max-w-md animate-pop-in flex-col rounded-3xl bg-night-900/95 p-5 shadow-2xl ring-1 ring-gold-400/40 motion-reduce:animate-none wide:left-auto wide:right-[max(0.75rem,var(--sr))] wide:max-h-[94cqh] wide:w-[min(46cqw,26rem)] wide:p-4">
          <h1 className={`text-center text-3xl font-black ${result === "vinta" ? "text-gold-400" : ""}`}>{result === "vinta" ? "Hai vinto!" : result === "pari" ? "Pari!" : mode === "squadre" ? `Vincono le ${TEAMS[world.me.team === 0 ? 1 : 0].name}` : `Vince ${hud.rows[0].name}`}</h1>
          {/* Scorre solo il tabellone: i tasti restano sempre in vista. */}
          <div className="mt-3 min-h-0 overflow-y-auto wide:mt-2"><Board hud={hud} mode={mode} /></div>
          <Button className="mt-4 w-full shrink-0 wide:mt-3 wide:py-2.5" onClick={onAgain}>Rivincita</Button>
          {net ? (
            <div className="mt-2 grid shrink-0 grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => net.end()}>Alla stanza</Button>
              <Link href={exit} onClick={onExit} className="grid place-items-center rounded-2xl bg-night-600 px-4 text-center font-bold">Esci</Link>
            </div>
          ) : (
            <div className="mt-2 grid shrink-0 grid-cols-[3fr_2fr] gap-2">
              <Link href={exit} className="grid min-h-12 place-items-center rounded-2xl bg-night-600 px-2 text-center font-bold wide:min-h-11 wide:text-sm">Cambia giocatori</Link>
              <Link href="/" className="grid min-h-12 place-items-center rounded-2xl bg-night-600 px-2 text-center font-bold wide:min-h-11 wide:text-sm">Esci</Link>
            </div>
          )}
        </section>
      )}

      {failed && (
        <section className="absolute inset-0 grid place-items-center bg-night-950 p-6 text-center">
          <div>
            <p className="text-lg font-bold">Il 3D non va su questo dispositivo</p>
            <p className="mt-2 text-white/60">Lo sparatutto si gioca solo in 3D: prova a chiudere le altre app o usa un altro telefono.</p>
            <Link href={exit} onClick={onExit} className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">Torna indietro</Link>
          </div>
        </section>
      )}
      </div>
    </main>
  );
}

function Help({ touch, roam }: { touch: boolean; roam: boolean }) {
  const rows = touch
    ? [["Pollice sinistro", "ci si muove"], ["Pollice destro", "si guarda attorno"], ["Tasto rosso", "spara; trascinalo per mirare"], ["Tasto col vento", "capriola: schivi i colpi"]]
    : [["W A S D", "ci si muove"], ["Mouse", "si mira, clic per sparare"], ["Spazio", "capriola"], ["R", "ricarica"], ["1-4 o rotella", "cambia arma"], ["Esc", "pausa"]];
  return (
    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt className="font-bold text-gold-400">{k}</dt><dd className="text-white/75">{v}</dd></div>)}
      {roam && <><dt className="font-bold text-gold-400">{touch ? "Mappa in alto" : "M"}</dt><dd className="text-white/75">{touch ? "toccala per vedere tutto il paese" : "tutto il paese sulla mappa"}</dd></>}
      <dd className="col-span-2 mt-1 text-white/55">{roam ? "Vai dritto per un po' e ti metti a correre. In giro ci sono armi, colpi e giubbotti, e davanti ai locali panini, pizze, gelati e caffè." : "Le armi migliori e i panini (+50 vita) si raccolgono in piazza. In testa si fa più male."}</dd>
    </dl>
  );
}
