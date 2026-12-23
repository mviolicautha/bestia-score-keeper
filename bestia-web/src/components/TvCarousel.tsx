"use client";

import { useEffect, useState } from "react";
import type { TvFact } from "@/lib/tvFacts";

/** Ogni quanto cambia la schermata del pannello. */
export const SLIDE_MS = 9000;

export interface Slide {
  key: string;
  node: React.ReactNode;
  /** Altezza del contenuto in em: se il pannello è più basso (tanti giocatori) il testo si rimpicciolisce per starci. */
  heightEm?: number;
}

/**
 * Pannello della TV che fa girare le schermate (ultime mani, curiosità, premi…).
 * Quando cambia `resetKey` (una nuova mano) torna alla prima.
 */
export function TvCarousel({ slides, resetKey }: { slides: Slide[]; resetKey: number }) {
  const [index, setIndex] = useState(0);
  const [seenReset, setSeenReset] = useState(resetKey);
  if (resetKey !== seenReset) {
    setSeenReset(resetKey);
    setIndex(0);
  }

  const count = slides.length;
  useEffect(() => {
    if (count < 2) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => clearInterval(t);
  }, [count, resetKey]);

  const current = slides[index % Math.max(1, count)];
  if (!current) return null;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div key={current.key} className="min-h-0 flex-1 animate-pop-in overflow-hidden [container-type:size]">
        <div className="h-full" style={current.heightEm ? { fontSize: `min(1em, ${(100 / current.heightEm).toFixed(2)}cqh)` } : undefined}>
          {current.node}
        </div>
      </div>
      {count > 1 && (
        <div className="flex shrink-0 justify-center gap-[0.35em] pt-[0.4em]" aria-hidden>
          {slides.map((s, i) => (
            <span
              key={s.key}
              className={`h-[0.35em] rounded-full transition-all ${i === index % count ? "w-[1.4em] bg-gold-400" : "w-[0.35em] bg-white/20"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const TONE: Record<TvFact["tone"], string> = {
  gain: "text-gain",
  loss: "text-loss",
  gold: "text-gold-400",
  plain: "text-white",
};

/**
 * Una curiosità a tutto pannello. Il testo segue l'altezza del pannello, così non si taglia mai;
 * quando è basso (tanti giocatori in classifica) l'emoji va di fianco, per lasciare spazio alle scritte.
 */
export function FactCard({ emoji, title, headline, detail, tone }: Omit<TvFact, "id">) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-[0.15em] text-center text-[length:min(1em,9.5cqh)] [@container_(max-height:9em)]:flex-row [@container_(max-height:9em)]:gap-[1em] [@container_(max-height:9em)]:text-left [@container_(max-height:9em)]:text-[length:min(1em,14cqh)]">
      <p className="shrink-0 text-[2.6em] leading-none" aria-hidden>
        {emoji}
      </p>
      <div className="flex min-w-0 flex-col gap-[0.15em]">
        <p className="mt-[0.2em] text-[0.7em] font-bold uppercase tracking-[0.25em] text-gold-400">{title}</p>
        <p className={`tabular line-clamp-2 text-[1.6em] font-black leading-tight ${TONE[tone]}`}>{headline}</p>
        <p className="max-w-[22em] text-[0.85em] text-white/65">{detail}</p>
      </div>
    </div>
  );
}
