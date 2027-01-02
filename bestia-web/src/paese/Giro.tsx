"use client";

/** GTA Camucia a tutto schermo. Il paese va avanti da solo: il menu lascia i comandi, non ferma niente. */
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Footprints, MapPin, Menu, MessageCircle, Package, Users, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/Sheet";
import { Avatar, haptic } from "@/components/ui";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { usePref } from "@/lib/prefs";
import { unlock } from "@/lib/sounds";
import { WEAPONS } from "@/sparatutto/armi";
import { Controls, SPEEDS, type Speed } from "@/sparatutto/comandi";
import { placeAt } from "@/sparatutto/mappe/camucia";
import { still, type WorldEvent } from "@/sparatutto/mondo";
import { HoldPick } from "@/sparatutto/Regole";
import { isGun, STUFF } from "@/sparatutto/roba";
import { Square3D } from "@/sparatutto/scena3d";
import type { Scene } from "@/sparatutto/scena3d/scena";
import { Ammo, Extras, hudOf, Life, Sight } from "@/sparatutto/Schermo";
import { sounds as shots, type Place } from "@/sparatutto/suoni";
import { TouchControls } from "@/sparatutto/Tocchi";
import { useAwake, useMouseKeys, useTempo, useTouch } from "@/sparatutto/useComandi";
import { insets, useHold, useTurn } from "@/sparatutto/verso";
import type { Tour } from "./apri";
import { CARDS } from "./carte";
import { TownMap } from "./Mappa";
import { PHRASES, type News } from "./paese";
import type { Person } from "./rete";
import { Hum, REACH, revs, sounds } from "./suoni";

const never = () => () => {}, NOBODY: readonly Person[] = [], nobody = () => NOBODY;
/** Quello che lo schermo dice, riletto una decina di volte al secondo. */
function shownOf({ paese, meeting }: Tour) {
  const { world, mine, job, purse, chance } = paese, { me } = world;
  return {
    ...hudOf(world), rows: [], where: placeAt(me.x, me.z), car: !!mine, /** Ha sparato da poco, o ha di che scegliere: se no l'arma non si mostra. */ armed: me.fired < 4 || Object.keys(me.bag).length > 1, speed: Math.round(paese.speed * 3.6), chance: chance && { kind: chance.kind, text: chance.text }, ware: paese.ware && `Compra ${paese.ware.name}: ${paese.ware.price} €`, poor: !!paese.ware && purse.money < paese.ware.price,
    job: job && { what: job.what, where: job.where, left: Math.ceil(job.left), far: Math.round(Math.hypot(job.to[0] - me.x, job.to[1] - me.z) / 5) * 5 },
    money: purse.money, rank: paese.rank, cards: purse.cards.length, jobs: purse.jobs, best: purse.best, up: meeting?.up ?? false,
  };
}
type Shown = ReturnType<typeof shownOf>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const pill = "rounded-2xl bg-night-950/70 ring-1 ring-white/10";

