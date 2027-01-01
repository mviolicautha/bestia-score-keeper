import { splitCents, splitEvenly } from "./money";
import {
  DEFAULT_RULES,
  EngineError,
  MAX_SPLIT_HANDS,
  type PotSplit,
  type EventOutcome,
  type GameEvent,
  type GameState,
  type HistoryEntry,
  type PlayerId,
  type PlayerState,
  type WinnerGroup,
} from "./types";

export function initialState(): GameState {
  return {
    status: "not_started",
    rules: { ...DEFAULT_RULES },
    baseBetCents: 0,
    potCents: 0,
    split: null,
    dealerId: null,
    players: [],
    handsPlayed: 0,
    handsPassed: 0,
    misdeals: 0,
    maxPotCents: 0,
  };
}

// --- Selettori -------------------------------------------------------------

export const activePlayers = (s: GameState) => s.players.filter((p) => p.active);

/** Piatto "pulito": vuoto o con la sola messa del mazziere (e non diviso in più mani). */
export const isPotClean = (s: GameState) => !s.split && (s.potCents === 0 || s.potCents === s.baseBetCents);

export const canChangeTable = (s: GameState) => s.status === "in_progress" && isPotClean(s);

export const canPlay = (s: GameState) =>
  s.status === "in_progress" && activePlayers(s).length >= s.rules.minPlayers;

export const canEnd = (s: GameState) => s.status === "in_progress" && isPotClean(s);

/** Il tavolo si sta ancora formando: nessuna mano giocata, passata o data male. Si può togliere chi si è seduto per sbaglio. */
export const isSettingUp = (s: GameState) =>
  s.status === "in_progress" && s.handsPlayed === 0 && s.handsPassed === 0 && (s.misdeals ?? 0) === 0;

export function findPlayer(s: GameState, id: PlayerId): PlayerState | undefined {
  return s.players.find((p) => p.id === id);
}

/** Indice del colore del giocatore: fisso per tutta la serata, anche se altri si siedono in mezzo. */
export const colorIndex = (s: GameState, id: PlayerId) => findPlayer(s, id)?.joinOrder ?? 0;

/** Prossimo giocatore attivo dopo `id`, in ordine di posto. */
export function nextActiveAfter(s: GameState, id: PlayerId | null): PlayerId | null {
  const n = s.players.length;
  if (n === 0) return null;
  const start = id === null ? -1 : s.players.findIndex((p) => p.id === id);
  for (let step = 1; step <= n; step++) {
    const p = s.players[(start + step + n) % n];
    if (p.active) return p.id;
  }
  return null;
}

/** Mani del piatto diviso ancora da giocare dopo quella in corso (0 se non è diviso). */
export const splitHandsLeft = (s: GameState) => (s.split ? s.split.hands.length - s.split.current - 1 : 0);

/** Tutti i soldi sul tavolo: la mano in corso, le altre mani del piatto diviso e il piatto che si forma per dopo. */
export function potOnTable(s: GameState): number {
  if (!s.split) return s.potCents;
  const later = s.split.hands.slice(s.split.current + 1).reduce((a, b) => a + b, 0);
  return s.potCents + later + s.split.nextPotCents;
}

/**
 * In quante mani si può dividere il piatto adesso (0 se non si può): almeno 2, al massimo
 * `MAX_SPLIT_HANDS`, e ogni mano deve valere almeno la messa. Un piatto già diviso si può
 * dividere di nuovo solo dopo averne giocato tutte le mani.
 */
export function maxSplitHands(s: GameState): number {
  if (!canPlay(s) || s.split || s.baseBetCents <= 0 || isPotClean(s)) return 0;
  const max = Math.min(MAX_SPLIT_HANDS, Math.floor(s.potCents / s.baseBetCents));
  return max >= 2 ? max : 0;
}

/** I soldi non si creano né si distruggono: somma dei saldi + soldi sul tavolo deve fare sempre 0. */
export function moneyInvariant(s: GameState): number {
  return s.players.reduce((a, p) => a + p.balanceCents, 0) + potOnTable(s);
}

// --- Applicazione degli eventi ---------------------------------------------

interface Draft {
  state: GameState;
  deltas: Record<PlayerId, number>;
  /** La parte di `deltas` che è messa (versata o restituita). */
  ante: Record<PlayerId, number>;
}

function move(d: Draft, playerId: PlayerId, cents: number) {
  const p = d.state.players.find((x) => x.id === playerId)!;
  p.balanceCents += cents;
  d.deltas[playerId] = (d.deltas[playerId] ?? 0) + cents;
}

