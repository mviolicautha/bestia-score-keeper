"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { GameState, HistoryEntry } from "@/engine";
import { momentAt, type Moment, type Share } from "@/lib/moments";
import { money } from "@/lib/report";
import { play } from "@/lib/sounds";
import { announcement, say, type VoiceOptions } from "@/lib/announcer";
import { useCharacterLookup } from "@/lib/avatar/overrides";
import { BestiaScene, SCENE_MS, sceneFor, sceneSound, type Mood, type SceneId } from "./BestiaScene";

const DURATION = { bestia: 3800, win: 3200, big: 4800, pass: 2200, split: 3200 } as const;
/** Con la presa in giro la bestia resta più a lungo: la frase arriva dopo e va letta. */
const TAUNT_MS = 5500;
/** L'annunciatore parla appena dopo l'inizio del suono, così non si sovrappone al primo colpo. */
const VOICE_DELAY_MS = 350;
/** Al massimo tante scenette affiancate (gli altri perdenti restano solo nel testo). */
const MAX_SCENES = 3;

/**
 * Sulla TV: quando arriva una nuova mano mostra per qualche secondo il momento a tutto schermo
 * (bestia, vincita, piatto d'oro, mano passata) e, se attivi, suona e l'annunciatore dice i nomi
 * (`voice`, null se zitto). Non festeggia le mani già giocate all'apertura della pagina, né gli annullamenti.
 * `onCover` risponde a ogni cambio della cronologia (e alla fine della scenetta) se lo schermo è coperto:
 * vero per bestia e vincita, falso per le pillole.
 */
export function Moments({
  state,
  history,
  sound,
  voice = null,
  onCover,
}: {
  state: GameState;
  history: HistoryEntry[];
  sound: boolean;
  voice?: VoiceOptions | null;
  onCover?: (covering: boolean) => void;
}) {
  const [seen, setSeen] = useState(history.length);
  const [moment, setMoment] = useState<Moment | null>(null);
  // stato aggiornato durante il rendering (non in un effetto): una nuova mano accende il momento
  if (history.length !== seen) {
    setSeen(history.length);
    setMoment(history.length > seen ? momentAt(history, history.length - 1, state) : null);
  }

  const covering = moment?.kind === "bestia" || moment?.kind === "win";
  const cover = useEffectEvent((on: boolean) => onCover?.(on));
  useEffect(() => {
    cover(covering);
    return () => cover(false);
  }, [covering, seen]);

  if (!moment) return null;
  return <MomentPlayer key={moment.key} moment={moment} sound={sound} voice={voice} onDone={() => setMoment(null)} />;
}

/** La scenetta che decide suono e durata: la prima tra chi va in bestia (o tra chi vince). */
export function useLeadScene(moment: Moment): SceneId | null {
  const lookup = useCharacterLookup();
  if (moment.kind === "bestia") return moment.losers.map((l) => sceneFor(lookup(l.name))).find(Boolean) ?? null;
  if (moment.kind === "win") return moment.winners.map((w) => sceneFor(lookup(w.name), "vittoria")).find(Boolean) ?? null;
  return null;
}

/** Quanto resta a schermo il momento. */
export function momentLength(m: Moment, scene: SceneId | null): number {
  if (m.kind === "bestia") return Math.max(DURATION.bestia, scene ? SCENE_MS : 0, m.taunt ? TAUNT_MS : 0);
  return m.kind === "win" && m.big ? DURATION.big : DURATION[m.kind];
}

/**
 * Un momento dall'inizio alla fine: suona (se `sound`), fa parlare l'annunciatore (se `voice`),
 * resta a schermo per la sua durata e poi chiama `onDone`. Usato dalla TV e da /testadmin.
 */
