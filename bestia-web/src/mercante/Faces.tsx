"use client";

import { useMemo } from "react";
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import type { MercanteState, StartedEvent } from "./engine";
import type { Snapshot } from "./store";

/**
 * Le immagini del profilo, le stesse della Bestia: vince quella di chi è collegato dal telefono,
 * poi quella che chi conduce aveva sul suo dispositivo quando ha creato la partita.
 */
export function Faces({ s, snap, children }: { s: MercanteState; snap: Pick<Snapshot, "events" | "faces">; children: React.ReactNode }) {
  const { characters } = snap.events[0] as StartedEvent;
  const value = useMemo(() => {
    const out: Record<string, CharacterConfig> = {};
    for (const p of s.players) {
      const look = [snap.faces[p.id], characters?.[p.id]].map(normalize).find((c) => !isEmpty(c));
      if (look) out[characterKey(p.name)] = look;
    }
    return out;
  }, [s.players, snap.faces, characters]);
  return <CharacterOverrides value={value}>{children}</CharacterOverrides>;
}
