"use client";

/* eslint-disable @next/next/no-img-element -- figure già pronte in due misure (WebP): non serve l'ottimizzazione di Next */
import { useState } from "react";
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
export function CardGrid({ cards, out = [], empty = "Ancora nessuna carta." }: { cards: number[]; out?: number[]; empty?: string }) {
  const [zoom, setZoom] = useState<number | null>(null);
  // quelle ancora in gioco davanti
  const sorted = [...cards].sort((a, b) => Number(out.includes(a)) - Number(out.includes(b)));
  return (
    <>
      <div className="grid grid-cols-3 gap-3">
        {sorted.map((c) => (
          <button key={c} type="button" onClick={() => setZoom(c)} className="block transition active:scale-95">
            <Card card={c} dim={out.includes(c)} sizes="(max-width: 512px) 30vw, 150px" />
          </button>
        ))}
        {cards.length === 0 && <p className="col-span-3 text-sm text-white/50">{empty}</p>}
      </div>
      <Sheet open={zoom !== null} onClose={() => setZoom(null)} title={zoom ? CARDS[zoom - 1].name : ""}>
        {zoom && (
          <>
            <Card card={zoom} sizes="320px" className="mx-auto w-[min(20rem,42dvh)]" />
            <p className="mt-4 text-center text-white/70">{CARDS[zoom - 1].meaning}</p>
          </>
        )}
      </Sheet>
    </>
  );
}
