"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound, Plus, Trash2, Tv, X } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { BackLink } from "@/components/nav";
import { Button, Sheet } from "@/components/Sheet";
import { ConfirmDialog, type ConfirmRequest } from "@/components/ui";
import { normalizeCode } from "@/lib/online";
import { GAME_CODE_LENGTH } from "@/lib/tvLink";
import { DECK_SIZE, MAX_PLAYERS, MIN_PLAYERS, SPLITS, deal, maxHandSize, replay, type Split } from "@/mercante/engine";
import { SplitPicker } from "@/mercante/SplitPicker";
import { Card } from "@/mercante/Card";
import { field } from "@/mercante/parts";
import { getStore, type GameInfo } from "@/mercante/store";
import { useMercanteGames } from "@/mercante/useMercante";

/** Il ventaglio in cima alla pagina. */
const FAN = [30, 27, 33, 38, 11];

/** I nomi dell'ultima serata, per non riscriverli. */
const LAST_PLAYERS = "mercante:giocatori";
function lastPlayers(): string[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(LAST_PLAYERS) ?? "[]");
    return Array.isArray(list) ? list.filter((n) => typeof n === "string") : [];
  } catch {
    return [];
  }
}

export default function MercanteHome() {
  const { games, online, error, remove } = useMercanteGames();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const askDelete = (g: GameInfo) =>
    setConfirm({
      title: "Eliminare la partita?",
      message: `"${g.title}" verrà eliminata per tutti. Non si può annullare.`,
      confirmLabel: "Elimina",
      danger: true,
      onConfirm: () => void remove(g.id),
    });

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <BackLink fallback="/" />
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Un altro gioco</p>
      <h1 className="text-2xl font-black leading-tight">Mercante in Fiera</h1>
      <div aria-hidden className="relative mx-auto mb-8 mt-5 h-44 w-72">
        {FAN.map((card, i) => (
          <span key={card} className="absolute left-1/2 top-3 -ml-12 w-24 origin-[50%_190%]" style={{ transform: `rotate(${(i - 2) * 13}deg)` }}>
            <Card card={card} sizes="96px" />
          </span>
        ))}
      </div>

      <Button className="flex w-full items-center justify-center gap-2 py-4 text-lg" onClick={() => setCreating(true)}>
        <Plus size={22} /> Nuova partita
      </Button>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button variant="secondary" className="flex items-center justify-center gap-2" onClick={() => setJoining(true)}>
          <KeyRound size={18} /> Ho un codice
        </Button>
        <Link href="/mercante/tv" className="flex items-center justify-center gap-2 rounded-2xl bg-night-600 px-4 py-3.5 font-bold tracking-wide transition hover:bg-night-700">
          <Tv size={18} /> Sulla TV
        </Link>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-center text-sm font-semibold text-loss">
          {error}
        </p>
      )}

      {games?.length === 0 && <p className="mt-10 text-center text-white/45">Nessuna partita ancora.</p>}
      <ul className="mt-6 space-y-3">
        {games?.map((g) => (
          <GameRow key={g.id} game={g} onDelete={() => askDelete(g)} />
        ))}
      </ul>

      <p className="mt-10 text-center text-xs text-white/35">
        {online === false && "Le partite sono salvate solo su questo dispositivo: telefoni e TV non si collegano. "}
        L&apos;app fa da banco e tiene i conti: non gestisce denaro né pagamenti. Le figure sono parole della Val di Chiana, disegnate apposta per questa app.
      </p>

      <Sheet open={creating} onClose={() => setCreating(false)} title="Nuova partita">
        <NewGame />
      </Sheet>
      <Sheet open={joining} onClose={() => setJoining(false)} title="Entra con il codice">
        <JoinForm />
      </Sheet>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </main>
  );
}

function GameRow({ game: g, onDelete }: { game: GameInfo; onDelete: () => void }) {
  return (
    <li className="relative rounded-3xl bg-night-800 ring-1 ring-white/10">
      <Link href={g.mine ? `/mercante/${g.id}` : `/mercante/g/${g.code}`} className="block p-4 pr-12">
        <span className={`text-xs font-semibold uppercase tracking-widest ${g.ended ? "text-white/40" : "text-gain"}`}>{g.ended ? "Finita" : "In corso"}</span>
        <span className="mt-1 block truncate text-lg font-bold">{g.title}</span>
        <span className="block truncate text-xs text-white/50">
          {g.mine ? "Conduci tu" : "Le tue carte"} · codice <span className="font-mono">{g.code}</span>
        </span>
      </Link>
      {g.mine && (
        <button onClick={onDelete} aria-label={`Elimina ${g.title}`} className="absolute right-2 top-2 rounded-full p-2 text-white/30 hover:bg-white/10 hover:text-red-400">
          <Trash2 size={18} />
        </button>
      )}
    </li>
  );
}

