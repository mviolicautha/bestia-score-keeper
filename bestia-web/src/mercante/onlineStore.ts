import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { normalizeCode } from "@/lib/online";
import { onWake } from "@/lib/resilience";
import { ensureUser } from "@/lib/supabase";
import type { MercanteEvent, PhoneEvent, Secret, StartedEvent } from "./engine";
import { ConflictError, SeatTakenError, type GameInfo, type MercanteStore, type Snapshot } from "./store";

type DbError = { message: string; code?: string };
interface Row {
  id: string;
  code: string;
  title: string;
  master_id: string;
  event_count: number;
  ended: boolean;
  updated_at: string;
}

/** Il database non ha (ancora) le tabelle del Mercante: 0022_mercante.sql non eseguito. */
export const isMissingTable = (e: DbError) => ["PGRST205", "42P01"].includes(e.code ?? "") || /could not find the table|relation .* does not exist/i.test(e.message);

const POLL_MS = 10_000;
const PAGE = 1000; // il massimo di righe che Supabase restituisce in una volta

const MESSAGES: Record<string, string> = {
  not_master: "Solo chi conduce può farlo",
  not_seated: "Prima scegli chi sei",
  ended: "La partita è finita",
};

function check<T>(res: { data: T; error: DbError | null }): T {
  if (!res.error) return res.data;
  if (res.error.message.includes("conflict")) throw new ConflictError();
  const known = Object.keys(MESSAGES).find((k) => res.error!.message.includes(k));
  throw new Error(known ? MESSAGES[known] : "Connessione non riuscita: riprova");
}

/** Partite condivise su Supabase: chi conduce, la TV e i telefoni vedono la stessa. */
export class OnlineStore implements MercanteStore {
  readonly online = true;
  constructor(private readonly sb: SupabaseClient, private readonly user: () => Promise<string> = () => ensureUser()) {}

  private info = (r: Row, me: string): GameInfo => ({ id: r.id, code: r.code, title: r.title, updatedAt: r.updated_at, ended: r.ended, mine: r.master_id === me });

  async list() {
    const me = await this.user();
    const rows = check(await this.sb.from("mercante_games").select("*").order("updated_at", { ascending: false }).limit(50)) as Row[];
    return rows.map((r) => this.info(r, me));
  }

  async create(title: string, event: StartedEvent, secret: Secret) {
    const me = await this.user();
    return this.info(check(await this.sb.rpc("mercante_create", { p_title: title.slice(0, 60), p_event: event, p_secret: secret })) as Row, me);
  }

  async remove(id: string) {
    await this.user();
    check(await this.sb.from("mercante_games").delete().eq("id", id));
  }

  async open(code: string) {
    await this.user();
    return check(await this.sb.rpc("mercante_open", { p_code: normalizeCode(code) })) as string | null;
  }

  private async events(id: string): Promise<MercanteEvent[]> {
    const out: MercanteEvent[] = [];
    for (;;) {
      const page = check(
        await this.sb.from("mercante_events").select("seq, event").eq("game_id", id).order("seq").range(out.length, out.length + PAGE - 1),
      ) as { event: MercanteEvent }[];
      out.push(...page.map((r) => r.event));
      if (page.length < PAGE) return out;
    }
  }

  async load(id: string, known?: Snapshot | null): Promise<Snapshot | null> {
    const me = await this.user();
    for (let attempt = 0; ; attempt++) {
      const [game, seats] = await Promise.all([
        this.sb.from("mercante_games").select("*").eq("id", id).maybeSingle(),
        this.sb.from("mercante_seats").select("player_id, profile_id").eq("game_id", id),
      ]);
      const row = check(game) as Row | null;
      if (!row) return null;
      const taken = check(seats) as { player_id: string; profile_id: string }[];
      const same = known?.game.id === id && known.game.updatedAt === row.updated_at && known.events.length === row.event_count;
      const events = same ? known.events : await this.events(id);
      // tra una lettura e l'altra può essere arrivata un'azione: si rilegge
      if (events.length !== row.event_count && attempt < 3) continue;
      const mine = row.master_id === me;
      const secret = !mine
        ? null
        : (known?.secret ?? (check(await this.sb.from("mercante_secrets").select("secret").eq("game_id", id).maybeSingle()) as { secret: Secret } | null)?.secret ?? null);
      return {
        game: this.info(row, me),
        events,
        secret,
        seats: taken.map((s) => s.player_id),
        mySeat: taken.find((s) => s.profile_id === me)?.player_id ?? null,
      };
    }
  }

  async append(id: string, events: MercanteEvent[], expected: number, ended: boolean) {
    check(await this.sb.rpc("mercante_append", { p_game: id, p_events: events, p_expected: expected, p_ended: ended }));
  }

  async undo(id: string, keep: number, expected: number) {
    check(await this.sb.rpc("mercante_undo", { p_game: id, p_keep: keep, p_expected: expected }));
  }

  async play(id: string, event: PhoneEvent) {
    check(await this.sb.rpc("mercante_play", { p_game: id, p_event: event }));
  }

  async claim(id: string, playerId: string) {
    const me = await this.user();
    const { error } = await this.sb.from("mercante_seats").insert({ game_id: id, player_id: playerId, profile_id: me });
    if (error?.code === "23505") throw new SeatTakenError();
    check({ data: null, error });
  }

  async release(id: string, playerId: string) {
    await this.user();
    check(await this.sb.from("mercante_seats").delete().eq("game_id", id).eq("player_id", playerId));
  }

  subscribe(id: string | null, onChange: () => void) {
    if (!id) return onWake(onChange);
    let closed = false;
    let channel: RealtimeChannel | null = null;
    const stopWake = onWake(onChange);
    // se il tempo reale cade (Wi-Fi, standby) la partita si aggiorna comunque
    const poll = setInterval(() => document.visibilityState === "visible" && onChange(), POLL_MS);
    void (async () => {
      await this.user();
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this.sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      channel = this.sb
        .channel(`mercante:${id}:${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "mercante_games", filter: `id=eq.${id}` }, onChange)
        .on("postgres_changes", { event: "*", schema: "public", table: "mercante_seats", filter: `game_id=eq.${id}` }, onChange)
        .subscribe((status) => status === "SUBSCRIBED" && onChange());
    })().catch(() => {
      /* offline: ci pensa il controllo periodico */
    });
    return () => {
      closed = true;
      clearInterval(poll);
      stopWake();
      if (channel) void this.sb.removeChannel(channel);
    };
  }
}
