"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeftRight, ArrowRight, Trophy } from "lucide-react";
import { formatCents } from "@/engine/money";
import { Button } from "@/components/Sheet";
import { Avatar } from "@/components/ui";
import { CARDS } from "./cards";
import { Card, CardBack, CardZoom } from "./Card";
import { MAX_LOT, PRIZES, PRIZE_LABEL, aliveCards, balanceOf, isFaceUp, nextPrizes, prizesOf, transfersOf, type MercanteState, type Prize, type Trade } from "./engine";

/** Pezzi usati sia da chi conduce sia dai telefoni dei giocatori. */

export const field = "mt-1 w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400";
export const nameIn = (s: MercanteState, id: string | null) => s.players.find((p) => p.id === id)?.name ?? "";
export const seatIn = (s: MercanteState, id: string) => s.players.findIndex((p) => p.id === id);
export const countCards = (n: number) => (n === 1 ? "1 carta" : `${n} carte`);
/** Quante carte può avere il lotto all'asta: alla fine ne restano meno di tre. */
export const lotSize = (s: MercanteState) => (s.toSell === 1 ? "L'ultima carta" : s.toSell === 2 ? "1 o 2 carte" : `Da 1 a ${MAX_LOT} carte`);
/** 1250 → "12,50", come lo si scriverebbe a mano. */
export const euroText = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace(".", ","));

export const prizeMark = (p: Prize) => (p === "tonto" ? "T" : String(PRIZES.indexOf(p) + 1));
export const prizeWorth = (s: MercanteState, p: Prize) => formatCents(s.amounts[p]);

/** Quanto aggiungere all'offerta più alta: sotto a ogni pulsante, la cifra a cui si arriva. */
export function BidSteps({ s, disabled, variant, onBid }: { s: MercanteState; disabled: boolean; variant?: "primary" | "secondary"; onBid: (cents: number) => void }) {
  const base = s.bids[0]?.cents ?? 0;
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1.5">
      {s.raises.map((by) => (
        <Button key={by} variant={variant} className="tabular px-0 py-2 leading-tight" disabled={disabled} aria-label={`Offri ${formatCents(base + by)}, ${euroText(by)} in più`} onClick={() => onBid(base + by)}>
          <span className="block text-base font-black tracking-tight">+{euroText(by)}</span>
          <span className="block text-[0.7rem] font-semibold tracking-tight opacity-75">{formatCents(base + by)}</span>
        </Button>
      ))}
    </div>
  );
}

/** Cosa si giocano le ultime due carte. */
export const lastTwo = (s: MercanteState) => `Una è il primo premio, l'altra è ${s.fool ? "del tonto" : "il secondo"}`;

/** "Anna, e uno…": il conto di chi conduce prima di aggiudicare; null se non ha cominciato. */
export function countOf(s: MercanteState): string | null {
  if (!s.count) return null;
  const n = s.count === 1 ? "uno" : "due";
  return s.bids[0] ? `${nameIn(s, s.bids[0].playerId)}, e ${n}…` : `E ${n}…`;
}

export function Pot({ s }: { s: MercanteState }) {
  const entries = s.entryCents * s.players.length;
  return (
    <div className="mb-4 rounded-3xl bg-gradient-to-br from-felt-600 to-felt-700 p-4 text-center shadow-lg">
      <p className="text-xs font-semibold uppercase tracking-widest text-white/65">Piatto</p>
      <p data-testid="piatto" className="tabular text-4xl font-black text-gold-400">
        {formatCents(s.potCents)}
      </p>
      <p className="mt-1 text-xs text-white/65">
        {formatCents(entries)} di ingressi + {formatCents(s.potCents - entries)} dalle aste
      </p>
    </div>
  );
}

