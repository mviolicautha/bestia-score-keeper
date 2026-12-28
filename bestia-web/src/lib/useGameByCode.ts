"use client";

import { useEffect, useState } from "react";
import { getOnline, type OnlineGame } from "./online";

/** La partita con questo codice: undefined mentre la cerca, null se non c'è (o l'app è solo locale). */
export function useGameByCode(code: string): OnlineGame | null | undefined {
  const online = getOnline();
  const [found, setFound] = useState<{ code: string; game: OnlineGame | null } | null>(null);

  useEffect(() => {
    if (!online) return;
    let alive = true;
    online
      .findGameByCode(code)
      .then((game) => alive && setFound({ code, game }))
      .catch(() => alive && setFound({ code, game: null }));
    return () => {
      alive = false;
    };
  }, [online, code]);

  if (!online) return null;
  return found?.code === code ? found.game : undefined;
}
