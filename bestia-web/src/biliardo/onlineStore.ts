import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { isEmpty, normalize, type CharacterConfig } from "@/lib/avatar/catalog";
import { callFriends } from "@/lib/avvisi";
import { keep, recall } from "@/lib/kept";
import { normalizeCode } from "@/lib/online";
import { onWake } from "@/lib/resilience";
import { ensureUser } from "@/lib/supabase";
import type { BiliardoEvent, StartedEvent } from "./engine";
import { matchOf, TITLE_MAX, type Match } from "./incontro";
import { ConflictError, SeatTakenError, type BiliardoStore, type ChatMessage, type FinishedGame, type GameInfo, type GroupTable, type Snapshot } from "./store";

type DbError = { message: string; code?: string };
interface Row {
  id: string;
  code: string;
  title: string;
  /** null se chi l'ha creata ha eliminato l'account. */
  master_id: string | null;
  group_id: string | null;
  event_count: number;
  ended: boolean;
  updated_at: string;
}

/** Il database non ha (ancora) le tabelle del biliardo: 0026_biliardo.sql non eseguito. */
export const isMissingTable = (e: DbError) => ["PGRST205", "42P01"].includes(e.code ?? "") || /could not find the table|relation .* does not exist/i.test(e.message);

/** Se il tempo reale non arriva, ogni quanto si controlla: qui si aspetta il tiro dell'altro. */
const POLL_MS = 5_000, CHAT_POLL_MS = 10_000;
/** I messaggi che si leggono: i più vecchi non servono più. */
const CHAT_LAST = 60;
const PAGE = 1000; // il massimo di righe che Supabase restituisce in una volta
const CHUNK = 40; // partite per richiesta: gli id finiscono nell'indirizzo

/** Gli incontri già letti, per partita: `n` è quanti eventi aveva. Finché non ne arrivano altri non si riscaricano. */
type Read = Record<string, { n: number; match: Match | null }>;
const READ = "biliardo:incontri", READ_MAX = 400;

const MESSAGES: Record<string, string> = {
  not_yours: "Quel giocatore tira dal suo telefono",
  not_seated: "Prima scegli chi sei",
  ended: "La partita è finita",
  not_member: "Non fai parte di questa compagnia",
  no_name: "Per scrivere serve un posto al tavolo o un account",
  too_fast: "Un attimo: troppi messaggi di fila",
  not_in_group: "Uno dei giocatori non è più nella compagnia: riapri «Nuova partita»",
};

function check<T>(res: { data: T; error: DbError | null }): T {
  if (!res.error) return res.data;
  if (res.error.message.includes("conflict")) throw new ConflictError("La partita è andata avanti: riprova");
  const known = Object.keys(MESSAGES).find((k) => res.error!.message.includes(k));
  throw new Error(known ? MESSAGES[known] : "Connessione non riuscita: riprova");
}

/** Partite condivise su Supabase: ognuno tira dal suo telefono, la TV guarda. */
export class OnlineStore implements BiliardoStore {
  readonly online = true;
  constructor(private readonly sb: SupabaseClient, private readonly user: () => Promise<string> = () => ensureUser()) {}

  private info = (r: Row, me: string): GameInfo => ({ id: r.id, code: r.code, title: r.title, updatedAt: r.updated_at, ended: r.ended, mine: r.master_id === me, groupId: r.group_id });

  async list() {
    const me = await this.user();
    const rows = check(await this.sb.from("biliardo_games").select("*").order("updated_at", { ascending: false }).limit(50)) as Row[];
    if (rows.length === 0) return [];
    // nell'elenco ci sono anche le partite delle mie compagnie in cui non gioco
    const seats = check(await this.sb.from("biliardo_seats").select("game_id").eq("profile_id", me).in("game_id", rows.map((r) => r.id))) as { game_id: string }[];
    const seated = new Set(seats.map((s) => s.game_id));
    const matches = await this.matches(rows);
    return rows.map((r) => ({ ...this.info(r, me), playing: seated.has(r.id), match: matches[r.id]?.match }));
  }

