import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { CharacterConfig } from "./avatar/catalog";
import { ensureUser, getSupabase, isSupabaseConfigured } from "./supabase";
import { onWake } from "./resilience";

/**
 * Giocatori che si collegano dal proprio telefono (solo con Supabase):
 * - "Sono io": un profilo prende il posto di un giocatore già al tavolo (game_seats);
 * - "Chiedo di sedermi": richiesta che il master approva scegliendo il posto (join_requests);
 * - profilo: nome e personaggio, visibili a master e TV.
 * Le regole di sicurezza del database decidono chi può fare cosa (supabase/migrations).
 */

export interface OnlineGame {
  id: string;
  code: string;
  title: string;
  masterId: string;
  /**
   * Personaggi creati dal master sul suo dispositivo, per nome (chiave di characterKey):
   * li vedono anche i telefoni e la TV. Vuoto finché non c'è 0004_personaggi_condivisi.sql.
   */
  characters?: Record<string, CharacterConfig>;
  /** Compagnia della partita (null per le partite al volo). */
  groupId?: string | null;
}

interface GameRow {
  id: string;
  code: string;
  title: string;
  master_id: string;
  characters?: Record<string, CharacterConfig> | null;
  group_id?: string | null;
}
// select("*"): funziona anche se la colonna dei personaggi non è ancora stata aggiunta
const toGame = (r: GameRow): OnlineGame => ({ id: r.id, code: r.code, title: r.title, masterId: r.master_id, characters: r.characters ?? {}, groupId: r.group_id ?? null });

export interface SeatClaim {
  playerId: string;
  profileId: string;
  /** Personaggio salvato nel profilo di chi ha preso il posto. */
  character: CharacterConfig | null;
}

/** Una partita in corso in cui sono seduto come giocatore (non come master). */
export interface PlayingGame {
  id: string;
  code: string;
  title: string;
  updatedAt: string;
  groupName: string | null;
  /** Il mio posto al tavolo. */
  playerId: string;
}

/** Una partita in diretta di una mia compagnia, che non conduco e in cui non ho un posto: la posso guardare. */
export interface GameToWatch {
  id: string;
  code: string;
  title: string;
  groupId: string;
  groupName: string | null;
}

export type RequestStatus = "pending" | "approved" | "rejected";

export interface JoinRequest {
  id: string;
  profileId: string;
  name: string;
  status: RequestStatus;
  playerId: string | null;
  createdAt: string;
}

interface RequestRow {
  id: string;
  profile_id: string;
  name: string;
  status: RequestStatus;
  player_id: string | null;
  created_at: string;
}
const toRequest = (r: RequestRow): JoinRequest => ({
  id: r.id,
  profileId: r.profile_id,
  name: r.name,
  status: r.status,
  playerId: r.player_id,
  createdAt: r.created_at,
});

function check<T>(res: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) {
    const e = new Error(`${what}: ${res.error.message}`) as Error & { code?: string };
    e.code = res.error.code;
    throw e;
  }
  return res.data;
}