export function PrizeList({ s }: { s: MercanteState }) {
  const next = nextPrizes(s);
  return (
    <ul className="space-y-2">
      {prizesOf(s).map((prize) => {
        const r = s.prizes.find((x) => x.prize === prize);
        return (
          <li key={prize} className={`flex items-center gap-4 rounded-2xl p-2 ${next.includes(prize) ? "bg-white/5" : ""}`}>
            <span key={r ? "su" : "giù"} className={`block w-16 shrink-0 ${r ? "animate-pop-in motion-reduce:animate-none" : ""}`}>
              {r ? <Card card={r.card} sizes="64px" /> : <CardBack deck="blu" label={prizeMark(prize)} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-widest text-white/50">{PRIZE_LABEL[prize]}</span>
              <span className="tabular block text-xl font-black text-gold-400">{prizeWorth(s, prize)}</span>
              {r && (
                <span className="block truncate text-sm">
                  <strong>{nameIn(s, r.playerId)}</strong> con {CARDS[r.card - 1].name}
                </span>
              )}
            </span>
            {r && prize === "primo" && <Trophy className="mr-2 shrink-0 text-gold-400" size={28} />}
          </li>
        );
      })}
    </ul>
  );
}

export const rankingOf = (s: MercanteState) => [...s.players].sort((a, b) => balanceOf(s, b.id) - balanceOf(s, a.id));

export function Accounts({ s }: { s: MercanteState }) {
  const transfers = transfersOf(s);
  return (
    <section aria-label="Conti finali">
      <h2 className="mb-2 mt-8 text-lg font-bold">Conti finali</h2>
      <ol className="overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {rankingOf(s).map((p) => {
          const b = balanceOf(s, p.id);
          const net = s.tradeNet[p.id];
          return (
            <li key={p.id} className="flex items-center gap-3 border-b border-white/5 px-4 py-2.5 last:border-0">
              <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                <span className="block text-xs text-white/45">
                  vinto {formatCents(s.won[p.id])} · speso {formatCents(s.spent[p.id])}
                  {net !== 0 && ` · scambi ${formatCents(net, { signed: true })}`}
                </span>
              </span>
              <span className={`tabular font-black ${b < 0 ? "text-loss" : b > 0 ? "text-gain" : "text-white/50"}`}>{formatCents(b, { signed: true })}</span>
            </li>
          );
        })}
      </ol>
      <h2 className="mb-1 mt-8 text-lg font-bold">Chi paga chi</h2>
      <p className="mb-2 text-xs text-white/45">Solo se i soldi non erano già sul tavolo: altrimenti basta dare i premi dal piatto.</p>
      {transfers.length === 0 ? (
        <p className="text-white/50">Siete già in pari.</p>
      ) : (
        <ul className="space-y-2">
          {transfers.map((t) => (
            <li key={`${t.from}-${t.to}`} className="flex items-center gap-2 rounded-2xl bg-night-800 px-4 py-3 ring-1 ring-white/5">
              <span className="truncate font-semibold">{nameIn(s, t.from)}</span>
              <ArrowRight size={16} className="shrink-0 text-white/40" />
              <span className="flex-1 truncate font-semibold">{nameIn(s, t.to)}</span>
              <span className="tabular font-black text-gold-400">{formatCents(t.amountCents)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Cosa mostrano gli altri: le carte scoperte in piccolo, di quelle coperte solo quante sono. */
export function OthersCards({ s, me }: { s: MercanteState; me: string }) {
  const [zoom, setZoom] = useState<number | null>(null);
  return (
    <section aria-label="Carte degli altri" className="mt-8">
      <h2 className="mb-2 font-bold">Carte degli altri</h2>
      <ul className="overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {s.players
          .filter((p) => p.id !== me)
          .map((p) => {
            const alive = aliveCards(s, p.id);
            const up = alive.filter((c) => isFaceUp(s, c));
            const down = alive.length - up.length;
            return (
              <li key={p.id} className="border-b border-white/5 px-4 py-2.5 last:border-0">
                <span className="flex items-center gap-3">
                  <Avatar name={p.name} seat={seatIn(s, p.id)} size="sm" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                  <span className="text-xs text-white/55">{alive.length === 0 ? "nessuna in gioco" : down === 0 ? "tutte mostrate" : down === 1 ? "1 coperta" : `${down} coperte`}</span>
                </span>
                {up.length > 0 && (
                  <span className="mt-2 grid grid-cols-5 gap-2">
                    {up.map((c) => (
                      <button key={c} type="button" onClick={() => setZoom(c)} className="block transition active:scale-95">
                        <Card card={c} sizes="80px" />
                      </button>
                    ))}
                  </span>
                )}
              </li>
            );
          })}
      </ul>
      <CardZoom card={zoom} onClose={() => setZoom(null)} />
    </section>
  );
}

/** "Bruno dà I Pici a Carla per La Mota + 2,00 €", con i pulsanti che servono a chi guarda. */
export function TradeRow({
  s,
  trade: t,
  viewer,
  children,
}: {
  s: MercanteState;
  trade: Trade;
  /** Chi guarda: se lo scambio non è suo, le carte coperte restano coperte. */
  viewer: string | null;
  children: React.ReactNode;
}) {
  const sees = (c: number) => viewer === t.playerId || viewer === t.to || isFaceUp(s, c);
  const said = (cards: number[]) => cards.map((c) => (sees(c) ? CARDS[c - 1].name : "una carta coperta")).join(", ") || "niente";
  const [a, b] = [nameIn(s, t.playerId), nameIn(s, t.to)];
  const side = (cards: number[], pays: number) => (
    <span className="flex min-w-0 flex-1 flex-col items-center gap-1">
      <span className="flex justify-center gap-1">
        {cards.map((c, i) => (sees(c) ? <Card key={c} card={c} className="w-12" sizes="48px" /> : <CardBack key={`coperta-${i}`} deck="rosso" className="w-12" />))}
      </span>
      {pays > 0 && <span className="tabular font-black text-gold-400">{formatCents(pays)}</span>}
      {cards.length === 0 && pays <= 0 && <span className="text-xs text-white/40">niente</span>}
    </span>
  );
  return (
    <li className="rounded-2xl bg-night-800 p-3 ring-1 ring-gold-400/30">
      <p className="mb-2 text-center text-sm">
        <strong>{a}</strong> propone a <strong>{b}</strong>
      </p>
      <div className="flex items-center gap-2" aria-label={`${a} dà ${said(t.give)}, ${b} dà ${said(t.take)}`}>
        {side(t.give, t.cents)}
        <ArrowLeftRight size={20} className="shrink-0 text-white/40" />
        {side(t.take, -t.cents)}
      </div>
      <div className="mt-3 flex gap-2">{children}</div>
    </li>
  );
}

/** Pagina senza partita: codice sbagliato, rete assente, dati di un altro dispositivo. */
export function Notice({ title, children, href = "/mercante", link = "Torna al Mercante in Fiera" }: { title: string; children?: React.ReactNode; href?: string; link?: string }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-items-center px-6 text-center text-white/60">
      <div>
        <p className="text-lg font-bold text-white">{title}</p>
        {children && <p className="mt-2">{children}</p>}
        <Link href={href} className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">
          {link}
        </Link>
      </div>
    </main>
  );
}
