import type { GameState, HistoryEntry, PlayerId } from "@/engine";
import type { ReactionId } from "@/lib/reactions";

/** Quello che si può chiedere al tavolo 3D quando è in scena. */
export interface Table3DHandle {
  /** Il personaggio di questo giocatore fa il gesto (ignorato se non è al tavolo). */
  react: (playerId: PlayerId, reaction: ReactionId) => void;
}

export interface Table3DProps {
  state: GameState;
  history: HistoryEntry[];
  /** Guarda dagli occhi di questo giocatore; senza, da davanti come sulla TV. */
  seatOf?: PlayerId | null;
  /** Finché è vero le mani nuove aspettano: sopra c'è un momento a tutto schermo. */
  paused?: boolean;
  /** Il tavolo è in scena (con cosa gli si può chiedere), o non lo è più (null). */
  onReady?: (table: Table3DHandle | null) => void;
  /** Non parte, o si è fermato: chi lo usa torna alla vista normale. */
  onFail: () => void;
  /** Va a scatti anche con la grafica al minimo. */
  onSlow?: () => void;
}
