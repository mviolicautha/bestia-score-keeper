import { useSyncExternalStore } from "react";
import type { Moment, Share } from "./moments";

/**
 * L'annunciatore della TV: una voce che dice i nomi nei momenti della partita ("Bestia per Luca!",
 * "Vince Giulia! 12 euro") e legge la presa in giro. Usa la sintesi vocale del browser: niente
 * file da scaricare, ma la voce dipende dal dispositivo (si sceglie la migliore italiana che c'è).
 */

/** Sceglie una variante in modo stabile (la stessa mano dice sempre la stessa frase). */
function pick(lines: string[], seed: number): string {
  return lines[Math.abs(seed) % lines.length];
}

const names = (list: Share[]) => {
  const n = list.map((s) => s.name);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} e ${n.at(-1)}`;
};

/** Un importo come si dice a voce: "12 euro e 50", "un euro", "50 centesimi". */
export function euroWords(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  const e = Math.floor(abs / 100);
  const c = abs % 100;
  const sign = cents < 0 ? "meno " : "";
  if (e === 0) return `${sign}${c === 1 ? "un centesimo" : `${c} centesimi`}`;
  const euro = e === 1 ? "un euro" : `${e} euro`;
  return `${sign}${euro}${c ? ` e ${c}` : ""}`;
}

/**
 * Rende leggibile a voce una frase scritta per lo schermo: gli importi ("+12,50 €") diventano
 * parole, le emoji spariscono.
 */
export function spoken(text: string): string {
  return text
    .replace(/([+\-\u2212]?)((?:\d{1,3}(?:\.\d{3})+)|\d+),(\d{2})[\s\u00a0\u202f]*€/g, (_, sign: string, int: string, dec: string) => {
      const cents = Number(int.replace(/\./g, "")) * 100 + Number(dec);
      const words = euroWords(cents);
      return sign === "+" ? `più ${words}` : sign ? `meno ${words}` : words;
    })
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "")
    .replace(/[“”"]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Le frasi da dire per un momento, in ordine (la voce fa una piccola pausa tra l'una e l'altra).
 * Vuoto se non c'è niente da annunciare.
 */
export function announcement(m: Moment): string[] {
  const seed = m.key;
  if (m.kind === "bestia") {
    const who = names(m.losers);
    // se la presa in giro nomina già tutti, basta il grido: i nomi arrivano subito dopo
    const tauntNamesAll = !!m.taunt && m.losers.every((l) => m.taunt!.includes(l.name));
    const intro = tauntNamesAll
      ? pick(["Bestia!", "È bestia!", "Ahia, bestia!"], seed)
      : m.losers.length > 1
        ? pick([`Bestia per ${who}!`, `${who} vanno in bestia!`], seed)
        : pick([`Bestia per ${who}!`, `${who} va in bestia!`, `${who}... è bestia!`], seed);
    return m.taunt ? [intro, spoken(m.taunt)] : [intro];
  }
  if (m.kind === "win") {
    const who = names(m.winners);
    if (m.winners.length > 1) {
      const split = `${who} si dividono ${euroWords(m.potCents)}.`;
      return m.big ? ["Piatto d'oro!", split] : [split];
    }
    const cents = m.winners[0]?.cents ?? m.potCents;
    if (m.big) return ["Piatto d'oro!", pick([`${who} si porta a casa ${euroWords(cents)}!`, `${euroWords(cents)} per ${who}!`], seed)];
    return [pick([`Vince ${who}!`, `Piatto a ${who}!`, `Prende tutto ${who}!`], seed), `${euroWords(cents)}.`];
  }
  if (m.kind === "pass") return [m.dealer ? `Mano passata. Carte a ${m.dealer}.` : "Mano passata."];
  // piatto diviso
  const n = m.hands.length;
  return n > 0 ? [`Piatto diviso: ${n} mani da ${euroWords(m.hands[0] ?? 0)}.`] : ["Piatto diviso."];
}

// --- la voce ------------------------------------------------------------------------------------

const synth = (): SpeechSynthesis | null => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

/** true se questo browser sa parlare. */
export const voiceSupported = () => synth() !== null;

/** Quel che serve di una voce per sceglierla (così si prova senza browser). */
type VoiceLike = Pick<SpeechSynthesisVoice, "name" | "lang">;

const isItalian = (v: VoiceLike) => v.lang.toLowerCase().replace("_", "-").startsWith("it");

/**
 * Quanto suona bene una voce: le "Natural" di Edge e le voci migliorate di Apple sono ottime, quella
 * di Google è discreta, le vecchie voci di sistema (Cosimo, Elsa senza "Online", eSpeak) robotiche.
 * Da GOOD_VOICE in su la voce è "buona".
 */
export function voiceScore(v: VoiceLike): number {
  const n = v.name;
  let score = 0;
  if (/natural|neural/i.test(n)) score += 10;
  if (/premium|enhanced|siri/i.test(n)) score += 8;
  if (/google/i.test(n)) score += 6;
  if (/online/i.test(n)) score += 5;
  if (/cosimo|espeak|desktop/i.test(n) || (/microsoft/i.test(n) && !/online|natural/i.test(n))) score -= 5;
  if (/^it-it$/i.test(v.lang.replace("_", "-"))) score += 1;
  return score;
}
export const GOOD_VOICE = 5;

/** Le voci italiane, dalla migliore alla peggiore. */
export function rankVoices<V extends VoiceLike>(voices: readonly V[]): V[] {
  return voices.filter(isItalian).sort((a, b) => voiceScore(b) - voiceScore(a));
}

/** Il nome da mostrare: "Microsoft Isabella Online (Natural) - Italian (Italy)" → "Isabella". */
export function shortVoiceName(name: string): string {
  const clean = name
    .replace(/\(.*?\)/g, "")
    .replace(/\s-\s.*$/, "")
    .replace(/\b(microsoft|apple|online|natural|neural|premium|enhanced|desktop)\b/gi, "")
    .trim();
  return clean || name;
}

// le voci arrivano in ritardo (e cambiano): si tengono in cache e si avvisa chi le mostra
let voicesCache: SpeechSynthesisVoice[] = [];
const voiceListeners = new Set<() => void>();
function refreshVoices() {
  const s = synth();
  voicesCache = s ? rankVoices(s.getVoices()) : [];
  voiceListeners.forEach((fn) => fn());
}
function subscribeVoices(fn: () => void) {
  const s = synth();
  voiceListeners.add(fn);
  if (s && voiceListeners.size === 1) s.addEventListener("voiceschanged", refreshVoices);
  refreshVoices();
  return () => {
    voiceListeners.delete(fn);
    if (s && voiceListeners.size === 0) s.removeEventListener("voiceschanged", refreshVoices);
  };
}
const NO_VOICES: SpeechSynthesisVoice[] = [];

/** Le voci italiane di questo dispositivo, dalla migliore (si aggiorna quando arrivano). */
export function useItalianVoices(): SpeechSynthesisVoice[] {
  return useSyncExternalStore(subscribeVoices, () => voicesCache, () => NO_VOICES);
}

/** La voce scelta per nome, se c'è ancora; altrimenti la migliore. */
function pickVoice(s: SpeechSynthesis, name?: string): SpeechSynthesisVoice | null {
  const ranked = rankVoices(s.getVoices());
  return (name && ranked.find((v) => v.name === name)) || ranked[0] || null;
}

/**
 * Da chiamare dentro un clic, come `unlock()` dei suoni: iOS fa parlare la pagina solo se la
 * prima frase parte da un tocco. Carica anche l'elenco delle voci, che arriva in ritardo.
 */
export function unlockVoice() {
  const s = synth();
  if (!s) return;
  s.getVoices();
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  s.speak(u);
}

/** Zittisce la voce (e le frasi in coda). */
export function stopVoice() {
  synth()?.cancel();
}

/** Dice le frasi una dopo l'altra, interrompendo quello che stava dicendo. `voiceName`: la voce scelta. */
export function say(lines: string[], voiceName?: string) {
  const s = synth();
  if (!s || lines.length === 0) return;
  s.cancel();
  const voice = pickVoice(s, voiceName);
  for (const text of lines) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang ?? "it-IT";
    if (voice) u.voice = voice;
    // le voci buone suonano naturali a velocità normale; le vecchie un filo più svelte
    u.rate = voice && voiceScore(voice) >= GOOD_VOICE ? 1 : 1.05;
    s.speak(u);
  }
}
