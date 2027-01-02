"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ChevronDown, Eye, Flag, Menu, Sofa, SquareDashed, Volume2, VolumeX } from "lucide-react";
import { Button, Sheet } from "@/components/Sheet";
import { Avatar, ConfirmDialog, Toast, haptic, type ConfirmRequest, type ToastMessage } from "@/components/ui";
import { usePref } from "@/lib/prefs";
import { unlock } from "@/lib/sounds";
import { Bubbles, ChatButton, ChatPanel } from "./Chiacchiere";
import { Nudge, Power, Spin } from "./Comandi";
import { nameOf, placed, sideOf, teamName, type BiliardoEvent, type BiliardoState, type Side } from "./engine";
import { useLiveAim } from "./mira";
import { strike } from "./physics";
import { Regia, speedOf, turnTo, type Aim } from "./regia";
import { Hall3D } from "./sala3d";
import { Scoreboard, spoken, tell } from "./Segnapunti";
import { sounds } from "./suoni";
import { rack } from "./table";
import { settle, Top, turned, useClock, useTouch } from "./Tavolo";
import { useChat } from "./useChat";
import type { TableView } from "./vista";

const VIEWS = [
  { id: "occhi", label: "Dai miei occhi", icon: Eye },
  { id: "sala", label: "Dalla sala", icon: Sofa },
  { id: "alto", label: "Dall'alto", icon: SquareDashed },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];
const IDS = VIEWS.map((v) => v.id);

export interface SalaProps {
  /** La partita online, per la mira in diretta e la chat; null se si gioca su un dispositivo solo. */
  gameId: string | null;
  events: readonly BiliardoEvent[];
  /** Questo schermo tira per quel giocatore? */
  plays: (playerId: string) => boolean;
  play: (e: BiliardoEvent) => Promise<string | null>;
  /** Dove porta la freccia in alto. */
  exit: string;
  /** Voci in più nel menu. */
  menu?: React.ReactNode;
  /** Sulla TV: si guarda e basta, e nell'angolo c'è il codice. */
  tv?: boolean;
  corner?: React.ReactNode;
  /** I tiri degli altri non arrivano più: lo si dice, e si può ricaricare. */
  deaf?: boolean;
  /** Si ricomincia subito, a partita finita. */
  onAgain?: () => void;
}

