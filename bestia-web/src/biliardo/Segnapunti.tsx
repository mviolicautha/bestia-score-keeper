"use client";

import { Avatar } from "@/components/ui";
import { BALL_COLORS } from "./colori";
import { leftOf, nameOf, onTable, other, teamName, type BiliardoState, type Report, FOUL_TEXT, type Side } from "./engine";

/** Una bilia in piccolo; `gone`: già imbucata. */
export function Ball({ n, gone = false, className = "h-4 w-4" }: { n: number; gone?: boolean; className?: string }) {
  const color = BALL_COLORS[n];
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full ${className} ${gone ? "opacity-20 grayscale" : ""}`}
      style={{ background: n > 8 ? `linear-gradient(#f6efdd 22%, ${color} 22% 78%, #f6efdd 78%)` : color, boxShadow: "inset -1px -2px 3px rgba(0,0,0,.35), inset 1px 1px 2px rgba(255,255,255,.4)" }}
    >
      <span className="grid h-[56%] w-[56%] place-items-center rounded-full bg-[#f6efdd] text-[0.42rem] font-black leading-none text-black">{n}</span>
    </span>
  );
}

/** Le bilie di una squadra, con spente quelle già in buca; finché non sono divise, niente. */
function Mine({ s, side, fallen, size }: { s: BiliardoState; side: Side; fallen: readonly number[]; size: string }) {
  const left = leftOf(s, side)?.filter((n) => !fallen.includes(n));
  if (!left) return <span className="whitespace-nowrap text-[0.7em] font-semibold text-white/50">{s.breaking ? (s.turn.side === side ? "spacca" : "") : "tavolo aperto"}</span>;
  const all = s.groups![side] === "piene" ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15];
  return (
    <span role="img" aria-label={`${s.groups![side]}, ${left.length === 0 ? "resta la nera" : left.length === 1 ? "ne manca 1" : `ne mancano ${left.length}`}`} className={`flex gap-0.5 ${side === 1 ? "flex-row-reverse" : ""}`}>
      {left.length === 0 ? <Ball n={8} className={size} /> : all.map((n) => <Ball key={n} n={n} gone={!left.includes(n)} className={size} />)}
    </span>
  );
}

/** Chi gioca, quante partite ha vinto e che bilie gli restano. */
export function Scoreboard({ s, fallen, big = false }: { s: BiliardoState; fallen: readonly number[]; /** Sulla TV. */ big?: boolean }) {
  const team = (side: Side) => {
    const on = s.phase === "gioco" && s.turn.side === side, ids = s.teams[side];
    return (
      <div className={`flex min-w-0 flex-1 items-center gap-2 ${side === 1 ? "flex-row-reverse text-right" : ""}`}>
        <span className={`flex shrink-0 rounded-full ring-2 transition ${side === 1 ? "flex-row-reverse" : ""} ${on ? "ring-gold-400" : "ring-transparent opacity-70"}`}>
          {ids.map((id, i) => (
            <span key={id} className={i ? "-ml-3" : ""}>
              <Avatar name={nameOf(s, id)} seat={s.players.findIndex((p) => p.id === id)} size={big ? "lg" : "sm"} />
            </span>
          ))}
        </span>
        <span className={`min-w-0 truncate font-bold leading-tight ${on ? "text-white" : "text-white/70"}`}>
          {on ? <span className={ids.length > 1 ? "text-gold-400" : ""}>{nameOf(s, s.turn.playerId)}</span> : teamName(s, side)}
        </span>
      </div>
    );
  };
  return (
    <section aria-label={`${teamName(s, 0)} ${s.score[0]}, ${teamName(s, 1)} ${s.score[1]}`} className="min-w-0 flex-1 rounded-2xl bg-night-950/75 px-2 py-1.5 text-sm ring-1 ring-white/10 backdrop-blur-sm" style={big ? { fontSize: "1.1em", padding: "0.5em 1em" } : undefined}>
      <div className="flex items-center gap-2">
        {team(0)}
        <span className="tabular shrink-0 text-center font-black leading-none">
          <span className="text-[1.45em]">{s.score[0]}–{s.score[1]}</span>
          {s.target > 1 && <span className="block pt-0.5 text-[0.65em] font-semibold text-white/50">ai {s.target}</span>}
        </span>
        {team(1)}
      </div>
      <div className="mt-1 flex min-h-3.5 items-center justify-between">
        {([0, 1] as const).map((side) => <Mine key={side} s={s} side={side} fallen={fallen} size={big ? "h-[1.3em] w-[1.3em]" : "h-3.5 w-3.5"} />)}
      </div>
    </section>
  );
}

const count = (n: number) => (n === 1 ? "una bilia" : `${n} bilie`);
/** Cosa dire di un tiro appena finito; null se non c'è niente da dire. */
export function tell(s: BiliardoState, r: Report): { text: string; more?: string; tone: "bene" | "male" | "così" } | null {
  const who = nameOf(s, r.playerId), next = nameOf(s, s.turn.playerId);
  if (r.black) return r.black === "vinta" ? { text: `${who} chiude con la nera!`, tone: "bene" } : { text: "Nera in buca troppo presto", more: `Vince ${teamName(s, other(r.side))}`, tone: "male" };
  if (r.foul) return { text: FOUL_TEXT[r.foul], more: `Bilia in mano a ${next}`, tone: "male" };
  if (r.assigned) return { text: `${who} ha le ${r.assigned}`, tone: "bene" };
  if (r.breaking) return r.again ? { text: "Spaccata con imbucata!", more: `Tira ancora ${who}`, tone: "bene" } : null;
  if (r.again && r.potted.length > 1) return { text: `${who}: ${count(r.potted.length)} in un colpo!`, tone: "bene" };
  if (r.again && s.run > 2) return { text: `${who}: ${s.run} di fila!`, tone: "bene" };
  if (!r.again && r.potted.length) return { text: "Era una bilia degli altri", more: `Tira ${next}`, tone: "così" };
  return null;
}
/** Bilie sul tavolo, per chi ascolta lo schermo. */
export const spoken = (s: BiliardoState) => `${onTable(s.balls).length} bilie sul tavolo. ${s.phase === "gioco" ? `Tocca a ${nameOf(s, s.turn.playerId)}.` : ""}`;
