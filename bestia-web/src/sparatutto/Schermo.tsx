"use client";

/** Quello che sta sopra la piazza: punti, vita, colpi, chi ha fatto fuori chi, e il tabellone. */
import { Bomb, Coffee, Crosshair, Heart, Shield, Skull, Target, Timer } from "lucide-react";
import { Avatar } from "@/components/ui";
import { ARSENAL, WEAPONS, type WeaponId } from "./armi";
import { TEAMS, type Mode, type Team, type World } from "./mondo";

export interface Row { id: number; name: string; team: Team; kills: number; deaths: number; heads: number; me: boolean }
/** Una fotografia della partita, per lo schermo: cambia qualche volta al secondo. */
export interface Hud {
  phase: World["phase"];
  clock: number;
  hp: number;
  /** Quanto regge ancora il giubbotto, e secondi che restano del caffè. */
  armour: number;
  fast: number;
  out: number;
  weapon: WeaponId;
  clip: number;
  rest: number | null;
  reloading: boolean;
  tired: boolean;
  bag: WeaponId[];
  target: boolean;
  score: readonly [number, number];
  rows: Row[];
}
export function hudOf(w: World): Hud {
  const { me } = w, load = me.bag[me.weapon]!;
  const rows = w.fighters.map((f): Row => ({ id: f.id, name: f.name, team: f.team, kills: f.kills, deaths: f.deaths, heads: f.heads, me: f === me }));
  return {
    phase: w.phase, clock: Math.ceil(w.clock), hp: Math.ceil(me.hp), armour: Math.ceil(me.armour), fast: Math.ceil(me.fast), out: Math.ceil(me.out), weapon: me.weapon, clip: load.clip, rest: Number.isFinite(load.rest) ? load.rest : null,
    reloading: me.reloading > 0, tired: me.rest > 0, bag: ARSENAL.filter((id) => me.bag[id]), target: (!!w.target || w.onFolk) && me.out <= 0, score: [w.score(0), w.score(1)],
    rows: rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths),
  };
}

const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** In alto al centro: i punti delle squadre, o i tuoi e di chi è in testa. */
export function Score({ hud, mode, goal }: { hud: Hud; mode: Mode; goal: number }) {
  const clock = <span className={`tabular flex items-center gap-1 px-2 text-sm font-bold ${hud.phase === "gioco" && hud.clock <= 30 ? "text-loss" : "text-white/80"}`}><Timer size={14} aria-hidden /> {hud.phase === "via" ? "—" : time(hud.clock)}</span>;
  const me = hud.rows.find((r) => r.me)!, best = hud.rows.find((r) => !r.me);
  const cell = (label: string, points: number, color: string, strong: boolean) => (
    <span className="flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-1" style={{ background: `${color}${strong ? "55" : "2e"}` }}>
      <span className="truncate text-xs font-bold text-white/85">{label}</span>
      <span className="tabular text-xl font-black leading-none">{points}</span>
    </span>
  );
  return (
    <div className="flex max-w-[calc(100cqw-7.5rem)] items-center gap-1 rounded-2xl bg-night-950/70 p-1 ring-1 ring-white/10" aria-label={`Punti, si vince a ${goal}`}>
      {mode === "squadre" ? cell(TEAMS[0].name, hud.score[0], TEAMS[0].color, me.team === 0) : cell("Tu", me.kills, "#ffd54a", true)}
      {clock}
      {mode === "squadre" ? cell(TEAMS[1].name, hud.score[1], TEAMS[1].color, me.team === 1) : best && cell(best.name, best.kills, "#ff6b6b", false)}
    </div>
  );
}

/** Il giubbotto e il caffè, finché durano. */
export function Extras({ hud }: { hud: Hud }) {
  const chip = "tabular flex items-center gap-1 rounded-xl bg-night-950/70 px-2 py-1 text-xs font-black ring-1 ring-white/10";
  return (
    <>
      {hud.armour > 0 && <span className={chip} aria-label="Giubbotto"><Shield size={14} className="fill-sky-400/40 text-sky-300" aria-hidden /> {hud.armour}</span>}
      {hud.fast > 0 && <span className={chip} aria-label="Caffè, secondi"><Coffee size={14} className="text-amber-300" aria-hidden /> {hud.fast}s</span>}
    </>
  );
}

export function Life({ hp, slim = false }: { hp: number; slim?: boolean }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-night-950/70 px-3 py-2 ring-1 ring-white/10" role="meter" aria-label="Vita" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={100}>
      <Heart size={18} className={hp < 35 ? "animate-pulse fill-loss text-loss motion-reduce:animate-none" : "fill-gain text-gain"} aria-hidden />
      <span className={`h-2.5 w-24 overflow-hidden rounded-full bg-white/15 ${slim ? "wide:w-16" : "sm:w-36"}`}><span className={`block h-full rounded-full transition-[width] duration-150 ${hp < 35 ? "bg-loss" : "bg-gain"}`} style={{ width: `${hp}%` }} /></span>
      <span className="tabular w-7 text-right text-sm font-black">{hp}</span>
    </div>
  );
}

