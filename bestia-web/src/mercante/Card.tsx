"use client";

/* eslint-disable @next/next/no-img-element -- carte già pronte in due disegni (WebP): non serve l'ottimizzazione di Next */
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { backFile, CARDS, cardFile } from "./cards";

/** Una carta del Mercante. Si dimensiona dalla larghezza del contenitore. */
export function Card({
  card,
  dim = false,
  className = "",
  full = false,
}: {
  card: number;
  dim?: boolean;
  className?: string;
  /** Quella incisa, per quando si guarda in grande. */
  full?: boolean;
}) {
  const c = CARDS[card - 1];
  return (
    <span
      role="img"
      aria-label={dim ? `${c.name}, uscita` : c.name}
      // Sotto c'è quella semplice, di solito già scaricata: mentre arriva l'incisa non resta un buco.
      style={full ? { backgroundImage: `url(${cardFile(card, false)})` } : undefined}
      className={`relative block aspect-[5/8] overflow-hidden rounded-[4.8%/3%] bg-[#f7ecd2] bg-cover shadow-lg ring-1 ring-black/40 transition duration-500 ${dim ? "opacity-40 grayscale" : ""} ${className}`}
    >
      <img src={cardFile(card, full)} alt="" className="absolute inset-0 h-full w-full object-cover" />
    </span>
  );
}

/** Il dorso: rosso per il mazzo che si vende, blu per quello da cui si estraggono i premi. */
export function CardBack({ deck, label, className = "" }: { deck: "rosso" | "blu"; label?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`@container relative block aspect-[5/8] overflow-hidden rounded-[4.8%/3%] bg-[#f7ecd2] shadow-lg ring-1 ring-black/40 ${className}`}
    >
      <img src={backFile(deck)} alt="" className="absolute inset-0 h-full w-full object-cover" />
      <span className={`absolute inset-0 grid place-items-center text-[22cqw] font-black leading-none ${deck === "rosso" ? "text-[#8e1f1f]" : "text-[#1d3b75]"}`}>{label ?? "M"}</span>
    </span>
  );
}

/** Carte in griglia: toccandone una si vede grande. */
export function CardGrid({
  cards,
  out = [],
  visible = () => true,
  empty = "Ancora nessuna carta.",
  shown = [],
  busy = false,
  onShow,
  columns = "grid-cols-3 gap-3",
}: {
  cards: number[];
  out?: number[];
  /** Le altre restano coperte. */
  visible?: (card: number) => boolean;
  empty?: string;
  /** Quelle che il proprietario mostra a tutti. */
  shown?: number[];
  busy?: boolean;
  /** Se c'è, sotto ogni carta in gioco si sceglie se mostrarla. */
  onShow?: (cards: number[], shown: boolean) => void;
  columns?: string;
}) {
  const [zoom, setZoom] = useState<number | null>(null);
  const alive = cards.filter((c) => !out.includes(c));
  const allShown = alive.every((c) => shown.includes(c));
  // quelle ancora in gioco davanti
  const sorted = [...cards].sort((a, b) => Number(out.includes(a)) - Number(out.includes(b)));
  return (
    <>
      {onShow && alive.length > 0 && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-xs text-white/50">Le vedi solo tu, finché non le mostri.</p>
          <button type="button" disabled={busy} onClick={() => onShow(alive, !allShown)} className="shrink-0 text-xs font-bold text-gold-400 disabled:opacity-50">
            {allShown ? "Copri tutte" : "Mostra tutte"}
          </button>
        </div>
      )}
      <div className={`grid ${columns}`}>
        {sorted.map((c, i) => {
          if (!visible(c)) return <CardBack key={`coperta-${i}`} deck="rosso" />;
          const on = shown.includes(c);
          return (
            <div key={c}>
              <button type="button" onClick={() => setZoom(c)} className="block w-full transition active:scale-95">
                <Card card={c} dim={out.includes(c)} />
              </button>
              {onShow && alive.includes(c) && (
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={on}
                  aria-label={`${CARDS[c - 1].name}: mostra a tutti`}
                  onClick={() => onShow([c], !on)}
                  className={`mt-1.5 flex w-full items-center justify-center gap-1 rounded-full py-2 text-[0.7rem] font-bold ring-1 disabled:opacity-60 ${on ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-black/35 text-white/75 ring-white/15"}`}
                >
                  {on ? <Eye size={14} /> : <EyeOff size={14} />}
                  {on ? "Mostrata" : "Coperta"}
                </button>
              )}
            </div>
          );
        })}
        {cards.length === 0 && <p className="col-span-full text-sm text-white/50">{empty}</p>}
      </div>
      <CardZoom card={zoom} onClose={() => setZoom(null)} />
    </>
  );
}

/** Una carta in grande. */
export function CardZoom({ card, onClose }: { card: number | null; onClose: () => void }) {
  return (
    <Sheet open={card !== null} onClose={onClose} title={card ? CARDS[card - 1].name : ""}>
      {card && <Card card={card} full className="mx-auto w-[min(20rem,42dvh)]" />}
    </Sheet>
  );
}
