"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Music2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/Sheet";
import { haptic } from "@/components/ui";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { usePref } from "@/lib/prefs";
import { unlock } from "@/lib/sounds";
import { Controls } from "./comandi";
import { ENGINES, sparkOf, World, type Setup, type WorldEvent } from "./mondo";
import { ITEMS } from "./oggetti";
import { dropRace, saveRace, saveResult } from "./partita";
import { TRACKS } from "./piste";
import { portraits } from "./ritratti";
import { clockOf, hudOf, ItemSlot, MiniMap, Results, type Hud } from "./Schermo";
import { Track3D } from "./scena3d";
import type { Scene } from "./scena3d/scena";
import { Motor, Music, sounds, type Place } from "./suoni";
import { TouchControls } from "./Tocchi";

const coarse = "(pointer: coarse)";
const watchTouch = (fn: () => void) => {
  const m = window.matchMedia(coarse);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
/** La gara avanza a passi di al massimo così tanto (secondi). */
const STEP = 1 / 60;
/** Ogni quanto si mette via la gara (millisecondi). */
const KEEP = 2000;
const TURBO = ["", "Turbo!", "Turbone!", "Turbo bestiale!"];
type Turnable = ScreenOrientation & { lock?: (how: string) => Promise<void> };

/** La gara a tutto schermo, in verticale o in orizzontale. Cambiando `setup` va rifatta da capo (chiave nuova). Con `saved` si riprende una gara interrotta. */
export function Gioco({ setup, saved = null, exit, onAgain }: { setup: Setup; saved?: World | null; exit: string; onAgain: () => void }) {
  const [world] = useState(() => saved ?? new World(setup));
  const [controls] = useState(() => new Controls(world));
  const [motor] = useState(() => new Motor()), [music] = useState(() => new Music());
  const scene = useRef<Scene | null>(null);
  const [lit, setLit] = useState(false);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  const [going, setGoing] = useState(false);
  const [started, setStarted] = useState(!!saved), [back, setBack] = useState(!!saved);
  const [hud, setHud] = useState<Hud>(() => hudOf(world));
  const [caption, setCaption] = useState<{ id: number; text: string } | null>(null);
  const [record, setRecord] = useState({ lap: false, total: false });
  const [audio, setAudio] = usePref("kart-suoni", "on", ["on", "off"] as const);
  const [tune, setTune] = usePref("kart-musica", "on", ["on", "off"] as const);
  const touch = useSyncExternalStore(watchTouch, () => window.matchMedia(coarse).matches, () => false);
  const lines = useRef<HTMLDivElement>(null), flash = useRef<HTMLDivElement>(null), next = useRef(0), level = useRef(0);
  const over = hud.phase === "fine", alone = world.karts.length < 2;
  /** Le facce della classifica si preparano mentre si legge il cartello iniziale. */
  const [faces, setFaces] = useState<(string | null)[]>([]), lookup = useCharacterLookup();
  const meet = useEffectEvent(() => portraits(world.karts.map((k) => lookup(k.name))));
  useEffect(() => {
    if (!lit || alone) return;
    let alive = true;
    void meet().then((f) => alive && setFaces(f));
    return () => { alive = false; };
  }, [lit, alone]);
  /** La classifica aspetta che si sia visto l'arrivo (e che il pollice lasci i comandi). */
  const [listed, setListed] = useState(false);

  useEffect(() => { controls.setAuto(touch); }, [controls, touch]);
  useEffect(() => () => { motor.stop(); music.stop(); }, [motor, music]);
  useEffect(() => {
    // L'app installata sta in verticale: qui si può girare come si vuole, e uscendo torna com'era.
    const o = window.screen?.orientation as Turnable | undefined;
    void Promise.resolve().then(() => o?.lock?.("any")).catch(() => {});
    return () => { try { o?.unlock?.(); } catch { /* il browser non lo permette: resta com'è */ } };
  }, []);

  const say = (text: string) => setCaption({ id: next.current++, text });
  const place = (x: number, z: number): Place => {
    const { me } = world, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    return { near: 1 / (1 + (d / 9) ** 2), side: d < 0.5 ? 0 : (-dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw)) / d };
  };
  const react = (e: WorldEvent) => {
    const on = audio === "on", k = "who" in e ? world.karts[e.who] : null, mine = k === world.me, from = k && !mine ? place(k.x, k.z) : undefined;
    if (e.type === "via") { if (on) sounds.go(); say("Via!"); }
    else if (e.type === "turbo") { if (!mine) return; if (on) sounds.boost(e.level); haptic(15); if (e.why === "partenza") say("Partenza a razzo!"); else if (e.why === "derapata") say(TURBO[e.level]); }
    else if (e.type === "giro") {
      if (!mine || e.lap >= setup.laps) return;
      const last = e.lap === setup.laps - 1;
      if (on) sounds[last ? "last" : "lap"]();
      say(last ? "Ultimo giro!" : `${clockOf(e.time)}${e.best && e.lap > 1 ? ", il migliore" : ""}`);
    }
    else if (e.type === "cassa") { if (on) sounds.crate(from); if (mine) haptic(15); }
    else if (e.type === "pronto") { if (mine) { if (on) sounds.ready(); say(ITEMS[e.item].label); } }
    else if (e.type === "usa") { if (on) sounds.use(e.item, from); if (!mine && e.item === "autovelox" && world.me.place < k!.place) return; }
    else if (e.type === "saltello") { if (mine && on) sounds.hop(); }
    else if (e.type === "acrobazia") { if (mine) { if (on) sounds.trick(); say("Acrobazia!"); } }
    else if (e.type === "atterra") { if (mine && on) sounds.land(e.hard); }
    else if (e.type === "botto") { if (on) sounds.crash(e.hard, from); if (mine && e.hard > 0.4) haptic(30); }
    else if (e.type === "urto") { if (on && (mine || e.other === world.mine)) sounds.crash(0.2); }
    else if (e.type === "frontale") {
      const ours = mine || e.other === world.mine;
      if (on) sounds.crash(e.hard, ours ? undefined : from);
      if (ours) { haptic(90); say(`Frontale con ${world.karts[mine ? e.other : e.who].name}!`); }
    }
    else if (e.type === "colpito") {
      if (on) sounds.hit(from);
      if (mine) { haptic(80); say(e.by === world.mine ? "Te la sei cercata!" : `${ITEMS[e.what].icon} di ${world.karts[e.by].name}!`); }
      else if (e.by === world.mine) say(`Preso ${k!.name}!`);
    }
    else if (e.type === "multa") { if (mine) { if (on) sounds.fine(); haptic(60); flash.current?.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 420, easing: "ease-out" }); say(`Multa! Autovelox di ${world.karts[e.by].name}`); } }
    else if (e.type === "fine") {
      setRecord(saveResult(world));
      dropRace();
      if (on) sounds[world.me.place <= 3 || alone ? "win" : "end"]();
      controls.release();
    }
  };

  // --- Il tempo che passa ---
  const shown = useRef(""), kept = useRef(0);
  const tick = useEffectEvent((now: number, dt: number) => {
    const live = (going || world.phase === "fine") && !failed && lit, before = Math.ceil(world.clock), { me } = world;
    if (live) {
      const steps = Math.max(1, Math.ceil(dt / STEP)), want = controls.intent();
      for (let i = 0; i < steps; i++) { world.step(dt / steps, want); want.use = false; }
    }
    const events = world.take();
    if (live && world.phase === "via" && Math.ceil(world.clock) !== before && world.clock <= 3 && audio === "on") sounds.tick();
    events.forEach(react);
    if (live && now - kept.current > KEEP) { kept.current = now; saveRace(world); }
    // In pausa si ridisegna lo stesso: lo schermo si può girare.
    scene.current?.frame(now, live || !started ? dt : 0, events, started ? "gara" : "giro");
    const spark = me.drift ? sparkOf(me.charge) : 0;
    if (spark > level.current && audio === "on") sounds.spark(spark);
    level.current = spark;
    const loud = audio === "on" && live && !document.hidden ? 1 : 0, rev = world.phase === "via" ? (me.revs !== null ? 0.7 : 0.05) : Math.abs(me.v) / world.top;
    motor.set(rev, me.drift && !me.air ? 1 : 0, world.phase === "fine" ? loud * 0.4 : loud);
    music.play(tune === "on" && live && world.phase !== "via" && !document.hidden ? 0.3 : 0, me.lap === setup.laps);
    if (lines.current) lines.current.style.opacity = live && me.boost > 0 && world.phase === "gara" ? "1" : "0";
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
    const t = setTimeout(() => setCaption(null), 1400);
    return () => clearTimeout(t);
  }, [caption]);
  useEffect(() => {
    if (slow !== "ora") return;
    const t = setTimeout(() => setSlow("già detto"), 7000);
    return () => clearTimeout(t);
  }, [slow]);

  useEffect(() => {
    if (!over) return;
    const t = setTimeout(() => setListed(true), 1900);
    return () => clearTimeout(t);
  }, [over]);

  const pause = useEffectEvent(() => { controls.release(); setGoing(false); saveRace(world); });
  const resume = () => { void unlock(); setStarted(true); setGoing(true); setBack(false); };
  const again = () => { dropRace(); onAgain(); };
  useEffect(() => {
    if (!going || over) return;
    const key = (on: boolean) => (e: KeyboardEvent) => {
      if (on && (e.code === "Escape" || e.code === "KeyP")) return pause();
      if (e.repeat ? controls.key(e.code, true) : controls.key(e.code, on)) e.preventDefault();
    };
    const [down, up] = [key(true), key(false)], hide = () => { if (document.hidden) pause(); }, blur = () => pause();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [going, over, controls]);

  const playing = going && !over, toggle = "flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-night-700 px-3 text-sm font-bold aria-[pressed=false]:text-white/50";
  return (
    <main className="fixed inset-0 z-40 select-none overflow-hidden bg-night-950 text-white [-webkit-touch-callout:none]" onContextMenu={(e) => e.preventDefault()}>
      {!failed && <Track3D world={world} onScene={(s) => { scene.current = s; setLit(!!s); if (!s) setGoing(false); }} onFail={() => setFailed(true)} onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))} />}
      <div ref={lines} aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 [background:repeating-conic-gradient(from_0deg_at_50%_45%,rgba(255,255,255,.3)_0deg_.7deg,transparent_.7deg_7deg)] [mask-image:radial-gradient(closest-side_at_50%_45%,transparent_62%,#000_120%)] motion-reduce:hidden" />
      <div ref={flash} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />

      {lit && started && !over && (
        <>
          {playing && touch && <TouchControls controls={controls} hud={hud} />}
          <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="flex items-start gap-2">
              <button type="button" aria-label="Pausa" onClick={() => { controls.release(); setGoing(false); }} className="pointer-events-auto grid h-11 w-11 place-items-center rounded-2xl bg-night-950/70 outline-none ring-1 ring-white/10 focus-visible:ring-4 focus-visible:ring-gold-400"><Pause size={20} /></button>
              <div className="rounded-2xl bg-night-950/70 px-3 py-1.5 ring-1 ring-white/10">
                <p className="tabular text-sm font-black leading-tight">Giro {hud.lap}<span className="text-white/50">/{hud.laps}</span></p>
                <p className="tabular text-sm font-bold leading-tight text-white/75">{clockOf(hud.time)}</p>
              </div>
            </div>
            <MiniMap world={world} />
          </header>
          {!alone && <p aria-label={`Posizione ${hud.place}`} className="pointer-events-none absolute left-[max(0.75rem,env(safe-area-inset-left))] top-[calc(max(0.5rem,env(safe-area-inset-top))+3.25rem)] font-black italic leading-none drop-shadow-[0_3px_3px_rgba(0,0,0,.65)]"><span key={hud.place} className={`inline-block animate-pop-in text-6xl motion-reduce:animate-none ${hud.place === 1 ? "text-gold-400" : ""}`}>{hud.place}</span><span className="text-3xl">°</span></p>}
          <p aria-hidden className="tabular pointer-events-none absolute right-[max(0.75rem,env(safe-area-inset-right))] top-[calc(max(0.5rem,env(safe-area-inset-top))+6.25rem)] text-lg font-black italic drop-shadow-[0_2px_3px_rgba(0,0,0,.8)]">{hud.kmh} <span className="text-xs">km/h</span></p>
          <p key={hud.street} aria-hidden className="pointer-events-none absolute right-[max(0.5rem,env(safe-area-inset-right))] top-[calc(max(0.5rem,env(safe-area-inset-top))+8.1rem)] animate-pop-in rounded border border-[#2b3d5c] bg-[#f1ede2]/95 px-1.5 py-0.5 font-serif text-[11px] font-bold uppercase leading-tight text-[#1f2f4d] motion-reduce:animate-none">{hud.street}</p>
          {!touch && <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center"><ItemSlot hud={hud} /></div>}
          {hud.phase === "via" && playing && (
            <div className="pointer-events-none absolute inset-x-0 top-[22%] text-center">
              <p key={hud.count} className="animate-pop-in text-8xl font-black text-gold-400 drop-shadow-lg motion-reduce:animate-none">{hud.count}</p>
              <p className="mx-auto w-fit rounded-full bg-night-950/70 px-4 py-1.5 text-sm font-bold">Tieni giù il gas poco prima del via</p>
            </div>
          )}
          {hud.wrong && <p role="alert" className="pointer-events-none absolute inset-x-4 top-[38%] text-center text-3xl font-black text-loss drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]">Contromano!</p>}
          {hud.hunted && <p role="alert" className="pointer-events-none absolute inset-x-4 bottom-10 mx-auto w-fit animate-pulse rounded-full bg-loss px-4 py-1 text-sm font-black motion-reduce:animate-none">🐗 Ti punta!</p>}
          {caption && <p key={caption.id} role="status" className="pointer-events-none absolute inset-x-4 top-[24%] animate-pop-in text-center text-2xl font-black drop-shadow-[0_2px_4px_rgba(0,0,0,.8)] motion-reduce:animate-none">{caption.text}</p>}
          {slow === "ora" && playing && (
            <div role="status" className="absolute inset-x-2 top-36 z-10 mx-auto flex max-w-sm items-center gap-1 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-sm ring-1 ring-white/15">
              <span className="flex-1">Va a scatti: con meno kart va meglio.</span>
              <button type="button" onClick={() => setSlow("già detto")} className="min-h-11 rounded-full px-3 font-bold text-gold-400">Ho capito</button>
            </div>
          )}
        </>
      )}

      {lit && !going && !over && (
        <section aria-label={started ? "Pausa" : "Si comincia"} className={`absolute inset-0 grid overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] ${started ? "place-items-center bg-black/55" : "items-end justify-items-center bg-gradient-to-t from-black/55 to-transparent landscape:items-center landscape:justify-items-end"}`}>
          <div className="w-full max-w-md rounded-3xl bg-night-900/95 p-5 shadow-2xl ring-1 ring-white/10 landscape:max-w-sm">
            <h1 className="text-center text-2xl font-black">{back ? "Gara interrotta" : started ? "Pausa" : TRACKS[setup.track].title}</h1>
            {back && <p className="text-center text-sm text-white/60">{TRACKS[setup.track].name}, giro {hud.lap} di {hud.laps}: la pagina si era chiusa, riparti da dov&apos;eri.</p>}
            {!started && <p className="text-center text-sm text-white/60">{setup.laps === 1 ? "1 giro" : `${setup.laps} giri`} · {ENGINES[setup.engine].label} · {alone ? "a tempo" : `${world.karts.length} kart`}</p>}
            <Button autoFocus className="mt-3 flex w-full items-center justify-center gap-2 py-4 text-lg" onClick={resume}><Play size={20} /> {started ? "Riprendi" : "Alla griglia!"}</Button>
            <Help touch={touch} />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={audio === "on"} onClick={() => setAudio(audio === "on" ? "off" : "on")} className={toggle}>{audio === "on" ? <Volume2 size={18} /> : <VolumeX size={18} />} Suoni {audio === "on" ? "accesi" : "spenti"}</button>
              <button type="button" aria-pressed={tune === "on"} onClick={() => setTune(tune === "on" ? "off" : "on")} className={toggle}><Music2 size={18} /> Musica {tune === "on" ? "accesa" : "spenta"}</button>
              {started && <Button variant="secondary" onClick={again}>Ricomincia</Button>}
              <Link href={exit} onClick={dropRace} className={`grid min-h-12 place-items-center rounded-2xl bg-night-700 px-3 text-sm font-bold ${started ? "" : "col-span-2"}`}>{started ? "Esci" : "Indietro"}</Link>
            </div>
          </div>
        </section>
      )}

      {over && !listed && (
        <div role="status" className="pointer-events-none absolute inset-x-4 top-[20%] animate-pop-in text-center font-black drop-shadow-[0_3px_4px_rgba(0,0,0,.8)] motion-reduce:animate-none">
          <p className="text-4xl">Traguardo!</p>
          <p className={`tabular text-6xl italic ${hud.place === 1 ? "text-gold-400" : ""}`}>{alone ? clockOf(world.me.done!, 2) : `${hud.place}°`}</p>
        </div>
      )}
      {over && listed && (
        <section aria-label="Fine della gara" className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] mx-auto max-h-[60dvh] max-w-md animate-pop-in overflow-y-auto rounded-3xl bg-night-900/95 p-5 shadow-2xl ring-1 ring-gold-400/40 motion-reduce:animate-none landscape:left-auto landscape:right-[max(0.75rem,env(safe-area-inset-right))] landscape:max-h-[94dvh] landscape:w-[min(46vw,26rem)]">
          <h1 className={`text-center text-3xl font-black ${hud.place === 1 ? "text-gold-400" : ""}`}>{alone ? clockOf(world.me.done!, 2) : hud.place === 1 ? "Hai vinto!" : hud.place <= 3 ? `Sul podio: ${hud.place}°!` : `Sei arrivato ${hud.place}°`}</h1>
          <p className="mt-1 text-center text-sm text-white/70">Giro migliore {clockOf(Math.min(...world.me.laps), 2)}{record.lap ? <b className="text-gold-400"> · giro record!</b> : record.total ? <b className="text-gold-400"> · gara record!</b> : null}</p>
          {!alone && <div className="mt-3"><Results hud={hud} faces={faces} /></div>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button onClick={again}>Rivincita</Button>
            <Link href={exit} className="grid place-items-center rounded-2xl bg-night-600 px-4 text-center font-bold">Cambia gara</Link>
          </div>
        </section>
      )}

      {failed && (
        <section className="absolute inset-0 grid place-items-center bg-night-950 p-6 text-center">
          <div>
            <p className="text-lg font-bold">Il 3D non va su questo dispositivo</p>
            <p className="mt-2 text-white/60">I kart corrono solo in 3D: prova a chiudere le altre app o usa un altro telefono.</p>
            <Link href={exit} className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">Torna indietro</Link>
          </div>
        </section>
      )}
    </main>
  );
}

function Help({ touch }: { touch: boolean }) {
  const rows = touch
    ? [["Pollice sinistro", "gira il volante, il gas va da solo"], ["Derapa", "tienilo in curva e lascialo: turbo"], ["Riquadro", "usa quello che hai trovato"]]
    : [["← → o A D", "volante"], ["↑ o W", "gas"], ["↓ o S", "freno e retromarcia"], ["Spazio", "tienilo in curva e lascialo: turbo"], ["E", "usa l'oggetto"], ["Esc", "pausa"]];
  return (
    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt className="font-bold text-gold-400">{k}</dt><dd className="text-white/75">{v}</dd></div>)}
      <dd className="col-span-2 mt-1 text-white/55">Sulle rampe premi {touch ? "Derapa" : "Spazio"} in volo per l&apos;acrobazia.{touch && " Il telefono giralo come vuoi: si vede la stessa strada."}</dd>
    </dl>
  );
}
