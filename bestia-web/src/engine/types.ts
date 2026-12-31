/**
 * Tipi del motore di gioco della Bestia.
 *
 * Il motore è puro: nessuna dipendenza da React, browser o database.
 * Tutti gli importi sono in CENTESIMI interi, per evitare errori di arrotondamento.
 */

export type PlayerId = string;

export interface GameRules {
  /** Giocatori attivi minimi per poter passare o giocare una mano. */
  minPlayers: number;
  /** Giocatori attivi massimi al tavolo. */
  maxPlayers: number;
}

export const DEFAULT_RULES: GameRules = { minPlayers: 5, maxPlayers: 10 };

/** Un gruppo vincente: un giocatore singolo o una società, con le prese fatte. */
export interface WinnerGroup {
  playerIds: PlayerId[];
  /** Prese fatte dal gruppo (la somma delle prese di tutti i gruppi deve essere 3). */
  tricks: 1 | 2 | 3;
}

/**
 * Eventi della partita. La partita è la sequenza dei suoi eventi:
 * lo stato si ottiene rigiocandoli (vedi `replay`), e "annulla" vuol dire
 * togliere l'ultimo evento.
 */
export type GameEvent =
  | { type: "game_started"; baseBetCents: number; rules?: Partial<GameRules> }
  /**
   * Aggiunge un giocatore. Se l'id esiste già ed è uscito, rientra al tavolo.
   * I posti seguono il giro del tavolo in senso orario (è l'ordine in cui passa il mazzo):
   * con `seatAfter` si siede subito dopo quel giocatore, altrimenti dopo l'ultimo
   * (chi rientra senza `seatAfter` riprende il suo vecchio posto).
   */
  | { type: "player_added"; playerId: PlayerId; name: string; seatAfter?: PlayerId }
  | { type: "player_left"; playerId: PlayerId }
  /**
   * Toglie del tutto un giocatore seduto per sbaglio: solo prima della prima mano
   * (giocata, passata o data male), quando non ha ancora vinto né pagato niente.
   * Sparisce dal tavolo e dai conti, come se non si fosse mai seduto.
   */
  | { type: "player_removed"; playerId: PlayerId }
  /** Il giocatore cambia posto: si siede subito dopo `seatAfter` nel giro del tavolo. */
  | { type: "player_moved"; playerId: PlayerId; seatAfter: PlayerId }
  | { type: "bet_changed"; baseBetCents: number }
  /** La mano non si gioca: il mazzo passa e il nuovo mazziere versa la messa. */
  | { type: "hand_passed" }
  /**
   * Passano tutti: come tante mani passate quanti sono i giocatori al tavolo. Ognuno versa la
   * messa e il mazzo torna a chi ce l'aveva. È un evento solo, così si annulla in un colpo.
   */
  | { type: "round_passed" }
  /**
   * Il mazziere sbaglia a dare le carte: va in bestia (paga quanto il piatto, che quindi
   * raddoppia), la mano non si gioca e il mazzo passa al prossimo, che versa la messa.
   */
  | { type: "misdeal" }
  /**
   * Mano giocata. `losers` è una lista di gruppi: ogni gruppo (singolo o società)
   * va in bestia e paga l'intero piatto, diviso tra i suoi membri.
   */
  | { type: "hand_played"; winners: WinnerGroup[]; losers: PlayerId[][] }
  /**
   * Il master divide un piatto alto in più mani uguali (es. 70 € in due mani da 35 €), così
   * la bestia fa meno paura e gioca più gente. Le mani si giocano una dopo l'altra e ognuna
   * sale con le messe come un piatto normale (mano passata compresa); le bestie versate nel
   * frattempo formano il piatto successivo, che a sua volta si potrà dividere.
   */
  | { type: "pot_split"; hands: number }
  | { type: "game_ended" };

export type GameEventType = GameEvent["type"];

export interface PlayerStats {
  /** Mani in cui il giocatore ha preso almeno una parte del piatto. */
  handsWon: number;
  /** Prese totali (in società ogni membro riceve le prese del gruppo). */
  tricks: number;
  /** Volte in cui è andato in bestia. */
  bestie: number;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  /** Ordine di arrivo (0 = primo): non cambia se altri si siedono in mezzo. Serve per colori stabili. */
  joinOrder: number;
  balanceCents: number;
  active: boolean;
  stats: PlayerStats;
}

export type GameStatus = "not_started" | "in_progress" | "ended";

/** Massimo numero di mani in cui si può dividere un piatto. */
export const MAX_SPLIT_HANDS = 5;

/** Un piatto diviso in più mani (vedi l'evento `pot_split`). */
export interface PotSplit {
  /** Importi delle mani in cui è stato diviso il piatto, in ordine di gioco (prima delle messe). */
  hands: number[];
  /** Indice della mano che si sta giocando (0 = la prima). */
  current: number;
  /** Il piatto che si forma per dopo: le bestie (anche per carte date male) delle mani divise. */
  nextPotCents: number;
}

export interface GameState {
  status: GameStatus;
  rules: GameRules;
  baseBetCents: number;
  /** Il piatto della mano che si gioca (con il piatto diviso: solo la mano in corso). */
  potCents: number;
  /** Piatto diviso in più mani, o null se si gioca un piatto unico. */
  split: PotSplit | null;
  dealerId: PlayerId | null;
  /** Ordine dei posti al tavolo (anche chi è uscito resta, con active=false). */
  players: PlayerState[];
  handsPlayed: number;
  handsPassed: number;
  /** Mani in cui il mazziere ha sbagliato a dare le carte. */
  misdeals: number;
  maxPotCents: number;
}

/** Effetto di un evento: utile per cronologia, grafici e vista TV. */
export interface EventOutcome {
  /** Variazione del saldo per ogni giocatore toccato dall'evento (messa compresa). */
  deltas: Record<PlayerId, number>;
  /**
   * La parte di `deltas` che è messa: negativa per chi la versa (il nuovo mazziere),
   * positiva per chi se la riprende (il mazziere che esce, o a fine partita).
   */
  ante: Record<PlayerId, number>;
  /** Netto dell'evento: `deltas` senza la messa. È quanto si è vinto o pagato nella mano. */
  net: Record<PlayerId, number>;
  /** La messa in vigore dopo l'evento (con `bet_changed`: quella nuova). */
  betCents: number;
  potBefore: number;
  potAfter: number;
  dealerBefore: PlayerId | null;
  dealerAfter: PlayerId | null;
  /** Il piatto diviso prima e dopo l'evento (null se non era diviso). */
  splitBefore?: PotSplit | null;
  splitAfter?: PotSplit | null;
}

export interface HistoryEntry {
  index: number;
  event: GameEvent;
  outcome: EventOutcome;
  /** Saldi di tutti i giocatori dopo l'evento. */
  balances: Record<PlayerId, number>;
}

export type EngineErrorCode =
  | "NOT_STARTED"
  | "ALREADY_STARTED"
  | "GAME_ENDED"
  | "POT_NOT_CLEAN"
  | "TABLE_FULL"
  | "INVALID_NAME"
  | "INVALID_SEAT"
  | "TABLE_LOCKED"
  | "DUPLICATE_NAME"
  | "ALREADY_ACTIVE"
  | "UNKNOWN_PLAYER"
  | "PLAYER_NOT_ACTIVE"
  | "INVALID_BET"
  | "NOT_ENOUGH_PLAYERS"
  | "EMPTY_POT"
  | "INVALID_WINNERS"
  | "INVALID_LOSERS"
  | "INVALID_SPLIT";

export class EngineError extends Error {
  constructor(
    public readonly code: EngineErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "EngineError";
  }
}
