"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot, ChevronRight, KeyRound, Plus, Trash2, Tv, X } from "lucide-react";
import { formatCents, parseEuroToCents } from "@/engine/money";
import { GameSwitch } from "@/components/GameSwitch";
import { Button, Sheet } from "@/components/Sheet";
import { Avatar, ConfirmDialog, type ConfirmRequest } from "@/components/ui";
import { isEmpty, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey, getCharacter } from "@/lib/avatar/store";
import { getGroups, type GroupDetail, type GroupSummary } from "@/lib/groups";
import { useKept } from "@/lib/kept";
import { normalizeCode } from "@/lib/online";
import { GAME_CODE_LENGTH } from "@/lib/tvLink";
import { tableNameOf, useAccount } from "@/lib/useAccount";
import { DECK_SIZE, MAX_PLAYERS, MIN_PLAYERS, RAISES, SPLITS, deal, isValidRaises, maxHandSize, replay, type Split } from "@/mercante/engine";
import { SplitPicker } from "@/mercante/SplitPicker";
import { Card } from "@/mercante/Card";
import { euroText, field } from "@/mercante/parts";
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

const NO_GROUPS: GroupSummary[] = [];

export default function MercanteHome() {
  const { games, online, error, remove } = useMercanteGames();
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const router = useRouter();
  const { account } = useAccount();
  const registered = !!account?.username;
  const [groups, setGroups] = useKept<GroupSummary[]>("compagnie", NO_GROUPS);
  /** La compagnia da cui si arriva con "Nuova partita". */
  const [wanted, setWanted] = useState("");

  useEffect(() => {
    const service = getGroups();
    if (!service || !registered) return;
    let alive = true;
    service.listMine().then(
      (list) => {
        if (!alive) return;
        setGroups(list);
        const id = new URLSearchParams(window.location.search).get("compagnia");
        if (id && list.some((g) => g.id === id)) {
          setWanted(id);
          setCreating(true);
        }
        // tolto dall'indirizzo: tornando indietro dalla partita creata non si riapre il modulo
        if (id) router.replace("/mercante", { scroll: false });
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [registered, router, setGroups]);

  const askDelete = (g: GameInfo) =>
    setConfirm({
      title: "Eliminare la partita?",
      message: `"${g.title}" verrà eliminata per tutti${g.ended ? ", anche dalle statistiche" : ""}. Non si può annullare.`,
      confirmLabel: "Elimina",
      danger: true,
      onConfirm: () => void remove(g.id),
    });

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <GameSwitch current="mercante" page="partite" className="mb-5" />
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Mercante in Fiera</p>
      <h1 className="text-2xl font-black leading-tight">Partite</h1>
      <div aria-hidden className="relative mx-auto mb-8 mt-5 h-44 w-72">
        {FAN.map((card, i) => (
          <span key={card} className="absolute left-1/2 top-3 -ml-12 w-24 origin-[50%_190%]" style={{ transform: `rotate(${(i - 2) * 13}deg)` }}>
            <Card card={card} />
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
      <Link href="/mercante/prova" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-2xl font-bold text-gold-400 transition hover:bg-white/5">
        <Bot size={18} /> Fai una prova contro il computer
      </Link>
      {error && (
        <p role="alert" className="mt-4 text-center text-sm font-semibold text-loss">
          {error}
        </p>
      )}

      {games?.length === 0 && <p className="mt-10 text-center text-white/45">Nessuna partita ancora.</p>}
      {[
        { title: "In corso", list: games?.filter((g) => !g.ended) ?? [] },
        { title: "Finite", list: games?.filter((g) => g.ended) ?? [] },
      ].map(
        ({ title, list }) =>
          list.length > 0 && (
            <section key={title} aria-label={title} className="mt-7">
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-white/40">{title}</h2>
              <ul className="space-y-2">
                {list.map((g) => (
                  <GameRow key={g.id} game={g} group={groups.find((x) => x.id === g.groupId)?.name} onDelete={() => askDelete(g)} />
                ))}
              </ul>
            </section>
          ),
      )}
      {games?.some((g) => g.ended) && (
        <Link href="/mercante/statistiche" className="mt-3 flex items-center justify-between rounded-2xl bg-night-800 px-4 py-3 text-sm font-semibold ring-1 ring-white/5 hover:bg-night-700">
          <span>📊 Le tue statistiche del Mercante</span>
          <ChevronRight size={18} className="text-white/30" />
        </Link>
      )}

      <p className="mt-10 text-center text-xs text-white/35">
        {online === false && "Le partite sono salvate solo su questo dispositivo: telefoni e TV non si collegano. "}
        L&apos;app fa da banco e tiene i conti: non gestisce denaro né pagamenti. Le figure sono parole della Val di Chiana, disegnate apposta per questa app.
      </p>

      <Sheet open={creating} onClose={() => setCreating(false)} title="Nuova partita">
        <NewGame groups={groups} initialGroup={wanted} />
      </Sheet>
      <Sheet open={joining} onClose={() => setJoining(false)} title="Entra con il codice">
        <JoinForm />
      </Sheet>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </main>
  );
}

function GameRow({ game: g, group, onDelete }: { game: GameInfo; group: string | undefined; onDelete: () => void }) {
  return (
    <li className={`relative rounded-2xl bg-night-800 ring-1 ${g.ended ? "ring-white/5" : "ring-gold-400/30"}`}>
      <Link href={g.mine ? `/mercante/${g.id}` : `/mercante/g/${g.code}`} className="block p-4 pr-12">
        <span className="block truncate text-lg font-bold">{g.title}</span>
        <span className="block truncate text-xs text-white/50">
          {group && `${group} · `}
          {g.mine ? "Conduci tu" : g.playing === false ? "Guarda" : "Le tue carte"} · codice <span className="font-mono">{g.code}</span>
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

/** La faccina di un giocatore; `look` è quella del mio profilo, se il giocatore sono io. */
function Faced({ name, seat, look }: { name: string; seat: number; look?: CharacterConfig | null }) {
  return (
    <CharacterOverrides value={isEmpty(look) ? {} : { [characterKey(name)]: look! }}>
      <Avatar name={name} seat={seat} size="sm" />
    </CharacterOverrides>
  );
}

function NewGame({ groups, initialGroup }: { groups: GroupSummary[]; initialGroup: string }) {
  const router = useRouter();
  const defaultTitle = `Mercante del ${new Date().toLocaleDateString("it-IT")}`;
  const [title, setTitle] = useState("");
  /** Gli altri, più chi conduce se non ha un account (e quindi non sappiamo chi è). */
  const [others, setPlayers] = useState<string[]>(lastPlayers);
  /** Chi conduce gioca sempre, a meno che non si tolga. */
  const [leftOut, setLeftOut] = useState(false);
  const [name, setName] = useState("");
  const { account } = useAccount();
  const same = (a: string, b: string | null | undefined) => a.trim().toLowerCase() === b?.trim().toLowerCase();
  const [error, setError] = useState<string | null>(null);
  const [groupId, setGroupId] = useState(initialGroup);
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  useEffect(() => {
    if (!groupId) return;
    let alive = true;
    getGroups()
      ?.get(groupId)
      .then(
        (g) => alive && setDetail(g),
        () => alive && setError("Non riesco a leggere la compagnia: riprova"),
      );
    return () => {
      alive = false;
    };
  }, [groupId]);
  const group = detail?.id === groupId ? detail : null;
  // nella compagnia ognuno ha il nome che usa lì, che può non essere quello dell'account
  const myName = group?.me?.name ?? tableNameOf(account);
  const players = myName && !leftOut && !others.some((p) => same(p, myName)) && others.length < MAX_PLAYERS ? [myName, ...others] : others;
  const memberOf = (n: string) => group?.members.find((m) => same(n, m.name));
  const lookOf = (n: string) => memberOf(n)?.character ?? (same(n, myName) ? account?.character : null);
  const [entry, setEntry] = useState("5");
  const [hand, setHand] = useState(3);
  const [split, setSplit] = useState<Split>([...SPLITS.equilibrato.split]);
  const [fool, setFool] = useState(true);
  /** I pulsanti per rilanciare; uno lasciato vuoto non c'è. */
  const [raises, setRaises] = useState(() => RAISES.map(euroText));
  const [saving, setSaving] = useState(false);

  const entryCents = parseEuroToCents(entry);
  const maxHand = maxHandSize(players.length);
  const handSize = Math.min(hand, maxHand);
  const toSell = DECK_SIZE - handSize * players.length;

  function add(who = name) {
    const n = who.trim();
    if (!n) return;
    if (players.some((p) => p.toLowerCase() === n.toLowerCase())) return setError(`${n} c'è già`);
    if (players.length >= MAX_PLAYERS) return setError(`Al massimo ${MAX_PLAYERS} giocatori`);
    if (same(n, myName)) setLeftOut(false);
    else setPlayers([...others, n]);
    if (who === name) setName("");
    setError(null);
  }

  async function create() {
    if (entryCents === null) return setError("Scrivi quanto si paga per entrare, per esempio 5 o 2,50");
    const typed = raises.filter((r) => r.trim() !== "").map(parseEuroToCents);
    const steps = [...new Set(typed)].sort((a, b) => (a ?? 0) - (b ?? 0));
    if (!isValidRaises(steps)) return setError("Scrivi almeno un rilancio, fino a 100 €: per esempio 0,50 oppure 1");
    setSaving(true);
    try {
      const { event, secret } = deal({ players: players.map((n, i) => ({ id: `p${i}`, name: n })), entryCents, handSize, split, foolRefund: false, fool, raises: steps });
      replay([event]); // tavolo non valido: lancia prima di salvare
      const store = await getStore();
      // i personaggi creati qui viaggiano con la partita, così TV e telefoni li vedono subito
      if (store.online)
        event.characters = Object.fromEntries(
          event.players.flatMap((p) => {
            const look = memberOf(p.name)?.character ?? getCharacter(p.name);
            return look ? [[p.id, look]] : [];
          }),
        );
      const members = Object.fromEntries(event.players.flatMap((p) => (memberOf(p.name) ? [[p.id, memberOf(p.name)!.id]] : [])));
      const game = await store.create(title.trim() || defaultTitle, event, secret, group && { groupId: group.id, members });
      // chi conduce e gioca prende subito il suo posto: personaggio e statistiche sono i suoi
      // (nella compagnia ci pensa già il database, per tutti i membri con un account)
      const me = event.players.find((p) => same(p.name, myName));
      if (store.online && me && !members[me.id]) await store.claim(game.id, me.id, getCharacter(me.name)).catch(() => null);
      window.localStorage.setItem(LAST_PLAYERS, JSON.stringify(others.filter((p) => !same(p, myName))));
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

      {groups.length > 0 && (
        <>
          <label className="mt-5 block text-sm text-white/60" htmlFor="m-group">
            Compagnia
          </label>
          <select id="m-group" value={groupId} onChange={(e) => setGroupId(e.target.value)} className={field}>
            <option value="">Nessuna: partita al volo</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-white/40">{groupId ? "La vedranno tutti i membri. Chi ha un account trova le sue carte nell'app e, se ha gli avvisi accesi, riceve una notifica." : "La vede solo chi gioca o ha il codice."}</p>
        </>
      )}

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
        {players.map((p, i) => (
          <li key={p} className="flex items-center gap-2 rounded-full bg-night-600 py-1 pl-1 pr-1 text-sm font-semibold">
            <Faced name={p} seat={i} look={lookOf(p)} />
            {p}
            <button type="button" onClick={() => {
                if (same(p, myName)) setLeftOut(true);
                setPlayers(others.filter((x) => x !== p));
              }} aria-label={`Togli ${p}`} className="rounded-full p-1.5 text-white/50 hover:bg-white/10">
              <X size={14} />
            </button>
          </li>
        ))}
        {group?.members
          .filter((m) => !m.isMe && !players.some((p) => same(p, m.name)))
          .map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => add(m.name)} aria-label={`Aggiungi ${m.name}`} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-white/25 px-3 text-sm font-bold text-white/75">
                <Plus size={15} /> {m.name}
              </button>
            </li>
          ))}
        {myName && !players.some((p) => same(p, myName)) && (
          <li>
            <button type="button" onClick={() => add(myName)} className="flex h-10 items-center gap-1.5 rounded-full border border-dashed border-gold-400/60 px-3 text-sm font-bold text-gold-400">
              <Plus size={15} /> {myName} (tu)
            </button>
          </li>
        )}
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

      <fieldset className="mt-5">
        <legend className="text-sm text-white/60">Rilanci in asta (€)</legend>
        <div className="grid grid-cols-3 gap-3">
          {raises.map((r, i) => (
            <input key={i} aria-label={`Rilancio ${i + 1} (€)`} inputMode="decimal" value={r} onChange={(e) => setRaises(raises.map((x, k) => (k === i ? e.target.value : x)))} className={`${field} tabular text-center text-xl font-black text-gold-400`} />
          ))}
        </div>
        <p className="mt-1 text-xs text-white/45">Quanto aggiunge ogni pulsante all&apos;offerta più alta. Una cifra diversa si può sempre scrivere.</p>
      </fieldset>

      <p className="mb-1 mt-5 text-sm text-white/60">Premi (si possono rivedere a fine asta)</p>
      <SplitPicker
        split={split}
        onChange={setSplit}
      />
      <label className="mt-3 flex items-center gap-3 rounded-xl bg-night-900 p-3 ring-1 ring-white/10">
        <input type="checkbox" checked={fool} onChange={(e) => setFool(e.target.checked)} className="h-5 w-5 accent-gold-400" />
        <span className="text-sm">
          Premio del tonto
          <span className="block text-xs text-white/45">{fool ? "Vale 0 € e si scopre insieme al primo premio." : "Non si fa: i premi sono quattro."}</span>
        </span>
      </label>

      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-loss">
          {error}
        </p>
      )}
      {/* si aspetta di sapere chi sono: altrimenti chi conduce resterebbe fuori */}
      <Button className="mt-6 w-full" disabled={players.length < MIN_PLAYERS || saving || account === undefined || (!!groupId && !group)} onClick={() => void create()}>
        {players.length < MIN_PLAYERS ? `Servono almeno ${MIN_PLAYERS} giocatori` : "Dai le carte"}
      </Button>
    </>
  );
}
