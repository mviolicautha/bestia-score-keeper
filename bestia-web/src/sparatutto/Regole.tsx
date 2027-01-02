"use client";

/** Come si gioca: gli stessi pulsanti da soli e nella stanza con gli altri. */
import { MapPin, Smartphone, Users, UserRound } from "lucide-react";
import { SKILLS, type Skill } from "./computer";
import { MAP_IDS, MAPS, type MapId } from "./mappe";
import type { Mode } from "./mondo";
import { GOALS, MINUTES, SIZES } from "./partita";
import type { Rules } from "./rete/stanza";
import { HOLDS, useHold } from "./verso";

const MODES: { id: Mode; label: string; about: string; icon: React.ReactNode }[] = [
  { id: "squadre", label: "A squadre", about: "Spade contro Coppe", icon: <Users size={22} /> },
  { id: "tutti", label: "Tutti contro tutti", about: "Ognuno per sé", icon: <UserRound size={22} /> },
];
const pick = (on: boolean) => `rounded-xl py-2.5 text-sm font-bold transition ${on ? "bg-gold-400 text-night-950" : "bg-night-800 ring-1 ring-white/10 hover:bg-night-700"}`;

export function MapPick({ map, onPick, className = "" }: { map: MapId; onPick: (r: Pick<Rules, "map">) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="In che piazza" className={`grid grid-cols-2 gap-3 ${className}`}>
      {MAP_IDS.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={map === id} onClick={() => onPick({ map: id })} className={`flex flex-col rounded-2xl bg-night-800 p-4 text-left transition ${map === id ? "ring-2 ring-gold-400" : "ring-1 ring-white/10 hover:bg-night-700"}`}>
          <span className={`flex items-center gap-1 text-xs font-semibold ${map === id ? "text-gold-400" : "text-white/50"}`}><MapPin size={14} /> {MAPS[id].town}</span>
          <span className="mt-1.5 block font-bold leading-tight">{MAPS[id].name}</span>
          <span className="mt-0.5 block text-xs text-white/55">{MAPS[id].about}</span>
        </button>
      ))}
    </div>
  );
}

export function ModePick({ mode, onPick, className = "" }: { mode: Mode; onPick: (r: Pick<Rules, "mode" | "goal">) => void; className?: string }) {
  return (
    <div role="radiogroup" aria-label="Come si gioca" className={`grid grid-cols-2 gap-3 ${className}`}>
      {MODES.map((m) => (
        <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => onPick({ mode: m.id, goal: GOALS[m.id][1] })} className={`rounded-2xl bg-night-800 p-4 text-left transition ${mode === m.id ? "ring-2 ring-gold-400" : "ring-1 ring-white/10 hover:bg-night-700"}`}>
          <span className={mode === m.id ? "text-gold-400" : "text-white/40"}>{m.icon}</span>
          <span className="mt-2 block font-bold leading-tight">{m.label}</span>
          <span className="block text-xs text-white/55">{m.about}</span>
        </button>
      ))}
    </div>
  );
}

/** Come si tiene il telefono. Vale su questo dispositivo, e si cambia anche dalla pausa. */
export function HoldPick({ className = "" }: { className?: string }) {
  const [hold, setHold] = useHold();
  return (
    <fieldset className={className}>
      <legend className="mb-1.5 text-sm text-white/60">Come tieni il telefono</legend>
      <div className="grid grid-cols-2 gap-2">
        {HOLDS.map((id) => <button key={id} type="button" aria-pressed={hold === id} onClick={() => setHold(id)} className={`flex items-center justify-center gap-2 capitalize ${pick(hold === id)}`}><Smartphone size={18} aria-hidden className={id === "orizzontale" ? "-rotate-90" : ""} /> {id}</button>)}
      </div>
    </fieldset>
  );
}

/** `field`: chi c'è in campo adesso, `people` quanti di loro sono stati scelti. */
export function RulesForm({ rules, field, people, onChange }: { rules: Rules; field: readonly { team: 0 | 1; filler: boolean }[]; people: number; onChange: (r: Partial<Rules>) => void }) {
  const { mode } = rules, most = Math.max(...[0, 1].map((t) => field.filter((p) => !p.filler && p.team === t).length));
  return (
    <>
      <Options label="Quanti in piazza" values={SIZES} value={field.length} onPick={(size) => onChange({ size })} disabled={(n) => n < people || (mode === "squadre" && n < 2 * most)} />
      <Options label="Eliminazioni per vincere" values={GOALS[mode]} value={rules.goal} onPick={(goal) => onChange({ goal })} />
      <Options label="Minuti al massimo" values={MINUTES} value={rules.minutes} onPick={(minutes) => onChange({ minutes })} />
      <fieldset className="mt-5">
        <legend className="mb-1.5 text-sm text-white/60">Quanto è bravo il computer</legend>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(SKILLS) as Skill[]).map((id) => <button key={id} type="button" aria-pressed={rules.skill === id} onClick={() => onChange({ skill: id })} className={pick(rules.skill === id)}>{SKILLS[id].label}</button>)}
        </div>
        <p className="mt-1 text-xs text-white/45">{SKILLS[rules.skill].about}.</p>
      </fieldset>
    </>
  );
}

function Options({ label, values, value, onPick, disabled = () => false }: { label: string; values: readonly number[]; value: number; onPick: (n: number) => void; disabled?: (n: number) => boolean }) {
  return (
    <fieldset className="mt-5">
      <legend className="mb-1.5 text-sm text-white/60">{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {values.map((n) => <button key={n} type="button" aria-pressed={value === n} disabled={disabled(n)} onClick={() => onPick(n)} className={`${pick(value === n)} disabled:opacity-30`}>{n}</button>)}
      </div>
    </fieldset>
  );
}
