/* eslint-disable @next/next/no-img-element -- la locandina è un PNG creato al momento sul telefono */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { formatCents } from "@/engine";
import { layersFor, type CharacterConfig } from "@/lib/avatar/catalog";
import type { GroupNight } from "@/lib/groupStats";
import { loadImage } from "@/lib/reportCard";
import { wrappedLook, wrappedOf } from "@/lib/wrapped";
import { drawPoster } from "@/lib/wrappedPoster";
import { shrikhand } from "./font";
import { Player } from "./Player";
import { buildSlides, type Look } from "./slides";

const fmt = (cents: number, signed = false) => formatCents(cents, { signed });

export interface WrappedMember {
  id: string;
  name: string;
  character: CharacterConfig | null;
}

/** "Natale in Bestia" di una compagnia. `empty` si vede se in questa stagione non si è giocato. */
export function Wrapped({ group, members, nights, meId, onClose, empty }: { group: string; members: WrappedMember[]; nights: GroupNight[]; meId: string | null; onClose: () => void; empty: React.ReactNode }) {
  const w = useMemo(() => wrappedOf(nights, members, fmt), [nights, members]);
  const look = useMemo<Look>(() => {
    const names = new Map(w?.people.map((p) => [p.key, p.name]));
    const configs = new Map(members.map((m) => [`m:${m.id}`, m.character]));
    return (key) => wrappedLook(names.get(key), configs.get(key));
  }, [w, members]);
  const [poster, setPoster] = useState<{ url: string; file: File } | "errore" | null>(null);

  // disegni pronti prima che servano, e locandina preparata mentre si guarda il resto
  useEffect(() => {
    if (!w) return;
    let alive = true;
    let url = "";
    for (const p of w.people) for (const l of layersFor(look(p.key))) void loadImage(l.src);
    drawPoster(w, group, look, shrikhand.style.fontFamily).then(
      (blob) => {
        if (!alive) return;
        url = URL.createObjectURL(blob);
        setPoster({ url, file: new File([blob], "natale-in-bestia.png", { type: "image/png" }) });
      },
      () => alive && setPoster("errore"),
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [w, group, look]);

  // la scaletta non deve cambiare quando la locandina è pronta: quella si legge da qui sotto
  const slides = useMemo(
    () => (w ? buildSlides({ w, group, look, me: meId && w.parts[`m:${meId}`] ? `m:${meId}` : null, finale: <Finale poster={poster} /> }) : null),
    [w, group, look, meId, poster],
  );
  if (!slides) return empty;
  return <Player slides={slides} onClose={onClose} />;
}

function Finale({ poster }: { poster: { url: string; file: File } | "errore" | null }) {
  const ready = poster && poster !== "errore" ? poster : null;
  const canShare = !!ready && typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [ready.file] });
  return (
    <>
      <div className="wr-bd wr-bd-spot" />
      <div className="wr-col" style={{ gap: "calc(var(--u) * 4)" }}>
        {ready ? (
          <img src={ready.url} alt="Locandina di Natale in Bestia con tutto il cast" className="wr-poster wr-poster-in" draggable={false} />
        ) : (
          <p>{poster === "errore" ? "Non sono riuscito a creare la locandina." : "Stampo la locandina…"}</p>
        )}
        {ready && (
          <div className="flex shrink-0 flex-wrap justify-center gap-2">
            {canShare && (
              <button className="wr-btn" onClick={() => navigator.share({ files: [ready.file] }).catch(() => {})}>
                <Share2 size={19} /> Condividi
              </button>
            )}
            <a className={`wr-btn ${canShare ? "wr-btn-ghost" : ""}`} href={ready.url} download={ready.file.name}>
              <Download size={19} /> Scarica
            </a>
          </div>
        )}
      </div>
    </>
  );
}
