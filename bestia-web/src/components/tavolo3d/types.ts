import type { GameState, HistoryEntry, PlayerId } from "@/engine";
import type { Fan } from "@/lib/fans";
import type { ReactionId } from "@/lib/reactions";

/** Quello che si può chiedere al tavolo 3D quando è in scena. */
export interface Table3DHandle {
  /** Il personaggio di questo giocatore, o di questo spettatore, fa il gesto (ignorato se non c'è). */
  react: (id: string, reaction: ReactionId) => void;
}

/** Zoom dal proprio posto: 0 = dai propri occhi, sotto ci si alza alle proprie spalle fino a vedere tutti, sopra ci si avvicina. */
export const ZOOM = { min: -3, max: 2 } as const;

export interface Table3DProps {
  state: GameState;
  history: HistoryEntry[];
  /** Guarda dagli occhi di questo giocatore; senza, da davanti come sulla TV. */
  seatOf?: PlayerId | null;
  /** Solo con `seatOf`: da ZOOM.min a ZOOM.max, di partenza 0. */
  zoom?: number;
  /** Chi guarda la partita da fuori: sta in platea, in fondo a sinistra, al posto della band. */
  fans?: readonly Fan[];
  /** La jazz band sul palco in fondo: c'è quando c'è la musica di sottofondo e in platea non c'è nessuno. */
  band?: boolean;
  /** La ballerina di pertica sul palco di fronte alla band. */
  dancer?: boolean;
  /** La moto in palio, in esposizione fra la band e la ballerina. */
  prize?: boolean;
  /** Finché è vero le mani nuove aspettano: sopra c'è un momento a tutto schermo. */
  paused?: boolean;
  /** Il tavolo è in scena (con cosa gli si può chiedere), o non lo è più (null). */
  onReady?: (table: Table3DHandle | null) => void;
  /** Non parte, o si è fermato: chi lo usa torna alla vista normale. */
  onFail: () => void;
  /** Va a scatti anche con la grafica al minimo. */
  onSlow?: () => void;
}
