"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bot, ChevronRight, KeyRound, Plus, Trash2, Tv } from "lucide-react";
import { NewGame } from "@/biliardo/NuovaPartita";
import { field } from "@/biliardo/parti";
import { Ball } from "@/biliardo/Segnapunti";
import type { GameInfo } from "@/biliardo/store";
import { useBiliardoGames } from "@/biliardo/useBiliardo";
import { GameSwitch } from "@/components/GameSwitch";
import { Button, Sheet } from "@/components/Sheet";
import { ConfirmDialog, type ConfirmRequest } from "@/components/ui";
import { getGroups, type GroupSummary } from "@/lib/groups";
import { useKept } from "@/lib/kept";
import { normalizeCode } from "@/lib/online";
import { GAME_CODE_LENGTH } from "@/lib/tvLink";
import { useAccount } from "@/lib/useAccount";

/** Il triangolo in cima alla pagina, dalla punta. */
const RACK = [[1], [11, 5], [6, 8, 14], [9, 3, 13, 4], [2, 15, 7, 10, 12]];

const NO_GROUPS: GroupSummary[] = [];

export default function BiliardoHome() {
  const { games, online, error, remove } = useBiliardoGames();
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
        if (id) router.replace("/biliardo", { scroll: false });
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
      <GameSwitch current="biliardo" page="partite" className="mb-5" />
      <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-400">Biliardo</p>
      <h1 className="text-2xl font-black leading-tight">Partite</h1>
      <div aria-hidden className="mx-auto mb-7 mt-5 flex w-fit flex-col items-center rounded-3xl bg-[radial-gradient(circle_at_50%_30%,#2a9a68,#0f5f3f)] px-12 py-5 ring-8 ring-[#5a2c17]">
        {RACK.map((line, i) => (
          <span key={i} className={`flex ${i ? "-mt-1" : ""}`}>
            {line.map((n) => <Ball key={n} n={n} className="h-8 w-8 [&>span]:text-[0.68rem]" />)}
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
        <Link href="/biliardo/tv" className="flex items-center justify-center gap-2 rounded-2xl bg-night-600 px-4 py-3.5 font-bold tracking-wide transition hover:bg-night-700">
          <Tv size={18} /> Sulla TV
        </Link>
      </div>
      <Link href="/biliardo/prova" className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-2xl font-bold text-gold-400 transition hover:bg-white/5">
        <Bot size={18} /> Gioca contro il computer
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
        <Link href="/biliardo/statistiche" className="mt-3 flex items-center justify-between rounded-2xl bg-night-800 px-4 py-3 text-sm font-semibold ring-1 ring-white/5 hover:bg-night-700">
          <span>📊 Le tue statistiche del biliardo</span>
          <ChevronRight size={18} className="text-white/30" />
        </Link>
      )}

      <p className="mt-10 text-center text-xs text-white/35">
        {online === false && "Le partite sono salvate solo su questo dispositivo: ci si passa il telefono, e gli altri telefoni non si collegano. "}
        Si gioca a palla 8. Il biliardo ha le sue statistiche, separate da quelle degli altri giochi.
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
      <Link href={`/biliardo/g/${g.code}`} className="block p-4 pr-12">
        <span className="block truncate text-lg font-bold">{g.title}</span>
        <span className="block truncate text-xs text-white/50">
          {group && `${group} · `}
          {g.ended ? "Finita" : g.playing === false ? "Guarda" : "Torna al tavolo"} · codice <span className="font-mono">{g.code}</span>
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
        if (clean.length === GAME_CODE_LENGTH) router.push(`/biliardo/g/${clean}`);
      }}
    >
      <label htmlFor="b-code" className="block text-sm text-white/60">
        Codice della partita
      </label>
      <input
        id="b-code"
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
