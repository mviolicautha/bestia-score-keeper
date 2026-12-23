"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ArrowRight, Coins, Flame, LogOut, Maximize2, Minimize2, Minus, Plus, Share2, Shirt, Trophy, X } from "lucide-react";
import { formatCents, type GameState, type HistoryEntry, type PlayerState } from "@/engine";
import { useGame } from "@/lib/useGame";
import { useReactions } from "@/lib/useReactions";
import { usePref } from "@/lib/prefs";
import { getOnline } from "@/lib/online";
import { useOnline, useRemoteCharacters } from "@/lib/useOnline";
import { characterKey, getCharacter, saveCharacter } from "@/lib/avatar/store";
import { CharacterOverrides, useCharacterFor } from "@/lib/avatar/overrides";
import { Character, CROPS } from "@/components/Character";
import { CharacterEditor } from "@/components/CharacterEditor";
import { editorAccess, useCollection } from "@/lib/avatar/collection";
import { HistoryList } from "@/components/HistoryList";
import { UnlockedPopup } from "@/components/UnlockedPopup";
import { ReportSheet } from "@/components/ReportSheet";
import { Table } from "@/components/Table";
import { Table3D, ZOOM, type Table3DHandle } from "@/components/tavolo3d";
import { ReactionBar } from "@/components/ReactionBar";
import { BackLink } from "@/components/nav";
import { SEAT_COLORS } from "@/components/ui";
import { debtsOf, nameOf, nicknamesFor, rankingOf } from "@/lib/gameView";

/** La partita vista dal telefono di un giocatore: sola lettura, con le sue informazioni in evidenza. */
export default function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const game = useGame(id);
  const info = useOnline(id);
  const overrides = useRemoteCharacters(game.state, info?.seats, info?.game?.characters);
  const [editing, setEditing] = useState(false);
  // il proprio personaggio: pezzi del proprio album (gli ospiti senza account solo i capelli)
  const access = editorAccess(useCollection(), true);

  if (!getOnline()) return <Centered>Per seguire la partita dal telefono l&apos;app deve essere online.</Centered>;
  if (game.loading || !info) return <Centered>Carico la partita…</Centered>;
  if (!game.state) return <Centered>Partita non trovata.</Centered>;

  const state = game.state;
  const me = info.mySeat ? state.players.find((p) => p.id === info.mySeat) : undefined;
  if (!me) {
    return (
      <Centered>
        <div>
          <p className="text-lg font-bold text-white">Non hai ancora preso un posto in questa partita</p>
          {info.game && (
            <Link href={`/g/${info.game.code}`} className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">
              Scegli chi sei
            </Link>
          )}
        </div>
      </Centered>
    );
  }

  return (
    <CharacterOverrides value={overrides}>
      <PlayerView
        gameId={id}
        state={state}
        history={game.history}
        times={game.events.map((e) => e.at)}
        me={me}
        title={info.game?.title ?? "Partita"}
        onEditCharacter={() => {
          // si parte dal personaggio che si vede al tavolo (magari fatto dal master), non da zero
          const shown = overrides[characterKey(me.name)];
          if (!getCharacter(me.name) && shown) saveCharacter(me.name, shown);
          setEditing(true);
        }}
        onLeaveSeat={async () => {
          try {
            await getOnline()?.releaseSeat(id, me.id);
            await info.reload();
          } catch {
            /* senza rete non cambia nulla: si può riprovare */
          }
        }}
      />
      <UnlockedPopup gameId={id} ended={state.status === "ended"} />
      {editing && (
        <CharacterEditor
          name={me.name}
          unlocked={access.unlocked}
          collect={access.collect}
          onClose={() => setEditing(false)}
          // salvato anche nel profilo: lo vedono master, TV e gli altri telefoni
          onSaved={() =>
            void getOnline()
              ?.saveProfile({ character: getCharacter(me.name) })
              .catch(() => {
                /* senza rete resta salvato su questo telefono; si sincronizza al prossimo salvataggio */
              })
          }
        />
      )}
    </CharacterOverrides>
  );
}

