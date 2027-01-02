import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { callFriends } from "@/lib/avvisi";
import { normalizeCode } from "@/lib/online";
import { onWake } from "@/lib/resilience";
import { ensureUser } from "@/lib/supabase";
import type { MercanteEvent, PhoneEvent, Secret, StartedEvent } from "./engine";
import { ConflictError, SeatTakenError, type FinishedGame, type GameInfo, type GroupTable, type MercanteStore, type Snapshot } from "./store";

type DbError = { message: string; code?: string };
interface Row {
  id: string;
  code: string;
  title: string;
  /** null se chi conduceva ha eliminato l'account. */
  master_id: string | null;
  event_count: number;
  ended: boolean;
  updated_at: string;
  /** Manca finché non si esegue 0024_mercante_compagnie.sql. */
  group_id?: string | null;
}

/** Il database non ha (ancora) le tabelle del Mercante: 0022_mercante.sql non eseguito. */
export const isMissingTable = (e: DbError) => ["PGRST205", "42P01"].includes(e.code ?? "") || /could not find the table|relation .* does not exist/i.test(e.message);

/** Manca una funzione o una colonna: 0024_mercante_compagnie.sql non eseguito. */
const isOutdated = (e: DbError) => isMissingTable(e) || ["PGRST202", "42703", "42883"].includes(e.code ?? "");

const POLL_MS = 10_000;
const PAGE = 1000; // il massimo di righe che Supabase restituisce in una volta
const CHUNK = 40; // partite per richiesta: gli id finiscono nell'indirizzo

