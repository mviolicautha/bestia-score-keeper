"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Quello che l'app ha già letto, tenuto da una pagina all'altra: tornando su una pagina si vede subito com'era, e intanto
 * i dati si rileggono. Senza, ogni pagina ripartirebbe vuota a ogni passaggio.
 *
 * Ogni dato ha una chiave, uguale per tutte le pagine che lo usano. Quelli di ON_DISK restano anche a app chiusa.
 */

/** Le poche cose che si vedono appena si apre l'app. Devono essere JSON puro (niente Set, Map o Date). */
const ON_DISK: ReadonlySet<string> = new Set(["account", "album", "biliardo:incontri", "compagnie", "home"]);
/** Il numero va aumentato se cambia la forma di uno di questi dati: quelli vecchi si buttano. */
const PREFIX = "bestia:visto:1:";

const values = new Map<string, unknown>();
const listeners = new Set<() => void>();
/** Dopo l'uscita dall'account: una risposta in ritardo non deve rimettere sul telefono i dati di chi è uscito. */
let sealed = false;

const emit = () => listeners.forEach((fn) => fn());

/** L'ultimo valore visto; undefined se non c'è. */
export function recall<T>(key: string): T | undefined {
  if (!values.has(key) && ON_DISK.has(key) && typeof window !== "undefined") {
    let found: unknown;
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      found = raw === null ? undefined : JSON.parse(raw);
    } catch {
      /* storage bloccato o rovinato: si rilegge dalla rete */
    }
    values.set(key, found);
  }
  return values.get(key) as T | undefined;
}

export function keep<T>(key: string, value: T): void {
  const before = recall<T>(key);
  if (Object.is(before, value)) return;
  if (ON_DISK.has(key)) {
    // riletto uguale: resta lo stesso oggetto, così chi lo usa non riparte da capo
    const text = JSON.stringify(value);
    if (before !== undefined && JSON.stringify(before) === text) return;
    try {
      if (!sealed) window.localStorage.setItem(PREFIX + key, text);
    } catch {
      /* spazio esaurito o storage bloccato: resta valido finché l'app è aperta */
    }
  }
  values.set(key, value);
  emit();
}

function wipeDisk() {
  try {
    for (const key of ON_DISK) window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* storage bloccato: non c'era niente */
  }
}

/** Dimentica tutto: l'account è un altro. */
export function forgetKept(): void {
  values.clear();
  if (typeof window !== "undefined") wipeDisk();
  emit();
}

/** Come forgetKept, ma prima di ricaricare la pagina: lo schermo resta com'è e sul telefono non si scrive più. */
export function sealKept(): void {
  sealed = true;
  wipeDisk();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Come useState, ma il valore resta cambiando pagina ed è lo stesso per tutti quelli che usano la chiave.
 * `empty` è quello che si vede finché non c'è niente: sempre lo stesso oggetto, non uno nuovo a ogni giro.
 */
export function useKept<T>(key: string, empty: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => recall<T>(key),
    () => undefined,
  );
  const set = useCallback((next: T) => keep(key, next), [key]);
  return [value === undefined ? empty : value, set];
}