/** Un movimento di messa: come `move`, ma resta segnato a parte per calcolare il netto. */
function moveAnte(d: Draft, playerId: PlayerId, cents: number) {
  move(d, playerId, cents);
  d.ante[playerId] = (d.ante[playerId] ?? 0) + cents;
}

/** Una bestia va nel piatto: in quello della mano o, se il piatto è diviso, in quello che si forma per dopo. */
function addBestiaToPot(s: GameState, cents: number) {
  if (s.split) s.split.nextPotCents += cents;
  else s.potCents += cents;
}

/**
 * Il mazzo passa al prossimo attivo, che versa la messa nel piatto della mano che si gioca
 * (anche con il piatto diviso: la mano in corso sale come un piatto normale).
 */
function rotateDealerAndAnte(d: Draft) {
  const s = d.state;
  s.dealerId = nextActiveAfter(s, s.dealerId);
  if (s.dealerId) {
    moveAnte(d, s.dealerId, -s.baseBetCents);
    s.potCents += s.baseBetCents;
  }
}

/** Finita una mano del piatto diviso si gioca la prossima; finite tutte, il piatto che si è formato. */
function nextSplitHand(s: GameState) {
  const sp = s.split!;
  sp.current += 1;
  if (sp.current < sp.hands.length) {
    s.potCents = sp.hands[sp.current];
  } else {
    s.potCents = sp.nextPotCents;
    s.split = null;
  }
}

const copySplit = (sp: PotSplit | null | undefined): PotSplit | null => (sp ? { ...sp, hands: [...sp.hands] } : null);

function requireInProgress(s: GameState) {
  if (s.status === "not_started") throw new EngineError("NOT_STARTED", "La partita non è iniziata.");
  if (s.status === "ended") throw new EngineError("GAME_ENDED", "La partita è terminata.");
}

function requireCleanPot(s: GameState, what: string) {
  if (!isPotClean(s)) {
    throw new EngineError(
      "POT_NOT_CLEAN",
      `Impossibile ${what} a partita in corso: il piatto deve tornare alla sola messa.`,
    );
  }
}

function requireActive(s: GameState, id: PlayerId): PlayerState {
  const p = findPlayer(s, id);
  if (!p) throw new EngineError("UNKNOWN_PLAYER", `Giocatore sconosciuto: ${id}`);
  if (!p.active) throw new EngineError("PLAYER_NOT_ACTIVE", `${p.name} non è al tavolo.`);
  return p;
}

function validateBet(cents: number) {
  if (!Number.isInteger(cents) || cents <= 0 || cents % 3 !== 0) {
    throw new EngineError(
      "INVALID_BET",
      "La messa deve essere un importo positivo divisibile in 3 parti uguali (es. 0,30 €).",
    );
  }
}

function validateWinners(s: GameState, winners: WinnerGroup[]) {
  if (winners.length === 0 || winners.length > 3) {
    throw new EngineError("INVALID_WINNERS", "Seleziona da 1 a 3 vincitori.");
  }
  const seen = new Set<PlayerId>();
  let tricks = 0;
  for (const g of winners) {
    if (g.playerIds.length === 0) throw new EngineError("INVALID_WINNERS", "Gruppo vincente vuoto.");
    if (![1, 2, 3].includes(g.tricks)) throw new EngineError("INVALID_WINNERS", "Prese non valide.");
    tricks += g.tricks;
    for (const id of g.playerIds) {
      requireActive(s, id);
      if (seen.has(id)) throw new EngineError("INVALID_WINNERS", "Un giocatore è in due gruppi vincenti.");
      seen.add(id);
    }
  }
  if (tricks !== 3) throw new EngineError("INVALID_WINNERS", "Le prese dei vincitori devono essere 3 in totale.");
}

function validateLosers(s: GameState, losers: PlayerId[][]) {
  const seen = new Set<PlayerId>();
  for (const g of losers) {
    if (g.length === 0) throw new EngineError("INVALID_LOSERS", "Gruppo in bestia vuoto.");
    for (const id of g) {
      requireActive(s, id);
      if (seen.has(id)) throw new EngineError("INVALID_LOSERS", "Un giocatore è in due gruppi in bestia.");
      seen.add(id);
    }
  }
}

/** Ordina gli id secondo i posti al tavolo (per una distribuzione dei centesimi deterministica). */
function bySeat(s: GameState, ids: PlayerId[]): PlayerId[] {
  const seat = new Map(s.players.map((p, i) => [p.id, i]));
  return [...ids].sort((a, b) => seat.get(a)! - seat.get(b)!);
}