function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = normalizeCode(code).slice(0, GAME_CODE_LENGTH);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (clean.length === GAME_CODE_LENGTH) router.push(`/mercante/g/${clean}`);
      }}
    >
      <label htmlFor="m-code" className="block text-sm text-white/60">
        Codice della partita
      </label>
      <input
        id="m-code"
        autoFocus
        value={clean}
        onChange={(e) => setCode(e.target.value)}
        placeholder="KX7P2"
        autoCapitalize="characters"
        autoComplete="off"
        className={`${field} text-center font-mono text-xl uppercase tracking-[0.4em]`}
      />
      <Button type="submit" className="mt-4 w-full" disabled={clean.length !== GAME_CODE_LENGTH}>
        Entra
      </Button>
    </form>
  );
}

function NewGame() {
  const router = useRouter();
  const defaultTitle = `Mercante del ${new Date().toLocaleDateString("it-IT")}`;
  const [title, setTitle] = useState("");
  const [players, setPlayers] = useState<string[]>(lastPlayers);
  const [name, setName] = useState("");
  const [entry, setEntry] = useState("5");
  const [hand, setHand] = useState(3);
  const [split, setSplit] = useState<Split>([...SPLITS.equilibrato.split]);
  const [foolRefund, setFoolRefund] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const entryCents = parseEuroToCents(entry);
  const maxHand = maxHandSize(players.length);
  const handSize = Math.min(hand, maxHand);
  const toSell = DECK_SIZE - handSize * players.length;

  function add() {
    const n = name.trim();
    if (!n) return;
    if (players.some((p) => p.toLowerCase() === n.toLowerCase())) return setError(`${n} c'è già`);
    if (players.length >= MAX_PLAYERS) return setError(`Al massimo ${MAX_PLAYERS} giocatori`);
    setPlayers([...players, n]);
    setName("");
    setError(null);
  }

  async function create() {
    if (entryCents === null) return setError("Scrivi quanto si paga per entrare, per esempio 5 o 2,50");
    setSaving(true);
    try {
      const { event, secret } = deal({ players: players.map((n, i) => ({ id: `p${i}`, name: n })), entryCents, handSize, split, foolRefund });
      replay([event]); // tavolo non valido: lancia prima di salvare
      const store = await getStore();
      const game = await store.create(title.trim() || defaultTitle, event, secret);
      window.localStorage.setItem(LAST_PLAYERS, JSON.stringify(players));
      router.push(`/mercante/${game.id}`);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Salvataggio non riuscito");
      setSaving(false);
    }
  }

  return (
    <>
      <label className="block text-sm text-white/60" htmlFor="m-title">
        Nome della serata
      </label>
      <input id="m-title" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={defaultTitle} className={field} />

      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <label className="block text-sm text-white/60" htmlFor="m-player">
          Giocatori ({players.length})
        </label>
        <div className="mt-1 flex gap-2">
          <input id="m-player" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" autoComplete="off" className={field.replace("mt-1 ", "")} />
          <Button type="submit" variant="secondary" aria-label="Aggiungi giocatore">
            <Plus size={20} />
          </Button>
        </div>
      </form>
      <ul className="mt-2 flex flex-wrap gap-2">
        {players.map((p) => (
          <li key={p} className="flex items-center gap-1 rounded-full bg-night-600 py-1 pl-3 pr-1 text-sm font-semibold">
            {p}
            <button type="button" onClick={() => setPlayers(players.filter((x) => x !== p))} aria-label={`Togli ${p}`} className="rounded-full p-1.5 text-white/50 hover:bg-white/10">
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm text-white/60" htmlFor="m-entry">
            Ingresso a testa (€)
          </label>
          <input id="m-entry" inputMode="decimal" value={entry} onChange={(e) => setEntry(e.target.value)} className={`${field} tabular text-xl font-black text-gold-400`} />
        </div>
        <div>
          <p className="text-sm text-white/60">Carte iniziali</p>
          <div className="mt-1 flex h-[52px] items-center justify-between rounded-xl bg-night-900 px-1.5 ring-1 ring-white/10">
            <button type="button" aria-label="Meno carte iniziali" disabled={handSize <= 0} onClick={() => setHand(handSize - 1)} className="h-10 w-10 rounded-lg bg-night-600 text-lg font-bold disabled:opacity-30">
              −
            </button>
            <span className="tabular text-xl font-black text-gold-400">{handSize}</span>
            <button type="button" aria-label="Più carte iniziali" disabled={handSize >= maxHand} onClick={() => setHand(handSize + 1)} className="h-10 w-10 rounded-lg bg-night-600 text-lg font-bold disabled:opacity-30">
              +
            </button>
          </div>
        </div>
      </div>
      {players.length >= MIN_PLAYERS && entryCents !== null && (
        <p className="mt-2 text-xs text-white/45">
          Si parte con {formatCents(entryCents * players.length)} nel piatto e {toSell} carte da mettere all&apos;asta.
        </p>
      )}

      <p className="mb-1 mt-5 text-sm text-white/60">Premi (si possono rivedere a fine asta)</p>
      <SplitPicker
        split={split}
        foolRefund={foolRefund}
        onChange={(s, f) => {
          setSplit(s);
          setFoolRefund(f);
        }}
      />

      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-loss">
          {error}
        </p>
      )}
      <Button className="mt-6 w-full" disabled={players.length < MIN_PLAYERS || saving} onClick={() => void create()}>
        {players.length < MIN_PLAYERS ? `Servono almeno ${MIN_PLAYERS} giocatori` : "Dai le carte"}
      </Button>
    </>
  );
}
