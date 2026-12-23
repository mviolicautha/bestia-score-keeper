"use client";

import { Component, useEffect, useEffectEvent, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import type { GameState, HistoryEntry } from "@/engine";
import { usePref } from "@/lib/prefs";
import { REACTIONS } from "@/lib/reactions";
import { useReactions } from "@/lib/useReactions";
import { Table } from "./Table";
import { Table3D, type Table3DHandle } from "./tavolo3d";

const FAILED_MS = 7000;
const SLOW_MS = 20000;
const REACTION_MS = 4000;
/** Al massimo tante reazioni insieme sul tavolo normale: la quarta manda via la più vecchia. */
const MAX_REACTIONS = 3;

/** Il tavolo 3D della TV: acceso o spento su questo dispositivo, spento di partenza. */
export function useTv3D() {
  const [pref, setPref] = usePref("tv-3d", "off", ["on", "off"] as const);
  const [failed, setFailed] = useState(false);
  const on = pref === "on";
  return {
    on,
    failed,
    toggle: () => {
      setFailed(false);
      setPref(on ? "off" : "on");
    },
    /** Non parte o si è rotto: di nuovo il tavolo normale, con l'avviso. */
    fail: () => {
      setFailed(true);
      setPref("off");
    },
    clearFailed: () => setFailed(false),
  };
}

export type Tv3D = ReturnType<typeof useTv3D>;

/** Interruttore nell'intestazione della TV, accanto a "Audio". Sui telefoni resta solo l'icona. */
export function TvToggle({ on, onToggle, icon: Icon, label }: { on: boolean; onToggle: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={on}
      aria-label={label}
      className={`flex items-center gap-[0.4em] rounded-full bg-night-800 px-[0.9em] py-[0.35em] text-[0.8em] font-bold ring-1 ring-white/10 outline-none transition focus-visible:ring-4 focus-visible:ring-white ${on ? "text-white/80" : "text-white/45"}`}
    >
      <Icon className={`h-[1.1em] w-[1.1em] ${on ? "text-gold-400" : ""}`} />
      <span className="whitespace-nowrap max-sm:hidden">{label}</span>
    </button>
  );
}

/** Il riquadro del tavolo sulla TV: quello di sempre o, se acceso, quello 3D; e le reazioni dai telefoni. */
export function TvTable({
  state,
  history,
  view,
  paused,
  reactionsFrom,
}: {
  state: GameState;
  history: HistoryEntry[];
  view: Tv3D;
  /** Sopra c'è una scenetta: il 3D aspetta. */
  paused: boolean;
  /** Partita di cui ascoltare le reazioni (null = nessuna). */
  reactionsFrom: string | null;
}) {
  const table3d = useRef<Table3DHandle | null>(null);
  const [pills, setPills] = useState<{ key: number; text: string }[]>([]);
  useReactions(reactionsFrom, (playerId, reaction) => {
    const player = state.players.find((p) => p.id === playerId && p.active);
    const emoji = REACTIONS.find((r) => r.id === reaction)?.emoji;
    if (!player || !emoji) return;
    if (table3d.current) return table3d.current.react(playerId, reaction);
    setPills((list) => [...list, { key: (list.at(-1)?.key ?? 0) + 1, text: `${emoji} ${player.name}` }].slice(-MAX_REACTIONS));
  });

  // Le vincite nette dell'ultima mano (senza la messa del nuovo mazziere, come nella scenetta)
  // compaiono per qualche secondo sopra i posti.
  const last = history.at(-1);
  const flash = last?.event.type === "hand_played" ? last.outcome.net : undefined;

  return (
    <section
      className={`relative min-h-0 ${view.on ? "overflow-hidden rounded-[1.2em] bg-night-800 ring-1 ring-white/5" : "grid place-items-center [container-type:size]"}`}
    >
      {view.on ? (
        <Live3D
          state={state}
          history={history}
          paused={paused}
          view={view}
          onReady={(table) => {
            table3d.current = table;
          }}
        />
      ) : (
        // Il tavolo occupa lo spazio disponibile mantenendo le proporzioni.
        <div className="w-[min(100cqw,160cqh)]">
          <Table state={state} variant="tv" flash={flash} flashKey={history.length} animatePot />
        </div>
      )}
      {view.failed && (
        <Passing ms={FAILED_MS} onDone={view.clearFailed} className={notice}>
          Il 3D non parte su questo dispositivo: torno al tavolo normale.
        </Passing>
      )}
      {pills.length > 0 && (
        <div className="pointer-events-none absolute left-0 top-0 flex flex-col items-start gap-[0.3em]">
          {pills.map((p) => (
            <Passing
              key={p.key}
              ms={REACTION_MS}
              onDone={() => setPills((list) => list.filter((x) => x.key !== p.key))}
              className="max-w-[9em] truncate rounded-full bg-night-800/95 px-[0.7em] py-[0.1em] text-[0.8em] font-bold ring-1 ring-white/10"
            >
              {p.text}
            </Passing>
          ))}
        </div>
      )}
    </section>
  );
}

const notice =
  "absolute inset-x-0 bottom-[0.6em] mx-auto flex w-fit max-w-[95%] flex-wrap items-center justify-center gap-[0.6em] rounded-[1em] bg-night-900/95 px-[1em] py-[0.5em] text-center text-[0.75em] font-semibold shadow-2xl ring-1 ring-white/10";
const noticeButton = "rounded-full bg-white/10 px-[0.8em] py-[0.3em] font-bold outline-none hover:bg-white/15 focus-visible:ring-4 focus-visible:ring-white";

/** Il tavolo 3D acceso. Vive finché resta acceso: l'avviso "va a scatti" compare una volta sola per accensione. */
function Live3D({
  state,
  history,
  paused,
  view,
  onReady,
}: {
  state: GameState;
  history: HistoryEntry[];
  paused: boolean;
  view: Tv3D;
  onReady: (table: Table3DHandle | null) => void;
}) {
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  return (
    <>
      <div className="absolute inset-0">
        <Fallible onFail={view.fail}>
          <Table3D
            state={state}
            history={history}
            paused={paused}
            onReady={onReady}
            onFail={view.fail}
            onSlow={() => setSlow((s) => (s === "mai" ? "ora" : s))}
          />
        </Fallible>
      </div>
      {slow === "ora" && (
        <Passing ms={SLOW_MS} onDone={() => setSlow("già detto")} className={notice}>
          <span>Il tavolo 3D va a scatti su questo dispositivo.</span>
          <button onClick={view.toggle} className={noticeButton}>
            Torna al tavolo normale
          </button>
          <button onClick={() => setSlow("già detto")} className={noticeButton}>
            Continua così
          </button>
        </Passing>
      )}
    </>
  );
}

/** Se il 3D si rompe, o non si scarica, la pagina resta in piedi e si torna al tavolo normale. */
class Fallible extends Component<{ onFail: () => void; children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}

/** Compare, resta `ms` millisecondi e svanisce; poi chiama `onDone`. */
function Passing({ ms, onDone, className, children }: { ms: number; onDone: () => void; className: string; children: React.ReactNode }) {
  const done = useEffectEvent(onDone);
  useEffect(() => {
    const t = setTimeout(() => done(), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return (
    <div className={`animate-moment-life ${className}`} style={{ animationDuration: `${ms}ms` }}>
      {children}
    </div>
  );
}