/** Normalizza un codice digitato a mano: maiuscolo, senza spazi o trattini. */
export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export class OnlineService {
  constructor(
    private readonly sb: SupabaseClient,
    private readonly user: () => Promise<string>,
  ) {}

  myId() {
    return this.user();
  }

  async findGameByCode(code: string): Promise<OnlineGame | null> {
    await this.user();
    const clean = normalizeCode(code);
    const row = check(await this.sb.from("games").select("*").eq("code", clean).maybeSingle(), "Codice partita") as GameRow | null;
    if (row) return toGame(row);
    // non la vedo ancora: con il codice divento spettatore (0007_partite_compagnie.sql)
    const id = await this.watch({ p_code: clean });
    return id ? this.getGame(id) : null;
  }

  async getGame(gameId: string): Promise<OnlineGame | null> {
    await this.user();
    const read = async () => check(await this.sb.from("games").select("*").eq("id", gameId).maybeSingle(), "Partita") as GameRow | null;
    const row = (await read()) ?? ((await this.watch({ p_id: gameId })) ? await read() : null);
    return row ? toGame(row) : null;
  }

  /** Diventa spettatore di una partita aperta con codice o link. null se non esiste (o database prima di 0007). */
  private async watch(args: { p_id: string } | { p_code: string }): Promise<string | null> {
    const { data, error } = await this.sb.rpc("watch_game", args);
    if (error) {
      if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) return null;
      throw new Error(`Partita: ${error.message}`);
    }
    return (data as string | null) ?? null;
  }

  /**
   * Il master condivide i personaggi creati sul suo dispositivo. false se il database non ha
   * ancora la colonna (0004_personaggi_condivisi.sql): si vedono solo sul suo dispositivo.
   */
  async shareCharacters(gameId: string, characters: Record<string, CharacterConfig>): Promise<boolean> {
    await this.user();
    const { error } = await this.sb.from("games").update({ characters }).eq("id", gameId);
    if (!error) return true;
    if (error.code === "PGRST204" || error.code === "42703" || /characters/.test(error.message)) return false;
    throw new Error(`Personaggi: ${error.message}`);
  }

  /** Posti presi, con il personaggio del profilo di chi li ha presi. */
  async listSeats(gameId: string): Promise<SeatClaim[]> {
    await this.user();
    const seats = check(
      await this.sb.from("game_seats").select("player_id, profile_id").eq("game_id", gameId),
      "Posti",
    ) as { player_id: string; profile_id: string }[];
    if (seats.length === 0) return [];
    const profiles = check(
      await this.sb.from("profiles").select("id, character").in("id", seats.map((s) => s.profile_id)),
      "Profili",
    ) as { id: string; character: CharacterConfig | null }[];
    const byId = new Map(profiles.map((p) => [p.id, p.character]));
    return seats.map((s) => ({ playerId: s.player_id, profileId: s.profile_id, character: byId.get(s.profile_id) ?? null }));
  }

  /**
   * Partite in corso in cui ho un posto (preso con "Sono io" o come membro della compagnia) e
   * che non conduco io: quelle da master sono già nell'elenco del repository. Solo quelle mosse
   * negli ultimi giorni, così una serata mai chiusa non resta in cima per sempre.
   */
  async playingGames(days = 7): Promise<PlayingGame[]> {
    const uid = await this.user();
    // gli ultimi posti presi bastano: una partita in corso ha un posto recente, e l'elenco resta corto
    const seats = check(
      await this.sb.from("game_seats").select("game_id, player_id").eq("profile_id", uid).order("claimed_at", { ascending: false }).limit(50),
      "Posti",
    ) as {
      game_id: string;
      player_id: string;
    }[];
    if (seats.length === 0) return [];
    const since = new Date(Date.now() - days * 86_400_000).toISOString();
    const rows = check(
      await this.sb
        .from("games")
        .select("id, code, title, status, updated_at, group_id, master_id")
        .in("id", seats.map((s) => s.game_id))
        .neq("status", "ended")
        .gte("updated_at", since)
        .order("updated_at", { ascending: false }),
      "Partite",
    ) as { id: string; code: string; title: string; updated_at: string; group_id: string | null; master_id: string | null }[];
    const mine = rows.filter((r) => r.master_id !== uid);
    if (mine.length === 0) return [];
    // il nome della compagnia è un di più: se non si legge, la partita si mostra lo stesso
    const groupIds = [...new Set(mine.map((r) => r.group_id).filter((g): g is string => !!g))];
    const names = new Map<string, string>();
    if (groupIds.length > 0) {
      const { data } = await this.sb.from("groups").select("id, name").in("id", groupIds);
      for (const g of (data ?? []) as { id: string; name: string }[]) names.set(g.id, g.name);
    }
    const seatOf = new Map(seats.map((s) => [s.game_id, s.player_id]));
    return mine.map((r) => ({
      id: r.id,
      code: r.code,
      title: r.title,
      updatedAt: r.updated_at,
      groupName: r.group_id ? (names.get(r.group_id) ?? null) : null,
      playerId: seatOf.get(r.id)!,
    }));
  }

  /**
   * Le partite in diretta delle mie compagnie in cui non c'entro (né master né seduto). Solo quelle mosse
   * nelle ultime ore: una serata mai chiusa non è più in diretta.
   */
  async gamesToWatch(hours = 12): Promise<GameToWatch[]> {
    const uid = await this.user();
    const groups = check(await this.sb.from("group_members").select("group_id").eq("profile_id", uid), "Compagnie") as { group_id: string }[];
    if (groups.length === 0) return [];
    const rows = check(
      await this.sb
        .from("games")
        .select("id, code, title, group_id, master_id")
        .in("group_id", groups.map((g) => g.group_id))
        .eq("status", "in_progress")
        .gte("updated_at", new Date(Date.now() - hours * 3_600_000).toISOString())
        .order("updated_at", { ascending: false }),
      "Partite",
    ) as { id: string; code: string; title: string; group_id: string; master_id: string | null }[];
    const others = rows.filter((r) => r.master_id !== uid);
    if (others.length === 0) return [];
    const [seats, names] = await Promise.all([
      this.sb.from("game_seats").select("game_id").eq("profile_id", uid).in("game_id", others.map((r) => r.id)),
      this.sb.from("groups").select("id, name").in("id", [...new Set(others.map((r) => r.group_id))]),
    ]);
    const seated = new Set((check(seats, "Posti") as { game_id: string }[]).map((s) => s.game_id));
    // il nome della compagnia è un di più: se non si legge, la partita si mostra lo stesso
    const nameOf = new Map(((names.data ?? []) as { id: string; name: string }[]).map((g) => [g.id, g.name]));
    return others
      .filter((r) => !seated.has(r.id))
      .map((r) => ({ id: r.id, code: r.code, title: r.title, groupId: r.group_id, groupName: nameOf.get(r.group_id) ?? null }));
  }

  /** "Sono io": prendo il posto. Se è già preso da un altro, errore con code "23505". */
  async claimSeat(gameId: string, playerId: string, name: string, character?: CharacterConfig | null) {
    const uid = await this.user();
    await this.saveProfile({ displayName: name, ...(character ? { character } : {}) });
    check(await this.sb.from("game_seats").insert({ game_id: gameId, player_id: playerId, profile_id: uid }), "Posto");
  }

  /** Lascia il posto (il giocatore stesso, o il master per scollegare un telefono). */
  async releaseSeat(gameId: string, playerId: string) {
    await this.user();
    check(await this.sb.from("game_seats").delete().eq("game_id", gameId).eq("player_id", playerId), "Posto");
  }

  async saveProfile(p: { displayName?: string; character?: CharacterConfig | null }) {
    const uid = await this.user();
    const row: Record<string, unknown> = { id: uid, updated_at: new Date().toISOString() };
    if (p.displayName !== undefined) row.display_name = p.displayName.trim().slice(0, 20);
    if (p.character !== undefined) row.character = p.character;
    check(await this.sb.from("profiles").upsert(row), "Profilo");
  }

  async requestToJoin(gameId: string, name: string): Promise<JoinRequest> {
    await this.user();
    const row = check(
      await this.sb.from("join_requests").insert({ game_id: gameId, name: name.trim() }).select("*").single(),
      "Richiesta",
    ) as RequestRow;
    return toRequest(row);
  }

  /** La mia richiesta più recente per questa partita (se c'è). */
  async myRequest(gameId: string): Promise<JoinRequest | null> {
    const uid = await this.user();
    const rows = check(
      await this.sb.from("join_requests").select("*").eq("game_id", gameId).eq("profile_id", uid).order("created_at", { ascending: false }).limit(1),
      "Richiesta",
    ) as RequestRow[];
    return rows[0] ? toRequest(rows[0]) : null;
  }

  /** Richieste in attesa (le vede solo il master). */
  async pendingRequests(gameId: string): Promise<JoinRequest[]> {
    await this.user();
    const rows = check(
      await this.sb.from("join_requests").select("*").eq("game_id", gameId).eq("status", "pending").order("created_at", { ascending: true }),
      "Richieste",
    ) as RequestRow[];
    return rows.map(toRequest);
  }

  async decideRequest(id: string, status: "approved" | "rejected", playerId?: string) {
    await this.user();
    check(await this.sb.from("join_requests").update({ status, player_id: playerId ?? null }).eq("id", id), "Richiesta");
  }

  /**
   * Avvisa quando cambiano posti, richieste, profili o personaggi condivisi di questa partita.
   * Il canale si apre dopo aver passato il token: senza, le regole di sicurezza non mandano nulla.
   */
  subscribe(gameId: string, onChange: () => void): () => void {
    let closed = false;
    const channels: RealtimeChannel[] = [];
    const id = () => `${gameId}:${Math.random().toString(36).slice(2)}`;
    const stopWake = onWake(onChange);
    void (async () => {
      await this.user();
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this.sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      // Due canali separati: se una tabella non è abilitata al tempo reale, Supabase rifiuta
      // l'intero canale (pur dicendo "collegato"). I profili richiedono 0002_giocatori.sql:
      // se manca, i personaggi si aggiornano solo con posti e richieste, ma il resto funziona.
      channels.push(
        this.sb
          .channel(`online:${id()}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "game_seats", filter: `game_id=eq.${gameId}` }, onChange)
          .on("postgres_changes", { event: "*", schema: "public", table: "join_requests", filter: `game_id=eq.${gameId}` }, onChange)
          // la partita stessa: i personaggi condivisi dal master
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` }, onChange)
          .subscribe((status) => {
            if (status === "SUBSCRIBED") onChange();
          }),
        this.sb
          .channel(`profili:${id()}`)
          .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, onChange)
          .subscribe(),
      );
    })().catch(() => {
      /* offline: si vedrà lo stato al prossimo caricamento */
    });
    return () => {
      closed = true;
      stopWake();
      for (const ch of channels) void this.sb.removeChannel(ch);
    };
  }
}

let service: OnlineService | null = null;

/** null se Supabase non è configurato (app solo locale). */
export function getOnline(): OnlineService | null {
  if (service) return service;
  if (!isSupabaseConfigured) return null;
  service = new OnlineService(getSupabase(), () => ensureUser());
  return service;
}

/** Solo per i test. */
export function setOnlineForTests(s: OnlineService | null) {
  service = s;
}
