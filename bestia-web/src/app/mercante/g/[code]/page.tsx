"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ArrowLeftRight, LogOut, Shirt } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { normalizeCode } from "@/lib/online";
import { BackLink } from "@/components/nav";
import { Button } from "@/components/Sheet";
import { Avatar, Toast, haptic, type ToastMessage } from "@/components/ui";
import { isEmpty } from "@/lib/avatar/catalog";
import { editorAccess, useCollection } from "@/lib/avatar/collection";
import { useCharacterFor } from "@/lib/avatar/overrides";
import { getCharacter, saveCharacter } from "@/lib/avatar/store";
import { newId } from "@/lib/repository";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { CharacterEditor } from "@/components/CharacterEditor";
import { CARDS } from "@/mercante/cards";
import { Card, CardGrid } from "@/mercante/Card";
import { Faces } from "@/mercante/Faces";
import { PRIZES, aliveCards, canTrade, ownerOf, type MercanteState } from "@/mercante/engine";
import { Accounts, Notice, Pot, OthersCards, PrizeList, TradeRow, countCards, field, lotSize, nameIn, seatIn } from "@/mercante/parts";
import { TradeSheet } from "@/mercante/TradeSheet";
import { useMercante, useMercanteCode, type MercanteHandle } from "@/mercante/useMercante";

/** Il telefono di un giocatore: si apre dal QR, si dice chi si è e si vedono le proprie carte. */
export default function MercantePlayerPage() {
  const code = normalizeCode(useParams<{ code: string }>().code ?? "");
  const found = useMercanteCode(code);
  const m = useMercante(found.id);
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
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <Faces s={m.state} snap={m.snap}>
        {me ? <Player m={m} s={m.state} me={me} run={run} /> : <WhoAreYou m={m} s={m.state} run={run} />}
      </Faces>
      <Toast toast={toast} onDone={clearToast} />
    </main>
  );
}

type Run = (action: Promise<string | null>, done?: string) => Promise<string | null>;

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

