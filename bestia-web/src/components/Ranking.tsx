import { formatCents, type PlayerId, type PlayerState } from "@/engine";

/** La classifica sul telefono, dal saldo più alto; in evidenza chi guarda, se è al tavolo. */
export function Ranking({ ranking, me }: { ranking: readonly PlayerState[]; me?: PlayerId }) {
  return (
    <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
      <h2 className="mb-1 font-bold">Classifica</h2>
      <ol>
        {ranking.map((p, i) => (
          <li key={p.id} className={`flex items-center gap-2 py-1 ${p.id === me ? "font-bold text-sky-200" : ""} ${p.active ? "" : "opacity-45"}`}>
            <span className="tabular w-5 text-white/40">{i + 1}</span>
            <span className="flex-1 truncate">{p.name}</span>
            <span className={`tabular ${p.balanceCents < 0 ? "text-loss" : p.balanceCents > 0 ? "text-gain" : "text-white/55"}`}>
              {formatCents(p.balanceCents, { signed: true })}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