/**
 * Quanto vince o paga ciascun giocatore in una mano (senza la messa del nuovo mazziere).
 * Non valida l'input: serve anche per l'anteprima degli importi mentre il master seleziona.
 *
 * - Vincite: il piatto si divide in base alle prese (3/3, 2/3 + 1/3, 1/3 a testa), poi tra i membri della società.
 * - Bestie: ogni gruppo paga l'intero piatto (diviso tra i membri); il totale forma il piatto successivo.
 */
export function handPayouts(
  s: GameState,
  winners: WinnerGroup[],
  losers: PlayerId[][],
): { payouts: Record<PlayerId, number>; collected: number } {
  const pot = s.potCents;
  const payouts: Record<PlayerId, number> = {};
  const add = (id: PlayerId, c: number) => (payouts[id] = (payouts[id] ?? 0) + c);

  if (winners.length > 0) {
    const groupShares = splitCents(pot, winners.map((g) => g.tricks));
    winners.forEach((g, gi) => {
      const members = bySeat(s, g.playerIds);
      splitEvenly(groupShares[gi], members.length).forEach((amount, mi) => add(members[mi], amount));
    });
  }
  for (const g of losers) {
    const members = bySeat(s, g);
    splitEvenly(pot, members.length).forEach((amount, mi) => add(members[mi], -amount));
  }
  return { payouts, collected: pot * losers.length };
}

function cloneState(s: GameState): GameState {
  return {
    ...s,
    rules: { ...s.rules },
    split: copySplit(s.split),
    players: s.players.map((p) => ({ ...p, stats: { ...p.stats } })),
  };
}

/**
 * Applica un evento allo stato e restituisce il nuovo stato (lo stato in ingresso non viene modificato).
 * Lancia `EngineError` se l'evento non è valido.
 */
