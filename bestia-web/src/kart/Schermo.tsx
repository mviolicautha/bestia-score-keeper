"use client";

/** Quello che sta sopra la pista: posizione, giro, tempo, oggetto, piantina e classifica. */
import { useEffect, useRef, useState } from "react";
import { SEAT_COLORS } from "@/components/ui";
import { coatOf } from "./colori";
import type { World } from "./mondo";
import { ALL, ITEMS, type ItemId } from "./oggetti";
import type { Track } from "./pista";

export interface Row { id: number; name: string; place: number; time: number; done: boolean; best: number | null; me: boolean }
/** Una fotografia della gara, per lo schermo. */
export interface Hud { phase: World["phase"]; count: number; place: number; lap: number; laps: number; time: number; kmh: number; item: { id: ItemId; label: string; icon: string; uses: number } | null; rolling: boolean; wrong: boolean; /** La via dove si corre. */ street: string; /** Un cinghiale ti punta. */ hunted: boolean; rows: Row[] }
export function hudOf(w: World): Hud {
  const { me } = w;
  return {
    phase: w.phase, count: w.phase === "via" ? Math.min(3, Math.ceil(w.clock)) : 0, place: me.place, lap: me.lap, laps: w.setup.laps, time: Math.floor((me.done ?? w.time) * 10) / 10, kmh: Math.round((Math.abs(me.v) * 3.6) / 2) * 2,
    item: me.item && { id: me.item, label: ITEMS[me.item].label, icon: ITEMS[me.item].icon, uses: me.uses }, rolling: me.rolling > 0, wrong: me.wrong > 0.8, street: w.track.streetAt(me.spot.s), hunted: w.balls.some((b) => b.goal === me.id && b.by !== me.id),
    rows: w.phase === "fine" ? w.order().map((k) => ({ id: k.id, name: k.name, place: k.place, time: k.done === null ? 0 : Math.round(k.done * 100) / 100, done: k.done !== null, best: k.laps.length ? Math.min(...k.laps) : null, me: k === me })) : [],
  };
}
/** Minuti, secondi e decimi (o centesimi). */
export const clockOf = (s: number, digits = 1) => { const k = 10 ** digits, n = Math.round(s * k), sec = Math.floor(n / k); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")},${String(n % k).padStart(digits, "0")}`; };

/** L'oggetto in mano; mentre la cassa sceglie, scorrono tutti. */
export function ItemSlot({ hud }: { hud: Hud }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!hud.rolling) return;
    const t = setInterval(() => setN((x) => x + 1), 90);
    return () => clearInterval(t);
  }, [hud.rolling]);
  const icon = hud.rolling ? ITEMS[ALL[n % ALL.length]].icon : hud.item?.icon;
  return (
    <span className={`relative grid h-[4.5rem] w-[4.5rem] place-items-center rounded-2xl bg-night-950/65 text-4xl ring-2 transition ${hud.item ? "ring-gold-400" : "ring-white/25"}`}>
      <span aria-hidden className={hud.rolling ? "opacity-70" : hud.item ? "animate-pop-in motion-reduce:animate-none" : ""} key={hud.item?.id ?? "vuoto"}>{icon}</span>
      {hud.item && hud.item.uses > 1 && <span className="tabular absolute -bottom-1 -right-1 rounded-full bg-gold-400 px-1.5 text-xs font-black text-night-950">×{hud.item.uses}</span>}
    </span>
  );
}

/** La pista vista dall'alto: il riquadro, con un margine attorno, e il disegno della strada. */
export function planOf({ OUTLINE }: Pick<Track, "OUTLINE">, edge = 16) {
  const xs = OUTLINE.map((p) => p[0]), zs = OUTLINE.map((p) => p[1]), x = Math.min(...xs) - edge, z = Math.min(...zs) - edge, w = Math.max(...xs) - x + edge, h = Math.max(...zs) - z + edge;
  return { w, h, box: `${x} ${z} ${w} ${h}`, path: `M${OUTLINE.map(([x, z]) => `${x.toFixed(0)} ${z.toFixed(0)}`).join("L")}Z` };
}
/** La piantina del giro: un puntino per ognuno, il proprio più grosso. Si muove da sola, senza passare dallo schermo. */
export function MiniMap({ world }: { world: World }) {
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  useEffect(() => {
    let id = 0;
    const move = () => {
      id = requestAnimationFrame(move);
      for (const k of world.karts) { dots.current[k.id]?.setAttribute("cx", k.x.toFixed(1)); dots.current[k.id]?.setAttribute("cy", k.z.toFixed(1)); }
    };
    move();
    return () => cancelAnimationFrame(id);
  }, [world]);
  const { OUTLINE, STARTS, LAP } = world.track, { box, path, w } = planOf(world.track, world.track.twoWay ? 34 : 16);
  // Una pista più lunga sta nello stesso posto: linee e puntini si ingrossano, se no non si vedono.
  const k = Math.max(1, w / 440);
  return (
    <svg aria-hidden viewBox={box} className="h-24 w-auto drop-shadow-[0_1px_3px_rgba(0,0,0,.7)]">
      <path d={path} fill="none" stroke="rgba(10,12,20,.65)" strokeWidth={22 * k} strokeLinejoin="round" />
      <path d={path} fill="none" stroke="#fff" strokeOpacity={0.9} strokeWidth={10 * k} strokeLinejoin="round" />
      {STARTS.map((s) => { const i = Math.round((s / LAP) * OUTLINE.length), [a, b] = [OUTLINE[i], OUTLINE[i + 1]]; return <path key={s} d={`M${a[0] + (b[1] - a[1]) * 2 * k} ${a[1] - (b[0] - a[0]) * 2 * k}L${a[0] - (b[1] - a[1]) * 2 * k} ${a[1] + (b[0] - a[0]) * 2 * k}`} stroke="#e0392b" strokeWidth={9 * k} />; })}
      {[...world.karts].reverse().map((o) => <circle key={o.id} ref={(el) => { dots.current[o.id] = el; }} r={(o === world.me ? 17 : 11) * k} fill={coatOf(o.id)} stroke={o === world.me ? "#fff" : "#1a1c26"} strokeWidth={(o === world.me ? 6 : 4) * k} />)}
    </svg>
  );
}

/** La classifica. `faces` sono i ritratti di `portraits`, per numero di kart. */
export function Results({ hud, faces }: { hud: Hud; faces: readonly (string | null)[] }) {
  return (
    <ol className="space-y-1 text-sm">
      {hud.rows.map((r) => (
        <li key={r.id} className={`flex items-center gap-2 rounded-xl px-2 py-1 ${r.me ? "bg-gold-400/15 text-gold-400 ring-1 ring-gold-400/40" : ""}`}>
          <span className="tabular w-6 text-right font-black">{r.place}°</span>
          <span aria-hidden className="h-6 w-1.5 rounded-full" style={{ background: coatOf(r.id) }} />
          <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-black text-white ring-2 ring-white/15 ${SEAT_COLORS[r.id % SEAT_COLORS.length]}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- disegnata qui: next/image non serve */}
            {faces[r.id] ? <img src={faces[r.id]!} alt="" className="h-full w-full" /> : r.name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
          <span className={`tabular font-bold ${r.done ? "" : "text-white/45"}`}>{r.done ? clockOf(r.time, 2) : "in gara"}</span>
        </li>
      ))}
    </ol>
  );
}
