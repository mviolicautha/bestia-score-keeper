/** Apre il paese e ci si collega. Sta da solo perché si porta dietro Camucia intera, e si scarica solo quando ci si va. */
import type { CharacterConfig } from "@/lib/avatar/catalog";
import { createWire } from "@/sparatutto/rete/filo";
import { canPlayOnline, openRadio } from "@/sparatutto/rete/radio";
import { openWorld, Paese } from "./paese";
import { Meeting, TOWN } from "./rete";

export interface Me { name: string; character: CharacterConfig | null }
export interface Tour { id: string; me: Me; paese: Paese; /** Chi c'è in paese; senza rete si gira da soli. */ meeting: Meeting | null; close: () => void }

export function openTown(me: Me): Tour {
  // Nuovo a ogni entrata: due schede dello stesso telefono sono due persone.
  const id = Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => (x % 36).toString(36)).join(""), paese = new Paese(openWorld(me.name), id);
  const meeting = canPlayOnline ? new Meeting(paese, me, (hear) => createWire(id, TOWN, openRadio, hear)) : null;
  const timer = meeting && setInterval(() => meeting.beat(performance.now()), 50), bye = () => meeting?.bye();
  window.addEventListener("pagehide", bye);
  return {
    id, me, paese, meeting,
    close() {
      if (timer) clearInterval(timer);
      window.removeEventListener("pagehide", bye);
      meeting?.close();
    },
  };
}
