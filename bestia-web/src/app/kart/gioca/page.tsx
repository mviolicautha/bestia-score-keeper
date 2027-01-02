"use client";

import { useEffect, useState } from "react";
import { Gioco } from "@/kart/Gioco";
import { lineup, loadChoice, loadRace, setupOf, type Choice } from "@/kart/partita";
import type { World } from "@/kart/mondo";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";

/** Si corre con quello che si è scelto in /kart; se la pagina si era chiusa a metà gara, si riprende da lì. */
export default function KartPage() {
  const [race, setRace] = useState<{ n: number; choice: Choice; saved: World | null } | null>(null);
  // La scelta sta in questo browser: si legge solo qui, non sul server.
  useEffect(() => {
    void Promise.resolve().then(() => { const choice = loadChoice(); setRace({ n: 0, choice, saved: loadRace(choice) }); });
  }, []);
  if (!race) return <main className="min-h-dvh bg-night-950" />;
  const { choice } = race, looks = Object.fromEntries(lineup(choice).flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  return (
    <CharacterOverrides value={looks}>
      <Gioco key={race.n} setup={setupOf(choice)} saved={race.saved} exit="/kart" onAgain={() => setRace({ n: race.n + 1, choice, saved: null })} />
    </CharacterOverrides>
  );
}
