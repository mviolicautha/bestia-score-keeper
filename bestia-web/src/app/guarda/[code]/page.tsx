"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, Eye, Share2 } from "lucide-react";
import { formatCents, type GameState } from "@/engine";
import { useGame } from "@/lib/useGame";
import { useGameByCode } from "@/lib/useGameByCode";
import { useAccount } from "@/lib/useAccount";
import { usePref, useTextPref } from "@/lib/prefs";
import { getOnline, normalizeCode, type OnlineGame } from "@/lib/online";
import { useOnline, useRemoteCharacters } from "@/lib/useOnline";
import { cleanFanName, FAN_NAME_MAX, newFanId, type Fan } from "@/lib/fans";
import { getCharacter } from "@/lib/avatar/store";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { debtsOf, nameOf, rankingOf } from "@/lib/gameView";
import { ReactionPills, useAudience } from "@/components/audience";
import { HistoryList } from "@/components/HistoryList";
import { Moments } from "@/components/Moments";
import { BackLink } from "@/components/nav";
import { Platea } from "@/components/Platea";
import { Ranking } from "@/components/Ranking";
import { ReactionBar } from "@/components/ReactionBar";
import { ReportSheet } from "@/components/ReportSheet";
import { Button } from "@/components/Sheet";
import { TABLE_VIEWS, TableViews, useFullScreen } from "@/components/TableViews";

/**
 * La partita vista da chi non gioca: tavolo, saldi e ultime mani in diretta. Chi dice come si chiama si siede in
 * platea: lo vedono tutti, e da lì può mandare le reazioni.
 */
export default function WatchPage() {
  const { code } = useParams<{ code: string }>();
  const game = useGameByCode(code);

  if (!getOnline()) return <Centered>Per guardare la partita dal telefono l&apos;app deve essere online.</Centered>;
  if (game === undefined) return <Centered>Cerco la partita {normalizeCode(code)}…</Centered>;
  if (game === null)
    return (
      <Centered>
        <div>
          <p className="text-lg font-bold text-white">Nessuna partita con il codice {normalizeCode(code)}</p>
          <p className="mt-2">Controlla il codice con il master e la connessione.</p>
          <Link href="/bestia" className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">
            Torna alle partite
          </Link>
        </div>
      </Centered>
    );
  return <Watch online={game} />;
}