const MESSAGES: Record<string, string> = {
  not_master: "Solo chi conduce può farlo",
  not_seated: "Prima scegli chi sei",
  ended: "La partita è finita",
  bad_event: "Per mostrare le carte va eseguito 0025_mercante_carte_mostrate.sql (vedi SUPABASE.md)",
  not_member: "Non fai parte di questa compagnia",
  not_in_group: "Uno dei giocatori non è più nella compagnia: riapri «Nuova partita»",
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

  private info = (r: Row, me: string): GameInfo => ({ id: r.id, code: r.code, title: r.title, updatedAt: r.updated_at, ended: r.ended, mine: r.master_id === me, groupId: r.group_id ?? null });

  async list() {
    const me = await this.user();
    const rows = check(await this.sb.from("mercante_games").select("*").order("updated_at", { ascending: false }).limit(50)) as Row[];
    if (rows.length === 0) return [];
    // nell'elenco ci sono anche le partite delle mie compagnie in cui non gioco
    const seats = check(await this.sb.from("mercante_seats").select("game_id").eq("profile_id", me).in("game_id", rows.map((r) => r.id))) as { game_id: string }[];
    const seated = new Set(seats.map((s) => s.game_id));
    return rows.map((r) => ({ ...this.info(r, me), playing: seated.has(r.id) }));
  }

  async create(title: string, event: StartedEvent, secret: Secret, group?: GroupTable | null) {
    const me = await this.user();
    const base = { p_title: title.slice(0, 60), p_event: event, p_secret: secret };
    const res = await (group
      ? this.sb.rpc("mercante_create_in_group", { ...base, p_group: group.groupId, p_members: group.members })
      : this.sb.rpc("mercante_create", base));
    if (group && res.error && isOutdated(res.error)) throw new Error("Per giocare con la compagnia va eseguito 0024_mercante_compagnie.sql (vedi SUPABASE.md)");
    const row = check(res) as Row;
    if (group) void callFriends({ kind: "mercante", id: row.id });
    return this.info(row, me);
  }

  async groupGames(groupId: string) {
    const me = await this.user();
    const res = await this.sb.from("mercante_games").select("*").eq("group_id", groupId).order("updated_at", { ascending: false });
    if (res.error && isOutdated(res.error)) return [];
    return (check(res) as Row[]).map((r) => this.info(r, me));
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
    const rows = await this.all<{ event: MercanteEvent }>((a, b) => this.sb.from("mercante_events").select("seq, event").eq("game_id", id).order("seq").range(a, b));
    return rows.map((r) => r.event);
  }

  /** I personaggi dei profili. Se non arrivano la partita va avanti lo stesso, con le iniziali. */
  private async faces(taken: { player_id: string; profile_id: string }[]): Promise<Record<string, CharacterConfig>> {
    if (taken.length === 0) return {};
    const { data } = await this.sb.from("profiles").select("id, character").in("id", taken.map((s) => s.profile_id));
    const byId = new Map(((data ?? []) as { id: string; character: CharacterConfig | null }[]).map((p) => [p.id, normalize(p.character)]));
    return Object.fromEntries(taken.flatMap((s) => (isEmpty(byId.get(s.profile_id)) ? [] : [[s.player_id, byId.get(s.profile_id)!]])));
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
        faces: await this.faces(taken),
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

  async claim(id: string, playerId: string, character?: CharacterConfig | null) {
    const me = await this.user();
    const { error } = await this.sb.from("mercante_seats").insert({ game_id: id, player_id: playerId, profile_id: me });
    if (error?.code === "23505") throw new SeatTakenError();
    check({ data: null, error });
    if (isEmpty(character)) return;
    // il personaggio dell'account non si tocca: quello del telefono serve solo a chi non ne ha
    const { data, error: unread } = await this.sb.from("profiles").select("character").eq("id", me).maybeSingle();
    if (!unread && isEmpty((data as { character: CharacterConfig | null } | null)?.character)) await this.saveCharacter(character!).catch(() => null);
  }

  async release(id: string, playerId: string) {
    await this.user();
    check(await this.sb.from("mercante_seats").delete().eq("game_id", id).eq("player_id", playerId));
  }

  async saveCharacter(character: CharacterConfig | null) {
    const me = await this.user();
    check(await this.sb.from("profiles").upsert({ id: me, character, updated_at: new Date().toISOString() }));
  }

  /** Legge tutte le righe, una pagina alla volta. */
  private async all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: DbError | null }>): Promise<T[]> {
    const out: T[] = [];
    for (;;) {
      const rows = check(await page(out.length, out.length + PAGE - 1)) as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  }

  /** giocatore → membro, per partita, e l'account di ogni membro che ne ha uno. */
  private async people(ids: string[]) {
    const res = await this.sb.from("mercante_players").select("game_id, player_id, member_id").in("game_id", ids);
    if (res.error && isOutdated(res.error)) return { links: [], profileOf: new Map<string, string>() };
    const links = (check(res) as { game_id: string; player_id: string; member_id: string | null }[]).filter((l) => l.member_id);
    const memberIds = [...new Set(links.map((l) => l.member_id!))];
    const members = memberIds.length ? (check(await this.sb.from("group_members").select("id, profile_id").in("id", memberIds)) as { id: string; profile_id: string | null }[]) : [];
    return { links, profileOf: new Map(members.flatMap((m) => (m.profile_id ? [[m.id, m.profile_id] as const] : []))) };
  }

  async finished(groupId?: string): Promise<FinishedGame[]> {
    const me = await this.user();
    const rows = groupId
      ? ((await this.groupGames(groupId)).filter((g) => g.ended))
      : (await this.all<Row>((a, b) => this.sb.from("mercante_games").select("*").eq("ended", true).order("id").range(a, b))).map((r) => this.info(r, me));
    const linked = new Map<string, Record<string, string>>(rows.map((r) => [r.id, {}]));
    const events = new Map<string, MercanteEvent[]>(rows.map((r) => [r.id, []]));
    const profiles = new Map<string, Record<string, string>>(rows.map((r) => [r.id, {}]));
    for (let i = 0; i < rows.length; i += CHUNK) {
      const ids = rows.slice(i, i + CHUNK).map((r) => r.id);
      const [list, seats, { links, profileOf }] = await Promise.all([
        this.all<{ game_id: string; event: MercanteEvent }>((a, b) =>
          this.sb.from("mercante_events").select("game_id, seq, event").in("game_id", ids).order("game_id").order("seq").range(a, b),
        ),
        this.all<{ game_id: string; player_id: string; profile_id: string }>((a, b) =>
          this.sb.from("mercante_seats").select("game_id, player_id, profile_id").in("game_id", ids).order("game_id").order("player_id").range(a, b),
        ),
        this.people(ids),
      ]);
      for (const e of list) events.get(e.game_id)?.push(e.event);
      for (const s of seats) profiles.get(s.game_id)![s.player_id] = s.profile_id;
      // il membro della compagnia vale più del telefono da cui si è giocato
      for (const l of links) {
        linked.get(l.game_id)![l.player_id] = l.member_id!;
        const profile = profileOf.get(l.member_id!);
        if (profile) profiles.get(l.game_id)![l.player_id] = profile;
        else delete profiles.get(l.game_id)![l.player_id];
      }
    }
    return rows.map((r) => {
      const seats = profiles.get(r.id)!;
      return { game: r, events: events.get(r.id)!, profiles: seats, members: linked.get(r.id)!, mySeat: Object.keys(seats).find((p) => seats[p] === me) ?? null };
    });
  }

  subscribe(id: string | null, onChange: () => void) {
    if (!id) return onWake(onChange);
    let closed = false;
    const channels: RealtimeChannel[] = [];
    const stopWake = onWake(onChange);
    // se il tempo reale cade (Wi-Fi, standby) la partita si aggiorna comunque
    const poll = setInterval(() => document.visibilityState === "visible" && onChange(), POLL_MS);
    void (async () => {
      await this.user();
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this.sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      const key = `${id}:${Math.random().toString(36).slice(2)}`;
      const game = this.sb
        .channel(`mercante:${key}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "mercante_games", filter: `id=eq.${id}` }, onChange)
        .on("postgres_changes", { event: "*", schema: "public", table: "mercante_seats", filter: `game_id=eq.${id}` }, onChange)
        .subscribe((status) => status === "SUBSCRIBED" && onChange());
      // canale a parte, come nella Bestia: se i profili non sono in tempo reale il resto funziona
      const faces = this.sb.channel(`mercante-profili:${key}`).on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, onChange).subscribe();
      channels.push(game, faces);
    })().catch(() => {
      /* offline: ci pensa il controllo periodico */
    });
    return () => {
      closed = true;
      clearInterval(poll);
      stopWake();
      for (const c of channels) void this.sb.removeChannel(c);
    };
  }
}