/** Le armi che si hanno, e i colpi di quella in mano. */
export function Ammo({ hud, onPick }: { hud: Hud; onPick: (id: WeaponId) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-night-950/70 p-1.5 ring-1 ring-white/10">
      {hud.bag.map((id) => (
        <button key={id} type="button" aria-pressed={id === hud.weapon} onPointerDown={() => onPick(id)} className={`pointer-events-auto min-h-9 rounded-xl px-2 text-xs font-bold transition ${id === hud.weapon ? "bg-gold-400 text-night-950" : "text-white/65 hover:bg-white/10"}`}>
          {id === "bombarda" && <Bomb size={12} className="mr-1 inline" aria-hidden />}{WEAPONS[id].label}
        </button>
      ))}
      <span className="tabular min-w-16 px-1.5 text-right font-black" aria-label="Colpi">
        {hud.reloading ? <span className="text-xs text-gold-400">Ricarico…</span> : <><span className={hud.clip === 0 ? "text-loss" : ""}>{hud.clip}</span><span className="text-sm text-white/50"> / {hud.rest ?? "∞"}</span></>}
      </span>
    </div>
  );
}

export function Sight({ hud, mark }: { hud: Hud; /** L'ultimo colpo andato a segno. */ mark: { id: number; kind: "corpo" | "testa" | "fuori" } | null }) {
  const color = hud.target ? "bg-loss" : "bg-white/90", wide = hud.weapon === "doppietta" ? 20 : hud.weapon === "mitra" ? 11 : 8;
  return (
    <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 drop-shadow-[0_0_1px_rgba(0,0,0,.9)]">
      <span className={`absolute -left-[1.5px] -top-[1.5px] h-[3px] w-[3px] rounded-full ${color}`} />
      {[0, 90, 180, 270].map((a) => <span key={a} className={`absolute -left-px h-[9px] w-[2px] ${color}`} style={{ transform: `rotate(${a}deg) translateY(${wide}px)`, transformOrigin: "1px 0" }} />)}
      {mark && (
        <span key={mark.id} className="absolute animate-[fade-in_.25s_reverse_forwards]">
          {[45, 135, 225, 315].map((a) => <span key={a} className={`absolute -left-[1.5px] w-[3px] rounded ${mark.kind === "corpo" ? "h-2.5 bg-white" : mark.kind === "testa" ? "h-3.5 bg-gold-400" : "h-4 bg-loss"}`} style={{ transform: `rotate(${a}deg) translateY(9px)`, transformOrigin: "1.5px 0" }} />)}
        </span>
      )}
    </div>
  );
}

export interface Note { id: number; by: string | null; who: string; weapon: WeaponId; head: boolean; mine: boolean }
export function Feed({ notes }: { notes: readonly Note[] }) {
  return (
    <ul aria-hidden className="space-y-1 text-xs font-bold">
      {notes.map((n) => (
        <li key={n.id} className={`ml-auto flex w-fit max-w-[60cqw] wide:max-w-[28cqw] animate-fade-in items-center gap-1.5 rounded-lg bg-night-950/70 px-2 py-1 ${n.mine ? "ring-1 ring-gold-400/60" : ""}`}>
          <span className="truncate">{n.by ?? "Da solo"}</span>
          {n.weapon === "bombarda" ? <Bomb size={13} className="shrink-0 text-orange-300" /> : n.head ? <Target size={13} className="shrink-0 text-gold-400" /> : <Crosshair size={13} className="shrink-0 text-white/60" />}
          <span className="truncate text-white/70">{n.who}</span>
        </li>
      ))}
    </ul>
  );
}

/** Il tabellone: a squadre, prima chi è davanti. */
export function Board({ hud, mode }: { hud: Hud; mode: Mode }) {
  const groups: { key: string; title?: string; color?: string; rows: Row[] }[] = mode === "squadre"
    ? ([0, 1] as const).map((t) => ({ key: TEAMS[t].name, title: `${TEAMS[t].name} · ${hud.score[t]}`, color: TEAMS[t].color, rows: hud.rows.filter((r) => r.team === t) })).sort((a, b) => hud.score[b.rows[0]?.team ?? 0] - hud.score[a.rows[0]?.team ?? 0])
    : [{ key: "tutti", rows: hud.rows }];
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-white/45">
          <th className="pb-1 text-left font-semibold">Giocatore</th>
          <th className="w-12 pb-1 font-semibold"><Crosshair size={14} className="mx-auto" aria-label="Eliminati" /></th>
          <th className="w-12 pb-1 font-semibold"><Skull size={14} className="mx-auto" aria-label="Volte fuori" /></th>
          <th className="w-12 pb-1 font-semibold"><Target size={14} className="mx-auto" aria-label="In testa" /></th>
        </tr>
      </thead>
      {groups.map((g) => (
        <tbody key={g.key}>
          {g.title && <tr><th colSpan={4} className="pt-2 text-left text-xs font-black uppercase tracking-wider" style={{ color: g.color }}>{g.title}</th></tr>}
          {g.rows.map((r) => (
            <tr key={r.id} className={`border-t border-white/5 ${r.me ? "text-gold-400" : ""}`}>
              <td className="py-1"><span className="flex items-center gap-2 font-semibold"><Avatar name={r.name} seat={r.id} size="sm" /><span className="truncate">{r.name}</span></span></td>
              <td className="tabular text-center font-black">{r.kills}</td>
              <td className="tabular text-center">{r.deaths}</td>
              <td className="tabular text-center">{r.heads}</td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
