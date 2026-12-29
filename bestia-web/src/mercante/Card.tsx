"use client";

/* eslint-disable @next/next/no-img-element -- figure già pronte in due misure (WebP): non serve l'ottimizzazione di Next */
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Sheet } from "@/components/Sheet";
import { CARDS } from "./cards";

const file = (card: number, small: boolean) => `/mercante/${small ? "s/" : ""}${String(card).padStart(2, "0")}.webp`;

/** Una carta del Mercante: figura, numero e nome. Si dimensiona dalla larghezza del contenitore. */
export function Card({
  card,
  dim = false,
  className = "",
  sizes = "120px",
}: {
  card: number;
  dim?: boolean;
  className?: string;
  /** Quanto sarà larga a schermo (attributo `sizes`): decide se basta la figura piccola. */
  sizes?: string;
}) {
  const c = CARDS[card - 1];
  return (
    <span
      role="img"
      aria-label={dim ? `${c.name}, uscita` : c.name}
      className={`@container relative block aspect-[5/8] overflow-hidden rounded-[7%/4.4%] bg-[#f7ecd2] shadow-lg ring-1 ring-black/40 transition duration-500 ${dim ? "opacity-40 grayscale" : ""} ${className}`}
    >
      <span className="absolute inset-[3.5%] flex flex-col overflow-hidden rounded-[5%/3%] border border-[#7a4a1e]/60">
        <span className="relative min-h-0 flex-1">
          <img src={file(card, false)} srcSet={`${file(card, true)} 180w, ${file(card, false)} 540w`} sizes={sizes} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="tabular absolute left-[5%] top-[3%] rounded-full bg-[#f7ecd2]/90 px-[0.45em] text-[9cqw] font-black leading-[1.5] text-[#5b2c12]">{card}</span>
        </span>
        <span className="grid h-[16%] place-items-center border-t border-[#7a4a1e]/60 bg-[#f7ecd2] px-[2%] text-center text-[9.5cqw] font-black leading-[1.02] text-[#5b2c12]">
          {c.name}
        </span>
      </span>
    </span>
  );
}

/** Il dorso: rosso per il mazzo che si vende, blu per quello da cui si estraggono i premi. */
export function CardBack({ deck, label, className = "" }: { deck: "rosso" | "blu"; label?: string; className?: string }) {
  const [a, b] = deck === "rosso" ? ["#8e1f1f", "#a93030"] : ["#1d3b75", "#2a5096"];
  return (
    <span
      aria-hidden
      className={`@container relative block aspect-[5/8] overflow-hidden rounded-[7%/4.4%] bg-[#f7ecd2] shadow-lg ring-1 ring-black/40 ${className}`}
    >
      <span
        className="absolute inset-[5%] grid place-items-center rounded-[5%/3%]"
        style={{ background: `repeating-linear-gradient(45deg, ${a} 0 6cqw, ${b} 6cqw 12cqw)` }}
      >
        <span className="grid h-[46cqw] w-[46cqw] place-items-center rounded-full border-[1.5cqw] border-[#f7ecd2] text-[26cqw] font-black text-[#f7ecd2]" style={{ background: a }}>
          {label ?? "M"}
        </span>
      </span>
    </span>
  );
}

/** Carte in griglia: toccandone una si vede grande, con quello che vuol dire. */
export function CardGrid({
  cards,
  out = [],
  visible = () => true,
  empty = "Ancora nessuna carta.",
  shown = [],
  busy = false,
  onShow,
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
      <div className="grid grid-cols-3 gap-3">
        {sorted.map((c, i) => {
          if (!visible(c)) return <CardBack key={`coperta-${i}`} deck="rosso" />;
          const on = shown.includes(c);
          return (
            <div key={c}>
              <button type="button" onClick={() => setZoom(c)} className="block w-full transition active:scale-95">
                <Card card={c} dim={out.includes(c)} sizes="(max-width: 512px) 30vw, 150px" />
              </button>
              {onShow && alive.includes(c) && (
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={on}
                  aria-label={`${CARDS[c - 1].name}: mostra a tutti`}
                  onClick={() => onShow([c], !on)}
                  className={`mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-xs font-bold ring-1 disabled:opacity-60 ${on ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-night-800 text-white/70 ring-white/15"}`}
                >
                  {on ? <Eye size={14} /> : <EyeOff size={14} />}
                  {on ? "Mostrata" : "Coperta"}
                </button>
              )}
            </div>
          );
        })}
        {cards.length === 0 && <p className="col-span-3 text-sm text-white/50">{empty}</p>}
      </div>
      <CardZoom card={zoom} onClose={() => setZoom(null)} />
    </>
  );
}

/** Una carta in grande, con quello che vuol dire. */
export function CardZoom({ card, onClose }: { card: number | null; onClose: () => void }) {
  return (
    <Sheet open={card !== null} onClose={onClose} title={card ? CARDS[card - 1].name : ""}>
      {card && (
        <>
          <Card card={card} sizes="320px" className="mx-auto w-[min(20rem,42dvh)]" />
          <p className="mt-4 text-center text-white/70">{CARDS[card - 1].meaning}</p>
        </>
      )}
    </Sheet>
  );
}
