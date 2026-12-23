"use client";

import { useSyncExternalStore } from "react";
import { getReleases } from "./releases";
import { WRAPPED_HOME_UNTIL, WRAPPED_OPENS } from "./wrapped";

/**
 * "Natale in Bestia" è uscito? Da solo all'ora stabilita, o prima se il custode lo pubblica a mano.
 * Chi ha l'app aperta lo vede comparire senza ricaricare.
 */
let published = false;
const listeners = new Set<() => void>();
let stop: (() => void) | null = null;

const isOpen = () => published || Date.now() >= WRAPPED_OPENS;

function start(): () => void {
  const notify = () => listeners.forEach((fn) => fn());
  // dopo l'ora di uscita il database non serve più
  const check = () => {
    if (isOpen()) return notify();
    getReleases()
      ?.isPublished()
      .then((yes) => {
        published ||= yes;
        notify();
      })
      .catch(() => undefined); // senza rete vale l'ora
  };
  const onVisible = () => document.visibilityState === "visible" && check();
  const timer = window.setInterval(notify, 30_000);
  document.addEventListener("visibilitychange", onVisible);
  const unwatch = isOpen() ? undefined : getReleases()?.watch(check);
  check();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    unwatch?.();
  };
}

/** Un solo ascolto per tutta l'app, anche se lo usano più pagine. */
function subscribe(fn: () => void) {
  listeners.add(fn);
  stop ??= start();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) {
      stop?.();
      stop = null;
    }
  };
}

const no = () => false;
export const useWrappedOpen = () => useSyncExternalStore(subscribe, isOpen, no);
/** Uscito, e ancora abbastanza fresco da stare nella pagina iniziale. */
export const useWrappedOnHome = () => useSyncExternalStore(subscribe, () => isOpen() && Date.now() < WRAPPED_HOME_UNTIL, no);
