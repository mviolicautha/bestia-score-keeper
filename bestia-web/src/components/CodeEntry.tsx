"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { normalizeCode } from "@/lib/online";
import { Button } from "@/components/Sheet";

/**
 * Dove porta un codice digitato a mano: i codici delle partite hanno 5 caratteri, quelli
 * d'invito delle compagnie 6 (vedi create_game in 0001 e create_group in 0006).
 */
export function codeTarget(raw: string): string | null {
  const clean = normalizeCode(raw);
  if (clean.length === 6) return `/c/${clean}`;
  if (clean.length >= 4 && clean.length <= 8) return `/g/${clean}`;
  return null;
}

/** Un'unica casella per entrare con un codice: in una partita (al posto del QR) o in una compagnia. */
export function CodeEntry({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const target = codeTarget(code);
  // Su iPhone (web app in Home) il campo riceveva il focus da solo all'apertura e la tastiera
  // saltava fuori senza motivo: il focus vale solo se arriva da un tocco sul modulo o dalla tastiera.
  const intendedAt = useRef(0);
  useEffect(() => {
    const onKey = () => (intendedAt.current = Date.now());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className={className}>
      <form
        onPointerDown={() => (intendedAt.current = Date.now())}
        onSubmit={(e) => {
          e.preventDefault();
          if (target) router.push(target);
        }}
        className="flex items-center gap-2 rounded-2xl bg-night-800 p-2 pl-4 ring-1 ring-white/5"
      >
        <label htmlFor="join-code" className="shrink-0 text-sm text-white/60">
          Hai un codice?
        </label>
        <input
          id="join-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onFocus={(e) => {
            if (Date.now() - intendedAt.current > 1000) e.currentTarget.blur();
            intendedAt.current = 0;
          }}
          placeholder="ABC12"
          maxLength={9}
          autoCapitalize="characters"
          autoComplete="off"
          aria-describedby="join-code-hint"
          className="min-w-0 flex-1 rounded-xl bg-night-900 px-3 py-2 font-mono uppercase tracking-[0.3em] outline-none ring-1 ring-white/10 focus:ring-gold-400"
        />
        <Button type="submit" variant="secondary" className="px-4 py-2 text-sm" disabled={!target}>
          Entra
        </Button>
      </form>
      <p id="join-code-hint" className="mt-1.5 px-1 text-xs text-white/40">
        Di una partita o d&apos;invito a una compagnia: va bene tutto.
      </p>
    </div>
  );
}