export function MomentPlayer({ moment, sound, voice = null, onDone }: { moment: Moment; sound: boolean; voice?: VoiceOptions | null; onDone: () => void }) {
  const scene = useLeadScene(moment);
  const ms = momentLength(moment, scene);
  useEffect(() => {
    if (sound) play(scene ? sceneSound(scene) : moment.kind === "win" ? (moment.big ? "big" : "win") : moment.kind === "split" ? "pass" : moment.kind);
    // la voce può finire dopo il momento: la ferma solo il momento successivo (say interrompe)
    const v = voice ? setTimeout(() => say(announcement(moment, voice), voice.name), VOICE_DELAY_MS) : undefined;
    const t = setTimeout(onDone, ms);
    return () => {
      clearTimeout(t);
      clearTimeout(v);
    };
    // un momento suona una volta sola: tutto letto quando arriva (un nuovo momento rimonta il componente)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <MomentView moment={moment} ms={ms} />;
}

/** Il momento a tutto schermo, per `ms` millisecondi (separato per poterlo provare da solo). */
export function MomentView({ moment, ms }: { moment: Moment; ms: number }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-50" aria-live="assertive" role="status">
      {moment.kind === "split" ? (
        <div key={moment.key} className="absolute inset-x-0 top-[6vh] flex justify-center">
          <p className="animate-moment-life rounded-full bg-night-800/95 px-[1.4em] py-[0.5em] text-[1.4em] font-bold shadow-2xl ring-1 ring-gold-400/40" style={{ animationDuration: `${ms}ms` }}>
            ✂️ Piatto diviso: {moment.hands.length} mani da <span className="text-gold-400">{money(moment.hands[0] ?? 0)}</span>
          </p>
        </div>
      ) : moment.kind === "pass" ? (
        <div key={moment.key} className="absolute inset-x-0 top-[6vh] flex justify-center">
          <p className="animate-moment-life rounded-full bg-night-800/95 px-[1.4em] py-[0.5em] text-[1.4em] font-bold shadow-2xl ring-1 ring-white/10" style={{ animationDuration: `${ms}ms` }}>
            🂠 {moment.round ? "Giro passato" : "Mano passata"}{moment.dealer ? ` · carte a ${moment.dealer}` : ""}
          </p>
        </div>
      ) : (
        <div key={moment.key} className="animate-moment-life absolute inset-0 grid place-items-center" style={{ animationDuration: `${ms}ms` }}>
          <div
            className={`absolute inset-0 ${
              moment.kind === "bestia"
                ? "bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.55),rgba(13,18,32,0.9)_70%)]"
                : "bg-[radial-gradient(circle_at_center,rgba(255,213,74,0.35),rgba(13,18,32,0.88)_70%)]"
            }`}
          />
          {moment.kind === "win" && moment.big && <CoinRain />}
          <div className="animate-moment-pop relative px-[4vw] text-center">
            {moment.kind === "bestia" ? <Bestia losers={moment.losers} taunt={moment.taunt} /> : <Win winners={moment.winners} pot={moment.potCents} big={moment.big} />}
          </div>
        </div>
      )}
    </div>
  );
}

const names = (list: Share[]) => {
  const n = list.map((s) => s.name);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`;
};

/** Le scenette dei personaggi (al massimo MAX_SCENES), o `fallback` se nessuno ha un personaggio. */
function Scenes({ people, mood, small = false, fallback }: { people: Share[]; mood: Mood; small?: boolean; fallback: React.ReactNode }) {
  const lookup = useCharacterLookup();
  const scenes = people.map((p) => ({ key: p.id, config: lookup(p.name) })).filter((s) => sceneFor(s.config, mood)).slice(0, MAX_SCENES);
  if (scenes.length === 0) return fallback;
  const side = (small ? ["", "w-[12em]", "w-[9.5em]", "w-[7.5em]"] : ["", "w-[15em]", "w-[11em]", "w-[8.5em]"])[scenes.length];
  return (
    <div className="flex justify-center gap-[1em]">
      {scenes.map((s) => (
        <BestiaScene key={s.key} config={s.config} mood={mood} className={side} />
      ))}
    </div>
  );
}

/** La bestia: scenetta (o cinghiale), chi ci è andato e la presa in giro. Niente conti: quelli sono sul tabellone. */
function Bestia({ losers, taunt }: { losers: Share[]; taunt: string | null }) {
  return (
    <>
      <Scenes
        people={losers}
        mood="bestia"
        fallback={
          <p className="text-[7em] leading-none motion-safe:animate-moment-shake" aria-hidden>
            🐗
          </p>
        }
      />
      <p className="mt-[0.1em] text-[5.5em] font-black leading-none tracking-tight text-loss drop-shadow-[0_0.08em_0_rgba(0,0,0,0.5)]">BESTIA!</p>
      <p className="mt-[0.3em] text-[2.2em] font-black">{names(losers)}</p>
      {taunt && (
        // la presa in giro arriva un attimo dopo, quando la bestia è già stata digerita
        <p className="animate-moment-pop mx-auto mt-[0.6em] max-w-[22em] text-[2em] font-bold italic leading-snug text-white" style={{ animationDelay: "1.2s" }}>
          “{taunt}”
        </p>
      )}
    </>
  );
}

function Win({ winners, pot, big }: { winners: Share[]; pot: number; big: boolean }) {
  return (
    <>
      {big && <p className="text-[2.4em] font-black uppercase tracking-[0.25em] text-gold-400 motion-safe:animate-pulse">🔥 Piatto d&apos;oro 🔥</p>}
      <Scenes
        people={winners}
        mood="vittoria"
        small={big}
        fallback={
          <p className="text-[6em] leading-none" aria-hidden>
            🏆
          </p>
        }
      />
      <p className="mt-[0.15em] text-[4.5em] font-black leading-none tracking-tight drop-shadow-[0_0.08em_0_rgba(0,0,0,0.5)]">{names(winners)}</p>
      <p className="tabular mt-[0.25em] text-[3.4em] font-black leading-none text-gold-400">
        {winners.length === 1 ? money(winners[0].cents, true) : `si dividono ${money(pot)}`}
      </p>
    </>
  );
}

/** Pioggia di monete per il piatto d'oro (posizioni fisse: niente casualità nel rendering). */
function CoinRain() {
  return (
    <div className="absolute inset-0 overflow-hidden motion-reduce:hidden" aria-hidden>
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          className="animate-coin-fall absolute top-[-10%] text-[3em]"
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 173) % 1400}ms`, animationDuration: `${1600 + ((i * 97) % 900)}ms` }}
        >
          🪙
        </span>
      ))}
    </div>
  );
}
