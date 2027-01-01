"use client";

import { useMemo } from "react";
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import type { BiliardoEvent, StartedEvent } from "./engine";

/** I personaggi: vince quello di chi è collegato dal telefono, poi quello che aveva chi ha preparato la partita. */
export function Faces({ events, faces, children }: { events: readonly BiliardoEvent[]; faces: Record<string, CharacterConfig>; children: React.ReactNode }) {
  const { players, characters } = events[0] as StartedEvent;
  const value = useMemo(() => Object.fromEntries(players.flatMap((p) => {
    const look = [faces[p.id], characters?.[p.id]].map(normalize).find((c) => !isEmpty(c));
    return look ? [[characterKey(p.name), look]] : [];
  })), [players, characters, faces]);
  return <CharacterOverrides value={value}>{children}</CharacterOverrides>;
}
