"use client";

import { Gavel } from "lucide-react";
import { formatCents } from "@/engine/money";
import { Avatar } from "@/components/ui";
import { CARDS } from "./cards";
import { Card, CardBack } from "./Card";
import { PRIZE_LABEL, cardsLeft, nextPrizes, ownerOf, type MercanteState } from "./engine";
import { Accounts, PrizeList, countCards, countOf, lastTwo, lotSize, nameIn, seatIn } from "./parts";

/** Cosa sta succedendo, come al centro della TV ma detto a chi ha in mano il telefono. */

export function Who({ s, id, className = "" }: { s: MercanteState; id: string; className?: string }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 font-black ${className}`}>
      <Avatar name={nameIn(s, id)} seat={seatIn(s, id)} size="sm" />
      <span className="truncate">{nameIn(s, id)}</span>
    </span>
  );
}

/** Il lotto e l'offerta da battere: in riga, in colonna come sulla TV solo se lo schermo è anche alto. */
export function AuctionScene({ s, me }: { s: MercanteState; me: string | null }) {
  const top = s.bids[0];
  const high = top !== undefined && top.playerId === me;
  return (
    <>
      <div className="flex items-center gap-3 [@media(min-width:64rem)_and_(min-height:60rem)]:flex-col [@media(min-width:64rem)_and_(min-height:60rem)]:text-center">
        {/* sempre tre dorsi (o quante ne restano): il disegno non deve far capire quante carte ci sono */}
        <span className="relative block h-20 w-24 shrink-0 [@media(min-width:64rem)_and_(min-height:60rem)]:h-32 [@media(min-width:64rem)_and_(min-height:60rem)]:w-36" aria-hidden>
          {[-14, 0, 14].slice(-s.toSell).map((deg, i, all) => (
            <span key={deg} className="absolute left-6 top-0.5 w-12 origin-bottom [@media(min-width:64rem)_and_(min-height:60rem)]:left-9 [@media(min-width:64rem)_and_(min-height:60rem)]:w-[4.6rem]" style={{ transform: `rotate(${deg}deg)` }}>
              <CardBack deck="rosso" label={i === all.length - 1 ? "?" : undefined} />
            </span>
          ))}
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-black leading-tight lg:text-2xl">Lotto {s.lot}</h2>
          <p className="text-sm text-white/70">{lotSize(s)}{s.toSell > 1 && ": quante? Si scopre dopo"}</p>
          <p className="text-xs text-white/50 lg:hidden">{s.toSell === 1 ? "Ne resta 1" : `Ne restano ${s.toSell}`} da vendere</p>
        </div>
      </div>
      <div aria-live="polite" className={`mt-3 rounded-2xl bg-black/30 px-3 py-2 ring-1 ${high ? "ring-gain" : "ring-white/10"}`}>
        <div className="flex min-h-10 items-center justify-between gap-3">
          {top ? <Who s={s} id={top.playerId} className="text-lg" /> : <span className="font-bold text-white/70">Ancora nessuna offerta</span>}
          {top && (
            <span key={top.cents} className="tabular shrink-0 animate-pop-in text-3xl font-black leading-none text-gold-400 motion-reduce:animate-none">
              {formatCents(top.cents)}
            </span>
          )}
        </div>
        {high && <p className="text-sm font-bold text-gain">La tua offerta è la più alta</p>}
        {s.count > 0 && <p key={s.count} className="mx-auto my-1 w-fit animate-pop-in rounded-full bg-white px-4 py-0.5 text-lg font-black text-night-950 motion-reduce:animate-none">{countOf(s)}</p>}
      </div>
    </>
  );
}

/** L'ultimo lotto venduto. */
export function LastSale({ s, me, cards = false }: { s: MercanteState; me: string | null; /** Se è di chi guarda, fa vedere le carte prese. */ cards?: boolean }) {
  const sale = s.sales.at(-1);
  if (!sale) return null;
  if (sale.playerId !== me || !cards)
    return (
      <p role="status" className="mt-3 text-center text-sm text-white/70">
        <Gavel size={14} className="mr-1 inline" aria-hidden />
        Lotto {sale.lot}: {countCards(sale.cards.length)} a <strong className="text-white">{sale.playerId === me ? "te" : nameIn(s, sale.playerId)}</strong> per {formatCents(sale.cents)}
      </p>
    );
  return (
    <div role="status" className="mt-3 rounded-2xl bg-black/30 p-3 text-center text-sm ring-1 ring-gain/50">
      <p className="font-bold text-gain">
        Il lotto {sale.lot} è tuo: {countCards(sale.cards.length)} per {formatCents(sale.cents)}
      </p>
      <span className="mt-2 flex justify-center gap-2">
        {sale.cards.map((c, i) => (
          <span key={c} className="w-16 animate-card-in motion-reduce:animate-none" style={{ animationDelay: `${i * 0.25}s` }}>
            <Card card={c} />
          </span>
        ))}
      </span>
    </div>
  );
}

/** Dopo l'asta: la carta girata, il premio scoperto, i conti. */
export function DrawScene({ s, me, small = false }: { s: MercanteState; me: string | null; /** Sul telefono di chi gioca: sotto ci sono le sue carte. */ small?: boolean }) {
  if (s.phase === "fine")
    return (
      <>
        <PrizeList s={s} />
        <Accounts s={s} />
      </>
    );
  const last = cardsLeft(s);
  if (s.phase === "premi" && last.length === nextPrizes(s).length)
    return (
      <div className="text-center">
        <h2 className="text-xl font-black">Le ultime due carte</h2>
        <p className="text-sm text-white/70">{lastTwo(s)}</p>
        <div className="mx-auto mt-3 grid max-w-72 grid-cols-2 gap-4">
          {last.map((c) => (
            <div key={c} className="flex min-w-0 flex-col items-center gap-2">
              <span className="block w-full max-w-32 animate-card-settle motion-reduce:animate-none">
                <Card card={c} />
              </span>
              <Who s={s} id={ownerOf(s, c)!} className="max-w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  const prize = s.prizes.at(-1);
  const card = prize?.card ?? s.called.at(-1);
  if (card === undefined)
    return (
      <div className="text-center">
        <h2 className="text-xl font-black">Asta finita!</h2>
        <p className="mt-1 text-sm text-white/70">Tra poco si girano le carte: quelle che escono non vincono.</p>
        <span className="mx-auto mt-3 block w-20">
          <CardBack deck="blu" />
        </span>
      </div>
    );
  const owner = prize ? prize.playerId : ownerOf(s, card)!;
  return (
    <div className="flex flex-col items-center text-center">
      <p className={`font-bold ${prize ? "text-gold-400" : "text-white/70"}`}>{prize ? PRIZE_LABEL[prize.prize] : s.phase === "premi" ? "L'ultima uscita. Ora i premi!" : "Esce e non vince"}</p>
      <span key={card} className={`mt-2 block animate-card-settle motion-reduce:animate-none ${small ? "w-28 lg:w-[min(13rem,25dvh)]" : "w-[min(13rem,25dvh)]"}`}>
        <Card card={card} full />
      </span>
      <div aria-live="polite" className="mt-3 flex max-w-full flex-col items-center">
        <span className="sr-only">{CARDS[card - 1].name}</span>
        <Who s={s} id={owner} className="max-w-full text-xl" />
        {owner === me && <p className={`mt-1 font-bold ${prize ? "text-gain" : "text-loss"}`}>{prize ? `Hai vinto ${formatCents(prize.cents)}!` : "Era la tua: è fuori"}</p>}
      </div>
      {s.phase === "conta" && <p className="mt-1 text-sm text-white/60">{s.callsLeft === 1 ? "Ne manca 1" : `Ne mancano ${s.callsLeft}`} prima dei premi</p>}
    </div>
  );
}
