"use client";

import { useState } from "react";
import { Box } from "lucide-react";
import { usePref } from "@/lib/prefs";

/** La fiera in 3D sulla TV: accesa o spenta su questo dispositivo, spenta di partenza. Separata da quella della Bestia. */
export function useFair3D() {
  const [pref, setPref] = usePref("mercante-tv-3d", "off", ["on", "off"] as const);
  const [failed, setFailed] = useState(false);
  const on = pref === "on";
  return {
    on,
    failed,
    toggle: () => {
      setFailed(false);
      setPref(on ? "off" : "on");
    },
    /** Non parte o si è rotta: di nuovo lo schermo normale, con l'avviso. */
    fail: () => {
      setFailed(true);
      setPref("off");
    },
    clearFailed: () => setFailed(false),
  };
}

export function Toggle3D({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={on}
      className={`flex w-fit items-center gap-[0.4em] rounded-full bg-black/40 px-[0.8em] py-[0.25em] text-[0.8em] font-bold ring-1 ring-white/15 outline-none transition hover:bg-black/60 focus-visible:ring-4 focus-visible:ring-white ${on ? "text-white" : "text-white/70"}`}
    >
      <Box className={`h-[1.1em] w-[1.1em] ${on ? "text-gold-400" : ""}`} />
      Fiera 3D
    </button>
  );
}
