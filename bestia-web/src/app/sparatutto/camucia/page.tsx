"use client";

import { useEffect, useState, type ComponentType } from "react";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { usePref } from "@/lib/prefs";
import { Gioco, type GuideProps } from "@/sparatutto/Gioco";
import type { World } from "@/sparatutto/mondo";
import { CROWDS, loadChoice, walkers, type Crowd, type Person } from "@/sparatutto/partita";

/** GTA Camucia: in giro liberi per tutta Camucia, da soli o con quelli del bar in strada. Il paese si scarica solo qui. */
export default function TownPage() {
  const [crowd] = usePref<Crowd>("sparatutto-gente", "qualcuno", Object.keys(CROWDS) as Crowd[]);
  const [tour, setTour] = useState<{ world: World; people: Person[]; guide: ComponentType<GuideProps> } | "rotto" | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([import("@/sparatutto/giro"), import("@/sparatutto/Mappa")]).then(([{ townWorld }, { default: guide }]) => {
      const choice = loadChoice(), people = walkers(choice.people[0] ?? { name: "Tu" }, crowd);
      if (alive) setTour({ world: townWorld(people, choice.skill), people, guide });
    }).catch((e) => { console.error(e); if (alive) setTour("rotto"); });
    return () => { alive = false; };
  }, [crowd]);
  if (tour === "rotto") return <main className="grid min-h-dvh place-items-center bg-night-950 p-6 text-center"><div><p className="text-lg font-bold">Camucia non si è scaricata</p><button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">Riprova</button></div></main>;
  if (!tour) return <main className="grid min-h-dvh place-content-center gap-2 bg-night-950 text-center text-white/60"><p className="text-3xl font-black text-gold-400">GTA Camucia</p><p role="status">Preparo il paese…</p></main>;
  const looks = Object.fromEntries(tour.people.flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  return (
    <CharacterOverrides value={looks}>
      <Gioco world={tour.world} guide={tour.guide} exit="/sparatutto" onAgain={() => {}} />
    </CharacterOverrides>
  );
}
