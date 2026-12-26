import type { PlayedHands } from "@/lib/tvFacts";

/** Nella classifica della TV: in quante mani è entrato in gioco, in percentuale. */
export function TvPlayShare({ hands }: { hands: PlayedHands | undefined }) {
  if (!hands?.present) return <span className="w-[2.3em] shrink-0" aria-hidden />;
  const pct = Math.round((hands.played / hands.present) * 100);
  return (
    <span className="tabular w-[2.3em] shrink-0 whitespace-nowrap text-right font-semibold text-white/65" title={`Ha giocato ${hands.played} mani su ${hands.present}`}>
      <span className="text-[0.8em]">{pct}%</span>
    </span>
  );
}