function Watch({ online }: { online: OnlineGame }) {
  const game = useGame(online.id);
  const info = useOnline(online.id);
  const { state } = game;
  const overrides = useRemoteCharacters(state, info?.seats, info?.game?.characters ?? online.characters);
  const { account } = useAccount();
  const playing = state?.status === "in_progress";

  // Il posto in platea: il nome resta su questo telefono, il resto vale finché la pagina è aperta.
  const [seatName, setSeatName] = useTextPref("platea-nome");
  const [ticket] = useState(() => ({ id: newFanId(), since: Date.now() }));
  const name = cleanFanName(seatName);
  const me = useMemo<Fan | null>(
    // l'account si aspetta, così ci si siede già con il proprio personaggio
    () => (name && playing && account !== undefined ? { ...ticket, name, character: account?.character ?? getCharacter(name) } : null),
    [name, playing, account, ticket],
  );

  const [view, setView] = usePref("guarda-vista", "tavolo", TABLE_VIEWS);
  const [reacting, setReacting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [wantsFull, setFull] = useState(false);
  const full = wantsFull && view === "posto";
  if (wantsFull && !full) setFull(false); // tornando al 3D non si riapre da solo
  useFullScreen(full, () => setFull(false));
  const audience = useAudience(playing ? online.id : null, state, view === "posto", me);
  // come sulla TV: il 3D aspetta la fine della scenetta, già dal rendering in cui arriva la mano
  const [cover, setCover] = useState({ on: false, events: 0 });
  const paused = cover.on || game.history.length > cover.events;

  if (game.loading) return <Centered>Carico la partita…</Centered>;
  if (!state) return <Centered>Partita non trovata.</Centered>;

  const ended = state.status === "ended";
  const times = game.events.map((e) => e.at);
  const title = info?.game?.title ?? online.title;

  return (
    <CharacterOverrides value={overrides}>
      <div className="text-[clamp(11px,3.4vw,16px)]">
        <Moments state={state} history={game.history} sound={false} onCover={(on) => setCover({ on, events: game.history.length })} />
      </div>
      <main className="mx-auto min-h-dvh max-w-lg px-3 pb-10 pt-[max(0.5rem,env(safe-area-inset-top))]">
        {/* a schermo intero quello che resta sotto non si deve poter toccare */}
        <div inert={full} className="contents">
          <header className="flex items-center gap-1">
            <BackLink fallback="/bestia" variant="icon" />
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-bold">{title}</h1>
              <p className="truncate text-xs text-white/55">
                {ended ? "Partita terminata" : state.dealerId ? `Fa le carte ${nameOf(state)(state.dealerId)}` : "In attesa dei giocatori"} · {state.handsPlayed} mani
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-night-800 px-3 py-1.5 text-xs font-semibold text-white/80 ring-1 ring-white/10">
              <Eye size={14} className={playing ? "text-gain" : "text-white/50"} /> Stai guardando
            </span>
          </header>
        </div>

        <section className="relative mt-3">
          <TableViews state={state} history={game.history} me={null} view={view} onView={setView} full={full} onFull={setFull} fans={audience.fans} paused={paused} onReady={audience.onReady} />
          {!paused && <ReactionPills pills={audience.pills} />}
        </section>

        <div inert={full} className="contents">
          {view === "tavolo" && (
            <div className="mt-3">
              <Platea fans={audience.fans} bubbles={audience.bubbles} max={12} paused={paused} me={me?.id} />
            </div>
          )}

          {playing &&
            (name ? (
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-white/65">
                <span className="min-w-0 truncate">
                  Sei in platea come <strong className="text-white">{name}</strong>
                </span>
                <button
                  onClick={() => {
                    setReacting(false);
                    setSeatName("");
                  }}
                  className="min-h-11 rounded-full px-3 font-semibold text-white/80 underline-offset-4 hover:underline"
                >
                  Alzati
                </button>
              </p>
            ) : (
              account !== undefined && <SeatForm suggested={account?.displayName ?? account?.username ?? ""} onSit={setSeatName} />
            ))}

          {ended && <Debts state={state} />}

          <Ranking ranking={rankingOf(state)} />

          <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
            <h2 className="mb-1 font-bold">Ultime mani</h2>
            <HistoryList state={state} history={game.history} times={times} limit={5} />
          </section>

          <button
            onClick={() => setSharing(true)}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-felt-600 py-3 font-bold text-white hover:bg-felt-500"
          >
            <Share2 size={18} /> {ended ? "Condividi il resoconto" : "Resoconto parziale"}
          </button>
          {sharing && <ReportSheet state={state} history={game.history} times={times} title={title} onClose={() => setSharing(false)} />}

          {!ended && (
            <Link href={`/g/${online.code}`} className="mx-auto mt-4 flex min-h-11 w-fit items-center text-sm text-white/55 hover:text-white/80">
              Giochi anche tu? Prendi posto al tavolo
            </Link>
          )}
        </div>

        {me && <ReactionBar over={full} open={reacting} onOpenChange={setReacting} onSend={audience.react} hint="Le vedono sulla TV e in platea." />}
      </main>
    </CharacterOverrides>
  );
}

/** Come ti chiami: basta questo per sedersi in platea. Finché non lo dice, chi guarda non si vede. */
function SeatForm({ suggested, onSit }: { suggested: string; onSit: (name: string) => void }) {
  const [name, setName] = useState(suggested);
  const clean = cleanFanName(name);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (clean) onSit(clean);
      }}
      className="mt-3 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5"
    >
      <label htmlFor="platea-nome" className="font-bold">
        Siediti in platea
      </label>
      <p className="text-sm text-white/60">Ti vedono al tavolo e sulla TV, e puoi mandare le reazioni.</p>
      <div className="mt-3 flex gap-2">
        <input
          id="platea-nome"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={FAN_NAME_MAX}
          autoCapitalize="words"
          autoComplete="off"
          placeholder="Il tuo nome"
          className="min-w-0 flex-1 rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400"
        />
        <Button type="submit" disabled={!clean}>
          Siediti
        </Button>
      </div>
    </form>
  );
}

function Debts({ state }: { state: GameState }) {
  const debts = debtsOf(state), name = nameOf(state);
  return (
    <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
      <h2 className="font-bold">Saldi da pareggiare</h2>
      {debts.length === 0 ? (
        <p className="mt-2 text-white/70">Sono tutti in pari.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {debts.map((t, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="truncate">{name(t.from)}</span> <ArrowRight size={14} className="shrink-0 text-white/40" /> <span className="truncate">{name(t.to)}</span>
              <span className="tabular ml-auto shrink-0 font-bold text-gold-400">{formatCents(t.amountCents)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center p-6 text-center text-white/60">{children}</div>;
}
