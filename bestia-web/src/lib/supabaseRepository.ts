import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { GameEvent, GameStatus } from "@/engine";
import { callFriends } from "./avvisi";
import type { GameMeta, GameRepository, StoredEvent } from "./repository";
import { isMissingFunction, onWake, SaveConflictError } from "./resilience";

/**
 * Le partite su Supabase, con la stessa interfaccia del salvataggio locale: le schermate
 * non cambiano. Solo il master scrive (le funzioni del database lo controllano);
 * TV e giocatori leggono e ricevono gli aggiornamenti in tempo reale.
 */

interface GameRow {
  id: string;
  code: string;
  title: string;
  status: GameStatus;
  created_at: string;
  updated_at: string;
  group_id?: string | null;
}
interface EventRow {
  seq: number;
  event: GameEvent;
  at: string;
}

const toMeta = (r: GameRow): GameMeta => ({
  id: r.id,
  code: r.code,
  title: r.title,
  status: r.status,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  groupId: r.group_id ?? null,
});

const GAME_COLUMNS = "id, code, title, status, created_at, updated_at, group_id";

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data;
}

export class SupabaseGameRepository implements GameRepository {
  constructor(
    private readonly sb: SupabaseClient,
    /** Restituisce l'id dell'utente, entrando come ospite se serve. */
    private readonly user: () => Promise<string>,
    /** Subito dopo il collegamento al canale Supabase può perdere qualche modifica: si ricarica di nuovo dopo questo tempo. */
    private readonly settleMs = 1500,
    /** Ogni quanto controllare se la partita è cambiata senza che sia arrivato l'avviso in tempo reale. */
    private readonly checkMs = 10_000,
    /** Dopo quanto riprovare un aggiornamento non riuscito. */
    private readonly retryMs = 2000,
  ) {}

  async listGames() {
    const uid = await this.user();
    const rows = check(
      await this.sb.from("games").select(GAME_COLUMNS).eq("master_id", uid).order("updated_at", { ascending: false }),
      "Elenco partite",
    ) as GameRow[];
    return rows.map(toMeta);
  }

  async getGame(gameId: string) {
    await this.user();
    const read = async () =>
      check(await this.sb.from("games").select(GAME_COLUMNS).eq("id", gameId).maybeSingle(), "Partita") as GameRow | null;
    // non la vedo (non sono master, né della compagnia, né seduto): ho il link, divento spettatore
    const row = (await read()) ?? ((await this.watch(gameId)) ? await read() : null);
    return row ? toMeta(row) : null;
  }

  async createGame(title: string, baseBetCents: number, groupId?: string | null) {
    await this.user();
    const args: Record<string, unknown> = { p_title: title, p_base_bet_cents: baseBetCents };
    if (groupId) args.p_group = groupId;
    const row = check(await this.sb.rpc("create_game", args), "Nuova partita") as GameRow;
    if (groupId) void callFriends({ kind: "bestia", id: row.id });
    return row.id;
  }

  async loadEvents(gameId: string): Promise<StoredEvent[]> {
    await this.user();
    const read = async () =>
      check(
        await this.sb.from("game_events").select("seq, event, at").eq("game_id", gameId).order("seq", { ascending: true }),
        "Eventi",
      ) as EventRow[];
    let rows = await read();
    // ogni partita ha almeno l'evento di avvio: se non vedo nulla, ho il link e divento spettatore
    if (rows.length === 0 && (await this.watch(gameId))) rows = await read();
    return rows.map((r) => ({ event: r.event, at: r.at }));
  }

  /**
   * Chi apre una partita dal link (TV, giocatori) diventa spettatore e da lì in poi la legge
   * (0007_partite_compagnie.sql). Una volta per partita. false se la partita non esiste o se il
   * database non ha ancora la funzione (prima di 0007 tutte le partite erano leggibili).
   */
  private watched = new Map<string, Promise<boolean>>();
  private watch(gameId: string): Promise<boolean> {
    let p = this.watched.get(gameId);
    if (!p) {
      p = (async () => {
        const { data, error } = await this.sb.rpc("watch_game", { p_id: gameId });
        if (error) {
          this.watched.delete(gameId);
          if (isMissingFunction(error)) return false;
          throw new Error(`Partita: ${error.message}`);
        }
        return !!data;
      })();
      this.watched.set(gameId, p);
    }
    return p;
  }