export function applyEvent(prev: GameState, event: GameEvent): { state: GameState; outcome: EventOutcome } {
  const d: Draft = { state: cloneState(prev), deltas: {}, ante: {} };
  const s = d.state;
  const potBefore = prev.potCents;
  const dealerBefore = prev.dealerId;

  switch (event.type) {
    case "game_started": {
      if (s.status !== "not_started") throw new EngineError("ALREADY_STARTED", "La partita è già iniziata.");
      validateBet(event.baseBetCents);
      s.status = "in_progress";
      s.baseBetCents = event.baseBetCents;
      s.rules = { ...DEFAULT_RULES, ...event.rules };
      break;
    }

    case "player_added": {
      requireInProgress(s);
      requireCleanPot(s, "aggiungere giocatori");
      const name = event.name.trim();
      if (name.length === 0 || name.length > 20) {
        throw new EngineError("INVALID_NAME", "Il nome deve avere da 1 a 20 caratteri.");
      }
      if (activePlayers(s).length >= s.rules.maxPlayers) {
        throw new EngineError("TABLE_FULL", `Tavolo pieno (massimo ${s.rules.maxPlayers}).`);
      }
      const nameTaken = s.players.some(
        (p) => p.active && p.id !== event.playerId && p.name.toLowerCase() === name.toLowerCase(),
      );
      if (nameTaken) throw new EngineError("DUPLICATE_NAME", `C'è già un giocatore chiamato ${name}.`);

      if (event.seatAfter !== undefined) {
        if (event.seatAfter === event.playerId) throw new EngineError("INVALID_SEAT", "Non ci si può sedere accanto a sé stessi.");
        const neighbour = findPlayer(s, event.seatAfter);
        if (!neighbour?.active) throw new EngineError("INVALID_SEAT", "Ci si può sedere solo accanto a chi è al tavolo.");
      }

      let player = findPlayer(s, event.playerId);
      if (player) {
        if (player.active) throw new EngineError("ALREADY_ACTIVE", `${player.name} è già al tavolo.`);
        player.active = true;
        player.name = name;
      } else {
        player = {
          id: event.playerId,
          name,
          // ordine di arrivo: dopo l'ultimo arrivato (chi viene tolto lascia un buco, non un doppione)
          joinOrder: s.players.reduce((m, p) => Math.max(m, p.joinOrder + 1), 0),
          balanceCents: 0,
          active: true,
          stats: { handsWon: 0, tricks: 0, bestie: 0 },
        };
        s.players.push(player);
      }
      // Posto scelto: subito dopo `seatAfter` nel giro del tavolo.
      if (event.seatAfter !== undefined) {
        s.players.splice(s.players.indexOf(player), 1);
        s.players.splice(s.players.findIndex((p) => p.id === event.seatAfter) + 1, 0, player);
      }
      // Il primo giocatore al tavolo fa il mazziere e versa la messa.
      if (s.dealerId === null) {
        s.dealerId = event.playerId;
        moveAnte(d, event.playerId, -s.baseBetCents);
        s.potCents += s.baseBetCents;
      }
      break;
    }

    case "player_left": {
      requireInProgress(s);
      requireCleanPot(s, "lasciare il tavolo");
      const p = requireActive(s, event.playerId);
      p.active = false;
      if (s.dealerId === p.id) {
        // Il mazziere esce prima di giocare: gli si restituisce la messa
        // e il mazzo passa al prossimo, che versa la sua.
        if (s.potCents >= s.baseBetCents) {
          moveAnte(d, p.id, s.baseBetCents);
          s.potCents -= s.baseBetCents;
        }
        rotateDealerAndAnte(d);
      }
      break;
    }

    case "player_removed": {
      requireInProgress(s);
      if (!isSettingUp(s)) {
        throw new EngineError(
          "TABLE_LOCKED",
          "Si può togliere un giocatore solo prima della prima mano: ora può solo lasciare il tavolo.",
        );
      }
      const p = findPlayer(s, event.playerId);
      if (!p) throw new EngineError("UNKNOWN_PLAYER", `Giocatore sconosciuto: ${event.playerId}`);
      const wasDealer = s.dealerId === p.id;
      if (wasDealer && s.potCents >= s.baseBetCents) {
        // il mazziere riprende la sua messa
        moveAnte(d, p.id, s.baseBetCents);
        s.potCents -= s.baseBetCents;
      }
      if (p.balanceCents !== 0) {
        throw new EngineError("TABLE_LOCKED", `${p.name} ha già dei soldi in gioco: può solo lasciare il tavolo.`);
      }
      p.active = false;
      const next = wasDealer ? nextActiveAfter(s, p.id) : s.dealerId;
      s.players.splice(s.players.indexOf(p), 1);
      delete d.deltas[p.id];
      delete d.ante[p.id];
      if (wasDealer) {
        s.dealerId = next;
        if (next) {
          moveAnte(d, next, -s.baseBetCents);
          s.potCents += s.baseBetCents;
        }
      }
      break;
    }

    case "player_moved": {
      requireInProgress(s);
      const p = requireActive(s, event.playerId);
      if (event.seatAfter === p.id) throw new EngineError("INVALID_SEAT", "Non ci si può sedere accanto a sé stessi.");
      const neighbour = findPlayer(s, event.seatAfter);
      if (!neighbour?.active) throw new EngineError("INVALID_SEAT", "Ci si può sedere solo accanto a chi è al tavolo.");
      s.players.splice(s.players.indexOf(p), 1);
      s.players.splice(s.players.indexOf(neighbour) + 1, 0, p);
      break;
    }

    case "bet_changed": {
      requireInProgress(s);
      requireCleanPot(s, "cambiare la messa");
      validateBet(event.baseBetCents);
      const diff = event.baseBetCents - s.baseBetCents;
      if (s.potCents === s.baseBetCents && s.dealerId && s.potCents > 0) {
        moveAnte(d, s.dealerId, -diff);
        s.potCents = event.baseBetCents;
      }
      s.baseBetCents = event.baseBetCents;
      break;
    }

    case "hand_passed": {
      requireInProgress(s);
      if (!canPlay(s)) {
        throw new EngineError("NOT_ENOUGH_PLAYERS", `Servono almeno ${s.rules.minPlayers} giocatori.`);
      }
      rotateDealerAndAnte(d);
      s.handsPassed += 1;
      break;
    }

    case "round_passed": {
      requireInProgress(s);
      if (!canPlay(s)) {
        throw new EngineError("NOT_ENOUGH_PLAYERS", `Servono almeno ${s.rules.minPlayers} giocatori.`);
      }
      const hands = activePlayers(s).length;
      for (let i = 0; i < hands; i++) rotateDealerAndAnte(d);
      s.handsPassed += hands;
      break;
    }

    case "misdeal": {
      requireInProgress(s);
      if (!canPlay(s)) {
        throw new EngineError("NOT_ENOUGH_PLAYERS", `Servono almeno ${s.rules.minPlayers} giocatori.`);
      }
      if (s.potCents <= 0 || !s.dealerId) throw new EngineError("EMPTY_POT", "Il piatto è vuoto.");
      // il mazziere va in bestia: paga quanto c'è nel piatto, che resta lì e raddoppia
      // (con il piatto diviso la sua bestia va nel piatto che si forma per dopo)
      const dealer = findPlayer(s, s.dealerId)!;
      move(d, dealer.id, -s.potCents);
      addBestiaToPot(s, s.potCents);
      dealer.stats.bestie += 1;
      s.misdeals = (s.misdeals ?? 0) + 1;
      rotateDealerAndAnte(d);
      break;
    }

    case "hand_played": {
      requireInProgress(s);
      if (!canPlay(s)) {
        throw new EngineError("NOT_ENOUGH_PLAYERS", `Servono almeno ${s.rules.minPlayers} giocatori.`);
      }
      if (s.potCents <= 0) throw new EngineError("EMPTY_POT", "Il piatto è vuoto.");
      validateWinners(s, event.winners);
      validateLosers(s, event.losers);

      const { payouts, collected } = handPayouts(s, event.winners, event.losers);
      for (const [id, amount] of Object.entries(payouts)) move(d, id, amount);
      for (const g of event.winners) {
        for (const id of g.playerIds) {
          const p = findPlayer(s, id)!;
          p.stats.handsWon += 1;
          p.stats.tricks += g.tricks;
        }
      }
      for (const g of event.losers) for (const id of g) findPlayer(s, id)!.stats.bestie += 1;

      // il piatto della mano è andato ai vincitori; le bestie formano il prossimo
      s.potCents = 0;
      addBestiaToPot(s, collected);
      s.handsPlayed += 1;
      if (s.split) nextSplitHand(s);
      rotateDealerAndAnte(d);
      break;
    }

    case "pot_split": {
      requireInProgress(s);
      if (!canPlay(s)) {
        throw new EngineError("NOT_ENOUGH_PLAYERS", `Servono almeno ${s.rules.minPlayers} giocatori.`);
      }
      if (s.split) {
        throw new EngineError("INVALID_SPLIT", "Il piatto è già diviso: prima si giocano tutte le sue mani.");
      }
      const max = maxSplitHands(s);
      if (max === 0) {
        throw new EngineError("INVALID_SPLIT", "Il piatto è troppo basso per dividerlo: ogni mano deve valere almeno la messa.");
      }
      if (!Number.isInteger(event.hands) || event.hands < 2 || event.hands > max) {
        throw new EngineError("INVALID_SPLIT", `Il piatto si può dividere in 2–${max} mani.`);
      }
      const hands = splitEvenly(s.potCents, event.hands);
      s.split = { hands, current: 0, nextPotCents: 0 };
      s.potCents = hands[0];
      break;
    }

    case "game_ended": {
      requireInProgress(s);
      requireCleanPot(s, "terminare la partita");
      // La messa del mazziere torna a lui.
      if (s.potCents > 0 && s.dealerId) {
        moveAnte(d, s.dealerId, s.potCents);
        s.potCents = 0;
      }
      s.status = "ended";
      break;
    }
  }

  s.maxPotCents = Math.max(s.maxPotCents, s.potCents);

  return {
    state: s,
    outcome: {
      deltas: d.deltas,
      ante: d.ante,
      net: Object.fromEntries(Object.entries(d.deltas).map(([id, c]) => [id, c - (d.ante[id] ?? 0)])),
      betCents: s.baseBetCents,
      potBefore,
      potAfter: s.potCents,
      dealerBefore,
      dealerAfter: s.dealerId,
      splitBefore: copySplit(prev.split),
      splitAfter: copySplit(s.split),
    },
  };
}

