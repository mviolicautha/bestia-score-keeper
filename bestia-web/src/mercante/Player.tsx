"use client";

import { useState } from "react";
import { ArrowLeftRight, Box as Cube, LogOut, Shirt } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { BackLink } from "@/components/nav";
import { Button, Sheet } from "@/components/Sheet";
import { useFullScreen } from "@/components/TableViews";
import { Avatar } from "@/components/ui";
import { isEmpty } from "@/lib/avatar/catalog";
import { editorAccess, useCollection } from "@/lib/avatar/collection";
import { useCharacterFor } from "@/lib/avatar/overrides";
import { getCharacter, saveCharacter } from "@/lib/avatar/store";
import { newId } from "@/lib/repository";
import { CharacterEditor } from "@/components/CharacterEditor";
import { CARDS } from "./cards";
import { Card, CardGrid } from "./Card";
import { aliveCards, canTrade, ownerOf, prizesOf, type MercanteEvent, type MercanteState } from "./engine";
import { Accounts, BidSteps, Pot, countOf, OthersCards, PrizeList, TradeRow, countCards, field, lotSize, nameIn, seatIn } from "./parts";
import { MAX_AT_TABLE, Seat3D } from "./tavolo3d";
import type { useFair3D } from "./tavolo3d/interruttore";
import { TradeSheet, type TradeStart } from "./TradeSheet";
import type { MercanteHandle } from "./useMercante";

export type Run = (action: Promise<string | null>, done?: string) => Promise<string | null>;

/** Quello che serve per giocare da un posto: una partita vera, o quella di prova (che non ha né posti né profili). */
export type SeatHandle = Pick<MercanteHandle, "busy" | "play"> & { events: MercanteEvent[] } & Partial<Pick<MercanteHandle, "saveCharacter" | "release">>;

