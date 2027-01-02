/** Dove ci si incontra: un canale di Supabase con il codice della stanza. Senza Supabase, le schede dello stesso browser. */
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { ensureUser, getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import type { OpenRadio } from "./filo";

/** Non salva niente: il messaggio arriva solo a chi è collegato, come per le reazioni (src/lib/useReactions.ts). */
export function supabaseRadio(sb: SupabaseClient, user: () => Promise<string>, retryMs = 2000): OpenRadio {
  return (code, hear) => {
    let closed = false, up = false, channel: RealtimeChannel | null = null, retry: ReturnType<typeof setTimeout> | undefined;
    const again = () => {
      up = false;
      channel = null;
      if (!closed) retry = setTimeout(() => void open(), retryMs);
    };
    const open = async () => {
      try {
        await user();
        const { data } = await sb.auth.getSession();
        if (data.session) await sb.realtime.setAuth(data.session.access_token);
      } catch {
        return again();
      }
      if (closed) return;
      const ch = sb.channel(`sparatutto:${code}`);
      channel = ch;
      ch.on("broadcast", { event: "m" }, ({ payload }) => { if (typeof payload?.t === "string") hear(payload.t); }).subscribe((status) => {
        if (channel !== ch) return;
        up = status === "SUBSCRIBED";
        // Se cade la rete si ricollega da solo; non lo fa se è il server a chiudere il canale.
        if (status === "CLOSED") again();
      });
    };
    void open();
    return {
      // Finché non è nel canale channel.send() ripiegherebbe su una chiamata REST.
      get up() { return up && channel?.state === "joined" && sb.realtime.isConnected(); },
      send(t) { if (this.up) void channel!.send({ type: "broadcast", event: "m", payload: { t } }); },
      close() {
        closed = true;
        clearTimeout(retry);
        const ch = channel;
        channel = null;
        if (ch) void sb.removeChannel(ch);
      },
    };
  };
}
/** Per provare sul computer, senza Supabase: più schede dello stesso browser. */
export const tabsRadio: OpenRadio = (code, hear) => {
  const c = new BroadcastChannel(`sparatutto:${code}`);
  c.onmessage = (e) => hear(String(e.data));
  return { up: true, send: (t) => c.postMessage(t), close: () => c.close() };
};
export const canPlayOnline = isSupabaseConfigured || process.env.NODE_ENV !== "production";
export const openRadio: OpenRadio = (code, hear) => (isSupabaseConfigured ? supabaseRadio(getSupabase(), () => ensureUser()) : tabsRadio)(code, hear);
