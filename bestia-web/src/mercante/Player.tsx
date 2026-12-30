"use client";

import { useState } from "react";
import { ArrowLeftRight, Box as Cube, Gavel, LayoutGrid, LogOut, Shirt, Users } from "lucide-react";
import { parseEuroToCents } from "@/engine/money";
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
import { Board } from "./Board";
import { CardGrid, CardZoom } from "./Card";
import { aliveCards, canTrade, type MercanteEvent, type MercanteState } from "./engine";
import { BidSteps, OthersCards, TradeRow, countCards, field, nameIn, seatIn } from "./parts";
import { AuctionScene, DrawScene, LastSale } from "./Scene";
import { Column, Panel, Table } from "./Table";
import { MAX_AT_TABLE, Seat3D } from "./tavolo3d";
import type { useFair3D } from "./tavolo3d/interruttore";
import { TradeSheet, type TradeStart } from "./TradeSheet";
import type { MercanteHandle } from "./useMercante";

export type Run = (action: Promise<string | null>, done?: string) => Promise<string | null>;

/** Quello che serve per giocare da un posto: una partita vera, o quella di prova (che non ha né posti né profili). */
export type SeatHandle = Pick<MercanteHandle, "busy" | "play"> & { events: MercanteEvent[] } & Partial<Pick<MercanteHandle, "saveCharacter" | "release">>;

/** Le proprie carte, l'asta e gli scambi: il tavolo in 2D, come sulla TV, o seduti in quello in 3D. */
export function Player({ m, s, me, run, view }: { m: SeatHandle; s: MercanteState; me: string; run: Run; view: Pick<ReturnType<typeof useFair3D>, "on" | "failed" | "toggle" | "fail"> }) {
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
  const [tab, setTab] = useState<"gioco" | "tabellone" | "giocatori">("gioco");
  const [zoom, setZoom] = useState<number | null>(null);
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
      <main>
        <div className="fixed inset-0 z-40 bg-night-950">
          <Seat3D
            state={s}
            events={m.events}
            me={me}
            busy={m.busy}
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
      </main>
    );

  const playing = tab === "gioco";
  const high = s.bids[0]?.playerId === me;
  return (
    <>
      <Table
        s={s}
        title={name}
        lead={
          <>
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
                <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-black text-white/80 ring-1 ring-white/30">
                  <Shirt size={11} />
                </span>
              </button>
            ) : (
              <Avatar name={name} seat={seatIn(s, me)} />
            )}
          </>
        }
        actions={
          <>
            {s.players.length <= MAX_AT_TABLE && (
              <button onClick={view.toggle} aria-label="Siediti al tavolo in 3D" className="flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-2 text-sm font-bold ring-1 ring-white/15 hover:bg-black/60">
                <Cube size={17} className="text-gold-400" /> 3D
              </button>
            )}
            {m.release && (
              <button onClick={() => void run(m.release!(me))} aria-label="Non sono io: cambia giocatore" className="rounded-full p-2.5 text-white/60 hover:bg-white/10">
                <LogOut size={18} />
              </button>
            )}
          </>
        }
        tabs={[
          { id: "gioco", label: "Gioco", icon: <Gavel size={21} />, badge: mine.filter((t) => t.to === me).length },
          { id: "tabellone", label: "Tabellone", icon: <LayoutGrid size={21} /> },
          { id: "giocatori", label: "Giocatori", icon: <Users size={21} /> },
        ]}
        tab={tab}
        onTab={setTab}
        dock={s.phase === "asta" && <BidSteps s={s} disabled={m.busy || high} onBid={bid} />}
      >
        <Column at="scena">
          <Panel label={s.phase === "asta" ? "Asta" : s.phase === "fine" ? "Premi" : "Estrazione"} on={playing}>
            {view.failed && (
              <p role="status" className="mb-3 text-center text-sm text-red-200">
                Il 3D non parte su questo telefono.
              </p>
            )}
            {s.phase === "asta" ? (
              <>
                <AuctionScene s={s} me={me} />
                <OtherSum key={s.lot} s={s} busy={m.busy} onBid={bid} />
              </>
            ) : (
              <DrawScene s={s} me={me} small />
            )}
            {(s.phase === "asta" || (s.phase === "conta" && s.called.length === 0)) && <LastSale s={s} me={me} cards />}
          </Panel>
        </Column>

        <Column at="centro">
          <Panel label="Tabellone" on={tab === "tabellone"}>
            <Board s={s} me={me} onPick={setZoom} className="grid-cols-8 gap-1.5 text-[0.8rem] lg:grid-cols-10 lg:gap-2" cell="lg:max-w-[6.5dvh]" />
          </Panel>
          <Panel label="Le mie carte" on={playing} className="max-lg:order-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">
                Le mie carte <span className="text-sm font-normal text-white/60">{s.called.length > 0 ? `${alive.length} su ${s.hands[me].length} in gioco` : countCards(alive.length)}</span>
              </h2>
              {canTrade(s) && (
                <button onClick={() => setTrading({})} className="flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-2 text-sm font-bold ring-1 ring-white/15 hover:bg-black/50">
                  <ArrowLeftRight size={15} /> Scambia
                </button>
              )}
            </div>
            <CardGrid cards={s.hands[me]} out={s.called} shown={s.shown} busy={m.busy} onShow={s.phase === "fine" ? undefined : show} columns={HAND} />
          </Panel>
        </Column>

        <Column at="destra">
          {mine.length > 0 && (
            <Panel label="Scambi" on={playing} className="max-lg:order-2">
              <h2 className="mb-2 font-bold">Scambi</h2>
              {offers}
            </Panel>
          )}
          <Panel label="Carte degli altri" on={tab === "giocatori"}>
            <OthersCards s={s} me={me} />
          </Panel>
        </Column>
      </Table>
      <CardZoom card={zoom} onClose={() => setZoom(null)} />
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

/** La propria mano: quattro per riga sul telefono, tutte in fila sullo schermo largo. */
export const HAND = "grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(4.6rem,1fr))]";

/** Una cifra diversa dai rilanci pronti. */
function OtherSum({ s, busy, onBid }: { s: MercanteState; busy: boolean; onBid: (cents: number) => Promise<string | null> }) {
  const [text, setText] = useState("");
  const base = s.bids[0]?.cents ?? 0;
  const cents = parseEuroToCents(text);
  return (
    <form
      className="mt-2 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (cents !== null && cents > base) void onBid(cents).then((error) => !error && setText(""));
      }}
    >
      <input aria-label="La tua offerta (€)" inputMode="decimal" placeholder="Altra cifra" value={text} onChange={(e) => setText(e.target.value)} className={`${field.replace("mt-1 w-full", "min-w-0 flex-1").replace("bg-night-900", "bg-black/30").replace("py-3", "py-2")} tabular text-center font-black`} />
      <Button type="submit" variant="glass" className="py-2" disabled={busy || cents === null || cents <= base}>
        Offri
      </Button>
    </form>
  );
}
