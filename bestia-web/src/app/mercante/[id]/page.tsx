"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { ArrowLeftRight, Gavel, History, RotateCcw, Smartphone, Tv } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { displayHost } from "@/lib/tvLink";
import { InviteSheet } from "@/components/InviteSheet";
import { BackLink } from "@/components/nav";
import { Button, Sheet } from "@/components/Sheet";
import { Avatar, ConfirmDialog, Toast, haptic, type ConfirmRequest, type ToastMessage } from "@/components/ui";
import { CARDS } from "@/mercante/cards";
import { Card, CardBack, CardGrid } from "@/mercante/Card";
import { Faces } from "@/mercante/Faces";
import { PRIZE_LABEL, aliveCards, canTrade, isFaceUp, nextPrizes, ownerOf, prizeAmounts, type MercanteState, type Sale, type Split, type Trade } from "@/mercante/engine";
import { Accounts, BidSteps, Notice, Pot, PrizeList, TradeRow, countCards, euroText, lotSize, nameIn, seatIn } from "@/mercante/parts";
import { SplitPicker } from "@/mercante/SplitPicker";
import type { GameInfo } from "@/mercante/store";
import { TradeSheet } from "@/mercante/TradeSheet";
import { useMercante, type MasterActions } from "@/mercante/useMercante";

/** Fa un'azione, mostra l'errore se c'è; true se è andata. */
type Run = (action: Promise<string | null>) => Promise<boolean>;

