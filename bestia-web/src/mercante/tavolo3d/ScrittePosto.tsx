"use client";

import { useState } from "react";
import { ArrowLeftRight, Eye, EyeOff, X } from "lucide-react";
import { Button } from "@/components/Sheet";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { Card, CardBack } from "../Card";
import { CARDS } from "../cards";
import { PRIZE_LABEL, aliveCards, canTrade, cardsLeft, nextPrizes, prizesOf, type MercanteState } from "../engine";
import { BidSteps, countCards, field, lotSize, nameIn, prizeMark, prizeWorth } from "../parts";
import type { TradeStart } from "../TradeSheet";
import type { Shown } from "./scena";
import type { Pointing } from "./tavolo";

/** Le scritte sopra la fiera vista dal proprio posto, sul telefono: dette a chi guarda. */

/** Uscita, piatto, quanto manca e i premi. */
export function SeatTop({ s, onClose, sound }: { s: MercanteState; onClose: () => void; sound: React.ReactNode }) {
  const next = nextPrizes(s);
  const left = s.phase === "asta" ? [s.toSell, "da vendere"] : s.phase === "conta" ? [s.callsLeft, "prima dei premi"] : s.phase === "premi" ? [cardsLeft(s).length, "ancora in gioco"] : null;
  return (
    <header data-taken className="absolute inset-x-0 top-0 bg-gradient-to-b from-night-950 from-70% to-transparent px-2 pb-4 pt-[max(0.4rem,env(safe-area-inset-top))] landscape:flex landscape:items-center landscape:gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <button onClick={onClose} aria-label="Esci dalla vista 3D" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-night-950/75 ring-1 ring-white/15 active:scale-95">
          <X size={20} />
        </button>
        {sound}
        <p className="flex-1 leading-none">
          <span className="block text-[0.65rem] font-semibold uppercase tracking-widest text-white/70">Piatto</span>
          <span data-testid="piatto" className="tabular text-2xl font-black text-gold-400">{formatCents(s.potCents)}</span>
        </p>
        {left && (
          <p className="pr-1 text-right leading-none">
            <span className="block text-[0.65rem] font-semibold uppercase tracking-widest text-white/70">{left[1]}</span>
            <span className="tabular text-2xl font-black">{left[0]}</span>
          </p>
        )}
      </div>
      <ul aria-label="I premi" className="mt-1.5 grid min-w-0 flex-1 auto-cols-fr grid-flow-col gap-1 landscape:mt-0">
        {prizesOf(s).map((p) => {
          const r = s.prizes.find((x) => x.prize === p);
          return (
            <li key={p} className={`min-w-0 rounded-lg bg-night-950/70 px-1 py-1 text-center leading-tight ring-1 ${r ? "ring-gold-400" : next.includes(p) ? "animate-pulse ring-gold-400/80 motion-reduce:animate-none" : "ring-white/15"}`}>
              <span className="block truncate text-[0.62rem] font-semibold uppercase text-white/70">{r ? nameIn(s, r.playerId) : p}</span>
              <span className="tabular block truncate text-[0.8rem] font-black tracking-tight text-gold-400">{prizeWorth(s, p)}</span>
            </li>
          );
        })}
      </ul>
    </header>
  );
}

