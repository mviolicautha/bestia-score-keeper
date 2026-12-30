"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ArrowLeftRight, Gavel, History, LayoutGrid, RotateCcw, Smartphone, Tv, Users, WalletCards } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { displayHost } from "@/lib/tvLink";
import { InviteSheet } from "@/components/InviteSheet";
import { BackLink } from "@/components/nav";
import { Button, Sheet } from "@/components/Sheet";
import { Avatar, ConfirmDialog, Toast, haptic, type ConfirmRequest, type ToastMessage } from "@/components/ui";
import { Board } from "@/mercante/Board";
import { Card, CardBack, CardGrid, CardZoom } from "@/mercante/Card";
import { Faces } from "@/mercante/Faces";
import { PRIZE_LABEL, aliveCards, canTrade, isFaceUp, nextPrizes, prizeAmounts, type MercanteState, type Sale, type Split, type Trade } from "@/mercante/engine";
import { BidSteps, Notice, TradeRow, countCards, euroText, nameIn, seatIn } from "@/mercante/parts";
import { HAND } from "@/mercante/Player";
import { AuctionScene, DrawScene, LastSale } from "@/mercante/Scene";
import { SplitPicker } from "@/mercante/SplitPicker";
import type { GameInfo } from "@/mercante/store";
import { Column, Panel, Table } from "@/mercante/Table";
import { TradeSheet } from "@/mercante/TradeSheet";
import { useMercante } from "@/mercante/useMercante";

/** Fa un'azione, mostra l'errore se c'è; true se è andata. */
type Run = (action: Promise<string | null>) => Promise<boolean>;

/** Quello che chi conduce ha corretto a voce per un lotto; dove non ha toccato niente vale l'offerta più alta. */
interface Spoken {
  lot: number | null;
  buyer: string | null;
  price: string | null;
}

/**
 * Il banco: lo usa chi conduce, che di solito gioca anche lui. Vende i lotti, gira le carte, scopre
 * i premi e, dalla stessa pagina, vede le sue carte e fa le sue offerte. È il tavolo della TV con in
 * più i comandi: quello del momento sta sempre in basso, qualunque cosa si stia guardando.
 */
