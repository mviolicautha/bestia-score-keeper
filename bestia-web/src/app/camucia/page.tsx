"use client";

import { useEffect, useMemo, useState } from "react";
import { BackLink } from "@/components/nav";
import { Button } from "@/components/Sheet";
import { getCharacter } from "@/lib/avatar/store";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import type { Tour } from "@/paese/apri";
import { Giro } from "@/paese/Giro";

/** Lo stesso nome che si usa nelle stanze dello Sparatutto: si scrive una volta sola. */
const NAME = "sparatutto:nome";
const load = (key: string) => { try { return window.localStorage.getItem(key)?.trim() || null; } catch { return null; } };

/** GTA Camucia: un paese solo, sempre aperto. Si entra e si è dentro, con chi c'è. */
export default function TownPage() {
  const { account } = useAccount(), mine = tableNameOf(account);
  /** Il nome di chi non ha un account: `undefined` finché non si è guardato. */
  const [typed, setTyped] = useState<string | null | undefined>(undefined), [asking, setAsking] = useState("");
  useEffect(() => { void Promise.resolve().then(() => setTyped(load(NAME))); }, []);
  const name = account === undefined ? null : mine ?? typed ?? null, face = account?.character;
  const who = useMemo(() => (name ? { name, character: face ?? getCharacter(name) ?? null } : null), [name, face]), key = who && JSON.stringify(who);
  const [tour, setTour] = useState<Tour | "rotto" | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true, made: Tour | undefined;
    // Il paese pesa: si scarica solo qui.
    void import("@/paese/apri").then(({ openTown }) => { if (alive) setTour((made = openTown(JSON.parse(key)))); }).catch((e) => { console.error(e); if (alive) setTour("rotto"); });
    return () => { alive = false; made?.close(); setTour(null); };
  }, [key]);

  if (account !== undefined && typed !== undefined && !name) return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <BackLink fallback="/" />
      <h1 className="mt-4 text-3xl font-black text-gold-400">GTA Camucia</h1>
      <p className="mt-1 text-white/70">Il paese è uno solo e sta sempre aperto: chi c&apos;è, lo trovi in giro.</p>
      <form className="mt-6" onSubmit={(e) => {
        e.preventDefault();
        const n = asking.trim();
        if (!n) return;
        try { window.localStorage.setItem(NAME, n); } catch { /* la prossima volta lo si riscrive */ }
        setTyped(n);
      }}>
        <label className="text-sm text-white/60" htmlFor="nome">Come ti chiami?</label>
        <div className="mt-1.5 flex gap-2">
          <input id="nome" value={asking} maxLength={30} onChange={(e) => setAsking(e.target.value)} placeholder="Il tuo nome" autoComplete="off" className="w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400" />
          <Button type="submit" disabled={!asking.trim()}>Entra</Button>
        </div>
      </form>
    </main>
  );
  if (tour === "rotto") return <main className="grid min-h-dvh place-items-center bg-night-950 p-6 text-center"><div><p className="text-lg font-bold">Camucia non si è scaricata</p><button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">Riprova</button></div></main>;
  if (!tour) return <main className="grid min-h-dvh place-content-center gap-2 bg-night-950 text-center text-white/60"><p className="text-3xl font-black text-gold-400">GTA Camucia</p><p role="status">Preparo il paese…</p></main>;
  return <Giro key={tour.id} tour={tour} />;
}
