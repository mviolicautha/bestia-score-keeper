"use client";

import { useEffect, useRef } from "react";
import { formatCents } from "@/engine/money";
import { Card, CardBack } from "./Card";
import { DECK_SIZE, PRIZE_LABEL, nextPrizes, prizesOf, type MercanteState } from "./engine";
import { nameIn, prizeMark, prizeWorth } from "./parts";

/**
 * Il tavolo in 2D di chi conduce e di chi gioca, fatto come lo schermo della TV: premi in alto, la
 * scena a sinistra, tutte le carte al centro, i giocatori a destra. Sul telefono le colonne diventano
 * schede in basso, e il pulsante che serve adesso resta sempre fermo sopra di loro.
 */

export interface TableTab<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  /** Cose che aspettano in quella scheda. */
  badge?: number;
}

export function Table<T extends string>({
  s,
  title,
  lead,
  actions,
  tabs,
  tab,
  onTab,
  dock,
  children,
}: {
  s: MercanteState;
  title: string;
  /** Prima del titolo: indietro, la propria faccia. */
  lead: React.ReactNode;
  actions?: React.ReactNode;
  tabs: TableTab<T>[];
  tab: T;
  onTab: (tab: T) => void;
  /** I pulsanti del momento: ci sono qualunque scheda sia aperta. */
  dock?: React.ReactNode;
  children: React.ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // ogni scheda si apre dall'inizio
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
  }, [tab]);
  return (
    <main className="flex h-dvh flex-col gap-2 overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#1f5c3a_0%,#123423_45%,#0b1a14_100%)] pt-[max(0.5rem,env(safe-area-inset-top))] lg:grid lg:grid-cols-[minmax(21rem,26%)_minmax(0,1fr)_minmax(16rem,21%)] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] lg:gap-3 lg:px-4 lg:pb-4">
      <header className="mx-auto grid w-full max-w-2xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 px-2 [grid-template-areas:'lead_title_actions''lead_pot_actions'] lg:col-span-3 lg:max-w-none lg:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] lg:gap-x-6 lg:px-0 lg:[grid-template-areas:'lead_title_counts_actions_pot']">
        <div className="flex items-center gap-1 [grid-area:lead]">{lead}</div>
        <div className="min-w-0 [grid-area:title]">
          <p className="hidden text-xs font-semibold uppercase tracking-[0.3em] text-gold-400 lg:block">Mercante in Fiera</p>
          <h1 className="truncate text-sm font-bold leading-tight lg:text-2xl lg:font-black">{title}</h1>
        </div>
        <div className="hidden gap-6 [grid-area:counts] lg:flex">
          {s.phase === "asta" ? <Count label="Da vendere" value={s.toSell} /> : <Count label="Ancora in gioco" value={DECK_SIZE - s.called.length} />}
          {s.phase === "conta" && <Count label="Prima dei premi" value={s.callsLeft} />}
        </div>
        <div className="flex items-center [grid-area:actions]">{actions}</div>
        <p className="flex items-baseline gap-1.5 [grid-area:pot] lg:block lg:text-right">
          <span className="text-[0.65rem] font-semibold uppercase tracking-widest text-white/65 lg:block lg:text-xs">Piatto</span>
          <span data-testid="piatto" className="tabular text-xl font-black leading-none text-gold-400 lg:text-4xl">
            {formatCents(s.potCents)}
          </span>
        </p>
      </header>

      <PrizeStrip s={s} />

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin] lg:contents">
        <div className="mx-auto flex max-w-2xl flex-col gap-3 px-3 pb-3 lg:contents">{children}</div>
      </div>

      {dock && (
        <div className="lg:col-start-1 lg:row-start-4">
          <div className="mx-auto max-w-2xl px-3 lg:px-0">{dock}</div>
        </div>
      )}

      <nav aria-label="Schede della partita" className="border-t border-white/10 bg-black/45 pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid max-w-2xl auto-cols-fr grid-flow-col">
          {tabs.map((t) => (
            <button key={t.id} type="button" aria-current={t.id === tab ? "true" : undefined} onClick={() => onTab(t.id)} className={`flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[11px] font-bold transition ${t.id === tab ? "text-gold-400" : "text-white/60"}`}>
              <span className="relative">
                {t.icon}
                {!!t.badge && <span className="absolute -right-3 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-loss px-1 text-[11px] font-black text-white">{t.badge}</span>}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </main>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-white/65">{label}</p>
      <p className="tabular text-3xl font-black leading-none">{value}</p>
    </div>
  );
}

const ZONES = {
  scena: "lg:col-start-1 lg:row-start-3",
  centro: "lg:col-start-2 lg:row-start-3 lg:row-span-2",
  destra: "lg:col-start-3 lg:row-start-3 lg:row-span-2",
};

/** Una colonna sullo schermo largo; sul telefono non esiste, ci sono solo i suoi riquadri. */
export function Column({ at, children }: { at: keyof typeof ZONES; children: React.ReactNode }) {
  return <div className={`contents lg:flex lg:min-h-0 lg:flex-col lg:gap-3 lg:overflow-y-auto lg:rounded-3xl [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin] ${ZONES[at]}`}>{children}</div>;
}

/** Un riquadro: sul telefono si vede solo con la sua scheda. */
export function Panel({ label, on, className = "", children }: { label: string; /** La sua scheda è aperta. */ on: boolean; className?: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className={`shrink-0 rounded-3xl bg-black/30 p-3 ring-1 ring-white/10 ${on ? "" : "max-lg:hidden"} ${className}`}>
      {children}
    </section>
  );
}

/** I premi in palio, come in cima alla TV. Su un telefono girato di lato non c'è posto. */
function PrizeStrip({ s }: { s: MercanteState }) {
  const next = nextPrizes(s);
  return (
    <ul aria-label="I premi" className="mx-auto grid w-full max-w-2xl auto-cols-fr grid-flow-col gap-1.5 px-3 max-lg:[@media(max-height:480px)]:hidden lg:col-span-3 lg:max-w-none lg:gap-3 lg:px-0">
      {prizesOf(s).map((p) => {
        const r = s.prizes.find((x) => x.prize === p);
        return (
          <li
            key={p}
            className={`flex min-w-0 flex-col items-center gap-1 rounded-xl p-1.5 ring-1 lg:flex-row lg:gap-3 lg:rounded-2xl lg:p-2.5 ${r ? "bg-black/45 ring-gold-400" : next.includes(p) ? "animate-pulse bg-black/35 ring-gold-400/80 motion-reduce:animate-none" : "bg-black/30 ring-white/10"}`}
          >
            <span key={r ? "su" : "giù"} className={`relative block w-7 shrink-0 lg:w-9 [@media(min-width:64rem)_and_(min-height:60rem)]:w-12 ${r ? "animate-pop-in motion-reduce:animate-none" : ""}`}>
              {r ? (
                <Card card={r.card} />
              ) : (
                <>
                  <CardBack deck="blu" label="" />
                  <span aria-hidden className="absolute inset-0 grid place-items-center text-xs font-black text-[#1d3b75] lg:text-lg">{prizeMark(p)}</span>
                </>
              )}
            </span>
            <span className="w-full min-w-0 text-center lg:text-left">
              <span className="sr-only lg:not-sr-only lg:block lg:text-[0.7rem] lg:font-semibold lg:uppercase lg:leading-tight lg:tracking-wider lg:text-white/65">{PRIZE_LABEL[p]}</span>
              <span className="tabular block whitespace-nowrap text-[0.72rem] font-black leading-tight tracking-tight text-gold-400 lg:text-xl">{prizeWorth(s, p)}</span>
              {r && <span className="block truncate text-[0.65rem] font-bold leading-tight lg:text-sm">{nameIn(s, r.playerId)}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
