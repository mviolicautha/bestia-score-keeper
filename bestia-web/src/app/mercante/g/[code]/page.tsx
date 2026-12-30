"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { normalizeCode } from "@/lib/online";
import { Avatar, Toast, haptic, type ToastMessage } from "@/components/ui";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { Faces } from "@/mercante/Faces";
import type { MercanteState } from "@/mercante/engine";
import { Accounts, Notice, PrizeList } from "@/mercante/parts";
import { Player, type Run } from "@/mercante/Player";
import { useFair3D } from "@/mercante/tavolo3d/interruttore";
import { useMercante, useMercanteCode, type MercanteHandle } from "@/mercante/useMercante";

/** Il telefono di un giocatore: si apre dal QR, si dice chi si è e si vedono le proprie carte. */
export default function MercantePlayerPage() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const found = useMercanteCode(code);
  const m = useMercante(found.id);
  const view = useFair3D("mercante-posto-3d");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  if (found.status === "error" || m.status === "error") return <Notice title="Non riesco ad aprire la partita">Controlla la connessione e riprova.</Notice>;
  if (found.status === "missing" || m.status === "missing") return <Notice title={`Nessuna partita con il codice ${code}`}>Controlla il codice con chi conduce, o inquadra di nuovo il QR.</Notice>;
  if (!m.state || !m.snap) return <p className="grid min-h-dvh place-items-center text-white/60">Cerco la partita {code}…</p>;

  const run = async (action: Promise<string | null>, done?: string) => {
    const error = await action;
    if (error) setToast({ text: error, kind: "error", id: Date.now() });
    else {
      haptic();
      if (done) setToast({ text: done, kind: "success", id: Date.now() });
    }
    return error;
  };
  const me = m.state.players.some((p) => p.id === m.snap!.mySeat) ? m.snap.mySeat : null;
  return (
    <Faces s={m.state} snap={m.snap}>
      {me ? (
        <Player m={{ ...m, events: m.snap.events }} s={m.state} me={me} run={run} view={view} />
      ) : (
        <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
          <WhoAreYou m={m} s={m.state} run={run} />
        </main>
      )}
      <Toast toast={toast} onDone={clearToast} />
    </Faces>
  );
}

function WhoAreYou({ m, s, run }: { m: MercanteHandle; s: MercanteState; run: Run }) {
  const { account } = useAccount();
  const myName = tableNameOf(account)?.toLowerCase();
  return (
    <>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Mercante in Fiera</p>
      <h1 className="text-2xl font-black">{m.snap!.game.title}</h1>
      {s.phase === "fine" && (
        <>
          <section aria-label="Premi" className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-gold-400/30">
            <PrizeList s={s} />
          </section>
          <Accounts s={s} />
        </>
      )}
      <p className="mb-4 mt-2 text-white/60">{s.phase === "fine" ? "Giocavi anche tu? Tocca il tuo nome per rivedere le tue carte." : "Tocca il tuo nome: su questo telefono vedrai le tue carte."}</p>
      <ul className="space-y-2">
        {s.players.map((p, i) => {
          const taken = m.snap!.seats.includes(p.id);
          const mine = !taken && p.name.trim().toLowerCase() === myName;
          return (
            <li key={p.id}>
              <button
                disabled={taken || m.busy}
                onClick={() => void run(m.claim(p.id))}
                className={`flex w-full items-center gap-3 rounded-2xl bg-night-800 p-3 text-left transition hover:ring-gold-400/50 disabled:opacity-45 ${mine ? "ring-2 ring-gold-400" : "ring-1 ring-white/10"}`}
              >
                <Avatar name={p.name} seat={i} />
                <span className="min-w-0 flex-1 truncate text-lg font-bold">{p.name}</span>
                <span className="text-sm font-semibold text-gold-400">{taken ? "Già collegato" : "Sono io"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {account && !account.username && (
        <p className="mt-6 text-center text-sm text-white/55">
          Hai un account?{" "}
          <Link href={`/account?next=${encodeURIComponent(`/mercante/g/${m.snap!.game.code}`)}`} className="font-bold text-gold-400">
            Entra prima
          </Link>
          : porti il tuo personaggio e la serata va nelle tue statistiche.
        </p>
      )}
    </>
  );
}
