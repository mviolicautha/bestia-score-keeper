import { Lock } from "lucide-react";
import { catalog } from "@/lib/avatar/catalog";
import { collectibles, progressOf, RARITY_INFO, rarityOf } from "@/lib/avatar/packs";
import { Character, cropAround } from "./Character";

/** L'album: i pezzi trovati a colori, quelli da trovare in ombra. */
export function Album({ owned }: { owned: ReadonlySet<string> }) {
  const categories = catalog.categories.filter((c) => collectibles.some((i) => i.category === c.id));
  return (
    <section aria-label="Album">
      <div className="space-y-6">
        {categories.map((c) => {
          const items = collectibles.filter((i) => i.category === c.id);
          const p = progressOf(owned, c.id);
          return (
            <div key={c.id}>
              <p className="mb-2 flex items-baseline justify-between">
                <span className="font-bold">{c.label}</span>
                <span className={`text-sm tabular ${p.owned === p.total ? "font-bold text-gold-400" : "text-white/45"}`}>
                  {p.owned === p.total ? "Completo! " : ""}
                  {p.owned}/{p.total}
                </span>
              </p>
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {items.map((it) => {
                  const has = owned.has(it.id);
                  const r = RARITY_INFO[rarityOf(it.id)];
                  return (
                    <li
                      key={it.id}
                      className="relative overflow-hidden rounded-xl bg-night-800 ring-2"
                      style={{ ["--tw-ring-color" as string]: has ? r.color : "rgba(255,255,255,0.05)" }}
                      title={has ? `${it.label} · ${r.label}` : `Da trovare · ${r.label}`}
                    >
                      <Character
                        config={{ [it.category]: it.id }}
                        crop={cropAround(it.box)}
                        className={has ? "bg-gradient-to-b from-night-700 to-night-900" : "opacity-25 brightness-0 invert"}
                        label={has ? it.label : undefined}
                      />
                      {!has && (
                        <span className="absolute inset-0 grid place-items-center text-white/35">
                          <Lock size={16} />
                        </span>
                      )}
                      <span className="absolute bottom-1 left-1 h-1.5 w-1.5 rounded-full" style={{ background: r.color }} aria-hidden />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
