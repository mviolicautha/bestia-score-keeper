/**
 * Le pagine visitate in questa scheda, per un tasto "indietro" che torna davvero da dove si
 * è arrivati (prima ogni pagina tornava a un genitore fisso, anche se non ci si era passati).
 *
 * Si tiene in sessionStorage: sopravvive a un ricaricamento, ma una scheda nuova (un link
 * aperto da WhatsApp, un QR) parte vuota e il tasto usa il genitore di riserva.
 */

const KEY = "bestia:nav-stack";
const MAX = 30;
/** Pagine di passaggio (codice partita, invito compagnia, codice TV): non si torna lì. */
const TRANSIENT = /^\/(g|c|t)\//;

let stack: string[] = [];
let snapshot = "";
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(saved)) stack = saved.filter((p): p is string => typeof p === "string").slice(-MAX);
  } catch {
    /* storage non disponibile: si riparte da zero */
  }
  snapshot = stack.join("\n");
}

function commit(next: string[]) {
  stack = next.slice(-MAX);
  snapshot = stack.join("\n");
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stack));
  } catch {
    /* storage non disponibile */
  }
  listeners.forEach((l) => l());
}

/** Da chiamare a ogni cambio di pagina (lo fa NavTracker nel layout). */
export function visit(path: string) {
  load();
  const n = stack.length;
  if (stack[n - 1] === path) return;
  if (stack[n - 2] === path) commit(stack.slice(0, -1)); // tornato indietro
  else if (n > 0 && TRANSIENT.test(stack[n - 1])) commit([...stack.slice(0, -1), path]);
  else commit([...stack, path]);
}

export function subscribeNav(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function navSnapshot(): string {
  load();
  return snapshot;
}

/**
 * La pagina da cui si è arrivati a `current`, se è dentro l'app. Funziona anche prima che
 * NavTracker abbia registrato `current` (al primo disegno della pagina nuova).
 */
export function previousOf(current: string, snap: string): string | null {
  if (!snap) return null;
  const list = snap.split("\n");
  const n = list.length;
  const prev = list[n - 1] === current ? list[n - 2] : list[n - 1];
  return prev && prev !== current && !TRANSIENT.test(prev) ? prev : null;
}

/** Il nome di una pagina, per l'etichetta del tasto indietro. */
export function labelFor(path: string): string {
  if (path === "/") return "Home";
  if (path === "/bestia") return "Bestia";
  if (path === "/storico") return "Storico";
  if (path === "/compagnie") return "Compagnie";
  if (/^\/compagnie\/[^/]+\/statistiche(\/|$)/.test(path)) return "Statistiche";
  if (/^\/compagnie\/[^/]+\/vetrina\//.test(path)) return "Vetrina";
  if (/^\/compagnie\/[^/]+$/.test(path)) return "Compagnia";
  if (path === "/bustine") return "Bustine";
  if (path === "/armadietto") return "Armadietto";
  if (path === "/obiettivi") return "Obiettivi";
  if (path === "/account") return "Profilo";
  if (path === "/statistiche" || path === "/mercante/statistiche" || path === "/biliardo/statistiche") return "Statistiche";
  if (path === "/mercante") return "Mercante";
  if (path === "/biliardo") return "Biliardo";
  if (path === "/sparatutto") return "Sparatutto";
  if (path === "/kart") return "Kartmucia";
  if (path === "/camucia") return "Camucia";
  if (path === "/sparatutto/gioca" || path === "/kart/gioca") return "Partita";
  if (/^\/sparatutto\/s\/[^/]+$/.test(path)) return "Stanza";
  if (/^\/(partita|gioca|guarda)\//.test(path)) return "Partita";
  if (/^\/mercante\/(g\/)?[^/]+$/.test(path) && path !== "/mercante/tv") return "Partita";
  if (/^\/biliardo\/(g\/[^/]+|prova)$/.test(path)) return "Partita";
  return "Indietro";
}

const ARIA: Record<string, string> = {
  Home: "Torna alla home",
  Bestia: "Torna alla Bestia",
  Storico: "Torna allo storico",
  Compagnie: "Torna alle compagnie",
  Compagnia: "Torna alla compagnia",
  Statistiche: "Torna alle statistiche",
  Vetrina: "Torna alla vetrina",
  Bustine: "Torna alle bustine",
  Armadietto: "Torna all'armadietto",
  Obiettivi: "Torna agli obiettivi",
  Profilo: "Torna al profilo",
  Partita: "Torna alla partita",
  Mercante: "Torna al Mercante in Fiera",
  Biliardo: "Torna al biliardo",
  Sparatutto: "Torna allo sparatutto",
  Kartmucia: "Torna a Kartmucia",
  Camucia: "Torna a Camucia",
  Stanza: "Torna alla stanza",
};

/** Etichetta per chi usa lo screen reader ("Torna alla home"). */
export const backAria = (label: string) => ARIA[label] ?? "Torna indietro";

/** Solo per i test. */
export function resetNavForTests(list: string[] = []) {
  loaded = true;
  stack = list;
  snapshot = list.join("\n");
  listeners.forEach((l) => l());
}
