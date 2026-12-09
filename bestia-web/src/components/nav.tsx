"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ChevronLeft, PackageOpen, Spade, UserRound, Users } from "lucide-react";
import { useCollection, type CollectionState } from "@/lib/avatar/collection";
import { backAria, labelFor, navSnapshot, previousOf, subscribeNav, visit } from "@/lib/navStack";
import { isSupabaseConfigured } from "@/lib/supabase";

/* ------------------------------------------------------------------ tasto indietro */

/** Registra ogni pagina visitata, per il tasto indietro. Va nel layout. */
export function NavTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) visit(pathname);
  }, [pathname]);
  return null;
}

/**
 * Indietro: torna alla pagina da cui si è arrivati (con il suo nome) se è dentro l'app,
 * altrimenti va a `fallback`, il genitore della pagina (link aperto da fuori, scheda nuova).
 */
export function BackLink({ fallback, variant = "text" }: { fallback: string; variant?: "text" | "icon" }) {
  const pathname = usePathname();
  const snap = useSyncExternalStore(subscribeNav, navSnapshot, () => "");
  const prev = pathname ? previousOf(pathname, snap) : null;
  const label = labelFor(prev ?? fallback);
  const className =
    variant === "icon"
      ? "rounded-full p-2.5 text-white/70 hover:bg-white/10"
      : "-ml-2 mb-4 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-white/60 hover:bg-white/10";
  const content =
    variant === "icon" ? (
      <ArrowLeft size={22} />
    ) : (
      <>
        <ChevronLeft size={18} /> {label}
      </>
    );
  if (prev) {
    return (
      <button type="button" onClick={() => window.history.back()} className={className} aria-label={backAria(label)}>
        {content}
      </button>
    );
  }
  return (
    <Link href={fallback} className={className} aria-label={backAria(label)}>
      {content}
    </Link>
  );
}

/* ------------------------------------------------------------------ barra in basso */

type Tab = "partite" | "compagnie" | "collezione" | "profilo";

/** La scheda di una pagina; null dove la barra non si mostra (partita, TV, codici…). */
export function tabOf(path: string | null): Tab | null {
  if (!path) return null;
  if (path === "/" || path === "/storico") return "partite";
  if (path === "/compagnie" || path.startsWith("/compagnie/")) return "compagnie";
  if (["/bustine", "/armadietto", "/obiettivi", "/calendario"].includes(path)) return "collezione";
  if (path === "/account" || path === "/statistiche") return "profilo";
  return null;
}

/** Quante cose aspettano nella collezione: bustine gratis o vinte, premi, caselle, scambi. */
export function collectionAlerts(s: CollectionState): { packs: number; goals: number; trades: number; any: boolean } {
  if (s.status !== "ready") return { packs: 0, goals: 0, trades: 0, any: false };
  const c = s.collection;
  const packs = (c.welcome ? 1 : 0) + (c.daily ? 1 : 0) + (c.packs?.classica ?? 0) + (c.packs?.oro ?? 0) + (c.adventReady ?? 0);
  const goals = c.goalsReady ?? 0;
  const trades = c.tradesNews ?? 0;
  return { packs, goals, trades, any: packs + goals + trades > 0 || (c.rewards?.length ?? 0) > 0 };
}

const FIELDS = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable='true']";

/** Su telefono, con la tastiera aperta la barra in basso salirebbe sopra la tastiera: si nasconde. */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return;
    // Conta il campo davvero attivo a evento concluso, non quello dell'evento: la casella del
    // codice toglie subito un focus arrivato da solo (iPhone) e la barra non deve restare nascosta.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setOpen(!!document.activeElement?.matches(FIELDS)), 50);
    };
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", sync);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", sync);
    };
  }, []);
  return open;
}

/** Barra in basso con le 4 schede. Solo online e solo sulle pagine principali. */
export function TabBar() {
  const tab = tabOf(usePathname());
  if (!isSupabaseConfigured || !tab) return null;
  return <TabBarInner active={tab} />;
}

function TabBarInner({ active }: { active: Tab }) {
  const collection = useCollection();
  const keyboard = useKeyboardOpen();
  const alerts = collectionAlerts(collection);
  const count = alerts.packs + alerts.goals + alerts.trades;
  const tabs: { id: Tab; href: string; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: "partite", href: "/", label: "Partite", icon: <Spade size={22} /> },
    { id: "compagnie", href: "/compagnie", label: "Compagnie", icon: <Users size={22} /> },
    ...(collection.status === "off"
      ? []
      : [{ id: "collezione" as const, href: "/bustine", label: "Collezione", icon: <PackageOpen size={22} />, badge: alerts.any ? String(count || "!") : undefined }]),
    { id: "profilo", href: "/account", label: "Profilo", icon: <UserRound size={22} /> },
  ];
  return (
    <>
      {/* la barra è fissa: questo spazio evita che copra la fine della pagina */}
      <div aria-hidden className="h-[calc(4.25rem+env(safe-area-inset-bottom))]" />
      <nav
        aria-label="Navigazione principale"
        className={`fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-night-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur ${keyboard ? "hidden" : ""}`}
      >
        <ul className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
          {tabs.map((t) => {
            const on = t.id === active;
            return (
              <li key={t.id}>
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  aria-label={t.badge ? `${t.label}: ${t.badge === "!" ? "c'è qualcosa da riscuotere" : `${t.badge} novità`}` : undefined}
                  className={`relative flex flex-col items-center gap-0.5 px-1 pb-2 pt-2.5 text-[11px] font-bold transition ${on ? "text-gold-400" : "text-white/55 hover:text-white/80"}`}
                >
                  <span className="relative">
                    {t.icon}
                    {t.badge && (
                      <span className="absolute -right-3 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-loss px-1 text-[11px] font-black text-white ring-2 ring-night-950">
                        {t.badge}
                      </span>
                    )}
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/* ------------------------------------------------------------------ sezioni della collezione */

/** Bustine · Armadietto · Obiettivi: le tre pagine della scheda Collezione. */
export function CollectionTabs({ current }: { current: "bustine" | "armadietto" | "obiettivi" }) {
  const collection = useCollection();
  const alerts = collectionAlerts(collection);
  const ready = collection.status === "ready" ? collection.collection : null;
  const items: { id: typeof current; href: string; label: string; badge: number }[] = [
    { id: "bustine", href: "/bustine", label: "Bustine", badge: alerts.packs },
    // con scambi nuovi si apre la scheda Scambi (ma non se l'armadietto è già aperto: lì si sceglie la scheda)
    { id: "armadietto", href: ready?.tradesNews && current !== "armadietto" ? "/armadietto?tab=scambi" : "/armadietto", label: "Armadietto", badge: alerts.trades },
    // senza 0010_obiettivi.sql il database non manda il conteggio: niente obiettivi
    ...(ready && ready.goalsReady === undefined ? [] : [{ id: "obiettivi" as const, href: "/obiettivi", label: "Obiettivi", badge: alerts.goals }]),
  ];
  return (
    <nav aria-label="Sezioni della collezione" className="mb-5">
      <ul className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5">
        {items.map((t) => {
          const on = t.id === current;
          return (
            <li key={t.id}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`relative flex items-center justify-center rounded-xl py-2.5 text-sm font-bold transition ${on ? "bg-night-600 text-white shadow" : "text-white/55 hover:text-white/80"}`}
              >
                {t.label}
                {t.badge > 0 && (
                  <span className="absolute -top-1.5 right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-loss px-1 text-[11px] font-black text-white">
                    {t.badge}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
