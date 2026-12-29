"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { normalizeCode } from "@/lib/online";
import { GAME_CODE_LENGTH } from "@/lib/tvLink";

/** Dal browser della TV si scrive solo il codice: al quinto carattere si parte da soli. */
export default function MercanteTvCodePage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <main className="grid h-dvh place-items-center bg-night-950 p-[4vh] text-center text-[clamp(18px,2.2vw,48px)]">
      <div className="w-full max-w-[24em]">
        <p className="text-[0.75em] font-semibold uppercase tracking-[0.3em] text-gold-400">Mercante in Fiera · vista TV</p>
        <label htmlFor="tv-code" className="mt-[0.4em] block text-[1.5em] font-black leading-tight">
          Scrivi il codice della partita
        </label>
        <p className="mt-[0.3em] text-white/55">Lo trovi sul telefono di chi conduce, in «TV e telefoni».</p>
        <input
          id="tv-code"
          value={code}
          onChange={(e) => {
            const next = normalizeCode(e.target.value).slice(0, GAME_CODE_LENGTH);
            setCode(next);
            if (next.length === GAME_CODE_LENGTH) router.push(`/mercante/tv/${next}`);
          }}
          autoFocus
          placeholder="KX7P2"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="mt-[0.8em] w-full rounded-[0.6em] bg-night-800 px-[0.5em] py-[0.25em] text-center font-mono text-[2.6em] font-black uppercase tracking-[0.35em] text-white outline-none ring-2 ring-white/10 placeholder:text-white/15 focus:ring-4 focus:ring-gold-400"
        />
      </div>
    </main>
  );
}
