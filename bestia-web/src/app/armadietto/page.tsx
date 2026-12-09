"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Archive, ArrowLeftRight, ChevronLeft, Coins, Lock, PackageOpen } from "lucide-react";
import { getItem } from "@/lib/avatar/catalog";
import { applyDiscard, getCollections, refreshCollection, useCollection, type Collection } from "@/lib/avatar/collection";
import { discardValue, groupDuplicates, progressOf, RARITY_INFO } from "@/lib/avatar/packs";
import { Album } from "@/components/Album";
import { Character, cropAround } from "@/components/Character";
import { CoinBalance } from "@/components/CoinBalance";
import { Trades } from "@/components/Trades";
import { AccountRequired, messageOf } from "@/components/groupUi";
import { ConfirmDialog, Toast, type ConfirmRequest, type ToastMessage } from "@/components/ui";

type Tab = "pezzi" | "doppioni" | "scambi";
const TABS: Tab[] = ["pezzi", "doppioni", "scambi"];

/**
 * L'armadietto: tutti i pezzi trovati (l'album), i doppioni da tenere o scartare e gli scambi con la
 * compagnia (questi solo con 0016_scambi.sql, che manda `tradesNews`).
 */
export default function LockerPage() {
  const state = useCollection();

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <Link href="/account" className="-ml-2 mb-4 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-white/60 hover:bg-white/10">
        <ChevronLeft size={18} /> Profilo
      </Link>

      {state.status === "ready" ? (
        <Locker collection={state.collection} />
      ) : (
        <>
          <h1 className="mb-4 text-3xl font-black">Armadietto</h1>
          {state.status === "off" ? (
            <p className="text-white/60">Le bustine non sono attive: per ora tutti i pezzi del personaggio sono liberi.</p>
          ) : state.status === "guest" ? (
            <AccountRequired next="/armadietto" text="L'armadietto è legato al tuo account: crealo e ti aspetta subito una bustina di benvenuto." />
          ) : state.status === "loading" ? (
            <p className="text-white/45">Caricamento…</p>
          ) : (
            <>
              <p className="text-sm text-red-300">{state.message}</p>
              <button onClick={() => void refreshCollection()} className="mt-4 rounded-2xl bg-night-700 px-4 py-2.5 font-semibold">
                Riprova
              </button>
            </>
          )}
        </>
      )}
    </main>
  );
}