  async appendEvent(gameId: string, event: GameEvent, status: GameStatus, expectedCount?: number) {
    await this.save("append_event", { p_game: gameId, p_event: event, p_status: status }, expectedCount, "Salvataggio");
  }

  async removeLastEvent(gameId: string, status: GameStatus, expectedCount?: number) {
    await this.save("remove_last_event", { p_game: gameId, p_status: status }, expectedCount, "Annulla");
  }

  /** Quanti salvataggi sono partiti da qui: una lettura iniziata prima di un salvataggio è già vecchia. */
  private saves = 0;

  /** Chiama la funzione del database con il numero di eventi atteso (vedi 0003_salvataggi_sicuri.sql). */
  private async save(fn: string, args: Record<string, unknown>, expected: number | undefined, what: string) {
    await this.user();
    let res;
    try {
      res = await this.sb.rpc(fn, expected === undefined ? args : { ...args, p_expected: expected });
      // database non ancora aggiornato con lo script 0003: si salva senza il controllo
      if (res.error && expected !== undefined && isMissingFunction(res.error)) res = await this.sb.rpc(fn, args);
    } finally {
      this.saves++;
    }
    if (res.error) {
      if (/\bconflict\b/.test(res.error.message)) throw new SaveConflictError();
      throw new Error(`${what}: ${res.error.message}`);
    }
  }

  async deleteGame(gameId: string) {
    await this.user();
    check(await this.sb.from("games").delete().eq("id", gameId), "Cancellazione");
  }

  /**
   * Ogni evento aggiunto o annullato aggiorna la riga della partita (event_count):
   * si ascolta quella e si ricaricano gli eventi. Gli avvisi in tempo reale possono perdersi:
   * ogni tanto si controlla comunque la riga, altrimenti si resterebbe indietro di una mano.
   */
  subscribe(gameId: string, onChange: (events: StoredEvent[]) => void) {
    let closed = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let channel: RealtimeChannel | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let asked = 0;
    let shown = 0;
    const reload = async (): Promise<void> => {
      const n = ++asked;
      const saves = this.saves;
      try {
        const ev = await this.loadEvents(gameId);
        if (closed || n < shown) return; // è già arrivata una lettura più recente
        if (saves !== this.saves) return void reload(); // nel frattempo si è salvato: lettura vecchia
        shown = n;
        onChange(ev);
      } catch {
        // connessione persa: si riprova tra poco
        clearTimeout(retry);
        if (!closed) retry = setTimeout(() => void reload(), this.retryMs);
      }
    };

    let stamp: string | undefined;
    const check = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const { data } = await this.sb.from("games").select("updated_at").eq("id", gameId).maybeSingle();
        const now = (data as { updated_at: string } | null)?.updated_at;
        if (closed || !now || now === stamp) return;
        stamp = now;
        void reload();
      } catch {
        /* senza rete: al prossimo controllo */
      }
    }, this.checkMs);

    // al risveglio del telefono (o al ritorno della rete) si ricarica: in standby si perdono aggiornamenti
    const stopWake = onWake(() => void reload());

    void (async () => {
      // Prima la sessione, poi il canale: senza il token dell'utente il database tratta il canale
      // come anonimo e le regole di sicurezza non gli mandano gli aggiornamenti.
      await this.user();
      const { data } = await this.sb.auth.getSession();
      if (data.session) await this.sb.realtime.setAuth(data.session.access_token);
      if (closed) return;
      channel = this.sb
        // nome unico: due iscrizioni alla stessa partita (es. React in sviluppo monta due volte) non si pestano i piedi
        .channel(`game:${gameId}:${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` }, reload)
        .subscribe((status) => {
          // appena collegati (anche dopo una riconnessione) potremmo aver perso degli aggiornamenti
          if (status === "SUBSCRIBED") {
            reload();
            clearTimeout(settle);
            settle = setTimeout(reload, this.settleMs);
          }
        });
    })().catch(() => {
      /* accesso non riuscito: la pagina mostra comunque l'ultimo stato caricato */
    });

    return () => {
      closed = true;
      clearTimeout(settle);
      clearTimeout(retry);
      clearInterval(check);
      stopWake();
      if (channel) void this.sb.removeChannel(channel);
    };
  }
}
