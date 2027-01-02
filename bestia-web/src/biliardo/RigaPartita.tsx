import { ownTitle, scoreText, targetText, versus, winnerText } from "./incontro";
import type { GameInfo } from "./store";

const when = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Una partita in un elenco: chi contro chi, il risultato, e sotto com'è finita e quando. */
export function RigaPartita({ game: g, notes = [] }: { game: GameInfo; /** Da aggiungere in fondo. */ notes?: (string | null | undefined | false)[] }) {
  const m = g.match, score = m && scoreText(m);
  const state = g.ended ? ((m && winnerText(m)) ?? "Finita") : m ? `In corso · ${targetText(m.target)}` : "In corso";
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words font-bold leading-snug">
          {m ? (
            <>
              <span className={m.winner === 1 ? "text-white/60" : undefined}>{m.teams[0]}</span>
              <span className="font-normal text-white/45"> vs </span>
              <span className={m.winner === 0 ? "text-white/60" : undefined}>{m.teams[1]}</span>
            </>
          ) : (
            g.title
          )}
        </span>
        <span className="mt-0.5 block text-xs text-white/50">{[state, when(g.updatedAt), m && ownTitle(g.title, m.teams), ...notes].filter(Boolean).join(" · ")}</span>
      </span>
      {score && <span className={`tabular shrink-0 text-xl font-black ${g.ended ? "text-gold-400" : "text-white/80"}`}>{score}</span>}
    </span>
  );
}

/** Come chiamarla in una frase. */
export const gameName = (g: GameInfo) => (g.match ? versus(g.match.teams) : g.title);
