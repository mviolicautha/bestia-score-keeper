import type { SupabaseClient } from "@supabase/supabase-js";
import { ensureUser, getSupabase, isSupabaseConfigured } from "./supabase";

/**
 * Le uscite pubblicate a mano dal custode (0021_natale_in_bestia.sql). Per ora una sola:
 * "Natale in Bestia". Senza la migrazione non è pubblicata e nessuno può pubblicarla: resta
 * l'uscita automatica (WRAPPED_OPENS).
 */
export const WRAPPED_RELEASE = "natale-in-bestia-2026";
const CHANNEL = "uscite";
const EVENT = "pubblicata";

const missing = (e: { code?: string }) => ["PGRST202", "PGRST205", "42P01", "42883"].includes(e.code ?? "");

export class ReleaseService {
  private listeners = new Set<() => void>();
  constructor(
    private readonly sb: SupabaseClient,
    private readonly user: () => Promise<string> = () => ensureUser(sb),
  ) {}

  /** È già stata pubblicata a mano? */
  async isPublished(id = WRAPPED_RELEASE): Promise<boolean> {
    await this.user();
    const { data, error } = await this.sb.from("releases").select("published_at").eq("id", id).maybeSingle();
    if (error) {
      if (missing(error)) return false;
      throw new Error(error.message);
    }
    return !!(data as { published_at: string | null } | null)?.published_at;
  }

  /** Tocca a me pubblicarla? (vero solo per il custode, finché non è uscita) */
  async canPublish(id = WRAPPED_RELEASE): Promise<boolean> {
    await this.user();
    const { data, error } = await this.sb.rpc("can_publish_release", { p_id: id });
    if (error) {
      if (missing(error)) return false;
      throw new Error(error.message);
    }
    return data === true;
  }

  async publish(id = WRAPPED_RELEASE): Promise<void> {
    await this.user();
    const { error } = await this.sb.rpc("publish_release", { p_id: id });
    if (error) throw new Error(error.message.includes("not_keeper") ? "Non tocca a te pubblicarlo (o è già uscito)." : error.message);
    this.listeners.forEach((fn) => fn());
    // l'avviso è solo una spinta: chi lo perde lo vede tornando sull'app
    await this.sb
      .channel(CHANNEL)
      .httpSend(EVENT, { id }, { timeout: 5000 })
      .catch(() => undefined);
  }

  /** Avvisa quando esce, da questo telefono o da un altro. */
  watch(fn: () => void): () => void {
    this.listeners.add(fn);
    const channel = this.sb.channel(CHANNEL).on("broadcast", { event: EVENT }, fn).subscribe();
    return () => {
      this.listeners.delete(fn);
      void this.sb.removeChannel(channel);
    };
  }
}

let service: ReleaseService | null = null;
export function getReleases(): ReleaseService | null {
  if (!isSupabaseConfigured) return null;
  service ??= new ReleaseService(getSupabase());
  return service;
}