/**
 * Come `applyEvent`, ma non lancia: restituisce null se l'evento non è valido.
 * Serve per le anteprime ("il piatto sale a…") senza rifare i conti fuori dal motore.
 */
export function previewEvent(state: GameState, event: GameEvent): { state: GameState; outcome: EventOutcome } | null {
  try {
    return applyEvent(state, event);
  } catch (e) {
    if (e instanceof EngineError) return null;
    throw e;
  }
}

/** Rigioca una sequenza di eventi. Lancia l'errore del primo evento non valido. */
export function replay(events: GameEvent[]): { state: GameState; history: HistoryEntry[] } {
  let state = initialState();
  const history: HistoryEntry[] = [];
  events.forEach((event, index) => {
    const res = applyEvent(state, event);
    state = res.state;
    history.push({
      index,
      event,
      outcome: res.outcome,
      balances: Object.fromEntries(state.players.map((p) => [p.id, p.balanceCents])),
    });
  });
  return { state, history };
}

/** Prova un evento senza applicarlo: restituisce il messaggio d'errore o null se è valido. */
export function validateEvent(state: GameState, event: GameEvent): string | null {
  try {
    applyEvent(state, event);
    return null;
  } catch (e) {
    if (e instanceof EngineError) return e.message;
    throw e;
  }
}