/** Cosa sta succedendo, detto a chi guarda; null se niente. */
export function sayOf({ state: s, moment: m, open }: Shown, me: string): { title: string; note?: string; tone?: "bene" | "male" } | null {
  const who = (id: string) => nameIn(s, id);
  switch (m?.kind) {
    case "vendita": {
      const { sale } = m, mine = sale.playerId === me, what = open ? `${countCards(sale.cards.length)} per ${formatCents(sale.cents)}` : formatCents(sale.cents);
      return { title: mine ? `Il lotto ${sale.lot} è tuo!` : `Lotto ${sale.lot} a ${who(sale.playerId)}`, note: what, tone: mine ? "bene" : undefined };
    }
    case "invenduto": return { title: "Nessuno ha offerto", note: "Il lotto torna nel mazzo" };
    case "mostrate": return { title: `${who(m.playerId)} mostra ${m.cards.length === 1 ? "una carta" : countCards(m.cards.length)}` };
    case "scambio": {
      const { playerId: a, to: b, give, take, cents } = m.trade;
      if (a !== me && b !== me) return { title: "Scambio fatto", note: `${who(a)} e ${who(b)}` };
      const got = a === me ? take : give, paid = a === me ? cents : -cents;
      const names = [...got.map((c) => CARDS[c - 1].name), ...(paid < 0 ? [formatCents(-paid)] : [])].join(", ");
      return { title: `Scambio fatto con ${who(a === me ? b : a)}`, note: names && `Ricevi ${names}`, tone: "bene" };
    }
    case "uscita":
      if (!open) return { title: "Esce…" };
      return m.playerId === me ? { title: "Era la tua: è fuori", tone: "male" } : { title: "Esce e non vince", note: `Era di ${who(m.playerId)}` };
    case "salto": return { title: `Escono ${countCards(m.cards.length)}` };
    case "premio": {
      const names = m.results.map((r) => PRIZE_LABEL[r.prize]).join(" e ");
      if (!open) return { title: names };
      const mine = m.results.filter((r) => r.playerId === me);
      if (mine.length === 1 && mine[0].prize === "tonto") return { title: "Il tonto sei tu!", note: formatCents(mine[0].cents), tone: "male" };
      if (mine.length) return { title: `Hai vinto: ${mine.map((r) => PRIZE_LABEL[r.prize].toLowerCase()).join(" e ")}!`, note: formatCents(mine.reduce((a, r) => a + r.cents, 0)), tone: "bene" };
      return { title: names, note: m.results.map((r) => `${who(r.playerId)} ${formatCents(r.cents)}`).join(" · ") };
    }
    default:
      return s.phase === "premi" ? { title: `Le ultime ${cardsLeft(s).length} in gioco`, note: "Con il bordo d'oro le tue" } : null;
  }
}
export function SeatCaption({ shown, me }: { shown: Shown; me: string }) {
  const say = sayOf(shown, me);
  if (!say) return null;
  return (
    <div role="status" className="pointer-events-none absolute inset-x-2 top-[max(17%,7.4rem)] flex justify-center landscape:top-16">
      <div key={`${shown.beat}-${say.title}`} className={`max-w-full animate-pop-in rounded-2xl bg-night-950/85 px-4 py-1.5 text-center shadow-xl ring-1 motion-reduce:animate-none ${say.tone === "bene" ? "ring-gain/70" : say.tone === "male" ? "ring-loss/70" : "ring-white/15"}`}>
        <p className={`truncate font-black ${say.tone === "bene" ? "text-gain" : say.tone === "male" ? "text-loss" : ""}`}>{say.title}</p>
        {say.note && <p className="tabular text-sm font-semibold text-white/80">{say.note}</p>}
      </div>
    </div>
  );
}

