"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { normalizeCode } from "@/lib/online";
import { Button, Sheet } from "@/components/Sheet";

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

/**
 * Pulsante per entrare con un codice, in una partita (al posto del QR) o in una compagnia.
 * Il campo sta in una finestra che si apre solo toccando: nessuna casella sulla pagina
 * può prendersi il focus da sola e far saltare fuori la tastiera.
 */
export function CodeEntry({ label = "Partecipa a una partita", className = "" }: { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex w-full items-center justify-center gap-2 rounded-2xl bg-night-800 py-3.5 font-bold text-white/85 ring-1 ring-white/10 transition hover:text-white hover:ring-gold-400/50 active:scale-[0.98] ${className}`}
      >
        <KeyRound size={19} /> {label}
      </button>
      {open && <CodeSheet onClose={() => setOpen(false)} />}
    </>
  );
}

function CodeSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const target = codeTarget(code);
  return (
    <Sheet open onClose={onClose} title="Entra con un codice">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (target) router.push(target);
        }}
      >
        <label htmlFor="join-code" className="mb-1.5 block text-sm text-white/60">
          Codice della partita o invito a una compagnia
        </label>
        <input
          id="join-code"
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="ABC12"
          maxLength={9}
          autoCapitalize="characters"
          autoComplete="off"
          aria-describedby="join-code-hint"
          className="w-full rounded-xl bg-night-900 px-4 py-3 text-center font-mono text-xl uppercase tracking-[0.4em] outline-none ring-1 ring-white/10 focus:ring-gold-400"
        />
        <p id="join-code-hint" className="mt-1.5 text-xs text-white/40">
          Lo trovi sotto il QR del master, o nel messaggio d&apos;invito. Per una partita puoi anche inquadrare il QR con la fotocamera.
        </p>
        <Button type="submit" className="mt-4 w-full" disabled={!target}>
          Entra
        </Button>
      </form>
    </Sheet>
  );
}