function PlayerView({
  gameId,
  state,
  history,
  times,
  me,
  title,
  onEditCharacter,
  onLeaveSeat,
}: {
  gameId: string;
  state: GameState;
  history: HistoryEntry[];
  times: string[];
  me: PlayerState;
  title: string;
  onEditCharacter: () => void;
  onLeaveSeat: () => void;
}) {
  const character = useCharacterFor(me.name);
  const [sharing, setSharing] = useState(false);
  const ended = state.status === "ended";
  const ranking = rankingOf(state);
  const rank = ranking.findIndex((p) => p.id === me.id) + 1;
  const name = nameOf(state);
  const last = history.at(-1);
  // Esito netto della mia ultima mano, senza la messa che metto se divento io il nuovo mazziere.
  const lastDelta = last?.event.type === "hand_played" ? (last.outcome.net[me.id] ?? 0) : 0;
  const wentBestia = last?.event.type === "hand_played" && last.event.losers.some((g) => g.includes(me.id));
  const dealer = state.dealerId === me.id && !ended;
  const color = SEAT_COLORS[me.joinOrder % SEAT_COLORS.length];
  const amount = me.balanceCents;
  const debts = ended ? debtsOf(state) : [];
  const mine = debts.filter((t) => t.from === me.id || t.to === me.id);
  const nickname = useMemo(
    () => (ended ? nicknamesFor(state, history)[me.id] : undefined),
    [ended, state, history, me.id],
  );
  const [view, setView] = usePref("gioca-vista", "tavolo", VIEWS);
  const [reacting, setReacting] = useState(false);
  const [table3d, setTable3d] = useState<Table3DHandle | null>(null);
  // il canale delle reazioni si apre solo se serve: per mandarne, o per vederle al tavolo 3D
  const playing = me.active && !ended;
  const [wantsFull, setFull] = useState(false);
  const full = wantsFull && playing && view === "posto";
  if (wantsFull && !full) setFull(false); // tornando a questa vista non si riapre da solo
  useFullScreen(full, () => setFull(false));
  const { send } = useReactions(playing && (reacting || view === "posto") ? gameId : null, (playerId, reaction) => table3d?.react(playerId, reaction));

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-3 pb-10 pt-[max(0.5rem,env(safe-area-inset-top))]">
      {/* a schermo intero quello che resta sotto non si deve poter toccare, nemmeno con la tastiera o il lettore di schermo */}
      <div inert={full} className="contents">
        <header className="flex items-center gap-1">
          <BackLink fallback="/" variant="icon" />
          <h1 className="min-w-0 flex-1 truncate text-sm font-semibold text-white/70">{title}</h1>
        </header>

        {/* io */}
        <section className="mt-1 flex items-center gap-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
          <div className={`relative w-24 shrink-0 overflow-hidden rounded-2xl ${color}`}>
            {character ? (
              <Character config={character} crop={CROPS.bust} label={`Il personaggio di ${me.name}`} />
            ) : (
              <span className="grid aspect-square place-items-center text-4xl font-black">{me.name.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{me.name}</p>
            <p className={`tabular text-3xl font-black ${amount < 0 ? "text-loss" : amount > 0 ? "text-gain" : "text-white/60"}`} aria-label={`Il tuo saldo ${formatCents(amount, { signed: true })}`}>
              {formatCents(amount, { signed: true })}
            </p>
            <p className="text-xs text-white/55">
              {rank}° su {state.players.length} · {me.stats.handsWon} mani vinte · {me.stats.bestie} bestie
            </p>
            <button
              onClick={onEditCharacter}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-night-700 px-3 py-1.5 text-sm font-semibold text-white/85 hover:bg-night-600"
            >
              <Shirt size={16} /> {character ? "Il mio personaggio" : "Crea il mio personaggio"}
            </button>
          </div>
        </section>

        {/* avvisi */}
        <div className="mt-3 space-y-2" aria-live="polite">
          {nickname && (
            <section className="flex items-center gap-4 rounded-3xl bg-gradient-to-br from-felt-600 to-felt-700 p-4 shadow-lg">
              <span className="text-5xl leading-none" aria-hidden>
                {nickname.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-white/60">Il tuo soprannome della serata</p>
                <p className="text-xl font-black text-gold-400">{nickname.title}</p>
                <p className="truncate text-sm text-white/75">{nickname.reason}</p>
              </div>
            </section>
          )}
          {!me.active && !ended && <Notice tone="info">Sei fuori dal tavolo: il tuo saldo resta nei conti finali.</Notice>}
          {dealer && (
            <Notice tone="gold" icon={<Coins size={18} />}>
              <strong>Tocca a te fare le carte</strong>: metti la messa di {formatCents(state.baseBetCents)}.
            </Notice>
          )}
          {lastDelta !== 0 && !ended && (
            <Notice tone={lastDelta > 0 ? "gain" : "loss"} icon={lastDelta > 0 ? <Trophy size={18} /> : <Flame size={18} />}>
              {lastDelta > 0 ? (
                <>
                  Ultima mano: hai vinto <strong>{formatCents(lastDelta)}</strong>
                </>
              ) : wentBestia ? (
                <>
                  Sei andato in bestia: <strong>{formatCents(lastDelta, { signed: true })}</strong>
                </>
              ) : (
                <>
                  Ultima mano: <strong>{formatCents(lastDelta, { signed: true })}</strong>
                </>
              )}
            </Notice>
          )}
      </div>

      </div>

      {ended ? (
        <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
          <h2 className="text-lg font-bold">Il tuo saldo</h2>
          {mine.length === 0 ? (
            <p className="mt-2 text-white/70">Sei in pari.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {mine.map((t, i) => (
                <li key={i} className="flex items-center gap-2 rounded-xl bg-night-900 px-3 py-2.5">
                  {t.from === me.id ? (
                    <>
                      <span className="flex-1">
                        Verso <strong>{name(t.to)}</strong>
                      </span>
                      <span className="tabular font-black text-loss">{formatCents(t.amountCents)}</span>
                    </>
                  ) : (
                    <>
                      <span className="flex-1">
                        Da <strong>{name(t.from)}</strong>
                      </span>
                      <span className="tabular font-black text-gain">{formatCents(t.amountCents)}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {debts.length > mine.length && (
            <details className="mt-3 text-sm text-white/60">
              <summary className="cursor-pointer">Tutti i saldi</summary>
              <ul className="mt-2 space-y-1">
                {debts.map((t, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    {name(t.from)} <ArrowRight size={14} /> {name(t.to)} <span className="tabular ml-auto font-semibold">{formatCents(t.amountCents)}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      ) : (
        <section className="mt-3">
          {me.active ? (
            <TableViews state={state} history={history} me={me} view={view} onView={setView} full={full} onFull={setFull} onReady={setTable3d} />
          ) : (
            <TopTable state={state} me={me} />
          )}
        </section>
      )}

      <div inert={full} className="contents">
        <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
          <h2 className="mb-1 font-bold">Classifica</h2>
          <ol>
            {ranking.map((p, i) => (
              <li key={p.id} className={`flex items-center gap-2 py-1 ${p.id === me.id ? "font-bold text-sky-200" : ""} ${p.active ? "" : "opacity-45"}`}>
                <span className="tabular w-5 text-white/40">{i + 1}</span>
                <span className="flex-1 truncate">{p.name}</span>
                <span className={`tabular ${p.balanceCents < 0 ? "text-loss" : p.balanceCents > 0 ? "text-gain" : "text-white/55"}`}>
                  {formatCents(p.balanceCents, { signed: true })}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-4 rounded-3xl bg-night-800 p-4 ring-1 ring-white/5">
          <h2 className="mb-1 font-bold">Ultime mani</h2>
          <HistoryList state={state} history={history} times={times} limit={5} />
        </section>

        <button
          onClick={() => setSharing(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-felt-600 py-3 font-bold text-white hover:bg-felt-500"
        >
          <Share2 size={18} /> {ended ? "Condividi il resoconto" : "Resoconto parziale"}
        </button>
        {sharing && <ReportSheet state={state} history={history} times={times} title={title} onClose={() => setSharing(false)} />}

        <button onClick={onLeaveSeat} className="mx-auto mt-6 flex items-center gap-1.5 text-sm text-white/45 hover:text-white/70">
          <LogOut size={15} /> Scollega questo telefono
        </button>
      </div>

      {playing && (
        <ReactionBar
          over={full}
          open={reacting}
          onOpenChange={setReacting}
          onSend={(reaction) => {
            const ok = send(me.id, reaction);
            if (ok && table3d) {
              table3d.react(me.id, reaction); // la propria non torna indietro dal canale
              setReacting(false); // il pannello copre il tavolo: via, così la si vede
            }
            return ok;
          }}
        />
      )}
    </main>
  );
}

const VIEWS = ["tavolo", "posto"] as const;
type View = (typeof VIEWS)[number];

function TopTable({ state, me }: { state: GameState; me: PlayerState }) {
  return <Table state={state} badgeFor={(pid) => (pid === me.id ? { label: "Tu", ring: "ring-sky-400", dot: "bg-sky-400" } : null)} />;
}

/** Il tavolo dall'alto, come sempre, o in 3D dagli occhi del proprio personaggio. */
function TableViews({
  state,
  history,
  me,
  view,
  onView,
  full,
  onFull,
  onReady,
}: {
  state: GameState;
  history: HistoryEntry[];
  me: PlayerState;
  view: View;
  onView: (view: View) => void;
  full: boolean;
  onFull: (full: boolean) => void;
  onReady: (table: Table3DHandle | null) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState<"no" | "ask" | "dismissed">("no");
  const [zoom, setZoom] = useState(0);
  const fail = () => {
    setFailed(true);
    onFull(false);
    onView("tavolo");
  };
  return (
    <>
      <div role="group" aria-label="Vista del tavolo" inert={full} className="mx-auto mb-2 flex w-fit rounded-full bg-night-800 p-1 ring-1 ring-white/5">
        {VIEWS.map((v) => (
          <button
            key={v}
            onClick={() => {
              setFailed(false);
              onView(v);
            }}
            aria-pressed={view === v}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${view === v ? "bg-night-600 text-white" : "text-white/60 hover:text-white/85"}`}
          >
            {v === "tavolo" ? "Tavolo" : "Dal mio posto"}
          </button>
        ))}
      </div>
      {failed && (
        <p role="status" className="mb-2 text-center text-sm text-red-200">
          Il 3D non parte su questo telefono.
        </p>
      )}
      {view === "tavolo" ? (
        <TopTable state={state} me={me} />
      ) : (
        <>
          {/* Il posto nella pagina resta occupato anche a schermo intero, così uscendo si è dove si era. */}
          <div className="h-[58dvh]">
            <div className={full ? "fixed inset-0 z-40 touch-none bg-night-950 pt-[env(safe-area-inset-top)]" : "h-full touch-manipulation overflow-hidden rounded-3xl bg-night-950 ring-1 ring-white/5"}>
              <div className="relative h-full">
                <Table3D state={state} history={history} seatOf={me.id} zoom={zoom} onReady={onReady} onFail={fail} onSlow={() => setSlow((s) => (s === "no" ? "ask" : s))} />
                <button onClick={() => onFull(!full)} aria-label={full ? "Esci dallo schermo intero" : "Schermo intero"} className={`${onScene} absolute right-2 top-2`}>
                  {full ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
                </button>
                <div role="group" aria-label="Zoom" className={`absolute left-2 flex gap-2 ${full ? "bottom-[max(0.75rem,env(safe-area-inset-bottom))]" : "bottom-2"}`}>
                  <button onClick={() => setZoom(zoom - 1)} disabled={zoom <= ZOOM.min} aria-label="Allarga la visuale" className={onScene}>
                    <Minus size={22} />
                  </button>
                  <button onClick={() => setZoom(zoom + 1)} disabled={zoom >= ZOOM.max} aria-label="Avvicina la visuale" className={onScene}>
                    <Plus size={22} />
                  </button>
                </div>
              </div>
            </div>
          </div>
          {slow === "ask" && (
            <div role="status" className={`flex items-center gap-1 rounded-2xl bg-night-800 py-1 pl-3 text-sm text-white/70 ring-1 ring-white/10 ${full ? "fixed inset-x-2 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+3.5rem)] z-50 mx-auto max-w-lg" : "mt-2"}`}>
              <span className="flex-1">Il 3D va a scatti su questo telefono.</span>
              <button
                onClick={() => {
                  setSlow("dismissed");
                  onView("tavolo");
                }}
                className="min-h-11 rounded-full px-2 font-semibold text-white hover:bg-white/10"
              >
                Torna al tavolo
              </button>
              <button onClick={() => setSlow("dismissed")} aria-label="Chiudi" className="grid h-11 w-11 place-items-center rounded-full text-white/60 hover:bg-white/10">
                <X size={18} />
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Pulsanti tondi sopra il tavolo 3D. */
const onScene = "grid h-11 w-11 touch-manipulation place-items-center rounded-full bg-night-950/75 text-white ring-1 ring-white/15 transition active:scale-95 disabled:opacity-35";

/** Schermo intero: la vista copre già tutta la pagina da sola; dove il browser lo permette (non su iPhone) spariscono anche le sue barre. */
function useFullScreen(on: boolean, close: () => void) {
  const exit = useEffectEvent(close);
  /** Lo si vuole ancora? Il browser risponde dopo un attimo, quando magari si è già usciti. */
  const wanted = useRef(false);
  useEffect(() => {
    if (!on) return;
    const page = document.documentElement;
    let granted = false;
    const release = () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
    wanted.current = true;
    page.style.overflow = "hidden";
    // si esce anche con Esc o, su Android, col gesto "indietro"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && exit();
    const onChange = () => {
      if (document.fullscreenElement) granted = true;
      else if (granted) exit();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onChange);
    void page.requestFullscreen?.().then(
      () => {
        granted = true;
        if (!wanted.current) release();
      },
      () => {
        /* non permesso: resta la vista a tutta pagina */
      },
    );
    return () => {
      wanted.current = false;
      page.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onChange);
      release();
    };
  }, [on]);
}

function Notice({ tone, icon, children }: { tone: "gold" | "gain" | "loss" | "info"; icon?: React.ReactNode; children: React.ReactNode }) {
  const style = {
    gold: "bg-gold-400/15 text-gold-400 ring-gold-400/30",
    gain: "bg-emerald-400/15 text-emerald-200 ring-emerald-400/30",
    loss: "bg-red-500/15 text-red-200 ring-red-400/30",
    info: "bg-night-800 text-white/70 ring-white/10",
  }[tone];
  return (
    <p className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 text-sm ring-1 ${style}`}>
      {icon}
      <span className="flex-1">{children}</span>
    </p>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-dvh place-items-center p-6 text-center text-white/60">{children}</div>;
}