function Player({ m, s, me, run }: { m: MercanteHandle; s: MercanteState; me: string; run: Run }) {
  const [trading, setTrading] = useState(false);
  const [dressing, setDressing] = useState(false);
  const access = editorAccess(useCollection(), true);
  const name = nameIn(s, me);
  const character = useCharacterFor(name);
  const alive = aliveCards(s, me);
  const mine = s.trades.filter((t) => t.to === me || t.playerId === me);
  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <BackLink fallback="/mercante" variant="icon" />
        <button
          onClick={() => {
            // si parte dal personaggio che si vede al tavolo, non da quello vecchio di questo telefono
            if (character && !isEmpty(character)) saveCharacter(name, character);
            setDressing(true);
          }}
          aria-label="Il mio personaggio"
          className="relative rounded-full"
        >
          <Avatar name={name} seat={seatIn(s, me)} />
          <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-night-600 text-white/80 ring-2 ring-night-900">
            <Shirt size={11} />
          </span>
        </button>
        <h1 className="min-w-0 flex-1 truncate text-lg font-black">{name}</h1>
        <button onClick={() => void run(m.release(me))} aria-label="Non sono io: cambia giocatore" className="rounded-full p-2.5 text-white/50 hover:bg-white/10">
          <LogOut size={18} />
        </button>
      </header>
      <Pot s={s} />

      {s.phase === "asta" && <Bidding key={s.lot} s={s} me={me} busy={m.busy} onBid={(cents) => run(m.play({ type: "bid", playerId: me, lot: s.lot!, cents }))} />}
      <LastNews s={s} me={me} />
      {(s.phase === "premi" || s.phase === "fine") && (
        <section aria-label="Premi" className="rounded-3xl bg-night-800 p-4 ring-1 ring-gold-400/30">
          <PrizeList s={s} />
        </section>
      )}
      {s.phase === "fine" && <Accounts s={s} />}

      {mine.length > 0 && (
        <section aria-label="Scambi" className="mt-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">Scambi</h2>
          <ul className="space-y-2">
            {mine.map((t) => (
              <TradeRow key={t.id} s={s} trade={t} viewer={me}>
                <Button variant="ghost" className="flex-1 py-2 text-sm" disabled={m.busy} onClick={() => void run(m.play({ type: "trade_closed", id: t.id, playerId: me }))}>
                  {t.to === me ? "Rifiuta" : "Ritira la proposta"}
                </Button>
                {t.to === me && (
                  <Button className="flex-1 py-2 text-sm" disabled={m.busy} onClick={() => void run(m.play({ type: "trade_accepted", id: t.id, playerId: me }), "Scambio fatto")}>
                    Accetta
                  </Button>
                )}
              </TradeRow>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Le mie carte" className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">
            Le mie carte <span className="text-sm font-normal text-white/50">{s.called.length > 0 ? `${alive.length} su ${s.hands[me].length} in gioco` : countCards(alive.length)}</span>
          </h2>
          {canTrade(s) && (
            <button onClick={() => setTrading(true)} className="flex items-center gap-1.5 rounded-full bg-night-600 px-3 py-2 text-sm font-bold hover:bg-night-700">
              <ArrowLeftRight size={15} /> Scambia
            </button>
          )}
        </div>
        <CardGrid
          cards={s.hands[me]}
          out={s.called}
          shown={s.shown}
          busy={m.busy}
          onShow={s.phase === "fine" ? undefined : (cards, shown) => void run(m.play({ type: "cards_shown", playerId: me, cards, shown }))}
        />
      </section>
      {s.phase !== "fine" && <OthersCards s={s} me={me} />}
      {dressing && (
        <CharacterEditor
          name={name}
          unlocked={access.unlocked}
          collect={access.collect}
          onClose={() => setDressing(false)}
          onSaved={() => void run(m.saveCharacter(getCharacter(name)))}
        />
      )}
      {trading && (
        <TradeSheet
          s={s}
          from={me}
          onSubmit={async (t) => m.play({ type: "trade_offered", id: newId(), ...t }).then((e) => (e ? e : run(Promise.resolve(null), "Proposta mandata")))}
          onClose={() => setTrading(false)}
        />
      )}
    </>
  );
}

function Bidding({ s, me, busy, onBid }: { s: MercanteState; me: string; busy: boolean; onBid: (cents: number) => Promise<string | null> }) {
  const [text, setText] = useState("");
  const top = s.bids[0];
  const high = top?.playerId === me;
  const base = top?.cents ?? 0;
  const cents = parseEuroToCents(text);
  const bid = (value: number) => void onBid(value).then((e) => !e && setText(""));
  return (
    <section aria-label="Asta" className={`rounded-3xl bg-night-800 p-4 ring-2 transition ${high ? "ring-gain" : "ring-gold-400/30"}`}>
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-black">Lotto {s.lot}</h2>
        <p className="text-xs text-white/50">{s.toSell === 1 ? "1 carta" : `${s.toSell} carte`} da vendere</p>
      </div>
      <p className="text-sm text-white/60">{lotSize(s)}{s.toSell > 1 && ": quante sono si scopre dopo"}.</p>
      <div className="my-4 text-center" aria-live="polite">
        <p className="tabular text-4xl font-black text-gold-400">{top ? formatCents(top.cents) : "—"}</p>
        <p className={`mt-1 font-bold ${high ? "text-gain" : "text-white/70"}`}>{high ? "La tua offerta è la più alta" : top ? `Offre ${nameIn(s, top.playerId)}` : "Ancora nessuna offerta"}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[50, 100, 200].map((by) => (
          <Button key={by} className="tabular px-1" disabled={busy || high} onClick={() => bid(base + by)} aria-label={`Offri ${formatCents(base + by)}`}>
            {formatCents(base + by)}
          </Button>
        ))}
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (cents !== null && cents > base) bid(cents);
        }}
      >
        <input aria-label="La tua offerta (€)" inputMode="decimal" placeholder="Altra cifra" value={text} onChange={(e) => setText(e.target.value)} className={`${field.replace("mt-1 w-full", "min-w-0 flex-1")} tabular text-center font-black`} />
        <Button type="submit" variant="secondary" disabled={busy || cents === null || cents <= base}>
          Offri
        </Button>
      </form>
    </section>
  );
}

/** L'ultima cosa successa sulla TV, detta dal punto di vista di chi ha in mano il telefono. */
function LastNews({ s, me }: { s: MercanteState; me: string }) {
  if (s.phase === "conta" && s.called.length === 0)
    return (
      <>
        <LastSale s={s} me={me} />
        <Box>Asta finita. Tra poco si girano le carte: quelle che escono non vincono.</Box>
      </>
    );
  if (s.phase === "conta") {
    const last = s.called.at(-1)!;
    const owner = ownerOf(s, last);
    return (
      <Box tone={owner === me ? "bad" : undefined}>
        <span className="flex items-center gap-4 text-left">
          <span key={last} className="w-20 shrink-0 animate-card-settle motion-reduce:animate-none">
            <Card card={last} sizes="80px" />
          </span>
          <span>
            <span className="block text-lg font-black">{CARDS[last - 1].name}</span>
            <span className={`block font-semibold ${owner === me ? "text-loss" : "text-white/70"}`}>{owner === me ? "Era la tua: è fuori" : `Era di ${nameIn(s, owner)}`}</span>
            <span className="block text-sm text-white/50">
              {s.callsLeft === 1 ? "Ne manca 1" : `Ne mancano ${s.callsLeft}`} prima dei {PRIZES.length} premi
            </span>
          </span>
        </span>
      </Box>
    );
  }
  return s.phase === "asta" ? <LastSale s={s} me={me} /> : null;
}

function LastSale({ s, me }: { s: MercanteState; me: string }) {
  const sale = s.sales.at(-1);
  if (!sale) return null;
  if (sale.playerId !== me)
    return (
      <Box>
        Lotto {sale.lot}: {countCards(sale.cards.length)} a <strong>{nameIn(s, sale.playerId)}</strong> per {formatCents(sale.cents)}
      </Box>
    );
  return (
    <Box tone="good">
      <span className="block font-bold text-gain">
        Il lotto {sale.lot} è tuo: {countCards(sale.cards.length)} per {formatCents(sale.cents)}
      </span>
      <span className="mt-3 flex justify-center gap-3">
        {sale.cards.map((c, i) => (
          <span key={c} className="w-24 animate-card-in motion-reduce:animate-none" style={{ animationDelay: `${i * 0.25}s` }}>
            <Card card={c} sizes="96px" />
          </span>
        ))}
      </span>
    </Box>
  );
}

function Box({ tone, children }: { tone?: "good" | "bad"; children: React.ReactNode }) {
  const ring = tone === "good" ? "ring-gain/50" : tone === "bad" ? "ring-loss/60" : "ring-white/10";
  return (
    <div role="status" className={`mt-3 rounded-2xl bg-night-800 p-4 text-center text-sm ring-1 ${ring}`}>
      {children}
    </div>
  );
}
