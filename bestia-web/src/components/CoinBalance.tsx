"use client";

import { useEffect, useRef, useState } from "react";
import { Coins } from "lucide-react";

/** Saldo dei gettoni: quando cambia, il numero scorre fino al nuovo valore. */
export function CoinBalance({ coins }: { coins: number }) {
  const [shown, setShown] = useState(coins);
  const [bump, setBump] = useState(0);
  const from = useRef(coins);
  useEffect(() => {
    const start = from.current;
    if (start === coins) return;
    from.current = coins;
    const t0 = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (coins - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    setBump((b) => b + 1);
    return () => cancelAnimationFrame(raf);
  }, [coins]);
  return (
    <div
      key={bump}
      className={`flex items-center gap-2 rounded-full bg-night-800 py-2 pl-2.5 pr-4 ring-1 ring-gold-400/40 ${bump ? "animate-pop-in" : ""}`}
      aria-label={`${coins} gettoni`}
    >
      <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-b from-gold-400 to-gold-500 text-night-950 shadow-[0_0_14px_rgba(255,213,74,0.5)]">
        <Coins size={16} />
      </span>
      <span className="text-xl font-black tabular text-gold-400">{shown}</span>
    </div>
  );
}
