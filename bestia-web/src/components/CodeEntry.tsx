"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { findCode } from "@/lib/codici";
import { getOnline, normalizeCode } from "@/lib/online";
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
  const [answer, setAnswer] = useState<"cerco" | "nessuna" | "errore" | null>(null);
  const target = codeTarget(code), clean = normalizeCode(code);
  /** I codici sono uguali per tutti i giochi: prima si guarda di quale è. */
  const enter = async () => {
    if (!target || answer === "cerco") return;
    if (target.startsWith("/c/") || !getOnline()) return router.push(target);
    setAnswer("cerco");
    try {
      const found = await findCode(clean);
      if (found) router.push(found.phone);
      else setAnswer("nessuna");
    } catch {
      setAnswer("errore");
    }
  };
  return (
    <Sheet open onClose={onClose} title="Entra con un codice">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void enter();
        }}
      >
        <label htmlFor="join-code" className="mb-1.5 block text-sm text-white/60">
          Codice della partita o invito a una compagnia
        </label>
        <input
          id="join-code"
          autoFocus
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setAnswer(null);
          }}
          placeholder="ABC12"
          maxLength={9}
          autoCapitalize="characters"
          autoComplete="off"
          aria-describedby="join-code-hint"
          className="w-full rounded-xl bg-night-900 px-4 py-3 text-center font-mono text-xl uppercase tracking-[0.4em] outline-none ring-1 ring-white/10 focus:ring-gold-400"
        />
        <p id="join-code-hint" className="mt-1.5 text-xs text-white/40">
          Vale per tutti i giochi. Lo trovi sotto il QR di chi ha creato la partita, o nel messaggio d&apos;invito. Il QR lo puoi anche inquadrare con la fotocamera.
        </p>
        {(answer === "nessuna" || answer === "errore") && (
          <p role="alert" className="mt-3 text-sm font-semibold text-loss">
            {answer === "errore" ? "Non riesco a cercare la partita: controlla la connessione e riprova." : `Nessuna partita con il codice ${clean}.`}
          </p>
        )}
        {answer === "nessuna" && (
          <p className="mt-1 text-sm text-white/70">
            Se è una stanza dello sparatutto{" "}
            <Link href={`/sparatutto/s/${clean}`} className="font-bold text-gold-400 underline underline-offset-2">
              entra in piazza
            </Link>
            .
          </p>
        )}
        <Button type="submit" className="mt-4 w-full" disabled={!target || answer === "cerco"}>
          {answer === "cerco" ? "Cerco la partita…" : "Entra"}
        </Button>
      </form>
    </Sheet>
  );
}
