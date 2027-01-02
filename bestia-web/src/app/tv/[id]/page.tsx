"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, Box, Smile } from "lucide-react";
import { formatCents, type HistoryEntry, type PlayerId } from "@/engine";
import { useGame } from "@/lib/useGame";
import { HistoryList } from "@/components/HistoryList";
import { Avatar } from "@/components/ui";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { dealerBadgeOf } from "@/lib/avatar/special";
import { useOnline, useRemoteCharacters } from "@/lib/useOnline";
import { getOnline } from "@/lib/online";
import { usePref } from "@/lib/prefs";
import { TvAudioButton, useTvAudio, useTvMusic } from "@/components/TvAudio";
import { Moments } from "@/components/Moments";
import { FactCard, TvCarousel, type Slide } from "@/components/TvCarousel";
import { TvTable, TvToggle, useTv3D } from "@/components/TvTable";
import { tvFacts, STREAK_MIN } from "@/lib/tvFacts";
import { money } from "@/lib/report";
import { useGameUnlocks } from "@/lib/unlocks";
import { debtsOf, nameOf, nicknamesFor, rankingOf } from "@/lib/gameView";
import { TvPlayShare } from "@/components/TvPlayShare";

/** Vista da proiettare: sola lettura, si aggiorna da sola. */
export default function TvPage() {
  const { id } = useParams<{ id: string }>();
  const game = useGame(id);
  // personaggi creati dal master e dai giocatori sui loro telefoni
  const onlineInfo = useOnline(getOnline() ? id : null);
  const overrides = useRemoteCharacters(game.state, onlineInfo?.seats, onlineInfo?.game?.characters);
  // suoni, musica e annunciatore, con le impostazioni nel pulsante "Audio"
  const audio = useTvAudio();
  // tavolo 3D e reazioni dai telefoni: ognuno ha il suo interruttore nell'intestazione
  const view = useTv3D();
  const [reactions, setReactions] = usePref("tv-reazioni", "on", ["on", "off"] as const);
  // Il 3D aspetta la fine della scenetta. Con un evento nuovo aspetta già in questo rendering: la
  // risposta di Moments arriva un attimo dopo, quando il 3D avrebbe già cominciato la mano.
  const [cover, setCover] = useState({ on: false, events: 0 });
  const paused = cover.on || game.history.length > cover.events;
  useTvMusic(audio, !!game.state, paused);
  // festa al tavolo: gli obiettivi sbloccati stasera, quando il master ha salvato i risultati
  const unlocks = useGameUnlocks(id, !!getOnline() && game.state?.status === "ended");

  if (game.loading) return <Full><span className="late">Caricamento…</span></Full>;
  if (!game.state) return <Full>Partita non trovata su questo dispositivo.</Full>;

  const state = game.state;
  const ended = state.status === "ended";
  const ranking = rankingOf(state);
  const name = nameOf(state);
  const dealer = state.dealerId ? name(state.dealerId) : "—";

  // curiosità della serata e premi finali, a rotazione nel pannello in basso
  const times = game.events.map((e) => e.at);
  const live = tvFacts(state, game.history, times);
  const debts = ended ? debtsOf(state) : [];
  // con tanti giocatori la classifica si stringe
  const crowded = ranking.length >= 8;
  // durante la partita il pannello sotto è basso; con il 3D è anche stretto e i nomi lunghi vanno a capo: una mano sola, ma leggibile
  const lastHands = view.on ? 1 : 2;
  const debtRows = debts.length > 4 ? Math.ceil(debts.length / 2) : debts.length;
  const slides: Slide[] = ended
    ? [
        {
          key: "saldi",
          heightEm: 2.6 + debtRows * 2,
          node: (
            <>
              <h2 className="mb-[0.6em] text-[1.2em] font-bold">Saldi da pareggiare</h2>
              <ul className={`grid gap-x-[2em] gap-y-[0.5em] ${debts.length > 4 ? "grid-cols-2 text-[0.85em]" : ""}`}>
                {debts.map((t, i) => (
                  <li key={i} className="flex min-w-0 items-center gap-[0.4em]">
                    <span className="truncate font-semibold">{name(t.from)}</span>
                    <ArrowRight className="shrink-0 h-[1em] w-[1em] text-white/40" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{name(t.to)}</span>
                    <span className="tabular shrink-0 whitespace-nowrap font-black text-gold-400">{formatCents(t.amountCents)}</span>
                  </li>
                ))}
              </ul>
            </>
          ),
        },
        ...(unlocks?.players ?? []).map((p) => ({
          key: `obiettivi-${p.playerId ?? p.name}`,
          node: (
            <FactCard
              emoji={p.achievements.length > 1 ? "🏅" : p.achievements[0].emoji}
              title={p.achievements.length > 1 ? `${p.achievements.length} obiettivi sbloccati` : "Obiettivo sbloccato"}
              headline={p.name}
              detail={p.achievements.map((a) => `${a.emoji} ${a.title}`).join(" · ")}
              tone="gold"
            />
          ),
        })),
        ...Object.entries(nicknamesFor(state, game.history, money)).map(([pid, n]) => ({
          key: `premio-${n.id}`,
          node: <FactCard emoji={n.emoji} title={`Premiazione · ${n.title}`} headline={name(pid)} detail={n.reason} tone="gold" />,
        })),
      ]
    : [
        {
          key: "mani",
          heightEm: view.on ? 6.4 : 8,
          node: (
            <>
              <h2 className="mb-[0.3em] text-[1.1em] font-bold">{lastHands === 1 ? "Ultima mano" : "Ultime mani"}</h2>
              <div className={view.on ? "text-[0.9em]" : "text-[0.75em]"}>
                <HistoryList state={state} history={game.history} times={times} limit={lastHands} large />
              </div>
            </>
          ),
        },
        ...live.facts.map((f) => ({ key: f.id, node: <FactCard {...f} /> })),
      ];

  return (
    <CharacterOverrides value={overrides}>
    <div className="flex h-dvh flex-col gap-[2vh] overflow-hidden bg-night-950 p-[3vh] text-[clamp(14px,1.6vw,40px)]">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-[0.4em]">
        <div>
          <p className="text-[0.75em] font-semibold uppercase tracking-[0.3em] text-gold-400">♠ Bestia · live</p>
          <p className="text-[1.1em] text-white/60">
            {ended ? "Partita terminata" : `Fa le carte ${dealer}`} · {state.handsPlayed} mani giocate
          </p>
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-[0.5em]">
          {getOnline() && <TvToggle on={reactions === "on"} onToggle={() => setReactions(reactions === "on" ? "off" : "on")} icon={Smile} label="Reazioni" />}
          <TvToggle on={view.on} onToggle={view.toggle} icon={Box} label="Tavolo 3D" />
          <TvAudioButton audio={audio} />
        </div>
      </header>
      <Moments state={state} history={game.history} sound={audio.soundOn} voice={audio.voiceOptions} onCover={(on) => setCover({ on, events: game.history.length })} />

      {/* con il tavolo 3D la colonna di destra si stringe: la scena ha bisogno di spazio */}
      <div className={`grid min-h-0 flex-1 grid-cols-1 grid-rows-[1.3fr_1fr] gap-[2vh] landscape:grid-rows-1 ${view.on ? "landscape:grid-cols-[2.5fr_1fr] landscape:gap-[1.2vw]" : "landscape:grid-cols-[1.7fr_1fr] landscape:gap-[2vw]"}`}>
        <TvTable
          state={state}
          history={game.history}
          view={view}
          paused={paused}
          band={audio.musicOn}
          dancer={audio.musicOn && audio.dancerOn}
          prize={audio.musicOn && audio.prizeOn}
          reactionsFrom={reactions === "on" && state.status === "in_progress" ? id : null}
        />

        <div className={`flex min-h-0 min-w-0 flex-col gap-[2vh] ${view.on ? "landscape:text-[0.82em]" : ""}`}>
          {/* in partita la classifica prende quasi tutta la colonna; alla fine servono più i saldi da pareggiare */}
          <section className={`min-h-0 shrink-0 overflow-hidden rounded-[1.2em] bg-night-800 ring-1 ring-white/5 ${ended ? "" : "landscape:flex-1 landscape:shrink"}`}>
            <ol className={ended ? "" : "landscape:flex landscape:h-full landscape:flex-col"}>
              {ranking.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center border-b border-white/5 last:border-0 ${view.on ? "gap-[0.45em] px-[0.6em]" : "gap-[0.6em] px-[0.8em]"} ${ended ? "" : "landscape:max-h-[4.6em] landscape:min-h-0 landscape:flex-1"} ${crowded ? "py-[0.12em] leading-tight" : "py-[0.35em]"} ${p.active ? "" : "opacity-45"}`}
                >
                  <span className="tabular w-[1.2em] text-center text-[0.85em] font-black text-white/40">{i + 1}</span>
                  <Avatar name={p.name} seat={p.joinOrder} size="sm" />
                  <span className="flex min-w-0 flex-1 items-center gap-[0.4em] font-bold">
                    <span className="truncate">{p.name}</span>
                    {p.id === state.dealerId && !ended && (
                      <span className="rounded-full bg-gold-400 px-[0.4em] text-[0.6em] font-black text-black" title="Mazziere">{dealerBadgeOf(p.name)}</span>
                    )}
                    {!ended && (live.form[p.id]?.streak ?? 0) >= STREAK_MIN && (
                      <span className="shrink-0 text-[0.7em] font-black text-gold-400" title="Mani vinte di fila">
                        🔥{live.form[p.id].streak}
                      </span>
                    )}
                    {!ended && live.driest === p.id && (
                      <span className="shrink-0 text-[0.7em]" title="Non vince da tante mani">
                        🥶
                      </span>
                    )}
                  </span>
                  <TvPlayShare hands={live.hands[p.id]} />
                  <Sparkline history={game.history} playerId={p.id} width={view.on ? "2.7em" : "4.5em"} />
                  <span
                    className={`tabular shrink-0 whitespace-nowrap text-right ${view.on ? "w-[4.1em]" : "w-[4.6em]"} text-[1.1em] font-black ${
                      p.balanceCents < 0 ? "text-loss" : p.balanceCents > 0 ? "text-gain" : "text-white/60"
                    }`}
                  >
                    {formatCents(p.balanceCents, { signed: true })}
                  </span>
                </li>
              ))}
            </ol>
            {ranking.length === 0 && <p className="p-[2em] text-center text-white/40">In attesa dei giocatori…</p>}
          </section>

          <section className={`min-h-0 flex-1 overflow-hidden rounded-[1.2em] bg-night-800 ring-1 ring-white/5 ${ended ? "p-[1em]" : `p-[1em] landscape:px-[1em] landscape:py-[0.6em] ${view.on ? "landscape:flex-[0_0_24%]" : "landscape:flex-[0_0_27%]"}`}`}>
            <TvCarousel slides={slides} resetKey={game.history.length} />
          </section>
        </div>
      </div>
    </div>
    </CharacterOverrides>
  );
}

function Full({ children }: { children: React.ReactNode }) {
  return <div className="grid h-dvh place-items-center bg-night-950 text-2xl text-white/50">{children}</div>;
}

/** Andamento del saldo di un giocatore nella serata (una sola serie, linea neutra; lo zero è tratteggiato). */
function Sparkline({ history, playerId, width }: { history: HistoryEntry[]; playerId: PlayerId; width: string }) {
  const values = history.filter((h) => playerId in h.balances).map((h) => h.balances[playerId]);
  const W = 160;
  const H = 40;
  if (values.length < 2) return <svg width={width} height="1.4em" className="shrink-0" aria-hidden />;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * (W - 6) + 3;
  const y = (v: number) => H - 3 - ((v - min) / span) * (H - 6);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lastV = values[values.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={width} height="1.4em" className="shrink-0" role="img" aria-label="Andamento del saldo nella serata">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" strokeWidth="1" />
      <polyline points={points} fill="none" stroke="rgba(232,236,245,0.75)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(lastV)} r="4" fill={lastV < 0 ? "var(--color-loss)" : "var(--color-gain)"} stroke="var(--color-night-800)" strokeWidth="2" />
    </svg>
  );
}
