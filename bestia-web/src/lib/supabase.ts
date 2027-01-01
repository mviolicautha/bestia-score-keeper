import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Collegamento a Supabase. Attivo solo se ci sono le due variabili d'ambiente
 * (vedi SUPABASE.md); altrimenti l'app salva tutto in locale come prima.
 *
 * La chiave "anon" è pubblica per progetto: la sicurezza la fanno le regole RLS
 * del database (supabase/migrations). La chiave "service role" non va mai qui.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

/** Oltre questo tempo (ms) il rinnovo dell'accesso è perso. */
const RENEW_MS = 10_000;
/**
 * L'accesso si rinnova ogni ora, e intanto tutte le altre richieste aspettano. Se il telefono cambia rete proprio in quel
 * momento la risposta può non arrivare mai: senza un limite l'app resterebbe ferma finché non la si riapre. Scaduto il
 * tempo Supabase riprova da solo, e l'accesso resta. Le altre richieste passano come sono.
 */
export const patientFetch = (real: typeof fetch): typeof fetch => (url, init) => {
  if (!String(url instanceof Request ? url.url : url).includes("/auth/v1/token")) return real(url, init);
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), RENEW_MS);
  return real(url, { ...init, signal: stop.signal }).finally(() => clearTimeout(timer));
};

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!url || !anonKey) throw new Error("Supabase non configurato (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).");
  if (!client) client = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true }, global: { fetch: patientFetch((...a) => fetch(...a)) } });
  return client;
}

let session: Promise<string> | null = null;

/**
 * Id dell'utente collegato. Chi apre l'app la prima volta entra come ospite anonimo
 * (nessuna registrazione): il telefono si ricorda di lui. Più avanti potrà collegare
 * un account (email, Google, Apple) mantenendo lo stesso id.
 */
export function ensureUser(sb: SupabaseClient = getSupabase()): Promise<string> {
  if (!session) {
    session = (async () => {
      const { data } = await sb.auth.getSession();
      if (data.session) return data.session.user.id;
      const { data: anon, error } = await sb.auth.signInAnonymously();
      if (error || !anon.user) throw new Error(`Accesso come ospite non riuscito: ${error?.message ?? "nessun utente"}`);
      return anon.user.id;
    })().catch((e) => {
      session = null; // al prossimo tentativo si riprova
      throw e;
    });
  }
  return session;
}
