import { replay, type GameState } from "@/engine";
import { getOnline, type PlayingGame } from "./online";
import { getRepository, type GameMeta } from "./repository";

/** Le partite di Bestia da elencare, ognuna con il suo stato rigiocato dagli eventi (null: non si legge). */
export type WithState<T> = T & { state: GameState | null };
export type GameCard = WithState<GameMeta>;
export type PlayingCard = WithState<PlayingGame>;

const withState = <T extends { id: string }>(games: T[]): Promise<WithState<T>[]> =>
  Promise.all(
    games.map(async (g) => {
      try {
        const events = await getRepository().loadEvents(g.id);
        return { ...g, state: replay(events.map((e) => e.event)).state };
      } catch {
        return { ...g, state: null };
      }
    }),
  );

/** Quelle che conduco io; con `only` si rigiocano solo quelle che servono. */
export const loadMine = async (only: (g: GameMeta) => boolean = () => true): Promise<GameCard[]> => withState((await getRepository().listGames()).filter(only));

/** Quelle di altri master in cui sono seduto. */
export const loadPlaying = async (): Promise<PlayingCard[]> => withState((await getOnline()?.playingGames()) ?? []);