  /** Chi gioca e com'è andata, per ogni partita. Se non si riesce a leggerli l'elenco si vede lo stesso, con i titoli. */
  private async matches(rows: Row[]): Promise<Read> {
    const known = recall<Read>(READ) ?? {}, stale = rows.filter((r) => known[r.id]?.n !== r.event_count), found: Read = {};
    const chunks = Array.from({ length: Math.ceil(stale.length / CHUNK) }, (_, i) => stale.slice(i * CHUNK, (i + 1) * CHUNK));
    await Promise.all(
      chunks.map(async (chunk) => {
        const events = new Map<string, BiliardoEvent[]>(chunk.map((r) => [r.id, []]));
        const list = await this.all<{ game_id: string; event: BiliardoEvent }>((a, b) =>
          this.sb.from("biliardo_events").select("game_id, seq, event").in("game_id", [...events.keys()]).order("game_id").order("seq").range(a, b),
        );
        for (const e of list) events.get(e.game_id)?.push(e.event);
        for (const [id, all] of events) found[id] = { n: all.length, match: matchOf(all) };
      }),
    ).catch(() => null);
    if (stale.length === 0) return known;
    // le ultime lette in fondo: se sono troppe si dimenticano le prime
    const now = Object.entries({ ...recall<Read>(READ), ...found });
    keep<Read>(READ, Object.fromEntries(now.slice(-READ_MAX)));
    return { ...known, ...found };
  }

  async create(title: string, event: StartedEvent, group?: GroupTable | null) {
    const me = await this.user();
    const res = await this.sb.rpc("biliardo_create", { p_title: title.slice(0, TITLE_MAX), p_event: event, p_group: group?.groupId ?? null, p_members: group?.members ?? {} });
    const row = check(res) as Row;
    if (group) void callFriends({ kind: "biliardo", id: row.id });
    return this.info(row, me);
  }

  async groupGames(groupId: string) {
    const me = await this.user();
    const res = await this.sb.from("biliardo_games").select("*").eq("group_id", groupId).order("updated_at", { ascending: false });
    const rows = check(res) as Row[], matches = await this.matches(rows);
    return rows.map((r) => ({ ...this.info(r, me), match: matches[r.id]?.match }));
  }

  async remove(id: string) {
    await this.user();
    check(await this.sb.from("biliardo_games").delete().eq("id", id));
  }

  async open(code: string) {
    await this.user();
    return check(await this.sb.rpc("biliardo_open", { p_code: normalizeCode(code) })) as string | null;
  }

  /** Gli eventi non cambiano mai: si scaricano solo quelli dopo `from`. */
  private async events(id: string, from: number): Promise<BiliardoEvent[]> {
    const rows = await this.all<{ event: BiliardoEvent }>((a, b) => this.sb.from("biliardo_events").select("seq, event").eq("game_id", id).gt("seq", from).order("seq").range(a, b));
    return rows.map((r) => r.event);
  }

