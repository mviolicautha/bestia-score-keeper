import { createECDH, scryptSync } from "node:crypto";

/** Più corto si indovinerebbe a forza di tentativi dalla chiave pubblica. */
const MIN = 24;
let made: { from: string; keys: { publicKey: string; privateKey: string } } | null = null;

/**
 * Le chiavi con cui il sito firma gli avvisi, ricavate da AVVISI_SEGRETO: così su Vercel basta mettere una frase lunga a
 * caso, senza programmi per generarle. Cambiandola, ogni telefono riaccende gli avvisi da solo quando riapre l'app.
 */
export function pushKeys(secret = process.env.AVVISI_SEGRETO?.trim()): { publicKey: string; privateKey: string } | null {
  if (!secret || secret.length < MIN) return null;
  if (made?.from !== secret) {
    const pair = createECDH("prime256v1"), key = scryptSync(secret, "bestia:avvisi", 32);
    pair.setPrivateKey(key);
    made = { from: secret, keys: { publicKey: pair.getPublicKey("base64url"), privateKey: key.toString("base64url") } };
  }
  return made.keys;
}
