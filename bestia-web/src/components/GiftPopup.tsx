"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Gift, PackageOpen } from "lucide-react";
import { PackArt } from "@/components/PackOpening";
import { tabOf } from "@/components/nav";
import { applyGiftClaim, CollectionError, getCollections, refreshCollection, useCollection, type CollectionService } from "@/lib/avatar/collection";
import { PACKS, type PackKind } from "@/lib/avatar/packs";
import { pendingGift } from "@/lib/gifts";
import { play } from "@/lib/sounds";
import { isSupabaseConfigured } from "@/lib/supabase";

/**
 * Al primo accesso dopo un regalo (public.gifts): il popup che spiega la novità e fa
 * riscattare la bustina. Solo sulle pagine principali (non in partita né sulla TV).
 */
export function GiftPopup() {
  const tab = tabOf(usePathname());
  useGiftUnlocks();
  if (!isSupabaseConfigured || !tab) return null;
  return <GiftPopupInner />;
}

/**
 * Un regalo sbloccato dal custode (0020_regalo_natale.sql) deve comparire subito sui telefoni
 * aperti: si ricarica l'album all'avviso in diretta e, se l'avviso si perde, quando si torna
 * sull'app (al massimo una volta al minuto).
 */
function useGiftUnlocks() {
  useEffect(() => {
    const svc = getCollections();
    if (!svc) return;
    let last = Date.now();
    const reload = () => {
      last = Date.now();
      void refreshCollection();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 60_000) reload();
    };
    const stop = svc.watchGifts(reload);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
}

type Step =
  | { status: "idle" }
  | { status: "claiming" }
  | {
      status: "done";
      id: string;
      pack: PackKind;
      quantity: number;
      coins: number;
    }
  | { status: "error"; message: string };

export function GiftPopupInner({ svc = getCollections() }: { svc?: Pick<CollectionService, "claimGift"> | null }) {
  const collection = useCollection();
  const [step, setStep] = useState<Step>({ status: "idle" });
  const [later, setLater] = useState<string | null>(null);
  const info = collection.status === "ready" ? pendingGift(collection.collection.gifts) : null;

  // appena riscattato il regalo sparisce dall'album: il popup resta per dire dov'è la bustina
  if (step.status === "done") {
    if (later === step.id) return null;
    const gift = step;
    const pack = PACKS[gift.pack];
    const many = gift.quantity > 1;
    return (
      <Overlay label="Regalo riscattato">
        <PackArt pack={pack} className="mx-auto w-24 animate-pack-float text-[13px] motion-reduce:animate-none" />
        <p className="mt-4 text-2xl font-black">{many ? "Sono tue!" : "È tua!"}</p>
        <p className="mt-1 text-sm text-white/60">
          {many
            ? `Le ${gift.quantity} bustine ti aspettano tra le bustine: aprile quando vuoi.`
            : `La ${pack.name.toLowerCase()} ti aspetta tra le bustine: aprila quando vuoi.`}
          {gift.coins > 0 && ` I ${gift.coins} gettoni sono già nel tuo saldo.`}
        </p>
        <div className="mt-5 flex gap-2">
          <button onClick={() => setLater(gift.id)} className="flex-1 rounded-2xl bg-night-700 py-3 font-bold">
            Dopo
          </button>
          <Link
            href="/bustine"
            onClick={() => setLater(gift.id)}
            className="flex flex-[1.4] items-center justify-center gap-1.5 rounded-2xl bg-gold-400 py-3 font-bold text-night-950"
          >
            <PackageOpen size={18} /> {many ? "Aprile ora" : "Aprila ora"}
          </Link>
        </div>
      </Overlay>
    );
  }

  if (!info || !svc || later === info.id) return null;
  const pack = PACKS[info.pack];
  const claim = async () => {
    setStep({ status: "claiming" });
    try {
      const result = await svc.claimGift(info.id);
      play("rare");
      setStep({
        status: "done",
        id: info.id,
        pack: info.pack,
        quantity: info.quantity,
        coins: info.coins,
      });
      applyGiftClaim(info.id, result);
    } catch (e) {
      // già riscattato (da un altro telefono): basta far sparire il popup
      if (e instanceof CollectionError && (e.code === "gift_claimed" || e.code === "no_gift")) {
        setLater(info.id);
        return;
      }
      setStep({
        status: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  };

  return (
    <Overlay label={info.title}>
      <p className="text-5xl" aria-hidden>
        {info.emoji}
      </p>
      <p className="mt-2 text-xs font-bold uppercase tracking-[0.25em] text-gold-400">{info.kicker}</p>
      <p className="mt-1 text-2xl font-black">{info.title}</p>
      {info.intro.map((p) => (
        <p key={p} className="mt-2 text-sm text-white/70">
          {p}
        </p>
      ))}
      {info.steps.length > 0 && (
        <ol className="mt-4 space-y-2 text-left">
          {info.steps.map((s, i) => (
            <li key={s} className="flex gap-3 rounded-2xl bg-night-900 px-3 py-2.5 text-sm text-white/80">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gold-400/15 text-xs font-black text-gold-400">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-gold-400/10 p-3 text-left ring-1 ring-gold-400/30">
        <span className="relative shrink-0">
          <PackArt pack={pack} className="w-14 text-[8px]" />
          {info.quantity > 1 && (
            <span className="absolute -right-2 -top-2 grid h-7 min-w-7 place-items-center rounded-full bg-red-600 px-1 text-xs font-black text-white ring-2 ring-night-800">
              ×{info.quantity}
            </span>
          )}
        </span>
        <p className="text-sm text-white/85">{info.reason}</p>
      </div>
      {step.status === "error" && <p className="mt-3 text-sm text-red-300">{step.message}</p>}
      <button
        onClick={() => void claim()}
        disabled={step.status === "claiming"}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 py-3 font-bold text-night-950 disabled:opacity-60"
      >
        <Gift size={18} /> {step.status === "claiming" ? "Un attimo…" : claimLabel(info.quantity, pack.name, info.coins)}
      </button>
      <button onClick={() => setLater(info.id)} className="mt-2 w-full py-2 text-sm text-white/45">
        Più tardi
      </button>
    </Overlay>
  );
}

function claimLabel(quantity: number, packName: string, coins: number): string {
  if (quantity > 1) return `Riscatta ${quantity} bustine${coins > 0 ? ` e ${coins} gettoni` : ""}`;
  return coins > 0 ? `Riscatta bustina e ${coins} gettoni` : `Riscatta la ${packName.toLowerCase()}`;
}

function Overlay({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-night-950/85 p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal
      aria-label={label}
    >
      <div className="w-full max-w-sm animate-pop-in rounded-3xl bg-night-800 p-5 text-center ring-1 ring-gold-400/50">{children}</div>
    </div>
  );
}
