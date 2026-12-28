"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Maximize2, Minimize2, Minus, Plus, X } from "lucide-react";
import type { GameState, HistoryEntry, PlayerState } from "@/engine";
import type { Fan } from "@/lib/fans";
import { Table } from "@/components/Table";
import { Table3D, ZOOM, type Table3DHandle } from "@/components/tavolo3d";

export const TABLE_VIEWS = ["tavolo", "posto"] as const;
export type TableView = (typeof TABLE_VIEWS)[number];

export function TopTable({ state, me }: { state: GameState; me: PlayerState | null }) {
  return <Table state={state} badgeFor={(pid) => (pid === me?.id ? { label: "Tu", ring: "ring-sky-400", dot: "bg-sky-400" } : null)} />;
}

/** Il tavolo dall'alto, come sempre, o in 3D: dagli occhi del proprio personaggio o, per chi guarda soltanto, da davanti. */
export function TableViews({
  state,
  history,
  me,
  view,
  onView,
  full,
  onFull,
  fans,
  paused = false,
  onReady,
}: {
  state: GameState;
  history: HistoryEntry[];
  /** null = guarda soltanto. */
  me: PlayerState | null;
  view: TableView;
  onView: (view: TableView) => void;
  full: boolean;
  onFull: (full: boolean) => void;
  /** Chi c'è in platea. */
  fans: readonly Fan[];
  /** Sopra c'è una scenetta: il 3D aspetta. */
  paused?: boolean;
  onReady: (table: Table3DHandle | null) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState<"no" | "ask" | "dismissed">("no");
  const [zoom, setZoom] = useState(0);
  const fail = () => {
    setFailed(true);
    onFull(false);
    onView("tavolo");
  };
  return (
    <>
      <div role="group" aria-label="Vista del tavolo" inert={full} className="mx-auto mb-2 flex w-fit rounded-full bg-night-800 p-1 ring-1 ring-white/5">
        {TABLE_VIEWS.map((v) => (
          <button
            key={v}
            onClick={() => {
              setFailed(false);
              onView(v);
            }}
            aria-pressed={view === v}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${view === v ? "bg-night-600 text-white" : "text-white/60 hover:text-white/85"}`}
          >
            {v === "tavolo" ? "Tavolo" : me ? "Dal mio posto" : "Tavolo 3D"}
          </button>
        ))}
      </div>
      {failed && (
        <p role="status" className="mb-2 text-center text-sm text-red-200">
          Il 3D non parte su questo telefono.
        </p>
      )}
      {view === "tavolo" ? (
        <TopTable state={state} me={me} />
      ) : (
        <>
          {/* Il posto nella pagina resta occupato anche a schermo intero, così uscendo si è dove si era. */}
          <div className="h-[58dvh]">
            <div className={full ? "fixed inset-0 z-40 touch-none bg-night-950 pt-[env(safe-area-inset-top)]" : "h-full touch-manipulation overflow-hidden rounded-3xl bg-night-950 ring-1 ring-white/5"}>
              <div className="relative h-full">
                <Table3D state={state} history={history} seatOf={me?.id} zoom={zoom} fans={fans} paused={paused} onReady={onReady} onFail={fail} onSlow={() => setSlow((s) => (s === "no" ? "ask" : s))} />
                <button onClick={() => onFull(!full)} aria-label={full ? "Esci dallo schermo intero" : "Schermo intero"} className={`${onScene} absolute right-2 top-2`}>
                  {full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
                </button>
                {me && (
                  <div role="group" aria-label="Zoom" className={`absolute left-2 flex gap-2 ${full ? "bottom-[max(0.75rem,env(safe-area-inset-bottom))]" : "bottom-2"}`}>
                    <button onClick={() => setZoom(zoom - 1)} disabled={zoom <= ZOOM.min} aria-label="Allarga la visuale" className={onScene}>
                      <Minus size={22} />
                    </button>
                    <button onClick={() => setZoom(zoom + 1)} disabled={zoom >= ZOOM.max} aria-label="Avvicina la visuale" className={onScene}>
                      <Plus size={22} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {slow === "ask" && (
            <div role="status" className={`flex items-center gap-1 rounded-2xl bg-night-800 py-1 pl-3 text-sm text-white/70 ring-1 ring-white/10 ${full ? "fixed inset-x-2 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.5rem)] z-50 mx-auto max-w-lg" : "mt-2"}`}>
              <span className="flex-1">Il 3D va a scatti su questo telefono.</span>
              <button
                onClick={() => {
                  setSlow("dismissed");
                  onView("tavolo");
                }}
                className="min-h-11 rounded-full px-2 font-semibold text-white hover:bg-white/10"
              >
                Torna al tavolo
              </button>
              <button onClick={() => setSlow("dismissed")} aria-label="Chiudi" className="grid h-11 w-11 place-items-center rounded-full text-white/60 hover:bg-white/10">
                <X size={18} />
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Pulsanti tondi sopra il tavolo 3D. */
const onScene = "grid h-11 w-11 touch-manipulation place-items-center rounded-full bg-night-950/75 text-white ring-1 ring-white/15 transition active:scale-95 disabled:opacity-35";

/** Schermo intero: la vista copre già tutta la pagina da sola; dove il browser lo permette (non su iPhone) spariscono anche le sue barre. */
export function useFullScreen(on: boolean, close: () => void) {
  const exit = useEffectEvent(close);
  /** Lo si vuole ancora? Il browser risponde dopo un attimo, quando magari si è già usciti. */
  const wanted = useRef(false);
  useEffect(() => {
    if (!on) return;
    const page = document.documentElement;
    let granted = false;
    const release = () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
    wanted.current = true;
    page.style.overflow = "hidden";
    // si esce anche con Esc o, su Android, col gesto "indietro"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && exit();
    const onChange = () => {
      if (document.fullscreenElement) granted = true;
      else if (granted) exit();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    void page.requestFullscreen?.().then(
      () => {
        granted = true;
        if (!wanted.current) release();
      },
      () => {
        /* non permesso: resta la vista a tutta pagina */
      },
    );
    return () => {
      wanted.current = false;
      page.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onChange);
      release();
    };
  }, [on]);
}
