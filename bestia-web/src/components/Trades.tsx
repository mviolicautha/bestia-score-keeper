"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Check, Coins, Plus, Users } from "lucide-react";
import { catalog, getItem } from "@/lib/avatar/catalog";
import { refreshCollection, type Collection } from "@/lib/avatar/collection";
import { RARITY_INFO, rarityOf } from "@/lib/avatar/packs";
import {
  acceptability,
  ago,
  getTrades,
  offerable,
  sortOffers,
  TRADE,
  wantable,
  type TradeBoard,
  type TradeOffer,
} from "@/lib/avatar/trades";
import { Character, cropAround } from "./Character";
import { MemberFace, messageOf } from "./groupUi";
import { Button, Sheet } from "./Sheet";
import { ConfirmDialog, type ConfirmRequest, type ToastMessage } from "./ui";

/**
 * La scheda Scambi dell'armadietto: gli annunci della compagnia, i miei, gli ultimi scambi fatti
 * e il pannello per pubblicarne uno nuovo.
 */

type BoardState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; board: TradeBoard };

const label = (id: string) => getItem(id)?.label ?? id;

/** Il pezzo in piccolo, con il bordo del colore della rarità. */
export function PieceThumb({ itemId, className = "", dim = false }: { itemId: string; className?: string; dim?: boolean }) {
  const item = getItem(itemId);
  const r = RARITY_INFO[rarityOf(itemId)];
  return (
    <span
      className={`relative block overflow-hidden rounded-xl bg-gradient-to-b from-night-700 to-night-900 ring-2 ${dim ? "opacity-40" : ""} ${className}`}
      style={{ ["--tw-ring-color" as string]: r.color }}
    >
      {item && <Character config={{ [item.category]: item.id }} crop={cropAround(item.box)} label={item.label} />}
    </span>
  );
}

function PieceName({ itemId }: { itemId: string }) {
  const r = RARITY_INFO[rarityOf(itemId)];
  return (
    <span className="min-w-0">
      <span className="block truncate font-bold leading-tight">{label(itemId)}</span>
      <span className="block text-[11px] font-bold uppercase tracking-wider" style={{ color: r.color }}>
        {r.label}
      </span>
    </span>
  );
}

