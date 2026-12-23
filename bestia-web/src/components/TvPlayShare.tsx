import type { PlayedHands } from "@/lib/tvFacts";

/** Nella classifica della TV: in quante mani è entrato in gioco. La barra vuota è chi lascia sempre. */
export function TvPlayShare({ hands }: { hands: PlayedHands | undefined }) {
  if (!hands?.present) return <span className="w-[3.4em] shrink-0" aria-hidden />;
  const pct = Math.round((hands.played / hands.present) * 100);
  return (
    <span className="w-[3.4em] shrink-0" title={`Ha giocato ${hands.played} mani su ${hands.present}`}>
      <span className="tabular block whitespace-nowrap text-[0.65em] font-semibold leading-tight text-white/65">
        gioca <b className="text-white">{pct}%</b>
      </span>
      <span className="mt-[0.15em] block h-[0.25em] overflow-hidden rounded-full bg-white/15" aria-hidden>
        <span className="block h-full rounded-full bg-gold-400" style={{ width: `${pct}%` }} />
      </span>
    </span>
  );
}
