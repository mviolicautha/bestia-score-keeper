import Link from "next/link";
import { ShoppingBasket, Sigma, Spade } from "lucide-react";

export type Game = "bestia" | "mercante";
type Choice = { id: string; label: string; href: string; icon: React.ReactNode };

const BESTIA = { id: "bestia", label: "Bestia", icon: <Spade size={17} aria-hidden /> };
const MERCANTE = { id: "mercante", label: "Mercante in Fiera", icon: <ShoppingBasket size={17} aria-hidden /> };

function Switch({ choices, current, className }: { choices: Choice[]; current: string; className: string }) {
  return (
    <nav aria-label="Scegli il gioco" className={className}>
      <ul className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5">
        {choices.map((c) => {
          const on = c.id === current;
          return (
            <li key={c.id}>
              <Link
                href={c.href}
                aria-current={on ? "page" : undefined}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${on ? "bg-night-600 text-white shadow" : "text-white/55 hover:text-white/80"}`}
              >
                {c.icon}
                {c.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** I due giochi dell'app: da una pagina di uno si passa alla stessa pagina dell'altro. */
export function GameSwitch({ current, page, className = "" }: { current: Game; page: "partite" | "statistiche"; className?: string }) {
  const [bestia, mercante] = page === "partite" ? ["/", "/mercante"] : ["/statistiche", "/mercante/statistiche"];
  return <Switch current={current} className={className} choices={[{ ...BESTIA, href: bestia }, { ...MERCANTE, href: mercante }]} />;
}

/** Le statistiche di una compagnia: un gioco per volta, o la classifica che li somma. */
export function GroupStatsSwitch({ groupId, current }: { groupId: string; current: Game | "generale" }) {
  const base = `/compagnie/${groupId}/statistiche`;
  return (
    <Switch
      current={current}
      className="mt-4"
      choices={[
        { ...BESTIA, href: base },
        { ...MERCANTE, label: "Mercante", href: `${base}/mercante` },
        { id: "generale", label: "Generale", icon: <Sigma size={17} aria-hidden />, href: `${base}/generale` },
      ]}
    />
  );
}