export function Trades({
  collection,
  preselect,
  onPreselectUsed,
  onToast,
}: {
  collection: Collection;
  /** Doppione da offrire scelto dalla scheda Doppioni ("Scambia"): apre subito il nuovo annuncio. */
  preselect: string | null;
  onPreselectUsed: () => void;
  onToast: (t: ToastMessage) => void;
}) {
  const [state, setState] = useState<BoardState>({ status: "loading" });
  const [groupId, setGroupId] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ item: string | null } | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const dups = useMemo(() => collection.duplicates ?? [], [collection.duplicates]);

  const load = useCallback(async () => {
    try {
      const board = await getTrades()!.load();
      setState({ status: "ready", board });
      // le novità vogliono dire pezzi arrivati nel frattempo: aggiorna anche l'album
      if (board.news.length) void refreshCollection();
    } catch (e) {
      setState((s) => (s.status === "ready" ? s : { status: "error", message: messageOf(e) }));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void getTrades()!
      .load()
      .then(
        (board) => {
          if (!alive) return;
          setState({ status: "ready", board });
          if (board.news.length) void refreshCollection();
        },
        (e) => alive && setState({ status: "error", message: messageOf(e) }),
      );
    return () => {
      alive = false;
    };
  }, []);

  // "Scambia" dalla scheda Doppioni
  useEffect(() => {
    if (!preselect || state.status !== "ready") return;
    const t = setTimeout(() => {
      setCreating({ item: preselect });
      onPreselectUsed();
    }, 0);
    return () => clearTimeout(t);
  }, [preselect, state.status, onPreselectUsed]);

  if (state.status === "loading") return <p className="text-white/45">Caricamento…</p>;
  if (state.status === "error")
    return (
      <div>
        <p className="text-sm text-red-300">{state.message}</p>
        <button onClick={() => void load()} className="mt-4 rounded-2xl bg-night-700 px-4 py-2.5 font-semibold">
          Riprova
        </button>
      </div>
    );

  const { board } = state;
  if (board.groups.length === 0)
    return (
      <div className="rounded-3xl bg-night-800/60 p-6 text-center ring-1 ring-white/5">
        <Users size={32} className="mx-auto text-sky-300/70" />
        <p className="mt-3 font-bold">Gli scambi si fanno in compagnia</p>
        <p className="mt-1 text-sm text-white/55">Entra in una compagnia con il codice invito: gli annunci li vedono tutti i suoi membri.</p>
        <Link href="/compagnie" className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-gold-400 px-4 py-2.5 font-bold text-night-950">
          <Users size={18} /> Compagnie
        </Link>
      </div>
    );

  const current = board.groups.find((g) => g.id === groupId) ?? board.groups[0];
  const offers = sortOffers(
    board.open.filter((o) => o.groupId === current.id),
    collection.owned,
    dups,
  );
  // i miei annunci in compagnie da cui sono uscito: si vedono comunque, per poterli annullare
  const orphans = board.open.filter((o) => o.mine && !board.groups.some((g) => g.id === o.groupId));
  const recent = board.recent.filter((o) => o.groupId === current.id);
  const myOpen = board.open.filter((o) => o.mine).length;
  const canOffer = offerable(dups).length > 0;
  const blocker =
    myOpen >= TRADE.maxOffers
      ? `Hai già ${TRADE.maxOffers} annunci aperti`
      : !canOffer
        ? "Ti serve almeno un doppione libero da offrire"
        : collection.coins < TRADE.price
          ? `Servono ${TRADE.price} gettoni`
          : null;

  async function act(work: () => Promise<string>) {
    setBusy(true);
    try {
      const text = await work();
      onToast({ text, kind: "success", id: Date.now() });
    } catch (e) {
      onToast({ text: messageOf(e), kind: "error", id: Date.now() });
    } finally {
      await Promise.all([load(), refreshCollection()]);
      setBusy(false);
    }
  }

  function askAccept(offer: TradeOffer, item: string) {
    setConfirm({
      title: "Fare lo scambio?",
      message: (
        <>
          Dai a <strong className="text-white">{offer.author.name}</strong> il tuo doppione di <strong className="text-white">{label(offer.wanted)}</strong> e ricevi{" "}
          <strong className="text-white">{label(item)}</strong>. Lo scambio è immediato.
        </>
      ),
      confirmLabel: "Scambia",
      onConfirm: () =>
        void act(async () => {
          await getTrades()!.accept(offer.id, item);
          return `Scambio fatto: ${label(item)} è tuo!`;
        }),
    });
  }

  function askCancel(offer: TradeOffer) {
    setConfirm({
      title: "Annullare l'annuncio?",
      message: `I doppioni offerti tornano liberi, ma i ${TRADE.price} gettoni dell'annuncio non tornano indietro.`,
      confirmLabel: "Annulla annuncio",
      danger: true,
      onConfirm: () =>
        void act(async () => {
          await getTrades()!.cancel(offer.id);
          return "Annuncio annullato";
        }),
    });
  }

  return (
    <>
      {board.news.length > 0 && (
        <News
          news={board.news}
          onDone={() =>
            void getTrades()!
              .markSeen()
              .then(() => Promise.all([load(), refreshCollection()]))
              .catch((e) => onToast({ text: messageOf(e), kind: "error", id: Date.now() }))
          }
        />
      )}

      <div className="mb-4 rounded-2xl bg-night-800/60 p-4 ring-1 ring-white/5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-white/60">
            I tuoi annunci: <strong className="tabular text-white/85">{myOpen}</strong>/{TRADE.maxOffers}
          </p>
          <button
            disabled={!!blocker || busy}
            onClick={() => setCreating({ item: null })}
            className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-gold-400 px-3.5 py-2 text-sm font-bold text-night-950 transition active:scale-[0.97] disabled:bg-night-700 disabled:text-white/45"
          >
            <Plus size={16} /> Nuovo annuncio · <Coins size={14} /> {TRADE.price}
          </button>
        </div>
        {blocker && <p className="mt-2 text-xs text-white/45">{blocker}</p>}
      </div>

      {board.groups.length > 1 && (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Compagnia">
          {board.groups.map((g) => {
            const n = board.open.filter((o) => o.groupId === g.id).length;
            return (
              <button
                key={g.id}
                role="tab"
                aria-selected={g.id === current.id}
                onClick={() => setGroupId(g.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 transition ${
                  g.id === current.id ? "bg-sky-400 text-night-950 ring-sky-300" : "bg-night-800 text-white/65 ring-white/10"
                }`}
              >
                {g.name}
                {n > 0 && <span className="ml-1 tabular opacity-70">{n}</span>}
              </button>
            );
          })}
        </div>
      )}

      <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-white/45">Annunci · {current.name}</h2>
      {offers.length === 0 ? (
        <p className="rounded-2xl bg-night-800/40 p-4 text-sm text-white/55">Nessun annuncio aperto in questa compagnia. Pubblica il primo!</p>
      ) : (
        <ul className="space-y-3">
          {offers.map((o) => (
            <OfferCard key={o.id} offer={o} collection={collection} busy={busy} onAccept={askAccept} onCancel={askCancel} />
          ))}
        </ul>
      )}

      {orphans.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-sm font-bold uppercase tracking-[0.2em] text-white/45">Altri tuoi annunci</h2>
          <ul className="space-y-3">
            {orphans.map((o) => (
              <OfferCard key={o.id} offer={o} collection={collection} busy={busy} onAccept={askAccept} onCancel={askCancel} />
            ))}
          </ul>
        </>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-sm font-bold uppercase tracking-[0.2em] text-white/45">Ultimi scambi</h2>
          <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800/60 ring-1 ring-white/5">
            {recent.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <ArrowLeftRight size={16} className="shrink-0 text-sky-300" />
                <span className="min-w-0 flex-1 text-white/70">
                  <strong className="text-white/90">{o.taker?.name ?? "?"}</strong> ha dato {label(o.wanted)} a <strong className="text-white/90">{o.author.name}</strong> per{" "}
                  {o.given ? label(o.given) : "?"}
                </span>
                <span className="shrink-0 text-xs text-white/40">{o.closedAt ? ago(o.closedAt) : ""}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {creating && (
        <NewOfferSheet
          groups={board.groups}
          groupId={current.id}
          collection={collection}
          preselect={creating.item}
          onClose={() => setCreating(null)}
          onCreated={() => {
            setCreating(null);
            onToast({ text: "Annuncio pubblicato!", kind: "success", id: Date.now() });
            void load();
            void refreshCollection();
          }}
        />
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

/** Scambi fatti sui miei annunci mentre non c'ero. */
function News({ news, onDone }: { news: TradeOffer[]; onDone: () => void }) {
  return (
    <div className="mb-5 rounded-3xl bg-gradient-to-br from-sky-400/25 to-night-800 p-4 ring-1 ring-sky-300/40">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-300">{news.length === 1 ? "Scambio fatto!" : `${news.length} scambi fatti!`}</p>
      <ul className="mt-2 space-y-3">
        {news.map((o) => (
          <li key={o.id} className="flex items-center gap-3">
            <PieceThumb itemId={o.wanted} className="w-14 shrink-0" />
            <p className="min-w-0 flex-1 text-sm text-white/75">
              <strong className="text-white">{o.taker?.name ?? "Qualcuno"}</strong> ha accettato il tuo annuncio: hai ricevuto{" "}
              <strong className="text-white">{label(o.wanted)}</strong>
              {o.given ? <> e hai dato {label(o.given)}</> : null}.
            </p>
          </li>
        ))}
      </ul>
      <button onClick={onDone} className="mt-3 w-full rounded-2xl bg-sky-400 py-2.5 font-bold text-night-950 transition active:scale-[0.98]">
        Evviva!
      </button>
    </div>
  );
}

function OfferCard({
  offer,
  collection,
  busy,
  onAccept,
  onCancel,
}: {
  offer: TradeOffer;
  collection: Collection;
  busy: boolean;
  onAccept: (offer: TradeOffer, item: string) => void;
  onCancel: (offer: TradeOffer) => void;
}) {
  const a = acceptability(offer, collection.owned, collection.duplicates ?? []);
  const youHaveIt = !offer.mine && collection.owned.has(offer.wanted) && !a.hasWanted;
  return (
    <li
      className={`rounded-3xl bg-night-800 p-4 ring-1 ${a.canAccept && !offer.mine ? "ring-gain/60 shadow-[0_0_28px_-10px_rgba(105,240,174,0.6)]" : "ring-white/5"}`}
      aria-label={`Annuncio di ${offer.author.name}: cerca ${label(offer.wanted)}`}
    >
      <div className="flex items-center gap-2.5">
        <MemberFace name={offer.author.name} character={offer.author.character} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold leading-tight">{offer.mine ? "Il tuo annuncio" : offer.author.name}</p>
          <p className="text-xs text-white/45">
            {ago(offer.createdAt)}
            {offer.mine && offer.groupName ? ` · ${offer.groupName}` : ""}
          </p>
        </div>
        {offer.mine ? (
          <button
            disabled={busy}
            onClick={() => onCancel(offer)}
            className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-white/65 ring-1 ring-white/15 hover:bg-white/10 disabled:opacity-50"
          >
            Annulla
          </button>
        ) : a.hasWanted ? (
          <span className="shrink-0 rounded-full bg-gain/15 px-2.5 py-1 text-xs font-bold text-gain">Ce l&apos;hai doppio!</span>
        ) : null}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <PieceThumb itemId={offer.wanted} className="w-16 shrink-0" />
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/40">Cerca</p>
          <PieceName itemId={offer.wanted} />
        </div>
      </div>

      <p className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-white/40">{offer.options.length > 1 ? "In cambio, uno tra" : "In cambio"}</p>
      <ul className="grid grid-cols-3 gap-2">
        {a.options.map(({ item, owned }) => {
          const pickable = !offer.mine && a.hasWanted && !owned;
          return (
            <li key={item}>
              {pickable ? (
                <button
                  disabled={busy}
                  onClick={() => onAccept(offer, item)}
                  className="group block w-full text-left outline-none transition active:scale-95 disabled:opacity-50"
                  aria-label={`Scambia con ${label(item)}`}
                >
                  <PieceThumb itemId={item} />
                  <span className="mt-1 block truncate text-xs font-semibold">{label(item)}</span>
                  <span className="mt-1 flex items-center justify-center gap-1 rounded-lg bg-gain py-1 text-xs font-black text-night-950 group-hover:brightness-110">
                    <ArrowLeftRight size={12} /> Prendi
                  </span>
                </button>
              ) : (
                <div>
                  <PieceThumb itemId={item} dim={!offer.mine && owned} />
                  <span className="mt-1 block truncate text-xs font-semibold text-white/70">{label(item)}</span>
                  {!offer.mine && owned && <span className="block text-[11px] text-white/40">ce l&apos;hai già</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!offer.mine && !a.hasWanted && (
        <p className="mt-3 text-xs text-white/45">
          {youHaveIt ? `Hai ${label(offer.wanted)}, ma non come doppione libero.` : `Per accettare ti serve un doppione di ${label(offer.wanted)}.`}
        </p>
      )}
      {!offer.mine && a.hasWanted && !a.canAccept && <p className="mt-3 text-xs text-white/45">Hai già tutti i pezzi offerti.</p>}
    </li>
  );
}

/** Pannello per pubblicare un annuncio: compagnia, pezzo cercato, da 1 a 3 doppioni offerti. */
function NewOfferSheet({
  groups,
  groupId,
  collection,
  preselect,
  onClose,
  onCreated,
}: {
  groups: TradeBoard["groups"];
  groupId: string;
  collection: Collection;
  preselect: string | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [group, setGroup] = useState(groupId);
  const wants = useMemo(() => wantable(collection.owned), [collection.owned]);
  const categories = catalog.categories.filter((c) => wants.some((i) => i.category === c.id));
  const [category, setCategory] = useState(categories[0]?.id ?? null);
  const [wanted, setWanted] = useState<string | null>(null);
  const mineToOffer = offerable(collection.duplicates ?? []);
  const [picked, setPicked] = useState<string[]>(() => (preselect && mineToOffer.some((d) => d.itemId === preselect) ? [preselect] : []));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggle(item: string) {
    setPicked((p) => (p.includes(item) ? p.filter((x) => x !== item) : p.length >= TRADE.maxOptions ? p : [...p, item]));
  }

  async function publish() {
    if (!wanted || picked.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const ids = picked.map((item) => mineToOffer.find((d) => d.itemId === item)!.id);
      await getTrades()!.create(group, wanted, ids);
      onCreated();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  const step = "mb-2 text-xs font-bold uppercase tracking-[0.18em] text-white/45";
  return (
    <Sheet open onClose={onClose} title="Nuovo annuncio">
      {groups.length > 1 && (
        <section className="mb-5">
          <p className={step}>Compagnia</p>
          <div className="flex flex-wrap gap-2">
            {groups.map((g) => (
              <button
                key={g.id}
                onClick={() => setGroup(g.id)}
                aria-pressed={g.id === group}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${g.id === group ? "bg-sky-400 text-night-950 ring-sky-300" : "bg-night-900 text-white/65 ring-white/10"}`}
              >
                {g.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="mb-5">
        <p className={step}>1 · Cosa cerchi?</p>
        {wants.length === 0 ? (
          <p className="text-sm text-white/55">Hai già tutti i pezzi!</p>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCategory(c.id)}
                  aria-pressed={c.id === category}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${c.id === category ? "bg-white/90 text-night-950 ring-white" : "bg-night-900 text-white/60 ring-white/10"}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <ul className="grid grid-cols-4 gap-2">
              {wants
                .filter((i) => i.category === category)
                .map((i) => (
                  <li key={i.id}>
                    <button
                      onClick={() => setWanted(i.id)}
                      aria-pressed={wanted === i.id}
                      aria-label={`Cerco ${i.label}`}
                      className={`relative block w-full rounded-xl outline-none transition active:scale-95 ${wanted === i.id ? "ring-4 ring-gold-400" : ""}`}
                    >
                      <PieceThumb itemId={i.id} />
                      {wanted === i.id && (
                        <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-gold-400 text-night-950">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
            </ul>
            {wanted && <p className="mt-2 text-sm text-white/70">Cerchi: <strong className="text-white">{label(wanted)}</strong></p>}
          </>
        )}
      </section>

      <section className="mb-5">
        <p className={step}>
          2 · Cosa offri in cambio? <span className="normal-case tracking-normal text-white/35">(da 1 a {TRADE.maxOptions}: chi accetta ne sceglie uno)</span>
        </p>
        {mineToOffer.length === 0 ? (
          <p className="text-sm text-white/55">Non hai doppioni liberi da offrire.</p>
        ) : (
          <ul className="grid grid-cols-4 gap-2">
            {mineToOffer.map((d) => {
              const on = picked.includes(d.itemId);
              return (
                <li key={d.itemId}>
                  <button
                    onClick={() => toggle(d.itemId)}
                    aria-pressed={on}
                    aria-label={`Offro ${label(d.itemId)}`}
                    disabled={!on && picked.length >= TRADE.maxOptions}
                    className={`relative block w-full rounded-xl outline-none transition active:scale-95 disabled:opacity-40 ${on ? "ring-4 ring-sky-400" : ""}`}
                  >
                    <PieceThumb itemId={d.itemId} />
                    {on && (
                      <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-sky-400 text-night-950">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                  <span className="mt-1 block truncate text-[11px] text-white/60">{label(d.itemId)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="mb-3 text-xs text-white/45">
        L&apos;annuncio costa {TRADE.price} gettoni (non tornano se lo annulli). I doppioni offerti restano bloccati finché l&apos;annuncio è aperto.
      </p>
      {error && <p className="mb-3 text-sm text-red-300">{error}</p>}
      <Button className="flex w-full items-center justify-center gap-2" disabled={!wanted || picked.length === 0 || busy || collection.coins < TRADE.price} onClick={() => void publish()}>
        Pubblica · <Coins size={16} /> {TRADE.price}
      </Button>
    </Sheet>
  );
}