function Locker({ collection }: { collection: Collection }) {
  const trading = collection.tradesNews !== undefined;
  // /armadietto?tab=doppioni (o scambi) apre direttamente quella scheda (si arriva qui solo nel browser, ad album caricato)
  const [tab, setTab] = useState<Tab>(() => {
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null;
    return TABS.includes(asked as Tab) && (asked !== "scambi" || trading) ? (asked as Tab) : "pezzi";
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [offerItem, setOfferItem] = useState<string | null>(null);
  const clearOffer = useCallback(() => setOfferItem(null), []);
  const total = progressOf(collection.owned);
  const dups = collection.duplicates;
  const tabs = (
    [
      ["pezzi", "Pezzi", null, false],
      ["doppioni", "Doppioni", dups?.length || null, false],
      ["scambi", "Scambi", collection.tradesNews || null, true],
    ] as const
  ).filter(([id]) => id !== "scambi" || trading);

  function pick(next: Tab) {
    setTab(next);
    const url = new URL(window.location.href);
    if (next === "pezzi") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  return (
    <>
      <header className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Armadietto</h1>
          <p className="mt-0.5 text-sm text-white/50">
            Album: <strong className="tabular text-white/80">{total.owned}</strong> / {total.total} pezzi
          </p>
        </div>
        <CoinBalance coins={collection.coins} />
      </header>

      <div
        role="tablist"
        aria-label="Sezioni dell'armadietto"
        className={`mb-6 grid gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5 ${tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}
      >
        {tabs.map(([id, label, count, alert]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => pick(id)}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${
              tab === id ? "bg-night-600 text-white shadow" : "text-white/55 hover:text-white/80"
            }`}
          >
            {label}
            {count ? (
              <span className={`rounded-full px-1.5 text-xs tabular ${alert ? "bg-loss font-black text-white" : "bg-sky-400/20 text-sky-300"}`}>{count}</span>
            ) : null}
          </button>
        ))}
      </div>

      {tab === "pezzi" ? (
        <div role="tabpanel" aria-label="Pezzi">
          <Album owned={collection.owned} />
        </div>
      ) : tab === "doppioni" ? (
        <div role="tabpanel" aria-label="Doppioni">
          <Duplicates
            collection={collection}
            onToast={setToast}
            onTrade={
              trading
                ? (item) => {
                    setOfferItem(item);
                    pick("scambi");
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div role="tabpanel" aria-label="Scambi">
          <Trades collection={collection} preselect={offerItem} onPreselectUsed={clearOffer} onToast={setToast} />
        </div>
      )}
      <Toast toast={toast} onDone={() => setToast(null)} />
    </>
  );
}

function Duplicates({
  collection,
  onToast,
  onTrade,
}: {
  collection: Collection;
  onToast: (t: ToastMessage) => void;
  /** "Scambia": apre un nuovo annuncio con questo pezzo offerto (solo con gli scambi attivi). */
  onTrade?: (itemId: string) => void;
}) {
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const dups = collection.duplicates;

  if (!dups)
    return (
      <p className="text-sm text-white/60">
        Il database non è ancora pronto per i doppioni: va eseguito 0015_doppioni.sql (vedi SUPABASE.md). Fino ad allora i doppioni diventano subito gettoni.
      </p>
    );

  if (dups.length === 0)
    return (
      <div className="rounded-3xl bg-night-800/60 p-6 text-center ring-1 ring-white/5">
        <Archive size={32} className="mx-auto text-sky-300/70" />
        <p className="mt-3 font-bold">Nessun doppione</p>
        <p className="mt-1 text-sm text-white/55">Quando in una bustina trovi un pezzo che hai già, puoi tenerlo qui per scambiarlo con gli amici o scartarlo per gettoni.</p>
        <Link href="/bustine" className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-gold-400 px-4 py-2.5 font-bold text-night-950">
          <PackageOpen size={18} /> Bustine
        </Link>
      </div>
    );

  const groups = groupDuplicates(dups);
  // i doppioni bloccati negli annunci non si scartano
  const free = dups.filter((d) => d.offerId == null);
  const worth = discardValue(free.map((d) => d.itemId));
  const locked = dups.length - free.length;

  async function discard(ids: number[]) {
    setBusy(true);
    try {
      const r = await getCollections()!.discard(ids);
      applyDiscard(ids, r);
      onToast({ text: `+${r.gained} gettoni`, kind: "success", id: Date.now() });
    } catch (e) {
      onToast({ text: messageOf(e), kind: "error", id: Date.now() });
      void refreshCollection();
    } finally {
      setBusy(false);
    }
  }

  function ask(ids: number[], what: string, coins: number) {
    setConfirm({
      title: `Scartare ${what}?`,
      message: (
        <>
          Diventa{ids.length > 1 ? "no" : ""} <strong className="text-gold-400">{coins} gettoni</strong> e non potrai più scambiarl{ids.length > 1 ? "i" : "o"}. Il pezzo resta nel tuo album.
        </>
      ),
      confirmLabel: `Scarta (+${coins})`,
      onConfirm: () => void discard(ids),
    });
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-night-800/60 px-4 py-3 ring-1 ring-white/5">
        <p className="text-sm text-white/60">
          <strong className="text-white/85">{dups.length}</strong> {dups.length === 1 ? "doppione" : "doppioni"} · valgono{" "}
          <strong className="text-gold-400">{worth}</strong> gettoni
          {locked > 0 && <span className="block text-xs text-white/40">{locked} in scambio, bloccati negli annunci</span>}
        </p>
        <button
          disabled={busy || free.length === 0}
          onClick={() => ask(free.map((d) => d.id), free.length === 1 ? "il doppione" : `tutti i ${free.length} doppioni liberi`, worth)}
          className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-white/70 ring-1 ring-white/15 hover:bg-white/10 disabled:opacity-50"
        >
          Scarta tutti
        </button>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {groups.map((g) => {
          const item = getItem(g.itemId);
          const r = RARITY_INFO[g.rarity];
          const label = item?.label ?? g.itemId;
          return (
            <li key={g.itemId} className="relative flex flex-col overflow-hidden rounded-2xl bg-night-800 ring-2" style={{ ["--tw-ring-color" as string]: r.color }}>
              <div className="relative bg-gradient-to-b from-night-700 to-night-900">
                {item && <Character config={{ [item.category]: item.id }} crop={cropAround(item.box)} label={label} />}
                {g.ids.length > 1 && (
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-sky-400 px-2 py-0.5 text-xs font-black text-night-950 shadow">×{g.ids.length}</span>
                )}
                {g.free.length < g.ids.length && (
                  <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-night-950/85 px-2 py-0.5 text-[11px] font-bold text-sky-300 ring-1 ring-sky-300/40">
                    <Lock size={11} /> {g.ids.length > 1 ? `${g.ids.length - g.free.length} in scambio` : "In scambio"}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-2.5">
                <p className="truncate text-sm font-bold leading-tight">{label}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: r.color }}>
                  {r.label}
                </p>
                <div className="mt-2 flex flex-col gap-1.5">
                  {onTrade && (
                    <button
                      disabled={busy || g.free.length === 0}
                      onClick={() => onTrade(g.itemId)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-sky-400/15 py-2 text-sm font-semibold text-sky-300 transition hover:bg-sky-400/25 active:scale-[0.97] disabled:opacity-40"
                      aria-label={`Metti ${label} in scambio`}
                    >
                      <ArrowLeftRight size={14} /> Scambia
                    </button>
                  )}
                  <button
                    disabled={busy || g.free.length === 0}
                    onClick={() => ask([g.free[0]], `il doppione «${label}»`, r.refund)}
                    className="flex items-center justify-center gap-1 rounded-xl bg-night-700 py-2 text-sm font-semibold text-gold-400 transition hover:bg-night-600 active:scale-[0.97] disabled:opacity-40"
                    aria-label={`Scarta un doppione di ${label} per ${r.refund} gettoni`}
                  >
                    <Coins size={14} /> Scarta +{r.refund}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}
