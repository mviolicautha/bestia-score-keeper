"use client";

import { Card, CardBack } from "./Card";
import { DECK_SIZE, ownerOf, type MercanteState } from "./engine";
import { nameIn } from "./parts";

/**
 * Tutte e quaranta, spente se uscite. Durante l'asta sono scoperte solo quelle mostrate: le altre non
 * dicono se sono nel mazzo o in mano a qualcuno. Finita l'asta sono tutte in gioco e si scoprono, ma
 * il nome di chi ce l'ha resta solo su quelle mostrate. Sul telefono, chi guarda trova anche le sue.
 */
export function Board({
  s,
  me = null,
  onPick,
  className = "",
  cell = "",
}: {
  s: MercanteState;
  /** Chi guarda: le sue carte sono scoperte e segnate. Sulla TV, che vedono tutti, nessuno. */
  me?: string | null;
  /** Se c'è, le carte scoperte si toccano. */
  onPick?: (card: number) => void;
  className?: string;
  cell?: string;
}) {
  const latest = s.called.at(-1);
  return (
    <ul aria-label="Tutte le carte" className={`grid ${className}`}>
      {Array.from({ length: DECK_SIZE }, (_, i) => i + 1).map((c) => {
        const out = s.called.includes(c);
        const mine = me !== null && !out && ownerOf(s, c) === me;
        const owner = mine ? "Tu" : s.shown.includes(c) && !out ? nameIn(s, ownerOf(s, c)) : null;
        const prize = s.prizes.some((p) => p.card === c);
        const up = s.phase !== "asta" || owner !== null;
        const card = up ? <Card card={c} dim={out} className={c === latest && s.phase === "conta" ? "ring-4 ring-loss" : ""} /> : <CardBack deck="rosso" label={String(c)} />;
        return (
          <li key={c} className={`relative mx-auto w-full ${cell} ${prize ? "rounded-[4.8%/3%] ring-4 ring-gold-400" : mine ? "rounded-[4.8%/3%] ring-2 ring-gold-400" : ""}`}>
            {up && onPick ? (
              <button type="button" onClick={() => onPick(c)} className="block w-full transition active:scale-95">
                {card}
              </button>
            ) : (
              card
            )}
            {owner && s.phase !== "fine" && (
              <span className="pointer-events-none absolute inset-x-[6%] top-[54%] truncate rounded-full bg-gold-400 px-[0.4em] text-center text-[0.72em] font-black leading-[1.5] text-night-950 shadow">{owner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
