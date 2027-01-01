"use client";

import { useEffect, useMemo, useState } from "react";
import { Bot } from "lucide-react";
import { LEVELS, think, type Level } from "@/biliardo/computer";
import { apply, placed, replay, type BiliardoEvent, type StartedEvent } from "@/biliardo/engine";
import { strike } from "@/biliardo/physics";
import { Sala } from "@/biliardo/Sala";
import { rack } from "@/biliardo/table";
import { Faces } from "@/biliardo/Volti";
import { BackLink } from "@/components/nav";
import { Button } from "@/components/Sheet";
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { usePref } from "@/lib/prefs";
import { tableNameOf, useAccount } from "@/lib/useAccount";

const ME = "io", BOT = "computer";
/** Chi c'è dall'altra parte: uno per livello. */
const RIVALS: Record<Level, { name: string; about: string }> = {
  principiante: { name: "Gino", about: "Sbaglia spesso e non sa usare l'effetto" },
  bar: { name: "Beppe", about: "Le facili non le sbaglia, le difficili a volte" },
  campione: { name: "Il Professore", about: "Se gli lasci una bilia comoda non si ferma più" },
};
const IDS = Object.keys(LEVELS) as Level[];

/** Si gioca da soli contro il computer. Non si salva niente. */
export default function TrialPage() {
  const { account } = useAccount();
  const [level, setLevel] = usePref<Level>("biliardo-livello", "bar", IDS);
  const [game, setGame] = useState<{ n: number; first: StartedEvent } | null>(null);
  const start = () =>
    setGame((g) => {
      const n = (g?.n ?? 0) + 1, name = tableNameOf(account) ?? "Ospite", rival = RIVALS[level].name;
      return { n, first: {
        type: "started", target: 1, aid: true, rack: rack(), players: [{ id: ME, name }, { id: BOT, name: rival === name ? `${rival} (computer)` : rival }],
        // Spaccano una volta per uno.
        teams: n % 2 ? [[ME], [BOT]] : [[BOT], [ME]],
      } };
    });
  if (game) return <Trial key={game.n} first={game.first} level={level} face={account?.character ?? null} onAgain={start} />;
  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackLink fallback="/biliardo" variant="icon" />
      <h1 className="mt-4 text-2xl font-black">Contro il computer</h1>
      <p className="mb-5 mt-2 text-white/70">Una partita a palla 8 per prendere la mano. Non va nelle statistiche.</p>
      <div role="radiogroup" aria-label="Avversario" className="space-y-2">
        {IDS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={level === id} onClick={() => setLevel(id)} className={`flex w-full items-center gap-4 rounded-2xl bg-night-800 p-4 text-left transition ${level === id ? "ring-2 ring-gold-400" : "ring-1 ring-white/10 hover:bg-night-700"}`}>
            <Bot size={24} className={level === id ? "text-gold-400" : "text-white/40"} />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold leading-tight">{RIVALS[id].name} <span className="text-sm font-semibold text-white/45">{LEVELS[id].label.toLowerCase()}</span></span>
              <span className="block text-sm text-white/60">{RIVALS[id].about}</span>
            </span>
          </button>
        ))}
      </div>
      <Button className="mt-6 w-full py-4 text-lg" disabled={account === undefined} onClick={start}>Prendi la stecca</Button>
    </main>
  );
}

const plays = (id: string) => id === ME;

function Trial({ first, level, face, onAgain }: { first: StartedEvent; level: Level; face: CharacterConfig | null; onAgain: () => void }) {
  const [events, setEvents] = useState<BiliardoEvent[]>([first]);
  const faces = useMemo((): Record<string, CharacterConfig> => (face ? { [ME]: face } : {}), [face]);
  const s = useMemo(() => replay(events), [events]);

  // Il computer pensa un pezzetto per volta, così intanto la sala non si ferma.
  useEffect(() => {
    if (s.phase !== "gioco" || s.turn.playerId !== BOT) return;
    const thought = think(s, level);
    let timer = setTimeout(function step() {
      const next = thought.next();
      if (!next.done) {
        timer = setTimeout(step, 12);
        return;
      }
      const { place, ...hit } = next.value, result = strike(placed(s.balls, place), hit).outcome;
      setEvents((list) => [...list, { type: "shot", playerId: BOT, ...hit, ...(place && { place }), result }]);
    }, 1200);
    return () => clearTimeout(timer);
  }, [s, level]);

  return (
    <Faces events={events} faces={faces}>
      <Sala
        gameId={null}
        events={events}
        plays={plays}
        exit="/biliardo"
        onAgain={onAgain}
        play={async (e) => {
          if (apply(s, e) === s) return "Questo tiro non si può fare";
          setEvents([...events, e]);
          return null;
        }}
      />
    </Faces>
  );
}
