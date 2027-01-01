"use client";

import { useEffect, useState } from "react";
import { isEmpty } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { Gioco } from "@/sparatutto/Gioco";
import { lineup, loadChoice, setupOf, type Choice } from "@/sparatutto/partita";

/** Si gioca con quello che si è scelto in /sparatutto. */
export default function ShooterPage() {
  const [match, setMatch] = useState<{ n: number; choice: Choice } | null>(null);
  // La scelta sta in questo browser: si legge solo qui, non sul server.
  useEffect(() => {
    void Promise.resolve().then(() => setMatch({ n: 0, choice: loadChoice() }));
  }, []);
  if (!match) return <main className="min-h-dvh bg-night-950" />;
  const { choice } = match, looks = Object.fromEntries(lineup(choice).flatMap((p) => (isEmpty(p.character) ? [] : [[characterKey(p.name), p.character!]])));
  return (
    <CharacterOverrides value={looks}>
      <Gioco key={match.n} setup={setupOf(choice)} exit="/sparatutto" onAgain={() => setMatch({ n: match.n + 1, choice })} />
    </CharacterOverrides>
  );
}
