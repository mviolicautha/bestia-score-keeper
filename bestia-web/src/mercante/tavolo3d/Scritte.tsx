"use client";

import { Avatar } from "@/components/ui";
import { formatCents } from "@/engine/money";
import { CARDS } from "../cards";
import { PRIZES, PRIZE_LABEL, aliveCards, balanceOf, cardsLeft, nextPrizes, ownerOf, type MercanteState, type Player } from "../engine";
import { countCards, lotSize, nameIn, prizeMark, prizeWorth, rankingOf, seatIn } from "../parts";
import { MAX_CLOSE, PAIR, type Shown } from "./scena";

/** Le scritte sopra la fiera in 3D: grandi, poche, e sempre su quello che si sta vedendo. */

/** Sempre in vista: i cinque premi, quanto manca e il piatto. */
export function TopBar({ s, title, controls }: { s: MercanteState; title: string; controls?: React.ReactNode }) {
  const next = nextPrizes(s);
  return (
    <header data-taken className="absolute inset-x-0 top-0 flex items-stretch gap-[1em] bg-gradient-to-b from-night-950/90 via-night-950/60 to-transparent px-[1.4em] pb-[1.6em] pt-[0.9em]">
      <div className="flex w-[11.5em] min-w-0 flex-col justify-center">
        <p className="text-[0.72em] font-semibold uppercase tracking-[0.25em] text-gold-400">Mercante in Fiera</p>
        <h1 className="truncate text-[1.35em] font-black leading-tight">{title}</h1>
        {controls && <div className="mt-[0.3em] flex gap-[0.4em]">{controls}</div>}
      </div>
      <ul aria-label="I cinque premi" className="grid min-w-0 flex-1 grid-cols-5 gap-[0.6em]">
        {PRIZES.map((p) => {
          const r = s.prizes.find((x) => x.prize === p);
          return (
            <li key={p} className={`flex min-w-0 items-center gap-[0.45em] rounded-[0.8em] bg-night-950/70 px-[0.55em] py-[0.35em] ring-1 ${r ? "ring-gold-400" : next.includes(p) ? "animate-pulse ring-gold-400/80 motion-reduce:animate-none" : "ring-white/15"}`}>
              <span className={`grid h-[1.8em] w-[1.8em] shrink-0 place-items-center rounded-full text-[0.95em] font-black ${r ? "bg-gold-400 text-night-950" : "bg-[#2a5096]"}`}>{prizeMark(p)}</span>
              <span className="min-w-0">
                <span className="block truncate text-[0.68em] font-semibold uppercase tracking-wider text-white/70">{r ? nameIn(s, r.playerId) : p}</span>
                <span className="tabular block whitespace-nowrap text-[1.3em] font-black leading-tight tracking-tight text-gold-400">{prizeWorth(s, p)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {s.phase !== "fine" && <Figure label={s.phase === "asta" ? "Da vendere" : s.phase === "conta" ? "Prima dei premi" : "Ancora in gioco"} value={s.phase === "asta" ? s.toSell : s.phase === "conta" ? s.callsLeft : cardsLeft(s).length} />}
      <div className="flex flex-col justify-center text-right">
        <p className="text-[0.72em] font-semibold uppercase tracking-widest text-white/70">Piatto</p>
        <p data-testid="piatto" className="tabular text-[2.3em] font-black leading-none text-gold-400">{formatCents(s.potCents)}</p>
      </div>
    </header>
  );
}
const Figure = ({ label, value }: { label: string; value: number }) => (
  <div className="flex flex-col justify-center text-center">
    <p className="whitespace-nowrap text-[0.72em] font-semibold uppercase tracking-widest text-white/70">{label}</p>
    <p className="tabular text-[2em] font-black leading-none">{value}</p>
  </div>
);

/** Nome e carte ancora in gioco, sopra la testa (tavolo.ts lo sposta). A partita finita, com'è andata. */
export function NameTag({ s, player }: { s: MercanteState; player: Player }) {
  const alive = aliveCards(s, player.id).length, top = s.bids[0]?.playerId === player.id, b = balanceOf(s, player.id);
  return (
    <div
      data-player={player.id}
      style={{ visibility: "hidden" }}
      className={`absolute left-0 top-0 max-w-[min(10em,20cqw)] rounded-[0.5em] px-[0.55em] py-[0.15em] text-center leading-[1.25] ring-1 ${top ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-night-950/75 ring-white/15"} ${alive === 0 && s.phase !== "asta" && s.phase !== "fine" ? "opacity-50" : ""}`}
    >
      <p className="truncate text-[1.05em] font-bold">{player.name}</p>
      {s.phase === "fine" ? (
        <p className={`tabular font-black ${b < 0 ? "text-loss" : b > 0 ? "text-gain" : "text-white/60"}`}>{formatCents(b, { signed: true })}</p>
      ) : (
        <p className={`tabular whitespace-nowrap text-[0.85em] font-bold ${top ? "" : "text-white/70"}`}>{countCards(alive)}</p>
      )}
    </div>
  );
}

function Who({ s, id, className = "" }: { s: MercanteState; id: string | null; className?: string }) {
  if (!id) return null;
  return (
    <span className={`flex max-w-full items-center justify-center gap-[0.35em] font-black leading-tight ${className}`}>
      <span className="shrink-0 text-[0.6em]">
        <Avatar name={nameIn(s, id)} seat={seatIn(s, id)} size="lg" />
      </span>
      <span className="truncate">{nameIn(s, id)}</span>
    </span>
  );
}

/** In basso, su quello che si sta guardando; `beside`: accanto alla carta in primo piano, quando sotto ce ne sono altre. */
const Panel = ({ children, k, tight = false, beside = false }: { children: React.ReactNode; k?: React.Key; tight?: boolean; beside?: boolean }) => (
  <div className={beside ? "absolute left-[calc(50%+18cqh)] right-[1em] top-[36cqh] flex justify-start" : "absolute inset-x-0 bottom-[1.4em] flex justify-center"}>
    <div key={k} aria-live="polite" className={`max-w-[80cqw] animate-pop-in rounded-[1em] bg-night-950/80 px-[1.6em] text-center shadow-2xl ring-1 ring-white/15 motion-reduce:animate-none ${tight ? "py-[0.4em]" : "py-[0.7em]"}`}>
      {children}
    </div>
  </div>
);
const Small = ({ children }: { children: React.ReactNode }) => <p className="font-semibold text-white/75">{children}</p>;

export function Caption({ shown: { state: s, moment: m, open, beat } }: { shown: Shown }) {
  switch (m?.kind) {
    case "vendita": {
      const { sale } = m;
      return (
        <Panel k="vendita">
          <p className="text-[1.3em] font-bold text-gold-400">Lotto {sale.lot}: aggiudicato!</p>
          <Who s={s} id={sale.playerId} className="text-[2.2em]" />
          <p className="tabular text-[1.5em] font-black">
            {open ? `${countCards(sale.cards.length)} per ${formatCents(sale.cents)}` : formatCents(sale.cents)}
          </p>
        </Panel>
      );
    }
    case "invenduto":
      return (
        <Panel k="invenduto">
          <p className="text-[1.6em] font-black">Nessuno ha offerto</p>
          <Small>Il lotto torna nel mazzo</Small>
        </Panel>
      );
    case "mostrate":
      return (
        <Panel k={beat}>
          <Small>{m.cards.length > 1 ? `Mostra ${countCards(m.cards.length)}` : "Mostra una carta"}</Small>
          <Who s={s} id={m.playerId} className="text-[2em]" />
          {open && m.cards.length === 1 && <CardName card={m.cards[0]} />}
          {open && m.cards.length > MAX_CLOSE && <Small>e altre {m.cards.length - MAX_CLOSE} sul tavolo</Small>}
        </Panel>
      );
    case "scambio": {
      const { playerId: a, to: b, give, take, cents } = m.trade;
      const side = (n: number, money: number) => [n > 0 && countCards(n), money > 0 && formatCents(money)].filter(Boolean).join(" e ") || "niente";
      return (
        <Panel k={beat}>
          <p className="text-[1.3em] font-bold text-gold-400">Scambio fatto!</p>
          <div className="mt-[0.2em] flex items-center justify-center gap-[1.4em] text-[1.4em]">
            {([[a, side(give.length, cents)], [b, side(take.length, -cents)]] as const).map(([id, gives]) => (
              <span key={id} className="min-w-0">
                <Who s={s} id={id} />
                <span className="text-[0.7em] font-semibold text-white/75">dà {gives}</span>
              </span>
            ))}
          </div>
        </Panel>
      );
    }
    case "uscita":
      return open ? (
        <Panel k={beat}>
          <CardName card={m.card} big />
          <p className="mt-[0.2em] flex items-center justify-center gap-[0.5em] text-[1.3em] font-semibold text-white/75">
            Esce e non vince: era di <Who s={s} id={m.playerId} className="text-[1.25em] text-white" />
          </p>
        </Panel>
      ) : null;
    case "salto":
      return (
        <Panel k={beat}>
          <p className="text-[1.8em] font-black">Si va ai premi!</p>
          <Small>{countCards(m.cards.length)} girate insieme: non hanno vinto</Small>
        </Panel>
      );
    case "premio": {
      if (!open)
        return (
          <Panel k={`${beat}?`} beside={m.results.length === 1} tight>
            <p className="text-[1.5em] font-black text-gold-400">{m.results.length > 1 ? "Quale sarà il primo premio?" : PRIZE_LABEL[m.results[0].prize]}</p>
          </Panel>
        );
      if (m.results.length === 1) {
        const [r] = m.results;
        return (
          <Panel k={beat} beside>
            <p className="text-[1.3em] font-bold text-gold-400">{PRIZE_LABEL[r.prize]}</p>
            <Who s={s} id={r.playerId} className="text-[2.2em]" />
            <p className="tabular text-[1.6em] font-black text-gold-400">{prizeWorth(s, r.prize)}</p>
          </Panel>
        );
      }
      return <Pair s={s} both={m.results.map((r) => ({ id: r.playerId, card: r.card, label: PRIZE_LABEL[r.prize], worth: prizeWorth(s, r.prize), gold: r.prize === "primo" }))} />;
    }
  }
  if (s.phase === "asta") {
    const top = s.bids[0];
    return (
      <Panel tight>
        <p className="text-[1.05em] font-semibold text-white/75">
          <strong className="text-white">Lotto {s.lot}</strong> · {lotSize(s)}
        </p>
        <p key={top?.cents ?? 0} className="tabular animate-pop-in text-[3.1em] font-black leading-[1.05] text-gold-400 motion-reduce:animate-none">
          {top ? formatCents(top.cents) : "Chi offre?"}
        </p>
        {top && <Who s={s} id={top.playerId} className="pb-[0.1em] text-[1.6em]" />}
        {s.count > 0 && <p key={s.count} className="mx-auto my-[0.15em] w-fit animate-pop-in rounded-full bg-white px-[0.8em] text-[1.6em] font-black text-night-950 motion-reduce:animate-none">{s.count === 1 ? "E uno…" : "E due…"}</p>}
      </Panel>
    );
  }
  if (s.phase === "conta")
    return (
      <Panel tight>
        <p className="text-[1.5em] font-black">{s.called.length ? "Chi sarà il prossimo?" : "Asta finita! Si girano le carte"}</p>
        <Small>Quelle che escono non vincono</Small>
      </Panel>
    );
  if (s.phase === "premi") {
    const left = cardsLeft(s);
    if (left.length === 2) return <Pair s={s} both={left.map((card) => ({ id: ownerOf(s, card)!, card }))} title="Una è il primo premio, l'altra è del tonto" />;
    return (
      <>
        <p className="absolute inset-x-0 bottom-[33cqh] text-center">
          <span className="rounded-full bg-night-950/80 px-[1.1em] py-[0.35em] text-[1.2em] font-bold ring-1 ring-white/15">Le ultime {left.length} in gioco: ora i premi!</span>
        </p>
        {/* qui sotto ci sono le carte: niente nomi */}
        <div data-taken className="absolute bottom-[3cqh] left-1/2 h-[28cqh] w-[98cqh] -translate-x-1/2" />
      </>
    );
  }
  return <Ranking s={s} />;
}

const CardName = ({ card, big = false }: { card: number; big?: boolean }) => (
  <p className={big ? "text-[1.8em] font-black leading-tight" : "text-[1.3em] font-bold leading-tight"}>
    {CARDS[card - 1].name}
  </p>
);

/** Sotto due carte grandi una accanto all'altra. */
function Pair({ s, both, title }: { s: MercanteState; both: { id: string; card: number; label?: string; worth?: string; gold?: boolean }[]; title?: string }) {
  return (
    <>
      {title && (
        <p className="absolute inset-x-0 bottom-[1.6em] text-center">
          <span className="rounded-full bg-night-950/80 px-[1.1em] py-[0.35em] text-[1.3em] font-bold ring-1 ring-white/15">{title}</span>
        </p>
      )}
      {both.map((x, i) => {
        const { x: at, y, h } = PAIR[i];
        return (
          <div key={x.card} className="absolute w-[44cqh] -translate-x-1/2 text-center" style={{ left: `calc(50% + ${at * 50}cqh)`, top: `${(1 - y + h) * 50 + 1.5}cqh` }}>
            <div className="mx-auto w-fit max-w-full rounded-[0.8em] bg-night-950/80 px-[1em] py-[0.35em] ring-1 ring-white/15">
              {x.label && <p className={`text-[1.15em] font-bold ${x.gold ? "text-gold-400" : "text-white/80"}`}>{x.label}</p>}
              <Who s={s} id={x.id} className="text-[1.7em]" />
              {x.worth && <p className="tabular text-[1.4em] font-black text-gold-400">{x.worth}</p>}
            </div>
          </div>
        );
      })}
    </>
  );
}

function Ranking({ s }: { s: MercanteState }) {
  return (
    <section data-taken aria-label="Classifica" className="absolute bottom-[1.4em] left-[1.4em] w-[15em] animate-pop-in rounded-[1em] bg-night-950/80 p-[0.9em] ring-1 ring-white/15 motion-reduce:animate-none">
      <h2 className="text-[1.3em] font-black text-gold-400">Com&apos;è finita</h2>
      <ol className="mt-[0.3em]">
        {rankingOf(s).map((p) => {
          const b = balanceOf(s, p.id);
          return (
            <li key={p.id} className="flex items-center justify-between gap-[1em] py-[0.1em] text-[1.1em]">
              <span className="truncate font-semibold">{p.name}</span>
              <span className={`tabular font-black ${b < 0 ? "text-loss" : b > 0 ? "text-gain" : "text-white/60"}`}>{formatCents(b, { signed: true })}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
