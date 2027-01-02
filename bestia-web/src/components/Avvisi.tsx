"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { callFriends, usePush, usePushSite } from "@/lib/avvisi";
import { getGroups, type GroupSummary } from "@/lib/groups";
import { useKept } from "@/lib/kept";
import { usePref } from "@/lib/prefs";
import { useAccount } from "@/lib/useAccount";

const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Qualcosa è andato storto: riprova");

/** Accendere e spegnere, con quello che può andare storto. */
function useSwitch() {
  const { state, turn } = usePush();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flip = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await turn(on);
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  return { state, busy, error, flip };
}

/** Nella home, finché non si accendono o si dice di no. */
export function PushCard({ className = "" }: { className?: string }) {
  const { state, busy, error, flip } = useSwitch();
  const [asked, setAsked] = usePref<"si" | "no">("avvisi-chiesto", "no", ["si", "no"]);
  if (state !== "spenti" || asked === "si") return null;
  return (
    <section aria-label="Avvisi" className={`relative rounded-3xl bg-night-800 p-4 pr-11 ring-1 ring-gold-400/40 ${className}`}>
      <p className="flex items-center gap-2 font-bold"><BellRing size={20} aria-hidden className="shrink-0 text-gold-400" /> Ti avviso quando si gioca?</p>
      <p className="mt-1 text-sm text-white/65">Quando qualcuno della compagnia apre una partita ti arriva una notifica: la tocchi e sei dentro.</p>
      <button type="button" disabled={busy} onClick={() => void flip(true)} className="mt-3 min-h-11 rounded-xl bg-gold-400 px-5 font-bold text-night-950 transition active:scale-[0.98] disabled:opacity-60">{busy ? "Un attimo…" : "Accendi gli avvisi"}</button>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-loss">{error}</p>}
      <button type="button" onClick={() => setAsked("si")} aria-label="No, grazie" className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-full text-white/50 hover:bg-white/10"><X size={18} /></button>
    </section>
  );
}

const WHY = {
  spenti: "Una notifica quando qualcuno della compagnia apre una partita. Vale per questo telefono.",
  accesi: "Una notifica quando qualcuno della compagnia apre una partita. Vale per questo telefono.",
  installa: "Su iPhone arrivano solo all'app installata: in Safari tocca Condividi, poi «Aggiungi alla schermata Home», e accendili da lì.",
  bloccati: "Le notifiche di questa app sono bloccate: si riaccendono dalle impostazioni del telefono.",
};

/** Nel profilo: l'interruttore. */
export function PushSwitch() {
  const { state, busy, error, flip } = useSwitch();
  if (!state || state === "no") return null;
  const fixed = state === "installa" || state === "bloccati";
  return (
    <li>
      <label className={`flex items-center gap-3 px-4 py-3.5 ${fixed ? "" : "cursor-pointer"}`}>
        <BellRing size={18} aria-hidden className="shrink-0 text-white/50" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Avvisi delle partite</span>
          <span className="block text-xs text-white/55">{WHY[state]}</span>
          {error && <span role="alert" className="block text-xs font-semibold text-loss">{error}</span>}
        </span>
        {!fixed && (
          <>
            <input type="checkbox" role="switch" aria-label="Avvisi delle partite" checked={state === "accesi"} disabled={busy} onChange={(e) => void flip(e.target.checked)} className="peer sr-only" />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-night-600 transition after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:bg-gold-400 peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-gold-400 peer-disabled:opacity-50" />
          </>
        )}
      </label>
    </li>
  );
}

const NO_GROUPS: GroupSummary[] = [];

/** Nella stanza dello sparatutto, che non è di nessuna compagnia: si sceglie chi chiamare. */
export function CallGroup({ code, className = "" }: { code: string; className?: string }) {
  const { account } = useAccount(), registered = !!account?.username;
  const ready = usePushSite();
  const [groups, setGroups] = useKept<GroupSummary[]>("compagnie", NO_GROUPS);
  const [told, setTold] = useState<Record<string, string>>({});
  useEffect(() => {
    const service = getGroups();
    if (!service || !registered) return;
    let alive = true;
    service.listMine().then(
      (list) => alive && setGroups(list),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [registered, setGroups]);
  if (!ready || groups.length === 0) return null;
  const call = async (g: GroupSummary) => {
    setTold((t) => ({ ...t, [g.id]: "Chiamo…" }));
    const sent = await callFriends({ kind: "sparatutto", group: g.id, code });
    setTold((t) => {
      const next = { ...t };
      if (sent === null) delete next[g.id];
      else next[g.id] = sent === 0 ? "nessun telefono da avvisare" : sent === 1 ? "avvisato un telefono" : `avvisati ${sent} telefoni`;
      return next;
    });
  };
  return (
    <ul aria-label="Chiama la compagnia" className={`space-y-2 ${className}`}>
      {groups.map((g) => (
        <li key={g.id}>
          <button type="button" disabled={!!told[g.id]} onClick={() => void call(g)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-night-800 px-4 py-2.5 text-sm font-bold ring-1 ring-white/10 transition hover:ring-gold-400/50 disabled:text-white/60">
            <BellRing size={17} aria-hidden className="shrink-0 text-gold-400" /> <span className="min-w-0 truncate">{told[g.id] ? `${g.name}: ${told[g.id]}` : `Chiama ${g.name}`}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