/** La sala: il tavolo a tutto schermo, in 3D o dall'alto, con i comandi per chi tira. */
export function Sala({ gameId, events, plays, play, exit, menu, tv = false, corner, deaf = false, onAgain }: SalaProps) {
  const [regia] = useState(() => new Regia(events));
  const showing = useSyncExternalStore(regia.subscribe, regia.snapshot, regia.snapshot);
  const { state: s, phase, fallen } = showing;
  const view = useRef<TableView | null>(null);
  const [saving, setSaving] = useState(false);
  /** Il salvataggio ci sta mettendo troppo: lo si dice. */
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!saving) return;
    const t = setTimeout(() => setLate(true), 2500);
    return () => {
      clearTimeout(t);
      setLate(false);
    };
  }, [saving]);
  const shooter = s.phase === "gioco" && plays(s.turn.playerId) ? s.turn.playerId : null;
  const can = shooter !== null && phase === "mira" && !saving;
  const watching = !s.players.some((p) => plays(p.id));

  const [pref, setPref] = usePref<ViewId>(watching ? "biliardo-vista-tv" : "biliardo-vista", watching ? "sala" : "occhi", IDS);
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  const seen: ViewId = failed ? "alto" : watching && pref === "occhi" ? "sala" : pref;
  const [audio, setAudio] = usePref("biliardo-suoni", "on", ["on", "off"] as const);
  const [spin, setSpin] = useState<Aim["spin"]>([0, 0]);
  const [open, setOpen] = useState(false);
  const chat = useChat(gameId), [chatting, setChatting] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [caption, setCaption] = useState<(ReturnType<typeof tell> & object) | null>(null);

  // --- Eventi e mira ---
  const mine = useRef(false);
  useEffect(() => {
    regia.sync(events, mine.current);
    mine.current = false;
  }, [regia, events]);
  const remote = useRef<{ playerId: string; aim: Aim } | null>(null);
  const send = useLiveAim(gameId, (playerId, aim) => {
    if (!plays(playerId)) remote.current = { playerId, aim };
  });
  const steer = (change: Partial<Aim>) => {
    if (!can) return;
    regia.point(change);
    send(shooter, regia.aim);
  };
  const fail = () => {
    setFailed(true);
    setToast({ text: "Il 3D non va su questo dispositivo: si gioca dall'alto.", kind: "info", id: Date.now() });
  };
  useClock(regia, view, (dt) => {
    const r = remote.current;
    if (!r || can || phase !== "mira" || r.playerId !== s.turn.playerId) return;
    // La mira degli altri arriva a scatti: la si segue un po' per volta.
    const k = 1 - Math.exp(-dt * 9), place = r.aim.place && settle(s, r.aim.place);
    regia.point({ dir: turnTo(regia.aim.dir, r.aim.dir, k), pull: regia.aim.pull + (r.aim.pull - regia.aim.pull) * k, spin: r.aim.spin, ...(place && { place }) });
  }, () => seen !== "alto" && fail());
  const touch = useTouch({ regia, view, can, eyes: seen === "occhi", steer });

  async function shoot(pull: number) {
    if (!can) return;
    const { dir, place } = regia.aim, hit = { dir, spin, speed: Math.round(speedOf(pull) * 1e4) / 1e4 };
    regia.point({ pull });
    setSaving(true);
    mine.current = true;
    haptic(18);
    const error = await play({ type: "shot", playerId: shooter, ...hit, ...(place && { place }), result: strike(placed(s.balls, place), hit).outcome });
    setSaving(false);
    if (!error) return;
    mine.current = false;
    regia.point({ pull: 0 });
    setToast({ text: error, kind: "error", id: Date.now() });
  }
  const submit = async (e: BiliardoEvent) => {
    setSaving(true);
    const error = await play(e);
    setSaving(false);
    if (error) setToast({ text: error, kind: "error", id: Date.now() });
  };

  // --- Suoni e avvisi ---
  useEffect(() => {
    if (audio === "on") regia.hear(sounds.strike, sounds.knock);
    return () => regia.hear(null, null);
  }, [regia, audio]);
  const announce = useEffectEvent((now: BiliardoState, before: BiliardoState | null) => {
    remote.current = null;
    setSpin([0, 0]);
    const passed = now.phase === "gioco" && (!before || before.turn.playerId !== now.turn.playerId || before.frame !== now.frame), fresh = before !== null && now.last !== before.last;
    const said = fresh && now.last ? tell(now, now.last) : null, yours = plays(now.turn.playerId);
    if (passed && yours && before) {
      haptic(30);
      if (audio === "on") sounds.turn();
    }
    if (now.phase !== "gioco" && before?.phase === "gioco" && audio === "on") sounds.win();
    const alone = now.players.filter((p) => plays(p.id)).length === 1;
    setCaption(said ?? (passed ? { text: yours && alone ? "Tocca a te" : `Tocca a ${nameOf(now, now.turn.playerId)}`, more: now.breaking ? "Si spacca" : undefined, tone: "così" } : null));
  });
  const last = useRef<BiliardoState | null>(null);
  useEffect(() => {
    announce(s, last.current);
    last.current = s;
    const t = setTimeout(() => setCaption(null), 3200);
    return () => clearTimeout(t);
  }, [s]);

  const choose = (id: ViewId) => {
    setFailed(false);
    setPref(id);
  };
  const resigning = shooter ?? s.players.find((p) => plays(p.id))?.id ?? null;

  return (
    <main
      className={`fixed inset-0 z-40 select-none overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#2b1a12_0%,#120c0a_60%,#0a0706_100%)] text-white ${tv ? "text-[clamp(12px,1.2vw,30px)]" : ""}`}
      onPointerDownCapture={() => void unlock()}
      onKeyDown={(e) => {
        const by = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
        if (by && e.target === e.currentTarget) steer({ dir: turned(regia.aim.dir, by * (e.shiftKey ? 0.02 : 0.0015)) });
      }}
      tabIndex={-1}
    >
      {seen === "alto" ? (
        <Top regia={regia} aiming={can} onView={(v) => { view.current = v; }} className="absolute inset-x-3 bottom-[max(6rem,calc(env(safe-area-inset-bottom)+5.5rem))] top-[max(8rem,calc(env(safe-area-inset-top)+7.5rem))] h-[calc(100%-14rem)] w-[calc(100%-5.75rem)] landscape:bottom-4 landscape:left-20 landscape:top-20 landscape:h-[calc(100%-6rem)] landscape:w-[calc(100%-10.5rem)]" />
      ) : (
        <Hall3D regia={regia} me={shooter} seen={seen} onView={(v) => { view.current = v; }} onFail={fail} onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))} />
      )}
      <div {...touch} data-testid="tavolo" className="absolute inset-0 touch-none" />
      <p className="sr-only" role="status">{spoken(s)}</p>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="pointer-events-auto mx-auto flex w-full max-w-3xl items-stretch gap-2">
          {!tv && (
            <Link href={exit} aria-label="Esci dalla sala" className={round}>
              <ArrowLeft size={20} />
            </Link>
          )}
          <Scoreboard s={s} fallen={fallen} big={tv} />
          {!tv && (
            <button type="button" onClick={() => setOpen(true)} aria-label="Menu" className={round}>
              <Menu size={20} />
            </button>
          )}
        </div>
        <div className={`flex items-start gap-2 ${tv ? "justify-end" : ""}`}>
          <div role="group" aria-label="Da dove si guarda" className="pointer-events-auto flex w-fit shrink-0 gap-1 rounded-full bg-night-950/70 p-1 ring-1 ring-white/10">
            {VIEWS.filter((v) => v.id !== "occhi" || !watching).map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => choose(id)} aria-pressed={seen === id} aria-label={label} title={label} className={`grid h-10 w-10 place-items-center rounded-full outline-none transition focus-visible:ring-4 focus-visible:ring-gold-400 ${seen === id ? "bg-gold-400 text-night-950" : "text-white/70 hover:bg-white/10"}`}>
                <Icon size={19} />
              </button>
            ))}
          </div>
          {!tv && chat.messages && (
            <>
              <div className="flex min-h-12 min-w-0 flex-1 flex-col items-end justify-center">{!chatting && <Bubbles list={chat.fresh.slice(-1)} onOpen={() => setChatting(true)} />}</div>
              <ChatButton unread={chat.unread} onClick={() => setChatting(true)} />
            </>
          )}
        </div>
      </header>

      {caption && s.phase === "gioco" && (
        <div role="alert" key={caption.text + s.frame} className={`pointer-events-none absolute inset-x-4 top-[22%] mx-auto w-fit max-w-[88%] animate-pop-in rounded-2xl px-5 py-2.5 text-center shadow-2xl ring-1 motion-reduce:animate-none landscape:top-[17%] ${caption.tone === "male" ? "bg-red-950/90 ring-red-400/40" : caption.tone === "bene" ? "bg-felt-700/95 ring-gain/40" : "bg-night-900/90 ring-white/15"}`}>
          <p className="text-[1.15em] font-black leading-tight">{caption.text}</p>
          {caption.more && <p className="text-[0.9em] text-white/75">{caption.more}</p>}
        </div>
      )}

      {shooter !== null && (
        <>
          <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 h-[min(40dvh,20rem)] landscape:h-[min(62dvh,22rem)]">
            <Power disabled={!can} onPull={(pull) => steer({ pull })} onShoot={(pull) => void shoot(pull)} />
          </div>
          <div className="absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 flex items-end gap-3 landscape:flex-col-reverse landscape:items-start">
            <Spin value={spin} disabled={!can} onChange={(next) => { setSpin(next); steer({ spin: next }); }} />
            <Nudge disabled={!can} onTurn={(by) => steer({ dir: turned(regia.aim.dir, by) })} />
          </div>
        </>
      )}
      {s.phase === "gioco" && phase === "mira" && (can ? s.hand : !watching || tv) && (
        <p className={`pointer-events-none absolute left-3 right-20 mx-auto w-fit rounded-full bg-night-950/75 px-4 py-1.5 text-center text-[0.9em] font-semibold text-white/85 ring-1 ring-white/10 ${can ? "bottom-[max(5.5rem,calc(env(safe-area-inset-bottom)+5rem))] landscape:bottom-4" : "bottom-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>
          {can ? (s.hand === "testa" ? "Trascina la bianca dietro la linea" : "Bilia in mano: trascina la bianca") : `Tira ${nameOf(s, s.turn.playerId)}…`}
        </p>
      )}
      {late && <p role="status" className="pointer-events-none absolute inset-x-4 top-[max(8.5rem,calc(env(safe-area-inset-top)+8rem))] z-10 mx-auto w-fit rounded-full bg-night-800 px-4 py-1.5 text-center text-[0.9em] font-semibold ring-1 ring-gold-400/50 landscape:top-16">La rete è lenta: salvo il tiro…</p>}
      {deaf && !late && (
        <div role="status" className="absolute inset-x-2 top-[max(8.5rem,calc(env(safe-area-inset-top)+8rem))] z-10 mx-auto flex w-fit max-w-full items-center gap-1 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-[0.9em] ring-1 ring-gold-400/50 landscape:top-16">
          <span className="flex-1 font-semibold">Collegamento perso: riprovo…</span>
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-full px-3 font-bold text-gold-400">Ricarica</button>
        </div>
      )}
      {tv && <div role="log" aria-label="Chat" className="pointer-events-none absolute bottom-[1em] left-[1em] flex w-[24em] max-w-[45%] flex-col items-start gap-[0.4em] text-[1.1em]"><Bubbles list={chat.fresh} /></div>}
      {corner && <div className="absolute bottom-[1em] right-[1em] w-[9em]">{corner}</div>}

      {s.phase !== "gioco" && phase === "mira" && (
        <Ending s={s} tv={tv}>
          {s.phase === "triangolo" && resigning && <Button className="mt-4 w-full" disabled={saving} onClick={() => void submit({ type: "racked", playerId: resigning, rack: rack() })}>Un&apos;altra partita</Button>}
          {s.phase === "fine" && onAgain && <Button className="mt-4 w-full" onClick={onAgain}>Rivincita</Button>}
          {s.phase === "fine" && !tv && <Link href={exit} className="mt-2 block rounded-2xl bg-night-600 px-4 py-3.5 text-center font-bold">Esci dalla sala</Link>}
        </Ending>
      )}

      {slow === "ora" && seen !== "alto" && s.phase === "gioco" && (
        <div role="status" className="absolute inset-x-2 top-[38%] z-10 mx-auto flex max-w-sm items-center gap-1 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-sm ring-1 ring-white/15">
          <span className="flex-1">Il 3D va a scatti su questo dispositivo.</span>
          <button onClick={() => choose("alto")} className="min-h-11 rounded-full px-2 font-bold text-gold-400">Dall&apos;alto</button>
          <button onClick={() => setSlow("già detto")} className="min-h-11 rounded-full px-2 font-semibold text-white/70">Resta</button>
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="In sala">
        <div className="space-y-2">
          {menu}
          <button type="button" aria-pressed={audio === "on"} onClick={() => setAudio(audio === "on" ? "off" : "on")} className={row}>
            {audio === "on" ? <Volume2 size={20} /> : <VolumeX size={20} />} {audio === "on" ? "Suoni accesi" : "Suoni spenti"}
          </button>
          <Rules />
          {resigning && s.phase !== "fine" && (
            <button
              type="button"
              className={`${row} text-red-300`}
              onClick={() => {
                setOpen(false);
                const side = sideOf(s, resigning)!;
                setConfirm({ title: "Abbandonare la partita?", message: `Vince ${teamName(s, side === 0 ? 1 : 0)}, e la partita finisce qui.`, confirmLabel: "Abbandona", danger: true, onConfirm: () => void submit({ type: "resigned", playerId: resigning }) });
              }}
            >
              <Flag size={20} /> {s.players.filter((p) => plays(p.id)).length > 1 ? `Abbandona ${nameOf(s, resigning)}` : "Abbandona la partita"}
            </button>
          )}
        </div>
      </Sheet>
      <ChatPanel chat={chat} s={s} open={chatting} onClose={() => setChatting(false)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} onDone={() => setToast(null)} />
    </main>
  );
}

const round = "grid w-11 shrink-0 place-items-center rounded-2xl bg-night-950/75 ring-1 ring-white/10 outline-none backdrop-blur-sm transition active:scale-95 focus-visible:ring-4 focus-visible:ring-gold-400";
/** Una voce del menu. */
export const row = "flex min-h-12 w-full items-center gap-3 rounded-2xl bg-night-700 px-4 py-3 text-left font-semibold transition hover:bg-night-600";

/** A partita finita: chi ha vinto e com'è andata a ciascuno. */
function Ending({ s, tv, children }: { s: BiliardoState; tv: boolean; children: React.ReactNode }) {
  const over = s.phase === "fine", side: Side = s.winner ?? s.last?.side ?? 0, frame: Side = s.last?.black === "persa" ? (side === 0 ? 1 : 0) : side, won = over ? side : frame;
  return (
    <section aria-label={over ? "Fine" : "Fine del triangolo"} className={`absolute inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] mx-auto max-w-md animate-pop-in rounded-3xl bg-night-900/95 p-5 text-center shadow-2xl ring-1 ring-gold-400/40 motion-reduce:animate-none ${tv ? "max-w-[34em]" : ""}`}>
      <p className="text-[0.75em] font-semibold uppercase tracking-[0.25em] text-gold-400">{over ? (s.target > 1 ? "Fine dell'incontro" : "Fine della partita") : `Partita ${s.frame} di chi arriva a ${s.target}`}</p>
      <h2 className="mt-1 text-[1.6em] font-black leading-tight">{s.teams[won].length > 1 ? "Vincono" : "Vince"} {teamName(s, won)}</h2>
      <p className="text-white/65">
        {s.resigned ? `${nameOf(s, s.resigned)} ha abbandonato` : s.last?.black === "persa" ? "La nera è caduta nel momento sbagliato" : `${nameOf(s, s.last?.playerId ?? "")} ha chiuso con la nera`} · {s.score[0]}–{s.score[1]}
      </p>
      <table className="mt-3 w-full text-[0.9em]">
        <thead>
          <tr className="text-[0.8em] text-white/45">
            <th className="pb-1 text-left font-semibold">Giocatore</th>
            <th className="pb-1 font-semibold">In buca</th>
            <th className="pb-1 font-semibold">Di fila</th>
            <th className="pb-1 font-semibold">Falli</th>
          </tr>
        </thead>
        <tbody>
          {s.teams.flat().map((id) => (
            <tr key={id} className="border-t border-white/5">
              <td className="py-1.5">
                <span className="flex items-center gap-2 font-semibold"><Avatar name={nameOf(s, id)} seat={s.players.findIndex((p) => p.id === id)} size="sm" /> <span className="truncate">{nameOf(s, id)}</span></span>
              </td>
              <td className="tabular font-black">{s.tally[id].potted}</td>
              <td className="tabular">{s.tally[id].best}</td>
              <td className="tabular">{s.tally[id].fouls}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {children}
    </section>
  );
}

function Rules() {
  return (
    <details className="group rounded-2xl bg-night-700 px-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between font-semibold">
        Come si gioca <ChevronDown size={18} className="transition group-open:rotate-180" />
      </summary>
      <ul className="list-disc space-y-1.5 pb-4 pl-5 text-sm text-white/75">
        <li>Trascina sul tavolo per mirare; le frecce spostano la mira di un filo.</li>
        <li>Tira indietro la stecca a destra e lasciala: più scende, più è forte. Riportata in cima, non si tira.</li>
        <li>Il pallino sulla bianca dà l&apos;effetto: in alto prosegue, in basso torna indietro, di lato cambia i rimbalzi.</li>
        <li>La prima bilia imbucata dopo la spaccata decide chi ha le piene (1-7) e chi le mezze (9-15). Chi finisce le sue chiude con la nera.</li>
        <li>È fallo se la bianca cade, se non tocca niente, se tocca prima una bilia degli altri, o se dopo il contatto nessuna bilia va in buca o a sponda. Chi viene dopo mette la bianca dove vuole.</li>
        <li>La nera imbucata prima del tempo, o con un fallo, fa perdere la partita.</li>
        <li>Dall&apos;alto si vede bene il tavolo, ma la linea di mira è corta: per vedere che cosa si colpisce serve il 3D.</li>
      </ul>
    </details>
  );
}
