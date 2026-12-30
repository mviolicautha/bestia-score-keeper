"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackLink } from "@/components/nav";
import { Button } from "@/components/Sheet";
import { Toast, haptic, type ToastMessage } from "@/components/ui";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { replay, type MercanteEvent, type Secret } from "@/mercante/engine";
import { Faces } from "@/mercante/Faces";
import { Player } from "@/mercante/Player";
import { ME, newMind, nextOf, playTrial, startTrial, type Mind } from "@/mercante/prova";
import type { Snapshot } from "@/mercante/store";

/** Si gioca da soli: il banco e gli altri sette li fa il programma. Non si salva niente. */
export default function TrialPage() {
  const { account } = useAccount();
  const [game, setGame] = useState<{ n: number; events: MercanteEvent[]; secret: Secret } | null>(null);
  const start = () => setGame((g) => ({ n: (g?.n ?? 0) + 1, ...startTrial(tableNameOf(account) ?? "Tu") }));
  if (game) return <Trial key={game.n} first={game.events} secret={game.secret} face={account?.character ?? null} onAgain={start} />;
  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackLink fallback="/mercante" variant="icon" />
      <h1 className="mt-4 text-2xl font-black">Partita di prova</h1>
      <p className="mb-6 mt-2 text-white/70">Il banco e sette avversari li fa il computer. Dura circa sette minuti, i soldi sono finti e non va nelle statistiche.</p>
      <Button className="w-full py-4 text-lg" onClick={start}>
        Siediti e gioca
      </Button>
    </main>
  );
}

function Trial({ first, secret, face, onAgain }: { first: MercanteEvent[]; secret: Secret; face: Snapshot["faces"][string] | null; onAgain: () => void }) {
  const [events, setEvents] = useState(first);
  /** A ogni passo del banco, anche quando conta e basta. */
  const [beat, setBeat] = useState(0);
  const [say, setSay] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [seated, setSeated] = useState(true);
  const [failed, setFailed] = useState(false);
  const clearToast = useCallback(() => setToast(null), []);
  const mind = useRef<Mind>(newMind());
  const latest = useRef(first);
  const s = useMemo(() => replay(events), [events]);
  const faces = useMemo(() => Object.fromEntries(face ? [[ME, face]] : []), [face]);

  const put = (next: MercanteEvent[]) => {
    latest.current = next;
    setEvents(next);
  };

  useEffect(() => {
    // Su una copia: se intanto chi prova fa qualcosa, questo passo non è mai successo.
    const after = structuredClone(mind.current), next = nextOf(events, secret, after);
    if (!next) {
      // Il tempo di vedere il primo premio.
      const end = setTimeout(() => {
        setSay(null);
        setOver(true);
      }, 9000);
      return () => clearTimeout(end);
    }
    const talk = setTimeout(() => setSay(next.say ?? null), 0);
    const go = setTimeout(() => {
      mind.current = after;
      put([...latest.current, ...next.events]);
      setBeat((b) => b + 1);
    }, next.wait);
    return () => {
      clearTimeout(talk);
      clearTimeout(go);
    };
  }, [events, beat, secret]);

  const m = {
    busy: false,
    events,
    play: async (e: MercanteEvent) => {
      const next = playTrial(latest.current, e);
      if (typeof next === "string") return next;
      put(next);
      return null;
    },
  };
  const run = async (action: Promise<string | null>, done?: string) => {
    const error = await action;
    if (error) setToast({ text: error, kind: "error", id: Date.now() });
    else {
      haptic();
      if (done) setToast({ text: done, kind: "success", id: Date.now() });
    }
    return error;
  };
  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <Faces s={s} snap={{ events, faces }}>
        <Player
          m={m}
          s={s}
          me={ME}
          sounds="prova"
          run={run}
          view={{
            on: seated,
            failed,
            toggle: () => {
              setFailed(false);
              setSeated((x) => !x);
            },
            fail: () => {
              setFailed(true);
              setSeated(false);
            },
          }}
        />
      </Faces>
      {over ? (
        <Button className={`fixed inset-x-0 z-50 mx-auto w-fit px-6 shadow-xl ${seated ? "top-[24%]" : "bottom-6"}`} onClick={onAgain}>
          Gioca ancora
        </Button>
      ) : (
        say &&
        s.count === 0 && (
          <p role="status" className="pointer-events-none fixed inset-x-0 top-[24%] z-40 mx-auto w-fit max-w-[80vw] rounded-2xl bg-white/95 px-4 py-2 text-center font-black text-night-950 shadow-xl landscape:top-24">
            {say}
          </p>
        )
      )}
      <Toast toast={toast} onDone={clearToast} />
    </main>
  );
}