export function Giro({ tour }: { tour: Tour }) {
  const { paese, meeting, me: who } = tour, { world } = paese;
  const people = useSyncExternalStore(meeting?.subscribe ?? never, meeting?.people ?? nobody, nobody);
  const looks = useMemo(() => Object.fromEntries([who, ...people].flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]]))), [who, people]);
  // Chi arriva compare solo adesso che la scena sa che faccia ha.
  useLayoutEffect(() => meeting?.show(people), [meeting, people]);
  const [controls] = useState(() => new Controls(world));
  const scene = useRef<Scene | null>(null), area = useRef<HTMLDivElement>(null), red = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false), [failed, setFailed] = useState(false), [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  const [going, setGoing] = useState(false), [started, setStarted] = useState(false);
  const [see, setSee] = useState<Shown>(() => shownOf(tour));
  const [mark, setMark] = useState<{ id: number; kind: "corpo" | "testa" | "fuori" } | null>(null), hurts = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState(false), [talk, setTalk] = useState(false);
  const [caption, setCaption] = useState<{ id: number; text: string } | null>(null);
  const [audio, setAudio] = usePref("sparatutto-suoni", "on", ["on", "off"] as const), [speed, setSpeed] = usePref<Speed>("sparatutto-mira", "media", Object.keys(SPEEDS) as Speed[]);
  const [known, setKnown] = usePref("camucia-visto", "no", ["no", "si"] as const);
  const touch = useTouch(), [hold] = useHold(), turn = useTurn(hold, touch);
  const next = useRef(0);
  useAwake();
  useEffect(() => { controls.setSpeed(SPEEDS[speed]); world.setAssist(touch ? 0.05 : 0.012); }, [controls, world, speed, touch]);

  // --- Suoni e scritte ---
  const [hums] = useState(() => ({ car: new Hum(44, 128), train: new Hum(36, 62) }));
  useEffect(() => () => { hums.car.stop(); hums.train.stop(); }, [hums]);
  const place = (x: number, z: number, reach = 7): Place => {
    const { me } = world, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    return { near: 1 / (1 + (d / reach) ** 2), side: d < 0.5 ? 0 : (-dx * Math.cos(me.yaw) + dz * Math.sin(me.yaw)) / d };
  };
  const tell = (text: string) => setCaption({ id: next.current++, text });
  const hear = (n: News) => {
    if (audio === "on") sounds[n.what](place(n.x, n.z, REACH[n.what]), n.hard ?? 0);
    // Il lavoro preso resta scritto in alto: non serve dirlo due volte.
    if (n.text && n.what !== "lavoro") tell(n.text);
    if (n.what === "botto" && paese.mine) haptic(20 + 60 * (n.hard ?? 0));
  };
  /** Com'è andata con la gente: il segno sul mirino se la si prende, e un arco rosso dalla parte di chi ha preso noi. */
  const fight = () => {
    const { bangs, blows } = paese.defence, { me } = world, last = blows.at(-1), from = bangs.find((b) => b.hit)?.from;
    if (last) {
      if (audio === "on") { if (last.down) shots.kill(); else shots.hit(last.head); }
      setMark({ id: next.current++, kind: last.down ? "fuori" : last.head ? "testa" : "corpo" });
    }
    if (!from || !hurts.current) return;
    const arc = document.createElement("span");
    arc.className = "absolute -left-24 -top-24 h-48 w-48 rounded-full border-[7px] border-transparent border-t-red-500";
    arc.style.transform = `rotate(${me.yaw - Math.atan2(from[0] - me.x, from[2] - me.z)}rad)`;
    hurts.current.append(arc);
    arc.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 900, easing: "ease-in" }).onfinish = () => arc.remove();
  };
  const react = (e: WorldEvent) => {
    const on = audio === "on", mine = "who" in e && e.who === world.mine, f = "who" in e ? world.fighters[e.who] : null;
    if (e.type === "sparo") { if (on) shots.shot(e.weapon, mine ? { near: 0.8, side: 0 } : place(f!.x, f!.z)); }
    else if (e.type === "scoppio") { if (on) shots.boom(place(e.at[0], e.at[2])); }
    else if (e.type === "via") tell(`Benvenuto a Camucia, ${who.name}!`);
    else if (!mine) return;
    else if (e.type === "colpito") { if (on) shots.ouch(); haptic(25); red.current?.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 450, easing: "ease-out" }); }
    else if (e.type === "fuori") { if (on) shots.out(); haptic(80); }
    else if (e.type === "entra") controls.face(f!.yaw);
    else if (e.type === "preso") { if (on) shots.pick(!isGun(e.what) && e.what !== "colpi" && e.what !== "giubbotto"); tell(STUFF[e.what].says); }
    else if (!on) return;
    else if (e.type === "ricarica") shots.reload(WEAPONS[f!.weapon].reload);
    else if (e.type === "vuoto") shots.empty();
    else if (e.type === "capriola") shots.roll();
  };

  // --- Il tempo che passa ---
  const shown = useRef({ key: "", at: 0 });
  const look = (now: number) => {
    if (now - shown.current.at < 90) return;
    const s = shownOf(tour), key = JSON.stringify(s);
    shown.current.at = now;
    if (key !== shown.current.key) { shown.current.key = key; setSee(s); }
  };
  useTempo((now, dt) => {
    if (!lit || failed) return;
    meeting?.place(now);
    controls.ride(paese.heading, dt);
    if (controls.used() && going) { paese.use(); shown.current.at = 0; }
    const events = started ? paese.play(dt, going ? controls.intent() : still(world.me.yaw)) : [], news = paese.take();
    meeting?.send(events, news.some((n) => n.mine));
    events.forEach(react);
    news.forEach(hear);
    if (started) fight();
    const { train, mine } = paese, on = audio === "on" && started;
    hums.car.set(mine ? revs(paese.speed) : 0, on && mine ? 0.05 : 0);
    hums.train.set(train ? Math.min(1, train.speed / 25) : 0, on && train && train.speed > 0.5 ? 0.16 * Math.max(...train.wagons.map((w) => place(w.x, w.z, 32).near)) : 0);
    scene.current?.frame(now, dt, events);
    look(now);
  }, () => setFailed(true));
  useEffect(() => { const t = setTimeout(() => setCaption(null), 2600); return () => clearTimeout(t); }, [caption]);
  useEffect(() => { if (slow !== "ora") return; const t = setTimeout(() => setSlow("già detto"), 7000); return () => clearTimeout(t); }, [slow]);

  // --- Entrare, e il menu ---
  const stop = () => { controls.release(); setGoing(false); setTalk(false); setMap(false); };
  const enter = () => {
    void unlock();
    setStarted(true);
    setGoing(true);
    setKnown("si");
    // Dove il browser non vuole dare il mouse si gioca lo stesso, finché il puntatore sta sullo schermo.
    if (!touch) void Promise.resolve(area.current?.requestPointerLock?.()).catch(() => {});
  };
  const lights = (s: Scene | null) => {
    scene.current = s;
    setLit(!!s);
    // Dal telefono, chi c'è già stato si ritrova subito in strada.
    if (s && touch && known === "si" && !started) { setStarted(true); setGoing(true); }
  };
  const say = (n: number) => { if (meeting) meeting.say(n); else paese.speak(0, n); setTalk(false); };
  const buy = () => { paese.buy(); shown.current.at = 0; };
  useMouseKeys({ on: going, controls, turn, area, onPause: stop, first: (code) => {
    if (code === "KeyM") setMap(!map);
    else if (code === "KeyT") setTalk(!talk);
    else if (code === "KeyF") buy();
    else if (code === "Escape" && (map || talk)) { setMap(false); setTalk(false); }
    else if (talk && /^Digit[1-6]$/.test(code)) say(Number(code.at(-1)) - 1);
    else return false;
    return true;
  } });

  const here = people.length, { job } = see;
  return (
    <CharacterOverrides value={looks}>
      <main onPointerDown={() => void unlock()} className={`fixed inset-0 select-none overflow-hidden bg-night-950 text-white [container-type:size] [-webkit-touch-callout:none] ${turn ? "z-[46]" : "z-40"}`} onContextMenu={(e) => e.preventDefault()}>
        <div data-giro={turn} className={`absolute [container:piazza/size] ${turn ? "left-1/2 top-1/2 h-[100cqw] w-[100cqh]" : "inset-0"}`} style={{ ...insets(turn), transform: turn ? `translate(-50%, -50%) rotate(${turn}deg)` : undefined }}>
          <div ref={area} className={`absolute inset-0 ${going && !touch ? "cursor-none" : ""}`}>
            {!failed && <Square3D world={world} paese={paese} onScene={lights} onFail={() => setFailed(true)} onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))} />}
          </div>
          <div ref={red} aria-hidden className="pointer-events-none absolute inset-0 opacity-0 shadow-[inset_0_0_140px_40px_rgba(220,20,20,.85)]" />

          {lit && started && (
            <>
              {going && touch && <TouchControls controls={controls} rest={see.tired} turn={turn} car={see.car} />}
              {see.out <= 0 && !see.car && <Sight hud={see} mark={mark} />}
              <div ref={hurts} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2" />

              <div className="pointer-events-none absolute left-[max(0.5rem,var(--sl))] top-[max(0.5rem,var(--st))] flex max-w-[calc(100cqw-8rem)] flex-col items-start gap-1.5">
                <div className="flex items-start gap-1.5">
                  <button type="button" aria-label="Menu" onClick={() => { stop(); if (document.pointerLockElement) document.exitPointerLock(); }} className={`pointer-events-auto grid h-11 w-11 shrink-0 place-items-center outline-none focus-visible:ring-4 focus-visible:ring-gold-400 ${pill}`}><Menu size={20} /></button>
                  <p role="status" aria-label="Dove sei" className={`flex min-h-11 items-center gap-1.5 px-3 text-sm font-bold ${pill}`}><MapPin size={15} className="shrink-0 text-gold-400" aria-hidden /><span className="line-clamp-2 leading-tight">{see.where}</span></p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                  <span className={`tabular px-2.5 py-1.5 text-gold-400 ${pill}`} aria-label="Soldi">{see.money} €</span>
                  <span className={`tabular flex items-center gap-1 px-2.5 py-1.5 ${pill}`} aria-label="Carte trovate"><i aria-hidden className="h-3.5 w-2.5 rounded-[2px] bg-white ring-1 ring-red-700" /> {see.cards}/{CARDS.length}</span>
                  {here > 0 && <span className={`flex items-center gap-1 px-2.5 py-1.5 text-orange-300 ${pill}`} aria-label="Altri in paese"><Users size={13} aria-hidden /> {here}</span>}
                  {touch && see.hp < 100 && <Life hp={see.hp} slim />}
                  {touch && <Extras hud={see} />}
                </div>
                {/* Largo c'è posto in basso, tra i due pollici. */}
                {touch && see.armed && !see.car && <div className="wide:fixed wide:bottom-[max(0.5rem,var(--sb))] wide:left-[calc(max(1.5rem,var(--sl))+7.5rem)] wide:right-[calc(max(1.25rem,var(--sr))+11.5rem)] wide:flex wide:justify-center"><Ammo hud={see} onPick={(id) => controls.swap(id)} /></div>}
                {job && (
                  <p role="timer" aria-label="Consegna" className={`flex items-center gap-2 px-3 py-2 text-sm font-bold leading-tight ${pill} ${job.left <= 15 ? "!ring-loss" : "!ring-gain/50"}`}>
                    <Package size={17} className="shrink-0 text-gain" aria-hidden />
                    <span className="first-letter:uppercase">{job.what} in {job.where}<span className="tabular block text-xs text-white/70"><b className={job.left <= 15 ? "text-loss" : "text-white"}>{clock(job.left)}</b> · {job.far} m</span></span>
                  </p>
                )}
              </div>
              <TownMap paese={paese} where={see.where} touch={touch} turn={turn} open={map} onOpen={setMap} />

              {meeting && going && touch && <button type="button" aria-label="Di' qualcosa" aria-expanded={talk} onClick={() => setTalk(!talk)} className={`absolute right-[max(0.5rem,var(--sr))] top-[calc(max(0.5rem,var(--st))+6.5rem)] grid h-11 w-11 place-items-center wide:right-[calc(max(0.5rem,var(--sr))+7.5rem)] wide:top-[max(0.5rem,var(--st))] ${pill}`}><MessageCircle size={20} /></button>}
              {talk && (
                <ul aria-label="Cosa dire" className={`absolute left-1/2 top-[30%] z-10 grid w-[min(20rem,calc(100cqw-1.5rem))] -translate-x-1/2 grid-cols-2 gap-1.5 p-2 wide:top-[18%] ${pill} !bg-night-900/95`}>
                  {PHRASES.map((p, i) => <li key={p}><button type="button" onClick={() => say(i)} className="min-h-11 w-full rounded-xl bg-night-700 px-2 text-sm font-bold active:bg-night-600">{!touch && <kbd className="mr-1.5 text-gold-400">{i + 1}</kbd>}{p}</button></li>)}
                </ul>
              )}

              {caption && see.out <= 0 && <p key={caption.id} role="status" className="pointer-events-none absolute inset-x-4 top-[30%] animate-pop-in text-balance text-center text-xl font-black drop-shadow-[0_2px_4px_rgba(0,0,0,.8)] motion-reduce:animate-none wide:top-[24%]">{caption.text}</p>}
              {see.out > 0 && (
                <div className="pointer-events-none absolute inset-x-4 top-[30%] mx-auto w-fit rounded-2xl bg-night-950/75 px-6 py-3 text-center ring-1 ring-loss/40">
                  <p className="text-lg font-black">Sei a terra</p>
                  <p className="text-sm text-white/70">Ti rialzi tra {see.out}…</p>
                </div>
              )}
              {(see.chance || see.ware) && going && !map && see.out <= 0 && (
                <div className="pointer-events-none absolute inset-x-3 bottom-[calc(max(0.75rem,var(--sb))+13rem)] flex flex-wrap justify-center gap-2 wide:gap-1.5 wide:bottom-[calc(max(0.5rem,var(--sb))+3.5rem)] wide:left-[calc(max(1.5rem,var(--sl))+7.5rem)] wide:right-[calc(max(1.25rem,var(--sr))+11.5rem)]">
                  {see.chance && <button type="button" onPointerDown={(e) => { e.stopPropagation(); controls.use(); }} className="pointer-events-auto flex min-h-12 max-w-full wide:min-h-11 wide:py-1 items-center gap-2 rounded-2xl bg-gold-400 px-4 py-2 text-left text-sm font-black leading-tight text-night-950 shadow-lg active:scale-95">
                    {!touch && <kbd className="rounded-md bg-night-950 px-2 py-0.5 text-gold-400">E</kbd>}{see.chance.text}
                  </button>}
                  {see.ware && (
                    <button type="button" onPointerDown={(e) => { e.stopPropagation(); buy(); }} className={`pointer-events-auto flex min-h-12 max-w-full wide:min-h-11 wide:py-1 items-center gap-2 rounded-2xl bg-night-900 px-4 py-2 text-left text-sm font-black leading-tight shadow-lg ring-2 active:scale-95 ${see.poor ? "text-white/60 ring-white/25" : "text-white ring-gold-400"}`}>
                      {!touch && <kbd className="rounded-md bg-gold-400 px-2 py-0.5 text-night-950">F</kbd>}{see.ware}
                    </button>
                  )}
                </div>
              )}
              {!touch && (
                <footer className="pointer-events-none absolute inset-x-4 bottom-4 flex items-end justify-between">
                  <div className="flex items-center gap-1.5"><Life hp={see.hp} /><Extras hud={see} /></div>
                  {see.armed && !see.car && <Ammo hud={see} onPick={(id) => controls.swap(id)} />}
                </footer>
              )}
              {see.car && <p aria-label="Velocità" className={`pointer-events-none absolute tabular px-4 py-1.5 text-center text-2xl font-black leading-none ${pill} ${touch ? "bottom-[max(1rem,var(--sb))] left-1/2 -translate-x-1/2" : "bottom-4 right-4"}`}>{see.speed}<span className="ml-1 text-xs text-white/60">km/h</span></p>}
              {slow === "ora" && going && (
                <div role="status" className="absolute inset-x-2 top-44 z-10 mx-auto flex max-w-sm items-center gap-1 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-sm ring-1 ring-white/15">
                  <span className="flex-1">Va a scatti: prova a chiudere le altre app.</span>
                  <button type="button" onClick={() => setSlow("già detto")} className="min-h-11 rounded-full px-3 font-bold text-gold-400">Ho capito</button>
                </div>
              )}
            </>
          )}

          {lit && !going && (
            <section aria-label={started ? "Menu" : "Si entra"} className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-black/50 py-[max(1rem,var(--st),var(--sb))] pl-[max(1rem,var(--sl))] pr-[max(1rem,var(--sr))]">
              <div className="w-full max-w-md rounded-3xl bg-night-900/95 p-5 shadow-2xl ring-1 ring-white/10 wide:grid wide:max-w-3xl wide:grid-cols-2 wide:items-start wide:gap-x-6 wide:p-4">
                <div>
                  <h1 className="text-center text-2xl font-black text-gold-400">GTA Camucia</h1>
                  <Button autoFocus className="mt-4 flex w-full items-center justify-center gap-2 py-4 text-lg wide:mt-3 wide:py-3" onClick={enter}><Footprints size={20} /> {started ? "Torna in strada" : "Entra"}</Button>
                  <section aria-label="Chi c'è in paese" className="mt-3 rounded-2xl bg-night-800 p-3 text-sm">
                    {here ? <ul className="flex flex-wrap gap-x-3 gap-y-1.5">{people.map((p) => <li key={p.id} className="flex items-center gap-1.5 font-bold"><Avatar name={p.name} seat={p.seat} size="sm" /> {p.name}</li>)}</ul>
                      : <p className="text-white/65">{!meeting ? "Qui si gira da soli: manca il collegamento." : see.up ? "Adesso in giro non c'è nessun altro della compagnia. Chi entra lo vedi arrivare." : "Mi collego con gli altri…"}</p>}
                  </section>
                  {(see.jobs > 0 || see.cards > 0) && <p className="mt-2 text-center text-sm text-white/70"><b className="text-gold-400">{see.rank}</b> · {see.money} € · {see.jobs} {see.jobs === 1 ? "consegna" : "consegne"}{see.best > 1 ? ` (${see.best} di fila)` : ""} · {see.cards} carte</p>}
                  <fieldset className="mt-4">
                    <legend className="text-sm text-white/60">Velocità della mira</legend>
                    <div className="mt-1 grid grid-cols-3 gap-2">{(Object.keys(SPEEDS) as Speed[]).map((id) => <button key={id} type="button" aria-pressed={speed === id} onClick={() => setSpeed(id)} className={`rounded-xl py-2.5 text-sm font-bold capitalize ${speed === id ? "bg-gold-400 text-night-950" : "bg-night-700"}`}>{id}</button>)}</div>
                  </fieldset>
                  {touch && <HoldPick className="mt-4" />}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={audio === "on"} onClick={() => setAudio(audio === "on" ? "off" : "on")} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-night-700 px-3 text-sm font-bold">{audio === "on" ? <Volume2 size={18} /> : <VolumeX size={18} />} {audio === "on" ? "Suoni accesi" : "Suoni spenti"}</button>
                    <Link href="/" className="grid min-h-12 place-items-center rounded-2xl bg-night-700 px-3 text-sm font-bold">Esci dal paese</Link>
                  </div>
                </div>
                <Help touch={touch} />
              </div>
            </section>
          )}

          {failed && (
            <section className="absolute inset-0 z-30 grid place-items-center bg-night-950 p-6 text-center">
              <div>
                <p className="text-lg font-bold">Il 3D non va su questo dispositivo</p>
                <p className="mt-2 text-white/60">Camucia si gira solo in 3D: prova a chiudere le altre app o usa un altro telefono.</p>
                <Link href="/" className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">Torna alla home</Link>
              </div>
            </section>
          )}
        </div>
      </main>
    </CharacterOverrides>
  );
}