const cardWidth = ({ w, h }: Pointing) => (w > h ? h * 0.4 : Math.min(w * 0.54, h * 0.29));
/** La carta indicata, grande e fuori da sotto il dito; quando il dito si alza resta, con quello che ci si può fare. */
export function Pointed({ s, at, busy, onShow, onTrade }: { s: MercanteState; at: Pointing; busy: boolean; onShow: (cards: number[], shown: boolean) => void; onTrade: (start: TradeStart) => void }) {
  const { thing: t, x, y, w, h } = at, wide = w > h, big = cardWidth(at), box = Math.max(big + 24, 196);
  // Sopra il dito se ci sta, se no sotto, se no di fianco: il dito non deve mai coprire la carta.
  const small = t.kind !== "carta" && !(t.kind === "premio" && t.card !== null), pic = small ? big * 0.45 : big;
  const tall = pic * 1.6 + (small ? 88 : 50), above = !wide && y - 46 - tall > 8, below = !wide && !above && y + 46 + tall < h - 8;
  const left = Math.min(w - box / 2 - 8, Math.max(box / 2 + 8, above || below ? x : x > w / 2 ? x - box / 2 - 50 : x + box / 2 + 50));
  const place = above ? y - 46 - tall : below ? y + 46 : Math.max(8, (h - tall - 50) / 2);
  let picture: React.ReactNode, title: string, named = false, notes: (string | false)[] = [], actions: React.ReactNode = null;
  switch (t.kind) {
    case "carta": {
      const c = CARDS[t.card - 1], shown = s.shown.includes(t.card), free = !t.out && canTrade(s);
      picture = <Card card={t.card} sizes="200px" />;
      title = c.name;
      named = true;
      notes = [t.out ? (t.mine ? "Era tua: è uscita" : `Uscita: era di ${nameIn(s, t.owner)}`) : t.mine ? (shown ? "Tua, la vedono tutti" : "Tua, la vedi solo tu") : t.owner ? `È di ${nameIn(s, t.owner)}` : "Ancora in gioco"];
      if (free && t.mine)
        actions = (
          <>
            <Button variant="secondary" className="flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-sm" disabled={busy} onClick={() => onShow([t.card], !shown)}>
              {shown ? <EyeOff size={16} /> : <Eye size={16} />} {shown ? "Copri" : "Mostra"}
            </Button>
            <Button className="flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-sm" onClick={() => onTrade({ give: [t.card] })}>
              <ArrowLeftRight size={16} /> Scambia
            </Button>
          </>
        );
      else if (free && t.owner)
        actions = (
          <Button className="flex flex-1 items-center justify-center gap-1.5 px-2 py-2.5 text-sm" onClick={() => onTrade({ to: t.owner!, take: [t.card] })}>
            <ArrowLeftRight size={16} /> Chiedila
          </Button>
        );
      break;
    }
    case "coperta": {
      const down = aliveCards(s, t.owner).filter((c) => !s.shown.includes(c)).length;
      picture = <CardBack deck="rosso" />;
      title = `Coperta, di ${nameIn(s, t.owner)}`;
      notes = [down > 1 && `Ne ha ${down} coperte`];
      break;
    }
    case "lotto":
      picture = <CardBack deck="rosso" label="?" />;
      title = `Lotto ${s.lot ?? ""}`;
      notes = [lotSize(s), s.toSell > 1 && "Quante sono si scopre dopo"];
      break;
    case "mazzo":
      picture = <CardBack deck="rosso" />;
      title = "Da vendere";
      notes = [`Ne restano ${s.toSell}, lotto compreso`];
      break;
    case "secondo mazzo":
      picture = <CardBack deck="blu" />;
      title = "Secondo mazzo";
      notes = [s.callsLeft === 1 ? "Ne esce ancora 1 prima dei premi" : `Ne escono ancora ${s.callsLeft} prima dei premi`];
      break;
    case "premio": {
      const r = s.prizes.find((p) => p.prize === t.prize);
      picture = r ? <Card card={r.card} sizes="200px" /> : <CardBack deck="blu" label={prizeMark(t.prize)} />;
      title = PRIZE_LABEL[t.prize];
      notes = [prizeWorth(s, t.prize), !!r && `${nameIn(s, r.playerId)} con ${CARDS[r.card - 1].name}`];
    }
  }
  return (
    <div role="status" aria-label={title} style={{ left, top: place, width: box }} className="pointer-events-none absolute z-10 -translate-x-1/2">
      <div className="animate-pop-in rounded-2xl bg-night-950/90 p-2.5 text-center shadow-2xl ring-1 ring-white/20 motion-reduce:animate-none">
        <div className="mx-auto" style={{ width: pic }}>{picture}</div>
        {/* il nome di una carta è già scritto sulla carta */}
        {!named && <p className="mt-1.5 font-black leading-tight">{title}</p>}
        {notes.map((n, i) => n && <p key={i} className={`text-sm font-semibold leading-snug text-white/80 ${named ? "mt-1.5" : ""}`}>{n}</p>)}
        {!at.held && actions && <div className="pointer-events-auto mt-2 flex gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Le offerte, sempre sotto il pollice. */
export function BidBar({ s, me, busy, onBid }: { s: MercanteState; me: string; busy: boolean; onBid: (cents: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const top = s.bids[0], high = top?.playerId === me, base = top?.cents ?? 0, cents = parseEuroToCents(text ?? "");
  return (
    <section aria-label="Asta" className={`rounded-2xl bg-night-900/90 p-2 ring-1 ${high ? "ring-gain" : "ring-white/15"}`}>
      <div className="mb-1.5 flex items-baseline gap-2 px-1" aria-live="polite">
        <p className="min-w-0 flex-1 truncate text-sm text-white/75">
          <strong className="text-white">Lotto {s.lot}</strong> · {high ? <strong className="text-gain">la più alta è la tua</strong> : top ? <>offre <strong className="text-white">{nameIn(s, top.playerId)}</strong></> : lotSize(s).toLowerCase()}
        </p>
        <p className="tabular text-xl font-black text-gold-400">{top ? formatCents(top.cents) : "—"}</p>
      </div>
      {text === null ? (
        <div className="grid grid-cols-[1fr_auto] gap-1.5">
          <BidSteps s={s} disabled={busy || high} onBid={onBid} />
          <Button variant="secondary" className="px-3 py-2 text-sm" disabled={busy || high} onClick={() => setText("")}>
            Altro
          </Button>
        </div>
      ) : (
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (cents === null || cents <= base) return;
            onBid(cents);
            setText(null);
          }}
        >
          <input autoFocus aria-label="La tua offerta (€)" inputMode="decimal" placeholder={`più di ${formatCents(base)}`} value={text} onChange={(e) => setText(e.target.value)} className={`${field.replace("mt-1 w-full", "min-w-0 flex-1").replace("py-3", "py-2")} tabular text-center font-black`} />
          <Button type="submit" className="py-2.5 text-sm" disabled={busy || cents === null || cents <= base}>Offri</Button>
          <Button type="button" variant="ghost" aria-label="Lascia stare" className="px-3 py-2.5" onClick={() => setText(null)}><X size={16} /></Button>
        </form>
      )}
    </section>
  );
}
