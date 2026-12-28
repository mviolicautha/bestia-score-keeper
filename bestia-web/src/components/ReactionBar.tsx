"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Smile, X } from "lucide-react";
import { REACTIONS, type ReactionId } from "@/lib/reactions";
import { REACTION_COOLDOWN_MS } from "@/lib/useReactions";
import { haptic } from "./ui";

/**
 * Le reazioni sul telefono: un pulsante in basso, a portata di pollice, che apre la griglia.
 * Sta in fondo alla pagina e resta agganciato al bordo dello schermo mentre si scorre: così ha
 * il suo spazio e, arrivati in fondo, non copre niente. Aperto o chiuso lo decide la pagina,
 * che apre il canale solo quando serve.
 */
export function ReactionBar({
  over = false,
  open,
  onOpenChange,
  onSend,
  hint = "Si vedono sulla TV.",
}: {
  /** Sopra una vista a schermo intero, invece che in fondo alla pagina. */
  over?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** false se non è partita. */
  onSend: (reaction: ReactionId) => boolean;
  /** Dove si vedono. */
  hint?: string;
}) {
  /** L'emoji appena mandata: finché c'è, i pulsanti sono in pausa. */
  const [sent, setSent] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), REACTION_COOLDOWN_MS);
    return () => clearTimeout(t);
  }, [sent]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <div className={`pointer-events-none bottom-0 flex flex-col-reverse items-end gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] ${over ? "fixed inset-x-0 z-50 px-2" : "sticky z-30 mt-4"}`}>
      <button
        onClick={() => {
          setFailed(false);
          onOpenChange(!open);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full bg-night-600 px-4 text-sm font-bold text-white shadow-lg shadow-black/40 ring-1 ring-white/10 hover:bg-night-700"
      >
        {open ? <X size={18} /> : <Smile size={18} />} Reazioni
      </button>
      {/* chiuso resta nella pagina, nascosto: la pausa va avanti e riaprendo si vede quanto manca davvero */}
      <section
        id={panelId}
        hidden={!open}
        aria-label="Reazioni"
        className="pointer-events-auto w-full max-w-lg rounded-3xl bg-night-800 p-3 shadow-2xl shadow-black/50 ring-1 ring-white/10"
      >
        <p role="status" className={`px-1 text-sm ${failed ? "font-semibold text-red-200" : "text-white/70"}`}>
          {failed ? "Non sei collegato: riprova tra un attimo" : sent ? `${sent} Mandata!` : hint}
        </p>
        <div className="my-2 h-1">{sent && <Cooldown />}</div>
        <ul className="grid grid-cols-5 gap-1.5">
          {REACTIONS.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => {
                  const ok = onSend(r.id);
                  setFailed(!ok);
                  if (!ok) return;
                  haptic();
                  setSent(r.emoji);
                }}
                disabled={sent !== null}
                className="flex min-h-14 w-full flex-col items-center justify-center rounded-2xl bg-night-700 transition hover:bg-night-600 active:scale-95 disabled:opacity-40"
              >
                <span className="text-2xl leading-8" aria-hidden>
                  {r.emoji}
                </span>
                <span className="text-[10px] font-semibold text-white/80">{r.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** La riga che si accorcia fino a quando se ne può mandare un'altra. */
function Cooldown() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const line = bar.current?.animate?.([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: REACTION_COOLDOWN_MS, fill: "forwards" });
    return () => line?.cancel();
  }, []);
  return <div ref={bar} className="h-full origin-left rounded-full bg-gold-400" />;
}