/** Le proprie carte, l'asta e gli scambi: la pagina normale, o seduti al tavolo in 3D. */
export function Player({ m, s, me, run, view, sounds = "posto" }: { sounds?: "posto" | "prova"; m: SeatHandle; s: MercanteState; me: string; run: Run; view: Pick<ReturnType<typeof useFair3D>, "on" | "failed" | "toggle" | "fail"> }) {
  const [trading, setTrading] = useState<TradeStart | null>(null);
  const [dressing, setDressing] = useState(false);
  const access = editorAccess(useCollection(), true);
  const name = nameIn(s, me);
  const character = useCharacterFor(name);
  const alive = aliveCards(s, me);
  const mine = s.trades.filter((t) => t.to === me || t.playerId === me);
  const seated = view.on && s.players.length <= MAX_AT_TABLE;
  const [slow, setSlow] = useState<"mai" | "ora" | "già detto">("mai");
  const [reading, setReading] = useState(false);
  useFullScreen(seated, () => view.on && view.toggle());
  const bid = (cents: number) => run(m.play({ type: "bid", playerId: me, lot: s.lot!, cents }));
  const show = (cards: number[], shown: boolean) => void run(m.play({ type: "cards_shown", playerId: me, cards, shown }));

  const offers = (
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
  );
  const proposing = trading && (
    <TradeSheet
      s={s}
      from={me}
      start={trading}
      onSubmit={async (t) => m.play({ type: "trade_offered", id: newId(), ...t }).then((e) => (e ? e : run(Promise.resolve(null), "Proposta mandata")))}
      onClose={() => setTrading(null)}
    />
  );

  if (seated)
    return (
      <>
        <div className="fixed inset-0 z-40 bg-night-950">
          <Seat3D
            state={s}
            events={m.events}
            me={me}
            busy={m.busy}
            sounds={sounds}
            onBid={(cents) => void bid(cents)}
            onShow={show}
            onTrade={setTrading}
            trades={mine.length > 0 ? { waiting: mine.filter((t) => t.to === me).length, onOpen: () => setReading(true) } : null}
            onClose={view.toggle}
            onFail={view.fail}
            onSlow={() => setSlow((x) => (x === "mai" ? "ora" : x))}
          />
        </div>
        {slow === "ora" && (
          <div role="status" className="fixed inset-x-2 top-[45%] z-50 mx-auto flex max-w-sm items-center gap-2 rounded-2xl bg-night-800 py-1 pl-4 pr-1 text-sm ring-1 ring-white/15">
            <span className="flex-1">Il 3D va a scatti su questo telefono.</span>
            <button onClick={view.toggle} className="min-h-11 rounded-full px-2 font-bold text-gold-400">
              Esci
            </button>
            <button onClick={() => setSlow("già detto")} className="min-h-11 rounded-full px-2 font-semibold text-white/70">
              Resta
            </button>
          </div>
        )}
        <Sheet open={reading && mine.length > 0} onClose={() => setReading(false)} title="Scambi">
          {offers}
        </Sheet>
        {proposing}
      </>
    );

  return (
    <>
      <header className="mb-4 flex items-center gap-2">
        <BackLink fallback="/mercante" variant="icon" />
        {m.saveCharacter ? (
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
        ) : (
          <Avatar name={name} seat={seatIn(s, me)} />
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-black">{name}</h1>
        {m.release && (
          <button onClick={() => void run(m.release!(me))} aria-label="Non sono io: cambia giocatore" className="rounded-full p-2.5 text-white/50 hover:bg-white/10">
            <LogOut size={18} />
          </button>
        )}
      </header>
      <Pot s={s} />
      {s.players.length <= MAX_AT_TABLE && (
        <Button variant="secondary" className="mb-4 flex w-full items-center justify-center gap-2" onClick={view.toggle}>
          <Cube size={18} className="text-gold-400" /> Siediti al tavolo in 3D
        </Button>
      )}
      {view.failed && (
        <p role="status" className="mb-4 text-center text-sm text-red-200">
          Il 3D non parte su questo telefono.
        </p>
      )}

      {s.phase === "asta" && <Bidding key={s.lot} s={s} me={me} busy={m.busy} onBid={bid} />}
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
          {offers}
        </section>
      )}

      <section aria-label="Le mie carte" className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">
            Le mie carte <span className="text-sm font-normal text-white/50">{s.called.length > 0 ? `${alive.length} su ${s.hands[me].length} in gioco` : countCards(alive.length)}</span>
          </h2>
          {canTrade(s) && (
            <button onClick={() => setTrading({})} className="flex items-center gap-1.5 rounded-full bg-night-600 px-3 py-2 text-sm font-bold hover:bg-night-700">
              <ArrowLeftRight size={15} /> Scambia
            </button>
          )}
        </div>
        <CardGrid
          cards={s.hands[me]}
          out={s.called}
          shown={s.shown}
          busy={m.busy}
          onShow={s.phase === "fine" ? undefined : show}
        />
      </section>
      {s.phase !== "fine" && <OthersCards s={s} me={me} />}
      {dressing && m.saveCharacter && (
        <CharacterEditor
          name={name}
          unlocked={access.unlocked}
          collect={access.collect}
          onClose={() => setDressing(false)}
          onSaved={() => void run(m.saveCharacter!(getCharacter(name)))}
        />
      )}
      {proposing}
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
        {s.count > 0 && <p className="mx-auto mt-2 w-fit animate-pop-in rounded-full bg-white px-4 py-1 text-lg font-black text-night-950 motion-reduce:animate-none">{countOf(s)}</p>}
        <p className={`mt-1 font-bold ${high ? "text-gain" : "text-white/70"}`}>{high ? "La tua offerta è la più alta" : top ? `Offre ${nameIn(s, top.playerId)}` : "Ancora nessuna offerta"}</p>
      </div>
      <BidSteps s={s} disabled={busy || high} onBid={bid} />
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
              {s.callsLeft === 1 ? "Ne manca 1" : `Ne mancano ${s.callsLeft}`} prima dei {prizesOf(s).length} premi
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
