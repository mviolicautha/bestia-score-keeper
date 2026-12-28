"use client";

import { useRef, useState } from "react";
import type { GameState } from "@/engine";
import { isFanId, type Fan } from "@/lib/fans";
import { REACTIONS, type ReactionId } from "@/lib/reactions";
import { useReactions } from "@/lib/useReactions";
import { Passing } from "./Passing";
import type { Table3DHandle } from "./tavolo3d";

export const REACTION_MS = 4000;
/** Al massimo tante reazioni insieme sul tavolo normale: la quarta manda via la più vecchia. */
const MAX_REACTIONS = 3;

export interface Shown {
  key: number;
  text: string;
  done: () => void;
}
/** La reazione di uno spettatore, sopra la sua poltrona. */
export type Bubbles = Readonly<Record<string, Shown>>;

/**
 * Le reazioni che si vedono al tavolo e chi c'è in platea, per la TV e per chi guarda dal telefono.
 * Con il 3D in scena le mima il personaggio; se no quelle dei giocatori sono scritte sopra il tavolo e
 * quelle della platea un fumetto sulla poltrona. `me`: sono in platea anch'io.
 */
export function useAudience(gameId: string | null, state: GameState | null, in3D: boolean, me: Fan | null = null) {
  const table3d = useRef<Table3DHandle | null>(null);
  const count = useRef(0);
  const [pills, setPills] = useState<Shown[]>([]);
  const [bubbles, setBubbles] = useState<Bubbles>({});

  const show = (id: string, reaction: ReactionId) => {
    const emoji = REACTIONS.find((r) => r.id === reaction)?.emoji;
    const fan = isFanId(id);
    const name = fan ? [...fans, ...(me ? [me] : [])].find((f) => f.id === id)?.name : state?.players.find((p) => p.id === id && p.active)?.name;
    if (!name || !emoji) return;
    if (table3d.current) return table3d.current.react(id, reaction);
    const key = ++count.current;
    if (fan && !in3D) {
      const done = () => setBubbles(({ [id]: now, ...rest }) => (now && now.key !== key ? { ...rest, [id]: now } : rest));
      return setBubbles((all) => ({ ...all, [id]: { key, text: emoji, done } }));
    }
    const done = () => setPills((list) => list.filter((x) => x.key !== key));
    setPills((list) => [...list, { key, text: `${emoji} ${name}`, done }].slice(-MAX_REACTIONS));
  };
  const { send, fans } = useReactions(gameId, show, me);

  return {
    fans,
    pills,
    bubbles,
    onReady: (table: Table3DHandle | null) => {
      table3d.current = table;
    },
    /** La mia reazione dalla platea; false se non è partita. */
    react: (reaction: ReactionId) => {
      if (!me || !send(me.id, reaction)) return false;
      show(me.id, reaction); // la propria non torna indietro dal canale
      return true;
    },
  };
}

/** Le reazioni dei giocatori, scritte in un angolo del tavolo. */
export function ReactionPills({ pills }: { pills: readonly Shown[] }) {
  if (pills.length === 0) return null;
  return (
    <div className="pointer-events-none absolute left-0 top-0 flex flex-col items-start gap-[0.3em]">
      {pills.map((p) => (
        <Passing
          key={p.key}
          ms={REACTION_MS}
          onDone={p.done}
          className="max-w-[9em] truncate rounded-full bg-night-800/95 px-[0.7em] py-[0.1em] text-[0.8em] font-bold ring-1 ring-white/10"
        >
          {p.text}
        </Passing>
      ))}
    </div>
  );
}