export default function MercanteGamePage() {
  const { id } = useParams<{ id: string }>();
  const { status, snap, state: s, online, busy, undoLabel, history, master, release, claim, play } = useMercante(id);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [sale, setSale] = useState<Sale | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  /** Il giocatore senza telefono a cui è stato passato questo. */
  const [passed, setPassed] = useState<string | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [trading, setTrading] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [tab, setTab] = useState<"banco" | "mie" | "tabellone" | "giocatori">("banco");
  const [zoom, setZoom] = useState<number | null>(null);
  const [spoken, setSpoken] = useState<Spoken | null>(null);
  /** La divisione dei premi che si sta provando, prima di girare la prima carta. */
  const [draft, setDraft] = useState<Split | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const fail = useCallback((text: string) => setToast({ text, kind: "error", id: Date.now() }), []);

  if (status === "loading") return null;
  if (status === "error") return <Notice title="Non riesco a leggere la partita">Controlla la connessione e riprova.</Notice>;
  if (!s || !snap) return <Notice title="Partita non trovata">È stata eliminata, o sta su un altro dispositivo.</Notice>;
  const game = snap.game;
  const me = s.players.some((p) => p.id === snap.mySeat) ? snap.mySeat : null;
  if (!snap.secret)
    return (
      <Notice title="Questa partita la conduce un altro" href={`/mercante/g/${game.code}`} link="Vai alle mie carte">
        Da qui si gestisce il banco.
      </Notice>
    );

  const run: Run = async (action) => {
    const error = await action;
    if (error) fail(error);
    else haptic();
    return !error;
  };
  const sell = async (playerId: string, cents: number) => {
    const done = await master.sell(playerId, cents);
    if (typeof done === "string") return fail(done);
    haptic();
    setSpoken(null);
    setSale(done);
  };

  /** La proposta che sta guardando chi la riceve, se non ha un telefono. */
  const hiddenIn = (t: Trade) => !snap.seats.includes(t.to) && me !== t.playerId && reading !== t.id && t.give.some((c) => !isFaceUp(s, c));
  const closeSale = () => {
    setSale(null);
    setPassed(null);
  };
  const saleOpen = sale !== null && (sale.playerId === me || passed === sale.playerId);

  const top = s.bids[0];
  // le correzioni valgono solo per il lotto in cui sono state fatte
  const now = spoken?.lot === s.lot ? spoken : null;
  const buyer = now?.buyer ?? top?.playerId ?? null;
  const price = now?.price ?? (top ? euroText(top.cents) : "");
  const cents = price.trim() === "" ? 0 : parseEuroToCents(price);
  const speak = (change: Partial<Spoken>) => setSpoken({ buyer: null, price: null, ...now, ...change, lot: s.lot });

  const split = draft ?? s.split;
  const reviewing = s.phase === "conta" && s.called.length === 0;
  const splitChanged = split.some((v, i) => v !== s.split[i]);
  const callNext = async () => {
    if (await run(master.call(reviewing && splitChanged ? { split, foolRefund: s.foolRefund } : undefined))) setDraft(null);
  };

  const dock =
    s.phase === "asta" ? (
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Button variant="glass" className="px-1 py-2.5 leading-tight" disabled={busy || s.count === 2} aria-label={s.count === 2 ? "E uno, e due… ora aggiudica" : undefined} onClick={() => void run(master.count())}>
          {s.count === 0 ? "E uno…" : "E due…"}
        </Button>
        <Button
          className={`flex min-w-0 items-center justify-center gap-2 px-2 py-2.5 leading-tight ${s.count === 2 ? "ring-4 ring-white" : ""}`}
          disabled={!buyer || cents === null || busy}
          aria-label={buyer && cents !== null ? `Aggiudicato a ${nameIn(s, buyer)} per ${formatCents(cents)}` : undefined}
          onClick={() => buyer && cents !== null && void sell(buyer, cents)}
        >
          <Gavel size={20} className="shrink-0" />
          {!buyer ? (
            "Scegli a chi va"
          ) : cents === null ? (
            "Correggi il prezzo"
          ) : (
            <span className="min-w-0 text-left">
              <span className="block truncate text-xs font-semibold">Aggiudicato a {nameIn(s, buyer)}</span>
              <span className="tabular block text-lg font-black leading-none">{formatCents(cents)}</span>
            </span>
          )}
        </Button>
      </div>
    ) : s.phase === "conta" ? (
      <div className="flex gap-2">
        {!reviewing && (
          <Button variant="glass" className="flex-1 px-2" disabled={busy} onClick={() => void run(master.skipCalls())}>
            Salta ai premi
          </Button>
        )}
        <Button className="flex-[1.6] px-2" disabled={busy} onClick={() => void callNext()}>
          {reviewing ? "Gira la prima carta" : "Gira un'altra carta"}
        </Button>
      </div>
    ) : s.phase === "premi" ? (
      <Button className="w-full" disabled={busy} onClick={() => void run(master.revealPrize())}>
        Scopri: {nextPrizes(s)
          .map((p) => PRIZE_LABEL[p].toLowerCase())
          .join(" e ")}
      </Button>
    ) : null;

  return (
    <Faces s={s} snap={snap}>
      <Table
        s={s}
        title={game.title}
        lead={<BackLink fallback="/mercante" variant="icon" />}
        actions={
          <>
            <button onClick={() => setSharing(true)} aria-label="TV e telefoni" className="flex items-center gap-1 rounded-full bg-black/40 px-3 py-2 ring-1 ring-white/15 hover:bg-black/60">
              <Tv size={17} />
              <Smartphone size={15} />
            </button>
            <button onClick={() => setPast(true)} aria-label="Storico" className="rounded-full p-2.5 text-white/75 hover:bg-white/10">
              <History size={20} />
            </button>
            <button
              onClick={() => undoLabel && setConfirm({ title: "Annullare?", message: `Si annulla ${undoLabel}.`, confirmLabel: "Annulla l'azione", onConfirm: () => void run(master.undo()) })}
              disabled={!undoLabel || busy}
              aria-label="Annulla l'ultima azione"
              className="rounded-full p-2.5 text-white/75 hover:bg-white/10 disabled:opacity-25"
            >
              <RotateCcw size={20} />
            </button>
          </>
        }
        tabs={[
          { id: "banco", label: "Banco", icon: <Gavel size={21} /> },
          { id: "mie", label: "Le mie", icon: <WalletCards size={21} /> },
          { id: "tabellone", label: "Tabellone", icon: <LayoutGrid size={21} /> },
          { id: "giocatori", label: "Giocatori", icon: <Users size={21} />, badge: s.trades.length },
        ]}
        tab={tab}
        onTab={setTab}
        dock={dock}
      >
        <Column at="scena">
          {s.phase === "asta" ? (
            <Panel label="Asta" on={tab === "banco"}>
              <AuctionScene s={s} me={me} />
              {me && (
                // un'offerta come quelle dei telefoni: la vedono tutti prima che il lotto sia aggiudicato
                <div role="group" aria-label="La mia offerta" className="mt-3">
                  <p className="mb-1 text-sm text-white/65">Offri tu</p>
                  <BidSteps
                    s={s}
                    variant="glass"
                    disabled={busy || top?.playerId === me}
                    onBid={(value) => {
                      // l'offerta appena fatta deve essere quella da aggiudicare
                      setSpoken(null);
                      void run(play({ type: "bid", playerId: me, lot: s.lot!, cents: value }));
                    }}
                  />
                </div>
              )}
              <SpokenOffer s={s} buyer={buyer} price={price} cents={cents} onChange={speak} onReset={top && now ? () => setSpoken(null) : undefined} />
              <button disabled={busy} onClick={() => void run(master.unsold()).then((ok) => ok && setSpoken(null))} className="mt-2 w-full py-2 text-center text-sm font-semibold text-white/65 underline disabled:opacity-40">
                Nessuno offre: rimetti in fondo al mazzo
              </button>
              <LastSale s={s} me={me} />
            </Panel>
          ) : reviewing ? (
            <Panel label="Premi in palio" on={tab === "banco"}>
              <h2 className="text-xl font-black">Carte finite: ecco i premi</h2>
              <p className="mb-3 mt-1 text-sm text-white/65">Rivedete la divisione, se serve. Girata la prima carta non si cambia più.</p>
              <SplitPicker split={split} amounts={prizeAmounts(s.potCents, split, s.foolRefund, s.entryCents)} onChange={setDraft} />
              {splitChanged && (
                <Button variant="glass" className="mt-3 w-full" disabled={busy} onClick={() => void run(master.setSplit(split, s.foolRefund))}>
                  Salva i nuovi premi
                </Button>
              )}
              <LastSale s={s} me={me} />
            </Panel>
          ) : (
            <Panel label={s.phase === "fine" ? "Premi" : "Estrazione"} on={tab === "banco"}>
              <DrawScene s={s} me={me} />
            </Panel>
          )}
        </Column>

        <Column at="centro">
          <Panel label="Tabellone" on={tab === "tabellone"}>
            <Board s={s} me={me} onPick={setZoom} className="grid-cols-8 gap-1.5 text-[0.8rem] lg:grid-cols-10 lg:gap-2" cell="lg:max-w-[6.5dvh]" />
          </Panel>
          {me ? (
            <Panel label="Le mie carte" on={tab === "mie"}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 className="font-bold">Le mie carte</h2>
                <button onClick={() => void run(release(me))} disabled={busy} className="truncate text-xs text-white/60 underline">
                  Non sono {nameIn(s, me)}
                </button>
              </div>
              <CardGrid
                cards={s.hands[me]}
                out={s.called}
                shown={s.shown}
                busy={busy}
                onShow={s.phase === "fine" ? undefined : (cards, shown) => void run(play({ type: "cards_shown", playerId: me, cards, shown }))}
                columns={HAND}
              />
            </Panel>
          ) : (
            <Panel label="Chi sei tu?" on={tab === "mie"}>
              <h2 className="font-bold">Giochi anche tu? Chi sei?</h2>
              <p className="mt-1 text-sm text-white/65">Tocca il tuo nome: qui avrai le tue carte e potrai offrire.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {s.players
                  .filter((p) => !snap.seats.includes(p.id))
                  .map((p) => (
                    <button key={p.id} disabled={busy} onClick={() => void run(claim(p.id))} aria-label={`Sono ${p.name}`} className="flex items-center gap-2 rounded-full bg-black/35 py-1 pl-1 pr-3 text-sm font-semibold ring-1 ring-white/15 hover:bg-black/50">
                      <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" /> {p.name}
                    </button>
                  ))}
              </div>
            </Panel>
          )}
        </Column>

        <Column at="destra">
          <Panel label="Giocatori" on={tab === "giocatori"}>
            <h2 className="mb-1 font-bold">Giocatori</h2>
            <ul className="-mx-1">
              {s.players.map((p) => {
                const alive = aliveCards(s, p.id).length;
                const shown = aliveCards(s, p.id).filter((c) => s.shown.includes(c)).length;
                return (
                  <li key={p.id} className={`border-b border-white/5 last:border-0 ${top?.playerId === p.id ? "rounded-xl bg-gold-400/20" : ""} ${alive === 0 && s.called.length > 0 ? "opacity-50" : ""}`}>
                    <button onClick={() => setOpen(p.id)} className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-2 text-left hover:bg-white/5">
                      <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-semibold leading-tight">
                          <span className="truncate">{p.name}</span>
                          {snap.seats.includes(p.id) && <Smartphone size={14} className="shrink-0 text-gain" aria-label="collegato dal telefono" />}
                        </span>
                        <span className="block truncate text-xs text-white/60">
                          {s.phase !== "fine" && shown > 0 && `${shown === 1 ? "1 mostrata" : `${shown} mostrate`} · `}speso {formatCents(s.spent[p.id])}
                        </span>
                      </span>
                      <span className="text-xs text-white/60">{alive === 1 ? "carta" : "carte"}</span>
                      <span className="tabular w-6 text-right text-xl font-black">{alive}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {online && me && (
              <Link href={`/mercante/g/${game.code}`} className="mt-3 block text-center text-sm font-semibold text-gold-400">
                Apri la mia pagina da giocatore
              </Link>
            )}
          </Panel>
          {canTrade(s) && (
            <Panel label="Scambi" on={tab === "giocatori"} className="max-lg:-order-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold">Scambi</h2>
                <button onClick={() => setTrading(true)} aria-label="Registra uno scambio" className="flex items-center gap-1.5 text-sm font-bold text-gold-400">
                  <ArrowLeftRight size={15} /> Registra
                </button>
              </div>
              {s.trades.length === 0 && <p className="mt-1 text-sm text-white/55">Nessuna proposta aperta.</p>}
              <ul className="mt-2 space-y-2 empty:hidden">
                {s.trades.map((t) => (
                  <TradeRow key={t.id} s={s} trade={t} viewer={reading === t.id ? t.to : me}>
                    {hiddenIn(t) && (
                      <Button variant="glass" className="basis-full px-2 py-2 text-sm" onClick={() => setReading(t.id)}>
                        Sono {nameIn(s, t.to)}: fammi vedere
                      </Button>
                    )}
                    <Button variant="ghost" className="flex-1 px-2 py-2 text-sm" disabled={busy} onClick={() => void run(master.closeTrade(t.id))}>
                      Rifiutato
                    </Button>
                    <Button className="flex-1 px-2 py-2 text-sm" disabled={busy} onClick={() => void run(master.acceptTrade(t.id))}>
                      {nameIn(s, t.to)} accetta
                    </Button>
                  </TradeRow>
                ))}
              </ul>
            </Panel>
          )}
        </Column>
      </Table>
      <CardZoom card={zoom} onClose={() => setZoom(null)} />

      {/* il compratore scopre solo adesso quante carte ha preso; quali sono, lo vede solo lui */}
      <Sheet open={sale !== null} onClose={closeSale} title={sale ? `Aggiudicato a ${nameIn(s, sale.playerId)}!` : ""}>
        {sale && (
          <>
            <p className="text-center text-white/70">
              {countCards(sale.cards.length)} per <strong className="text-gold-400">{formatCents(sale.cents)}</strong>
            </p>
            <div className="mt-4 flex justify-center gap-3">
              {sale.cards.map((c, i) => (
                <span key={c} className="w-[30%] animate-card-in motion-reduce:animate-none" style={{ animationDelay: `${i * 0.25}s` }}>
                  {saleOpen || isFaceUp(s, c) ? <Card card={c} /> : <CardBack deck="rosso" />}
                </span>
              ))}
            </div>
            {!saleOpen &&
              (snap.seats.includes(sale.playerId) ? (
                <p className="mt-4 text-center text-sm text-white/60">{nameIn(s, sale.playerId)} {sale.cards.length === 1 ? "la" : "le"} vede sul suo telefono.</p>
              ) : (
                <Button variant="secondary" className="mt-4 w-full" onClick={() => setPassed(sale.playerId)}>
                  Sono {nameIn(s, sale.playerId)}: fammele vedere
                </Button>
              ))}
            <Button className="mt-6 w-full" onClick={closeSale}>
              {s.phase === "asta" ? "Prossimo lotto" : "Vai ai premi"}
            </Button>
          </>
        )}
      </Sheet>
      <Sheet
        open={open !== null}
        onClose={() => {
          setOpen(null);
          setPassed(null);
        }}
        title={open ? `Carte di ${nameIn(s, open)}` : ""}>
        {open && (
          <>
            {/* chi conduce gioca: degli altri vede solo le carte mostrate, come tutti */}
            {s.phase !== "fine" && passed === open ? (
              <CardGrid cards={s.hands[open]} out={s.called} shown={s.shown} busy={busy} onShow={(cards, shown) => void run(master.show(open, cards, shown))} />
            ) : (
              <CardGrid cards={s.hands[open]} out={s.called} visible={(c) => open === me || isFaceUp(s, c)} />
            )}
            {open !== me && passed !== open && s.hands[open].some((c) => !isFaceUp(s, c)) && (
              <>
                <p className="mt-4 text-sm text-white/60">
                  {snap.seats.includes(open)
                    ? `${nameIn(s, open)} vede le sue carte sul suo telefono e da lì decide quali mostrare.`
                    : `${nameIn(s, open)} non ha collegato un telefono: per vedere le sue carte e scegliere quali mostrare, passagli questo.`}
                </p>
                {!snap.seats.includes(open) && (
                  <Button className="mt-4 w-full" onClick={() => setPassed(open)}>
                    Sono {nameIn(s, open)}: fammele vedere
                  </Button>
                )}
              </>
            )}
            {snap.seats.includes(open) && open !== me && (
              <Button
                variant="ghost"
                className="mt-4 w-full text-sm"
                onClick={() => {
                  void run(release(open));
                  setOpen(null);
                }}
              >
                Scollega il suo telefono
              </Button>
            )}
          </>
        )}
      </Sheet>
      {trading && <TradeSheet s={s} viewer={me} onSubmit={master.trade} onClose={() => setTrading(false)} />}
      <Sheet open={past} onClose={() => setPast(false)} title="Storico">
        <p className="text-sm text-white/60">
          {history.length === 0 ? "Ancora niente: qui trovi vendite, scambi, carte uscite e premi." : "C'è un errore? Torna a prima che succedesse: i lotti e le carte da girare restano gli stessi."}
        </p>
        <ol className="mt-4 space-y-2">
          {history.map((h, i) => {
            const after = history.length - i - 1;
            return (
              <li key={h.keep} className="flex items-center gap-3 rounded-2xl bg-night-900 px-4 py-2.5 ring-1 ring-white/5">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{h.text}</span>
                  <span className="block text-xs text-white/50">{h.detail}</span>
                </span>
                <button
                  disabled={busy}
                  aria-label={`Torna a prima di: ${h.text}`}
                  onClick={() => {
                    setPast(false);
                    setConfirm({
                      title: "Tornare indietro?",
                      message: `Si annulla «${h.text}»${after === 0 ? "" : after === 1 ? " e l'azione venuta dopo" : ` e le ${after} azioni venute dopo`}. Quello che c'era prima resta.`,
                      confirmLabel: "Torna indietro",
                      danger: after > 0,
                      onConfirm: () => void run(master.undo(h.keep)),
                    });
                  }}
                  className="shrink-0 rounded-full bg-night-600 p-2.5 text-white/80 hover:bg-night-700 disabled:opacity-40"
                >
                  <RotateCcw size={16} />
                </button>
              </li>
            );
          }).reverse()}
        </ol>
      </Sheet>
      {sharing && <Share game={game} online={online} onClose={() => setSharing(false)} />}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <Toast toast={toast} onDone={clearToast} />
    </Faces>
  );
}

function Share({ game, online, onClose }: { game: GameInfo; online: boolean; onClose: () => void }) {
  if (online)
    return (
      <InviteSheet
        code={game.code}
        title={game.title}
        path="/mercante/g/"
        heading="TV e telefoni"
        shareText={`Mercante in Fiera: entra con il codice ${game.code}`}
        intro={
          <>
            <strong className="text-white">Telefoni:</strong> inquadrate il QR e toccate il vostro nome. Vedrete le vostre carte, farete offerte e scambi.
            <br />
            <strong className="mt-2 inline-block text-white">TV:</strong> aprite <span className="font-mono text-gold-400">{displayHost(window.location.origin)}/mercante/tv</span> e scrivete il codice.
          </>
        }
        onClose={onClose}
      />
    );
  return (
    <Sheet open onClose={onClose} title="TV e telefoni">
      <p className="text-sm text-white/70">
        Questa partita è salvata solo qui, quindi i telefoni degli altri non possono collegarsi. La vista TV però si apre da questo dispositivo: mandala sullo schermo con il cavo o duplicando lo schermo.
      </p>
      <a href={`/mercante/tv/${game.code}`} target="_blank" rel="noreferrer" className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-gold-400 py-3.5 font-bold text-night-950">
        <Tv size={19} /> Apri la vista TV
      </a>
    </Sheet>
  );
}

/** Le offerte dette a voce: chi, e quanto. Senza toccare niente vale la più alta dai telefoni. */
function SpokenOffer({
  s,
  buyer,
  price,
  cents,
  onChange,
  onReset,
}: {
  s: MercanteState;
  buyer: string | null;
  price: string;
  cents: number | null;
  onChange: (change: Partial<Spoken>) => void;
  /** Torna all'offerta più alta, se è stata cambiata. */
  onReset?: () => void;
}) {
  const bump = (by: number) => onChange({ price: euroText(Math.max(0, (cents ?? 0) + by)) });
  const step = "tabular rounded-xl bg-black/35 px-2.5 py-2.5 text-sm font-bold ring-1 ring-inset ring-white/15 hover:bg-black/50 disabled:opacity-35";
  return (
    <div className="mt-3 border-t border-white/10 pt-2">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
        <p className="text-white/65">Chi se lo aggiudica, e per quanto?</p>
        {onReset && (
          <button onClick={onReset} className="font-semibold text-gold-400 underline">
            Usa la più alta
          </button>
        )}
      </div>
      <div role="radiogroup" aria-label="Chi se lo aggiudica?" className="grid grid-cols-[repeat(auto-fill,minmax(4.4rem,1fr))] gap-1.5">
        {s.players.map((p, i) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={buyer === p.id}
            onClick={() => onChange({ buyer: p.id })}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-xs font-bold ring-1 ring-inset transition ${buyer === p.id ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-black/25 ring-white/10 hover:bg-black/45"}`}
          >
            <Avatar name={p.name} seat={i} size="sm" />
            <span className="max-w-full truncate">{p.name}</span>
          </button>
        ))}
      </div>
      <label className="sr-only" htmlFor="m-price">
        Per quanto? (€)
      </label>
      <div className="mt-2 flex gap-1.5">
        <button className={step} aria-label="Togli 50 centesimi" disabled={!cents} onClick={() => bump(-50)}>
          −0,50
        </button>
        <input
          id="m-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => onChange({ price: e.target.value })}
          placeholder="0"
          className="tabular min-w-0 flex-1 rounded-xl bg-black/35 text-center text-xl font-black text-gold-400 outline-none ring-1 ring-inset ring-white/15 focus:ring-gold-400"
        />
        {[50, 100, 500].map((by) => (
          <button key={by} className={step} aria-label={`Aggiungi ${formatCents(by)}`} onClick={() => bump(by)}>
            +{euroText(by)}
          </button>
        ))}
      </div>
    </div>
  );
}