function Help({ touch }: { touch: boolean }) {
  const rows = touch
    ? [["Pollice sinistro", "si cammina e si guida"], ["Pollice destro", "si guarda attorno; il tasto rosso spara"], ["Tasto giallo", "sali in macchina, prendi un lavoro, parla"], ["Bordo giallo", "compra quello che vende il locale"], ["Mappa", "toccala per vedere tutto il paese"], ["In macchina", "clacson e freno a mano a destra"]]
    : [["W A S D", "si cammina e si guida"], ["E", "sali in macchina, prendi un lavoro, parla"], ["F", "compra quello che vende il locale"], ["Spazio", "capriola; in macchina, freno a mano"], ["Mouse", "si guarda; clic per sparare o suonare"], ["M · T", "mappa · di' qualcosa agli altri"], ["Esc", "menu"]];
  return (
    <div className="mt-4 text-sm wide:mt-0">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="font-bold text-gold-400">{k}</dt><dd className="text-white/75">{v}</dd></div>)}</dl>
      <ul className="mt-3 list-disc space-y-1 pl-4 text-white/65">
        <li>Davanti ai locali con la luce gialla si prendono le consegne: più fai presto, più ti danno.</li>
        <li>I soldi si spendono lì: mangiare e curarsi ridà vita, il caffè fa correre, in ferramenta c’è il giubbotto.</li>
        <li>In paese è sparso un mazzo intero, quaranta carte: trovale tutte.</li>
        <li>Puoi sparare alla gente: i più scappano, ma qualcuno è armato e risponde. Sulla mappa è un punto rosso.</li>
        <li>Se stendi o metti sotto chi non c’entra arriva la multa; se vinci un duello ci guadagni. Tra di voi non ci si può fare male.</li>
      </ul>
      <p className="mt-3 text-[10px] leading-snug text-white/35">Pianta di Camucia: © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap contributors</a> (ODbL), Overture Maps. Quote: TINITALY 1.1, INGV (CC BY 4.0), Mapterhorn. Alberi e prati ricavati dalle foto aeree Esri World Imagery.</p>
    </div>
  );
}
