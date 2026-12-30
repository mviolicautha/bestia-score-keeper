"use client";

import { formatCents } from "@/engine/money";
import { SPLITS, splitNameOf, type Prize, type Split, type SplitName } from "./engine";

const PLACES = ["Primo", "Secondo", "Terzo", "Quarto"] as const;
const KEYS: Prize[] = ["primo", "secondo", "terzo", "quarto"];
const STEP = 5;

/**
 * Come si divide il piatto: tre profili pronti, da ritoccare un premio alla volta. Quello che si
 * toglie o si aggiunge agli altri lo prende o lo cede il primo, così la somma resta 100.
 */
export function SplitPicker({
  split,
  amounts,
  onChange,
}: {
  split: Split;
  /** Gli importi con il piatto di adesso; senza, si vedono solo le percentuali. */
  amounts?: Record<Prize, number>;
  onChange: (split: Split) => void;
}) {
  const current = splitNameOf(split);
  const shift = (i: number, by: number) => {
    const next = [...split] as Split;
    next[i] += by;
    next[0] -= by;
    onChange(next);
  };
  return (
    <div>
      <div role="radiogroup" aria-label="Divisione dei premi" className="grid grid-cols-3 gap-2">
        {(Object.keys(SPLITS) as SplitName[]).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={current === n}
            onClick={() => onChange([...SPLITS[n].split])}
            className={`rounded-xl px-1 py-2.5 text-sm font-bold ring-1 transition ${current === n ? "bg-gold-400 text-night-950 ring-gold-400" : "bg-night-900 text-white/75 ring-white/10 hover:bg-night-700"}`}
          >
            {SPLITS[n].label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-white/45">{current ? SPLITS[current].hint : "Divisione su misura"}</p>
      <ul className="mt-2 divide-y divide-white/5 rounded-xl bg-night-900 px-3 ring-1 ring-white/10">
        {PLACES.map((label, i) => (
          <li key={label} className="flex h-12 items-center gap-2">
            <span className="w-20 text-sm text-white/70">{label}</span>
            <span className="tabular flex-1 font-black text-gold-400">
              {split[i]}%{amounts && <span className="ml-2 text-sm font-semibold text-white/60">{formatCents(amounts[KEYS[i]])}</span>}
            </span>
            {i > 0 && (
              <>
                <Step label={`Meno al ${label.toLowerCase()}`} disabled={split[i] < STEP} onClick={() => shift(i, -STEP)}>
                  −
                </Step>
                <Step label={`Più al ${label.toLowerCase()}`} disabled={split[0] < STEP} onClick={() => shift(i, STEP)}>
                  +
                </Step>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      {...props}
      className="grid h-9 w-9 place-items-center rounded-lg bg-night-600 text-lg font-bold transition hover:bg-night-700 disabled:opacity-30"
    />
  );
}
