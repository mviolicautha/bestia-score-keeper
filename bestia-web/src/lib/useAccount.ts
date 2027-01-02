"use client";

import { useCallback, useEffect, useState } from "react";
import { getAccounts, type Account } from "./account";
import { forgetKept, keep, recall, sealKept, useKept } from "./kept";

/** Le letture sono numerate: una partita prima non copre quella di una partita dopo. */
let started = 0;
let shown = 0;

/**
 * L'account di questo telefono. `account` è undefined mentre carica la prima volta, null se non disponibile
 * (app solo locale o nessuna connessione). Una volta letto resta, anche riaprendo l'app: si rilegge senza farlo vedere.
 */
export function useAccount() {
  const accounts = getAccounts();
  const [known] = useKept<Account | undefined>("account", undefined);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!accounts) return;
    const mine = ++started;
    try {
      const next = await accounts.current();
      if (mine < shown) return;
      shown = mine;
      const before = recall<Account>("account");
      if (before && before.userId !== next.userId) forgetKept();
      keep("account", next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [accounts]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const account: Account | null | undefined = !accounts ? null : (known ?? (failed ? null : undefined));
  return { account, reload, accounts };
}

/** Il nome con cui questo account si siede al tavolo; null se non ne ha ancora uno. */
export const tableNameOf = (a: Account | null | undefined): string | null => a?.displayName?.trim() || a?.username || null;

/**
 * Dopo essere entrati, usciti o aver eliminato l'account si ricarica la pagina: così ogni parte
 * dell'app (partite, tempo reale, posti presi) riparte con l'utente giusto.
 */
export function restartApp(path = "/") {
  sealKept();
  window.location.assign(path);
}
