import Link from "next/link";
import { Crosshair, Flag, House, ShoppingBasket, Sigma, Spade } from "lucide-react";
import { EightBall } from "./EightBall";

export type Game = "bestia" | "mercante" | "biliardo";
/** Sparatutto e kart stanno solo tra le partite: i loro conti restano sul dispositivo. */
type Playable = Game | "sparatutto" | "kart";
type Choice = { id: string; label: string; /** Per chi ascolta, se l'etichetta è accorciata. */ full?: string; href: string; icon: React.ReactNode };

const BESTIA = { id: "bestia", label: "Bestia", icon: <Spade size={17} aria-hidden /> };
const MERCANTE = { id: "mercante", label: "Mercante", full: "Mercante in Fiera", icon: <ShoppingBasket size={17} aria-hidden /> };
const BILIARDO = { id: "biliardo", label: "Biliardo", icon: <EightBall size={17} /> };
const SPARATUTTO = { id: "sparatutto", label: "Sparatutto", icon: <Crosshair size={17} aria-hidden />, href: "/sparatutto" };
const KART = { id: "kart", label: "Kartmucia", icon: <Flag size={17} aria-hidden />, href: "/kart" };

function Switch({ choices, current, className, home = false }: { choices: Choice[]; current: string; className: string; /** Con la casetta per tornare alla home. */ home?: boolean }) {
  return (
    <nav aria-label="Scegli il gioco" className={`flex gap-1 rounded-2xl bg-night-800 p-1 ring-1 ring-white/5 ${className}`}>
      {home && (
        <Link href="/" aria-label="Home" className="grid w-10 shrink-0 place-items-center rounded-xl text-white/55 transition hover:text-white/80">
          <House size={19} aria-hidden />
        </Link>
      )}
      <ul className="grid flex-1 auto-cols-fr grid-flow-col gap-1">
        {choices.map((c) => {
          const on = c.id === current;
          return (
            <li key={c.id}>
              <Link
                href={c.href}
                aria-label={c.full}
                aria-current={on ? "page" : undefined}
                className={`flex items-center justify-center rounded-xl font-bold transition ${choices.length > 3 ? `flex-col gap-0.5 py-1.5 ${choices.length > 4 ? "text-[0.58rem] min-[370px]:text-[0.65rem] min-[400px]:text-xs" : "text-xs"}` : "gap-1.5 py-2.5 text-sm"} ${on ? "bg-night-600 text-white shadow" : "text-white/55 hover:text-white/80"}`}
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

/** I giochi dell'app: da una pagina di uno si passa alla stessa pagina di un altro. */
export function GameSwitch({ current, page, className = "" }: { current: Playable; page: "partite" | "statistiche"; className?: string }) {
  const [bestia, mercante, biliardo] = page === "partite" ? ["/bestia", "/mercante", "/biliardo"] : ["/statistiche", "/mercante/statistiche", "/biliardo/statistiche"];
  return <Switch home={page === "partite"} current={current} className={className} choices={[{ ...BESTIA, href: bestia }, { ...MERCANTE, href: mercante }, { ...BILIARDO, href: biliardo }, ...(page === "partite" ? [SPARATUTTO, KART] : [])]} />;
}

/** Le statistiche di una compagnia: un gioco per volta, o la classifica che somma i soldi di Bestia e Mercante. */
export function GroupStatsSwitch({ groupId, current }: { groupId: string; current: Game | "generale" }) {
  const base = `/compagnie/${groupId}/statistiche`;
  return (
    <Switch
      current={current}
      className="mt-4"
      choices={[
        { ...BESTIA, href: base },
        { ...MERCANTE, href: `${base}/mercante` },
        { ...BILIARDO, href: `${base}/biliardo` },
        { id: "generale", label: "Generale", icon: <Sigma size={17} aria-hidden />, href: `${base}/generale` },
      ]}
    />
  );
}