  /** I personaggi dei profili. Se non arrivano la partita va avanti lo stesso. */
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
        this.sb.from("biliardo_games").select("*").eq("id", id).maybeSingle(),
        this.sb.from("biliardo_seats").select("player_id, profile_id").eq("game_id", id),
      ]);
      const row = check(game) as Row | null;
      if (!row) return null;
      const taken = check(seats) as { player_id: string; profile_id: string }[];
      const have = known?.game.id === id && known.events.length <= row.event_count ? known.events : [];
      const events = have.length === row.event_count ? have : [...have, ...(await this.events(id, have.length))];
      // tra una lettura e l'altra può essere arrivato un tiro: si rilegge
      if (events.length !== row.event_count && attempt < 3) continue;
      return {
        game: this.info(row, me),
        events,
        seats: taken.map((s) => s.player_id),
        mySeat: taken.find((s) => s.profile_id === me)?.player_id ?? null,
        faces: await this.faces(taken),
      };
    }
  }

  async play(id: string, event: BiliardoEvent, expected: number, ended: boolean) {
    check(await this.sb.rpc("biliardo_play", { p_game: id, p_event: event, p_expected: expected, p_ended: ended }));
  }

  async claim(id: string, playerId: string, character?: CharacterConfig | null) {
    const me = await this.user();
    const { error } = await this.sb.from("biliardo_seats").insert({ game_id: id, player_id: playerId, profile_id: me });
    if (error?.code === "23505") throw new SeatTakenError("Questo giocatore è già collegato a un altro telefono");
    check({ data: null, error });
    if (isEmpty(character)) return;
    // il personaggio dell'account non si tocca: quello del telefono serve solo a chi non ne ha
    const { data, error: unread } = await this.sb.from("profiles").select("character").eq("id", me).maybeSingle();
    if (!unread && isEmpty((data as { character: CharacterConfig | null } | null)?.character))
      await this.saveCharacter(character!).catch(() => null);
  }

  async saveCharacter(character: CharacterConfig | null) {
    const me = await this.user();
    check(await this.sb.from("profiles").upsert({ id: me, character, updated_at: new Date().toISOString() }));
  }

  async release(id: string, playerId: string) {
    await this.user();
    check(await this.sb.from("biliardo_seats").delete().eq("game_id", id).eq("player_id", playerId));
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
    const links = (check(await this.sb.from("biliardo_players").select("game_id, player_id, member_id").in("game_id", ids)) as { game_id: string; player_id: string; member_id: string | null }[]).filter((l) => l.member_id);
    const memberIds = [...new Set(links.map((l) => l.member_id!))];
    const members = memberIds.length ? (check(await this.sb.from("group_members").select("id, profile_id").in("id", memberIds)) as { id: string; profile_id: string | null }[]) : [];
    return { links, profileOf: new Map(members.flatMap((m) => (m.profile_id ? [[m.id, m.profile_id] as const] : []))) };
  }

  async finished(groupId?: string): Promise<FinishedGame[]> {
    const me = await this.user();
    const rows = groupId
      ? (await this.groupGames(groupId)).filter((g) => g.ended)
      : (await this.all<Row>((a, b) => this.sb.from("biliardo_games").select("*").eq("ended", true).order("id").range(a, b))).map((r) => this.info(r, me));
    const out = new Map<string, FinishedGame>(rows.map((game) => [game.id, { game, events: [], profiles: {}, members: {}, mySeat: null }]));
    for (let i = 0; i < rows.length; i += CHUNK) {
      const ids = rows.slice(i, i + CHUNK).map((r) => r.id);
      const [list, seats, { links, profileOf }] = await Promise.all([
        this.all<{ game_id: string; event: BiliardoEvent }>((a, b) =>
          this.sb.from("biliardo_events").select("game_id, seq, event").in("game_id", ids).order("game_id").order("seq").range(a, b),
        ),
        this.all<{ game_id: string; player_id: string; profile_id: string }>((a, b) =>
          this.sb.from("biliardo_seats").select("game_id, player_id, profile_id").in("game_id", ids).order("game_id").order("player_id").range(a, b),
        ),
        this.people(ids),
      ]);
      for (const e of list) out.get(e.game_id)?.events.push(e.event);
      for (const s of seats) out.get(s.game_id)!.profiles[s.player_id] = s.profile_id;
      // il membro della compagnia vale più del telefono da cui si è giocato
      for (const l of links) {
        const g = out.get(l.game_id)!, profile = profileOf.get(l.member_id!);
        g.members[l.player_id] = l.member_id!;
        if (profile) g.profiles[l.player_id] = profile;
        else delete g.profiles[l.player_id];
      }
    }
    return [...out.values()].map((g) => ({ ...g, mySeat: Object.keys(g.profiles).find((p) => g.profiles[p] === me) ?? null }));
  }

  async chat(id: string): Promise<ChatMessage[] | null> {
    const me = await this.user();
    const res = await this.sb.from("biliardo_chat").select("id, profile_id, name, body, at").eq("game_id", id).order("id", { ascending: false }).limit(CHAT_LAST);
    // 0028_biliardo_chat.sql non eseguito: si gioca senza
    if (res.error && isMissingTable(res.error)) return null;
    const rows = check(res) as { id: number; profile_id: string; name: string; body: string; at: string }[];
    return rows.reverse().map((r) => ({ id: r.id, name: r.name, text: r.body, at: r.at, mine: r.profile_id === me }));
  }

  async say(id: string, text: string) {
    await this.user();
    check(await this.sb.rpc("biliardo_say", { p_game: id, p_text: text }));
  }

  subscribe(id: string | null, onChange: () => void) {
    if (!id) return onWake(onChange);
    return this.follow(`biliardo:${id}`, [["biliardo_games", `id=eq.${id}`], ["biliardo_seats", `game_id=eq.${id}`]], POLL_MS, onChange);
  }

  /** Su un canale suo: se la tabella non c'è ancora, la partita non ci rimette. */
  subscribeChat(id: string, onChange: () => void) {
    return this.follow(`biliardo-chat:${id}`, [["biliardo_chat", `game_id=eq.${id}`]], CHAT_POLL_MS, onChange);
  }

  /** Avvisa quando cambiano quelle righe: in tempo reale, al risveglio del telefono e comunque ogni `every` ms. */
  private follow(name: string, tables: (readonly [table: string, filter: string])[], every: number, onChange: () => void) {
    let closed = false, channel: RealtimeChannel | null = null;
    const stopWake = onWake(onChange);
    // se il tempo reale cade (Wi-Fi, standby) si aggiorna comunque
    const poll = setInterval(() => document.visibilityState === "visible" && onChange(), every);
    void (async () => {
      await this.user();
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this.sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      channel = this.sb.channel(`${name}:${Math.random().toString(36).slice(2)}`);
      for (const [table, filter] of tables) channel.on("postgres_changes", { event: "*", schema: "public", table, filter }, onChange);
      channel.subscribe((status) => status === "SUBSCRIBED" && onChange());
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
