import { replay, teamName, type BiliardoEvent, type Side } from "./engine";

/** Chi gioca e a che punto è: quello che serve a riconoscere una partita in un elenco o in un avviso. JSON puro. */
export interface Match {
  /** I nomi delle due squadre: "Ale", o "Ale e Marta". */
  teams: [string, string];
  /** Partite da vincere. */
  target: number;
  score: [number, number];
  winner: Side | null;
  /** È finita perché qualcuno ha abbandonato. */
  resigned: boolean;
}

/** null se gli eventi non si leggono. */
export function matchOf(events: readonly BiliardoEvent[]): Match | null {
  try {
    const s = replay(events);
    return { teams: [teamName(s, 0), teamName(s, 1)], target: s.target, score: s.score, winner: s.winner, resigned: s.resigned !== null };
  } catch {
    return null;
  }
}

export const TITLE_MAX = 60;
export const versus = (teams: readonly [string, string]) => `${teams[0]} vs ${teams[1]}`;

/** Il nome scritto a mano da chi ha preparato la partita; null se è quello automatico (prima era "Biliardo del 2/1/2027"). */
export const ownTitle = (title: string, teams: readonly [string, string]): string | null =>
  /^Biliardo del \d+\/\d+\/\d+$/.test(title) || title === versus(teams).slice(0, TITLE_MAX) ? null : title;

/** "3–1"; null se nessuno ha ancora vinto una partita. */
export const scoreText = (m: Match): string | null => (m.score[0] + m.score[1] > 0 ? m.score.join("–") : null);

/** "Vince Ale", "Vince Ale per abbandono"; null se non è finita. */
export const winnerText = (m: Match): string | null =>
  m.winner === null ? null : `${m.teams[m.winner].includes(" e ") ? "Vincono" : "Vince"} ${m.teams[m.winner]}${m.resigned ? " per abbandono" : ""}`;

export const targetText = (target: number) => (target === 1 ? "Partita secca" : `Si arriva a ${target}`);
