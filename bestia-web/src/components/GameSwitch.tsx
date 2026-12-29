import Link from "next/link";
import { ShoppingBasket, Spade } from "lucide-react";

export type Game = "bestia" | "mercante";
const PAGES: Record<"partite" | "statistiche", Record<Game, string>> = {
  partite: { bestia: "/", mercante: "/mercante" },
  statistiche: { bestia: "/statistiche", mercante: "/mercante/statistiche" },
};

/** I due giochi dell'app: da una pagina di uno si passa alla stessa pagina dell'altro. */
export function GameSwitch({ current, page, className = "" }: { current: Game; page: keyof typeof PAGES; className?: string }) {
  const games = [
    { id: "bestia" as const, label: "Bestia", icon: <Spade size={17} aria-hidden /> },
    { id: "mercante" as const, label: "Mercante in Fiera", icon: <ShoppingBasket size={17} aria-hidden /> },
  ];
  return (
    <nav aria-label="Scegli il gioco" className={className}>
      <ul className="grid grid-cols-2 gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5">
        {games.map((g) => {
          const on = g.id === current;
          return (
            <li key={g.id}>
              <Link
                href={PAGES[page][g.id]}
                aria-current={on ? "page" : undefined}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${on ? "bg-night-600 text-white shadow" : "text-white/55 hover:text-white/80"}`}
              >
                {g.icon}
                {g.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
