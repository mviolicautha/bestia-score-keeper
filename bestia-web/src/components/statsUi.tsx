import { formatCents } from "@/engine/money";
import { highlights, type NightRef, type Rival } from "@/lib/stats";

/** Pezzi comuni alle statistiche dei due giochi (Bestia e Mercante in Fiera). */

export const fmt = (cents: number, signed = false) => formatCents(cents, { signed });
export const tone = (cents: number) => (cents > 0 ? "text-gain" : cents < 0 ? "text-loss" : "text-white/60");
export const day = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" });
export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");
export const streakText = (n: number) => (n > 1 ? `${n} serate in attivo di fila 🔥` : n < -1 ? `${-n} serate in passivo di fila 🥶` : null);

/** Bancomat, bestia nera, rivale e il testa a testa con tutti. Niente se non ho mai giocato con nessuno. */
export function Rivals({ rivals }: { rivals: Rival[] }) {
  if (rivals.length === 0) return null;
  const h = highlights(rivals);
  return (
    <>
      <Heading>Rivalità</Heading>
      <div className="grid gap-2">
        {h.bancomat && <Highlight emoji="🏧" label="Il tuo bancomat" rival={h.bancomat} note="ti ha dato più soldi di tutti" />}
        {h.nemesi && <Highlight emoji="😈" label="La tua bestia nera" rival={h.nemesi} note="gli hai dato più soldi di tutti" />}
        {h.rivale && (
          <Highlight emoji="⚔️" label="Il tuo rivale" rival={h.rivale} note={`${h.rivale.ahead}–${h.rivale.behind} nelle serate insieme`} />
        )}
      </div>

      <Heading>Testa a testa</Heading>
      <ul className="divide-y divide-white/5 overflow-hidden rounded-2xl bg-night-800 ring-1 ring-white/5">
        {rivals.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-night-600 font-bold text-white/75 ring-1 ring-white/10" aria-hidden>
              {r.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">contro {r.name}</span>
              <span className="block text-xs text-white/45">
                {r.together} {r.together === 1 ? "serata" : "serate"} · davanti {r.ahead}, dietro {r.behind}
              </span>
            </span>
            <span className={`tabular font-black ${tone(r.netCents)}`}>{fmt(r.netCents, true)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-white/40">
        In ogni serata chi perde paga chi vince, in proporzione a quanto ha vinto ognuno: il numero è la somma di quello che vi siete passati.
      </p>
    </>
  );
}

export function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-8 text-xs font-semibold uppercase tracking-widest text-white/40">{children}</h2>;
}

export function Stat({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-2xl bg-night-800 px-2 py-3 ring-1 ring-white/5">
      <p className={`tabular truncate text-lg font-black ${className}`}>{value}</p>
      <p className="text-[11px] uppercase tracking-wider text-white/45">{label}</p>
    </div>
  );
}

export function Record({ icon, label, night, signed = false }: { icon: string; label: string; night: NightRef; signed?: boolean }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block truncate text-xs text-white/45">
          {night.title} · {day(night.endedAt)}
        </span>
      </span>
      <span className={`tabular font-black ${signed ? tone(night.cents) : "text-gold-400"}`}>{fmt(night.cents, signed)}</span>
    </li>
  );
}

function Highlight({ emoji, label, rival, note }: { emoji: string; label: string; rival: Rival; note: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-night-800 p-3 pl-4 ring-1 ring-white/5">
      <span className="text-3xl leading-none" aria-hidden>
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-white/45">{label}</span>
        <span className="block truncate text-lg font-black">{rival.name}</span>
        <span className="block truncate text-xs text-white/50">{note}</span>
      </span>
      <span className={`tabular text-lg font-black ${tone(rival.netCents)}`}>{fmt(rival.netCents, true)}</span>
    </div>
  );
}