/**
 * Il banco: lo usa chi conduce, che di solito gioca anche lui. Vende i lotti, gira le carte, scopre
 * i premi e, dalla stessa pagina, vede le sue carte e fa le sue offerte.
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
  const clearToast = useCallback(() => setToast(null), []);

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

  const fail = (text: string) => setToast({ text, kind: "error", id: Date.now() });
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
    setSale(done);
  };

  /** La proposta che sta guardando chi la riceve, se non ha un telefono. */
  const hiddenIn = (t: Trade) => !snap.seats.includes(t.to) && me !== t.playerId && reading !== t.id && t.give.some((c) => !isFaceUp(s, c));
  const closeSale = () => {
    setSale(null);
    setPassed(null);
  };
  const saleOpen = sale !== null && (sale.playerId === me || passed === sale.playerId);

  return (
    <Faces s={s} snap={snap}>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="mb-4 flex items-center gap-1">
          <BackLink fallback="/mercante" variant="icon" />
          <h1 className="line-clamp-2 min-w-0 flex-1 font-black leading-tight">{game.title}</h1>
          <button onClick={() => setSharing(true)} aria-label="TV e telefoni" className="flex items-center gap-1 rounded-full bg-night-600 px-3 py-2 text-sm font-bold hover:bg-night-700">
            <Tv size={17} />
            <Smartphone size={15} />
          </button>
          <button onClick={() => setPast(true)} aria-label="Storico" className="rounded-full p-2.5 text-white/70 hover:bg-white/10">
            <History size={20} />
          </button>
          <button
            onClick={() => undoLabel && setConfirm({ title: "Annullare?", message: `Si annulla ${undoLabel}.`, confirmLabel: "Annulla l'azione", onConfirm: () => void run(master.undo()) })}
            disabled={!undoLabel || busy}
            aria-label="Annulla l'ultima azione"
            className="rounded-full p-2.5 text-white/70 hover:bg-white/10 disabled:opacity-25"
          >
            <RotateCcw size={20} />
          </button>
        </header>

        <Pot s={s} />

        {s.phase === "asta" && (
          // la chiave riparte da zero a ogni lotto: nessun compratore o prezzo rimasto da prima
          <Auction
            key={s.lot}
            s={s}
            me={me}
            busy={busy}
            onBid={(cents) => void run(play({ type: "bid", playerId: me!, lot: s.lot!, cents }))}
            onSell={sell}
            onCount={() => void run(master.count())}
            onUnsold={() => void run(master.unsold())}
          />
        )}
        {s.phase === "conta" && <Calling s={s} busy={busy} run={run} master={master} />}
        {(s.phase === "premi" || s.phase === "fine") && (
          <section aria-label="Premi" className="rounded-3xl bg-night-800 p-4 ring-1 ring-gold-400/30">
            <PrizeList s={s} />
            {s.phase === "premi" && (
              <Button className="mt-4 w-full" disabled={busy} onClick={() => void run(master.revealPrize())}>
                Scopri: {nextPrizes(s)
                  .map((p) => PRIZE_LABEL[p].toLowerCase())
                  .join(" e ")}
              </Button>
            )}
          </section>
        )}
        {s.phase === "fine" && <Accounts s={s} />}

        {me ? (
          <section aria-label="Le mie carte" className="mt-8">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-white/40">Le mie carte</h2>
              <button onClick={() => void run(release(me))} disabled={busy} className="truncate text-xs text-white/45 underline">
                Non sono {nameIn(s, me)}
              </button>
            </div>
            <CardGrid
              cards={s.hands[me]}
              out={s.called}
              shown={s.shown}
              busy={busy}
              onShow={s.phase === "fine" ? undefined : (cards, shown) => void run(play({ type: "cards_shown", playerId: me, cards, shown }))}
            />
          </section>
        ) : (
          <section aria-label="Chi sei tu?" className="mt-8 rounded-2xl bg-night-800 p-4 ring-1 ring-white/5">
            <h2 className="font-bold">Giochi anche tu? Chi sei?</h2>
            <p className="mt-1 text-sm text-white/55">Tocca il tuo nome: qui sotto avrai le tue carte e potrai offrire.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {s.players
                .filter((p) => !snap.seats.includes(p.id))
                .map((p) => (
                  <button key={p.id} disabled={busy} onClick={() => void run(claim(p.id))} aria-label={`Sono ${p.name}`} className="flex items-center gap-2 rounded-full bg-night-600 py-1 pl-1 pr-3 text-sm font-semibold hover:bg-night-700">
                    <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" /> {p.name}
                  </button>
                ))}
            </div>
          </section>
        )}

        {canTrade(s) && (
          <section aria-label="Scambi" className="mt-8">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-white/40">Scambi</h2>
              <button onClick={() => setTrading(true)} className="flex items-center gap-1.5 text-sm font-bold text-gold-400">
                <ArrowLeftRight size={15} /> Registra uno scambio
              </button>
            </div>
            {s.trades.length === 0 && <p className="text-sm text-white/40">Nessuna proposta aperta.</p>}
            <ul className="space-y-2">
              {s.trades.map((t) => (
                <TradeRow key={t.id} s={s} trade={t} viewer={reading === t.id ? t.to : me}>
                  {hiddenIn(t) && (
                    <Button variant="secondary" className="flex-1 px-2 py-2 text-sm" onClick={() => setReading(t.id)}>
                      Sono {nameIn(s, t.to)}: fammi vedere
                    </Button>
                  )}
                  <Button variant="ghost" className="flex-1 py-2 text-sm" disabled={busy} onClick={() => void run(master.closeTrade(t.id))}>
                    Rifiutato
                  </Button>
                  <Button className="flex-1 py-2 text-sm" disabled={busy} onClick={() => void run(master.acceptTrade(t.id))}>
                    {nameIn(s, t.to)} accetta
                  </Button>
                </TradeRow>
              ))}
            </ul>
          </section>
        )}

        <h2 className="mb-2 mt-8 text-xs font-semibold uppercase tracking-widest text-white/40">Carte dei giocatori</h2>
        <ul className="overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
          {s.players.map((p) => {
            const alive = aliveCards(s, p.id).length;
            const shown = aliveCards(s, p.id).filter((c) => s.shown.includes(c)).length;
            return (
              <li key={p.id} className="border-b border-white/5 last:border-0">
                <button onClick={() => setOpen(p.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/5">
                  <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" />
                  <span className="flex min-w-0 flex-1 items-center gap-1.5 font-semibold">
                    <span className="truncate">{p.name}</span>
                    {snap.seats.includes(p.id) && <Smartphone size={14} className="shrink-0 text-gain" aria-label="collegato dal telefono" />}
                  </span>
                  <span className="text-right text-xs text-white/55">
                    <span className="block font-bold text-white/85">{s.called.length > 0 ? `${alive} su ${s.hands[p.id].length} in gioco` : countCards(alive)}</span>
                    {s.phase !== "fine" && shown > 0 && `${shown === 1 ? "1 mostrata" : `${shown} mostrate`} · `}speso {formatCents(s.spent[p.id])}
                  </span>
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
                    {saleOpen || isFaceUp(s, c) ? <Card card={c} sizes="160px" /> : <CardBack deck="rosso" />}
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
      </main>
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

function Auction({
  s,
  me,
  busy,
  onBid,
  onSell,
  onCount,
  onUnsold,
}: {
  s: MercanteState;
  /** Il giocatore di chi conduce, se gioca. */
  me: string | null;
  busy: boolean;
  onBid: (cents: number) => void;
  onSell: (playerId: string, cents: number) => Promise<void>;
  onCount: () => void;
  onUnsold: () => void;
}) {
  const top = s.bids[0];
  // finché chi conduce non tocca niente vale l'offerta più alta dai telefoni; a voce si corregge
  const [chosen, setBuyer] = useState<string | null>(null);
  const [typed, setPrice] = useState<string | null>(null);
  const buyer = chosen ?? top?.playerId ?? null;
  const price = typed ?? (top ? euroText(top.cents) : "");
  const cents = price.trim() === "" ? 0 : parseEuroToCents(price);
  const bump = (by: number) => setPrice(euroText(Math.max(0, (cents ?? 0) + by)));

  return (
    <section aria-label="Asta" className="rounded-3xl bg-night-800 p-4 ring-1 ring-gold-400/30">
      <div className="flex items-center gap-4">
        {/* sempre tre dorsi (o quante ne restano): il disegno non deve far capire quante carte ci sono */}
        <span className="relative block h-28 w-28 shrink-0" aria-hidden>
          {[-12, 0, 12].slice(-s.toSell).map((deg, i, all) => (
            <span key={deg} className="absolute left-6 top-1 w-16 origin-bottom" style={{ transform: `rotate(${deg}deg)` }}>
              <CardBack deck="rosso" label={i === all.length - 1 ? "?" : undefined} />
            </span>
          ))}
        </span>
        <div>
          <h2 className="text-xl font-black">Lotto {s.lot}</h2>
          <p className="text-sm text-white/60">{lotSize(s)}{s.toSell > 1 && ": quante sono si scopre dopo"}.</p>
          <p className="mt-1 text-xs text-white/40">
            {s.toSell === 1 ? "Ne resta 1" : `Ne restano ${s.toSell}`} da vendere
          </p>
        </div>
      </div>

      {top && (
        <div className="mt-4 rounded-2xl bg-night-900 p-3 ring-1 ring-gain/40" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-widest text-gain">Offerta più alta</p>
          <p className="flex items-baseline justify-between gap-2">
            <span className="truncate text-lg font-bold">{nameIn(s, top.playerId)}</span>
            <span className="tabular text-2xl font-black text-gold-400">{formatCents(top.cents)}</span>
          </p>
          {(chosen !== null || typed !== null) && (
            <button
              onClick={() => {
                setBuyer(null);
                setPrice(null);
              }}
              className="mt-1 text-sm font-semibold text-white/60 underline"
            >
              Usa questa offerta
            </button>
          )}
        </div>
      )}

      {me && (
        // un'offerta come quelle dei telefoni: la vedono tutti prima che il lotto sia aggiudicato
        <div role="group" aria-label="La mia offerta" className="mt-4">
          <p className="mb-2 text-sm text-white/60">{top?.playerId === me ? "La tua offerta è la più alta" : "Offri tu"}</p>
          <BidSteps
            s={s}
            variant="secondary"
            disabled={busy || top?.playerId === me}
            onBid={(value) => {
              // l'offerta appena fatta deve essere quella compilata qui sotto
              setBuyer(null);
              setPrice(null);
              onBid(value);
            }}
          />
        </div>
      )}

      <p className="mb-2 mt-4 text-sm text-white/60">Chi se lo aggiudica?</p>
      <div role="radiogroup" aria-label="Chi se lo aggiudica?" className="grid grid-cols-2 gap-2">
        {s.players.map((p, i) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={buyer === p.id}
            onClick={() => setBuyer(p.id)}
            className={`flex items-center gap-2 rounded-xl p-2 font-semibold ring-1 transition ${buyer === p.id ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-night-900 ring-white/10 hover:bg-night-700"}`}
          >
            <Avatar name={p.name} seat={i} size="sm" />
            <span className="truncate">{p.name}</span>
          </button>
        ))}
      </div>

      <label className="mt-4 block text-sm text-white/60" htmlFor="m-price">
        Per quanto? (€)
      </label>
      <div className="mt-1 flex gap-2">
        <Button variant="secondary" aria-label="Togli 50 centesimi" disabled={!cents} onClick={() => bump(-50)}>
          −
        </Button>
        <input
          id="m-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0"
          className="tabular min-w-0 flex-1 rounded-2xl bg-night-900 text-center text-2xl font-black text-gold-400 outline-none ring-1 ring-white/10 focus:ring-gold-400"
        />
        <Button variant="secondary" aria-label="Aggiungi 50 centesimi" onClick={() => bump(50)}>
          +
        </Button>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {[1, 2, 5, 10].map((e) => (
          <button key={e} onClick={() => bump(e * 100)} className="tabular rounded-xl bg-night-900 py-2 text-sm font-bold text-white/75 ring-1 ring-white/10 hover:bg-night-700">
            +{e} €
          </button>
        ))}
      </div>

      <Button variant="secondary" className="mt-4 w-full" disabled={busy || s.count === 2} onClick={onCount}>
        {s.count === 0 ? "E uno…" : s.count === 1 ? "E due…" : "E uno, e due… ora aggiudica"}
      </Button>
      <p className="mt-1 text-center text-xs text-white/45">Il conto appare su TV e telefoni. Se arriva un&apos;altra offerta, ricomincia.</p>
      <Button
        className="mt-3 flex w-full items-center justify-center gap-2"
        disabled={!buyer || cents === null || busy}
        onClick={() => buyer && cents !== null && void onSell(buyer, cents)}
      >
        <Gavel size={20} /> {buyer && cents !== null ? `Aggiudicato a ${nameIn(s, buyer)} per ${formatCents(cents)}` : "Aggiudicato!"}
      </Button>
      <Button variant="ghost" className="mt-1 w-full py-2.5 text-sm" disabled={busy} onClick={onUnsold}>
        Nessuno offre: rimetti le carte in fondo al mazzo
      </Button>
    </section>
  );
}

function Calling({ s, busy, run, master }: { s: MercanteState; busy: boolean; run: Run; master: MasterActions }) {
  const last = s.called.at(-1);
  if (last === undefined) return <ReviewPrizes s={s} busy={busy} run={run} master={master} />;
  return (
    <section aria-label="Estrazione" className="rounded-3xl bg-night-800 p-4 text-center ring-1 ring-gold-400/30">
      <p className="text-sm text-white/60">Esce e non vince</p>
      <span key={last} className="mx-auto mt-2 block w-36 animate-card-settle motion-reduce:animate-none">
        <Card card={last} sizes="144px" />
      </span>
      <p className="mt-3 font-bold" aria-live="polite">
        {CARDS[last - 1].name}: era di {nameIn(s, ownerOf(s, last))}
      </p>
      <p className="text-xs text-white/45">{s.callsLeft === 1 ? "Ne manca 1" : `Ne mancano ${s.callsLeft}`} prima dei premi</p>
      <Button className="mt-4 w-full" disabled={busy} onClick={() => void run(master.call())}>
        Gira un&apos;altra carta
      </Button>
      <Button variant="ghost" className="mt-1 w-full py-2.5 text-sm" disabled={busy} onClick={() => void run(master.skipCalls())}>
        Salta ai premi
      </Button>
    </section>
  );
}

/** Finita l'asta si sa quanto c'è: si rivede la divisione prima di girare la prima carta. */
function ReviewPrizes({ s, busy, run, master }: { s: MercanteState; busy: boolean; run: Run; master: MasterActions }) {
  const [draft, setDraft] = useState<{ split: Split; foolRefund: boolean }>({ split: s.split, foolRefund: s.foolRefund });
  const changed = draft.foolRefund !== s.foolRefund || draft.split.some((v, i) => v !== s.split[i]);
  return (
    <section aria-label="Premi in palio" className="rounded-3xl bg-night-800 p-4 ring-1 ring-gold-400/30">
      <h2 className="text-xl font-black">Carte finite: ecco i premi</h2>
      <p className="mb-3 mt-1 text-sm text-white/60">Rivedete la divisione, se serve. Girata la prima carta non si cambia più.</p>
      <SplitPicker
        split={draft.split}
        foolRefund={draft.foolRefund}
        amounts={prizeAmounts(s.potCents, draft.split, draft.foolRefund, s.entryCents)}
        onChange={(split, foolRefund) => setDraft({ split, foolRefund })}
      />
      {changed && (
        <Button variant="secondary" className="mt-4 w-full" disabled={busy} onClick={() => void run(master.setSplit(draft.split, draft.foolRefund))}>
          Salva i nuovi premi
        </Button>
      )}
      <Button className="mt-4 w-full" disabled={busy} onClick={() => void run(master.call(changed ? draft : undefined))}>
        Gira la prima carta
      </Button>
      <p className="mt-2 text-center text-xs text-white/40">Dal secondo mazzo: le cinque dei premi sono già coperte da parte.</p>
    </section>
  );
}
