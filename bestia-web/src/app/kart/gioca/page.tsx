"use client";

import { useEffect, useState } from "react";
import { Gioco } from "@/kart/Gioco";
import { lineup, loadChoice, setupOf, type Choice } from "@/kart/partita";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";

/** Si corre con quello che si è scelto in /kart. */
export default function KartPage() {
  const [race, setRace] = useState<{ n: number; choice: Choice } | null>(null);
  // La scelta sta in questo browser: si legge solo qui, non sul server.
  useEffect(() => {
    void Promise.resolve().then(() => setRace({ n: 0, choice: loadChoice() }));
  }, []);
  if (!race) return <main className="min-h-dvh bg-night-950" />;
  const { choice } = race, looks = Object.fromEntries(lineup(choice).flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  return (
    <CharacterOverrides value={looks}>
      <Gioco key={race.n} setup={setupOf(choice)} exit="/kart" onAgain={() => setRace({ n: race.n + 1, choice })} />
    </CharacterOverrides>
  );
}
