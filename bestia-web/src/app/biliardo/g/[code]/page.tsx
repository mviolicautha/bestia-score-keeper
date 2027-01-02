"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { Eye, LogOut, QrCode, Shirt, Tv } from "lucide-react";
import type { BiliardoState } from "@/biliardo/engine";
import { nameOf, teamName } from "@/biliardo/engine";
import { ownTitle, versus } from "@/biliardo/incontro";
import { Notice } from "@/biliardo/parti";
import { row, Sala } from "@/biliardo/Sala";
import { useBiliardo, type BiliardoHandle } from "@/biliardo/useBiliardo";
import { Faces } from "@/biliardo/Volti";
import { CharacterEditor } from "@/components/CharacterEditor";
import { InviteSheet } from "@/components/InviteSheet";
import { BackLink } from "@/components/nav";
import { Avatar, Toast, haptic, type ToastMessage } from "@/components/ui";
import { editorAccess, useCollection } from "@/lib/avatar/collection";
import { getCharacter } from "@/lib/avatar/store";
import { normalizeCode } from "@/lib/online";
import { tableNameOf, useAccount } from "@/lib/useAccount";

/** La partita: si dice chi si è e si entra in sala; chi non gioca guarda. */
export default function BiliardoGamePage() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const b = useBiliardo(code);
  const [watching, setWatching] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  if (b.status === "error") return <Notice title="Non riesco ad aprire la partita">Controlla la connessione e riprova.</Notice>;
  if (b.status === "missing") return <Notice title={`Nessuna partita con il codice ${code}`}>Controlla il codice con chi l&apos;ha creata, o inquadra di nuovo il QR.</Notice>;
  if (!b.state || !b.snap) return <p className="grid min-h-dvh place-items-center text-white/60">Cerco la partita {code}…</p>;

  const run = async (action: Promise<string | null>) => {
    const error = await action;
    if (error) setToast({ text: error, kind: "error", id: Date.now() });
    else haptic();
  };
  const s = b.state, me = s.players.some((p) => p.id === b.snap!.mySeat) ? b.snap.mySeat : null;
  // Su un dispositivo solo ci si passa il telefono; a partita finita non c'è più niente da scegliere.
  const inside = !b.online || me !== null || watching || s.phase === "fine";
  return (
    <Faces events={b.events} faces={b.snap.faces}>
      {inside ? (
        <Sala key={b.snap.game.id} gameId={b.online ? b.snap.game.id : null} deaf={b.deaf} events={b.events} plays={watching ? never : b.plays} play={b.play} exit="/biliardo" menu={<Extras b={b} s={s} me={me} run={run} onLeave={() => setWatching(false)} watching={watching} />} />
      ) : (
        <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
          <WhoAreYou b={b} s={s} run={run} onWatch={() => setWatching(true)} />
        </main>
      )}
      <Toast toast={toast} onDone={clearToast} />
    </Faces>
  );
}

const never = () => false;
/** Il nome scritto a mano, se c'è; se no chi gioca contro chi. */
const titleOf = (title: string, s: BiliardoState) => {
  const teams: [string, string] = [teamName(s, 0), teamName(s, 1)];
  return ownTitle(title, teams) ?? versus(teams);
};
type Run = (action: Promise<string | null>) => Promise<void>;

/** Le voci del menu che valgono solo per le partite vere. */
function Extras({ b, s, me, run, watching, onLeave }: { b: BiliardoHandle; s: BiliardoState; me: string | null; run: Run; watching: boolean; onLeave: () => void }) {
  const [inviting, setInviting] = useState(false);
  const [dressing, setDressing] = useState(false);
  const access = editorAccess(useCollection(), true);
  const { code } = b.snap!.game, title = titleOf(b.snap!.game.title, s), name = me && nameOf(s, me);
  return (
    <>
      <p className="pb-1 text-sm text-white/60">
        {title} · codice <span className="font-mono font-bold text-gold-400">{code}</span>
      </p>
      {b.online && (
        <>
          <button type="button" onClick={() => setInviting(true)} className={row}>
            <QrCode size={20} /> Fai entrare gli altri
          </button>
          <Link href={`/biliardo/tv/${code}`} className={row}>
            <Tv size={20} /> Guardala in grande (TV)
          </Link>
        </>
      )}
      {name && (
        <button type="button" onClick={() => setDressing(true)} className={row}>
          <Shirt size={20} /> Il mio personaggio
        </button>
      )}
      {me && b.online && (
        <button type="button" onClick={() => void run(b.release(me))} className={row}>
          <LogOut size={20} /> Non sono {name}
        </button>
      )}
      {watching && (
        <button type="button" onClick={onLeave} className={row}>
          <LogOut size={20} /> Smetti di guardare
        </button>
      )}
      {inviting && (
        <InviteSheet
          code={code}
          title={title}
          path="/biliardo/g/"
          heading="Fai entrare gli altri"
          intro="Ognuno inquadra il QR con il suo telefono e dice chi è: tira da lì, con il suo personaggio. Chi non gioca può guardare."
          shareText={`Ti aspetto al biliardo (codice ${code})`}
          onClose={() => setInviting(false)}
        />
      )}
      {dressing && name && <CharacterEditor name={name} unlocked={access.unlocked} collect={access.collect} onClose={() => setDressing(false)} onSaved={() => void run(b.saveCharacter(getCharacter(name)))} />}
    </>
  );
}

function WhoAreYou({ b, s, run, onWatch }: { b: BiliardoHandle; s: BiliardoState; run: Run; onWatch: () => void }) {
  const { account } = useAccount();
  const myName = tableNameOf(account)?.toLowerCase(), { game, seats } = b.snap!;
  return (
    <>
      <BackLink fallback="/biliardo" variant="icon" />
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Biliardo</p>
      <h1 className="text-2xl font-black">{titleOf(game.title, s)}</h1>
      <p className="mb-4 mt-2 text-white/60">Tocca il tuo nome: su questo telefono tirerai tu.</p>
      <ul className="space-y-2">
        {s.players.map((p, i) => {
          const taken = seats.includes(p.id), mine = !taken && p.name.trim().toLowerCase() === myName;
          return (
            <li key={p.id}>
              <button
                disabled={taken}
                onClick={() => void run(b.claim(p.id))}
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
      <button type="button" onClick={onWatch} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-night-600 font-bold transition hover:bg-night-700">
        <Eye size={19} /> Guardo e basta
      </button>
      {game.mine && <p className="mt-3 text-center text-xs text-white/45">L&apos;hai preparata tu: entrando da qui tiri anche per chi non ha collegato il telefono.</p>}
      {account && !account.username && (
        <p className="mt-6 text-center text-sm text-white/55">
          Hai un account?{" "}
          <Link href={`/account?next=${encodeURIComponent(`/biliardo/g/${game.code}`)}`} className="font-bold text-gold-400">
            Entra prima
          </Link>
          : porti il tuo personaggio e la partita va nelle tue statistiche.
        </p>
      )}
    </>
  );
}
