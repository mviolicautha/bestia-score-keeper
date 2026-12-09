"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Megaphone, MegaphoneOff, Volume2, VolumeX } from "lucide-react";
import { formatCents, simplifyDebts, type HistoryEntry, type PlayerId } from "@/engine";
import { useGame } from "@/lib/useGame";
import { HistoryList } from "@/components/HistoryList";
import { Avatar } from "@/components/ui";
import { Table } from "@/components/Table";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { useOnline, useRemoteCharacters } from "@/lib/useOnline";
import { getOnline } from "@/lib/online";
import { usePref } from "@/lib/prefs";
import { isUnlocked, play, unlock } from "@/lib/sounds";
import { GOOD_VOICE, say, shortVoiceName, stopVoice, unlockVoice, useItalianVoices, voiceScore, voiceSupported } from "@/lib/announcer";
import { Moments } from "@/components/Moments";
import { FactCard, TvCarousel, type Slide } from "@/components/TvCarousel";
import { tvFacts, STREAK_MIN } from "@/lib/tvFacts";
import { analyzeNight, nicknamesOf } from "@/lib/stats";
import { money } from "@/lib/report";
import { useGameUnlocks } from "@/lib/unlocks";

/** Vista da proiettare: sola lettura, si aggiorna da sola. */
export default function TvPage() {
  const { id } = useParams<{ id: string }>();
  const game = useGame(id);
  // personaggi creati dal master e dai giocatori sui loro telefoni
  const onlineInfo = useOnline(getOnline() ? id : null);
  const overrides = useRemoteCharacters(game.state, onlineInfo?.seats, onlineInfo?.game?.characters);
  // suoni: scelti una volta su questo dispositivo, ma il browser li sblocca solo dopo un tocco
  const [soundPref, setSoundPref] = usePref("tv-suoni", "off", ["on", "off"] as const);
  const [unlocked, setUnlocked] = useState(false);
  const soundOn = soundPref === "on" && (unlocked || isUnlocked());
  // l'annunciatore che dice i nomi: parla solo con i suoni attivi, ma si può zittire a parte
  const [voicePref, setVoicePref] = usePref("tv-voce", "on", ["on", "off"] as const);
  const voiceOn = soundOn && voicePref === "on" && voiceSupported();
  // la voce: la migliore italiana del dispositivo, oppure quella scelta toccando il nome
  const voices = useItalianVoices();
  const [voiceName, setVoiceName] = usePref("tv-voce-nome", "", ["", ...voices.map((v) => v.name)]);
  const voice = voices.find((v) => v.name === voiceName) ?? voices[0];
  function nextVoice() {
    if (voices.length === 0) return;
    const next = voices[(voices.indexOf(voice!) + 1) % voices.length];
    setVoiceName(next.name);
    say([`Ciao, sono ${shortVoiceName(next.name)}.`], next.name);
  }
  async function toggleSound() {
    if (soundPref === "on" && soundOn) return setSoundPref("off");
    unlockVoice();
    const ok = await unlock();
    setUnlocked(ok);
    setSoundPref("on");
    if (ok) play("win");
  }
  // festa al tavolo: gli obiettivi sbloccati stasera, quando il master ha salvato i risultati
  const unlocks = useGameUnlocks(id, !!getOnline() && game.state?.status === "ended");

  if (game.loading) return <Full>Caricamento…</Full>;
  if (!game.state) return <Full>Partita non trovata su questo dispositivo.</Full>;

  const state = game.state;
  const ended = state.status === "ended";
  const ranking = [...state.players].sort((a, b) => b.balanceCents - a.balanceCents);
  const last = game.history.at(-1);
  const name = (pid: PlayerId) => state.players.find((p) => p.id === pid)?.name ?? "?";
  const dealer = state.dealerId ? name(state.dealerId) : "—";

  // Le vincite dell'ultima mano compaiono per qualche secondo sopra i posti.
  const flash = last?.event.type === "hand_played" ? last.outcome.deltas : undefined;

  // curiosità della serata e premi finali, a rotazione nel pannello in basso
  const times = game.events.map((e) => e.at);
  const live = tvFacts(state, game.history, times);
  const debts = ended ? simplifyDebts(Object.fromEntries(state.players.map((p) => [p.id, p.balanceCents]))) : [];
  const slides: Slide[] = ended
    ? [
        {
          key: "saldi",
          node: (
            <>
              <h2 className="mb-[0.6em] text-[1.2em] font-bold">Saldi da pareggiare</h2>
              <ul className="space-y-[0.5em]">
                {debts.map((t, i) => (
                  <li key={i} className="flex items-center gap-[0.5em]">
                    <span className="font-semibold">{name(t.from)}</span>
                    <ArrowRight className="h-[1em] w-[1em] text-white/40" />
                    <span className="flex-1 font-semibold">{name(t.to)}</span>
                    <span className="tabular font-black text-gold-400">{formatCents(t.amountCents)}</span>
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
        ...Object.entries(nicknamesOf(analyzeNight(state, game.history), money)).map(([pid, n]) => ({
          key: `premio-${n.id}`,
          node: <FactCard emoji={n.emoji} title={`Premiazione · ${n.title}`} headline={name(pid)} detail={n.reason} tone="gold" />,
        })),
      ]
    : [
        {
          key: "mani",
          node: (
            <>
              <h2 className="mb-[0.3em] text-[1.1em] font-bold">Ultime mani</h2>
              <div className="text-[0.75em]">
                <HistoryList state={state} history={game.history} times={times} limit={4} large />
              </div>
            </>
          ),
        },
        ...live.facts.map((f) => ({ key: f.id, node: <FactCard {...f} /> })),
      ];

  return (
    <CharacterOverrides value={overrides}>
    <div className="flex h-dvh flex-col gap-[2vh] overflow-hidden bg-night-950 p-[3vh] text-[clamp(14px,1.6vw,40px)]">
      <header className="flex items-end justify-between gap-6">
        <div>
          <p className="text-[0.75em] font-semibold uppercase tracking-[0.3em] text-gold-400">♠ Bestia · live</p>
          <p className="text-[1.1em] text-white/60">
            {ended ? "Partita terminata" : `Fa le carte ${dealer}`} · {state.handsPlayed} mani giocate
          </p>
        </div>
        <div className="flex items-center gap-[0.5em]">
          <button
            onClick={() => void toggleSound()}
            className={`flex items-center gap-[0.4em] rounded-full px-[0.9em] py-[0.35em] text-[0.8em] font-bold ring-1 transition ${
              soundOn ? "bg-night-800 text-white/70 ring-white/10" : "bg-gold-400/15 text-gold-400 ring-gold-400/40"
            }`}
            aria-pressed={soundOn}
          >
            {soundOn ? <Volume2 className="h-[1.1em] w-[1.1em]" /> : <VolumeX className="h-[1.1em] w-[1.1em]" />}
            {soundOn ? "Suoni attivi" : soundPref === "on" ? "Tocca per i suoni" : "Attiva i suoni"}
          </button>
          {soundOn && voiceSupported() && (
            <button
              onClick={() => {
                if (voiceOn) {
                  stopVoice();
                  setVoicePref("off");
                } else {
                  unlockVoice();
                  setVoicePref("on");
                  say(["Annunciatore pronto!"], voice?.name);
                }
              }}
              className="flex items-center gap-[0.4em] rounded-full bg-night-800 px-[0.9em] py-[0.35em] text-[0.8em] font-bold text-white/70 ring-1 ring-white/10 transition"
              aria-pressed={voiceOn}
            >
              {voiceOn ? <Megaphone className="h-[1.1em] w-[1.1em]" /> : <MegaphoneOff className="h-[1.1em] w-[1.1em]" />}
              {voiceOn ? "Annunciatore" : "Annunciatore spento"}
            </button>
          )}
          {voiceOn && (
            // tocca per cambiare voce; se il dispositivo ha solo voci robotiche, consiglia Edge
            <button
              onClick={nextVoice}
              disabled={voices.length < 2}
              title={voice?.name}
              className="rounded-full px-[0.9em] py-[0.35em] text-[0.7em] font-semibold text-white/50 ring-1 ring-white/10 transition enabled:hover:text-white/80"
            >
              {!voice
                ? "Nessuna voce italiana · apri la TV con Edge"
                : voiceScore(voice) < GOOD_VOICE
                  ? `Voce ${shortVoiceName(voice.name)} (base) · con Edge è molto meglio`
                  : `Voce: ${shortVoiceName(voice.name)}`}
            </button>
          )}
        </div>
      </header>
      <Moments state={state} history={game.history} sound={soundOn} voice={voiceOn} voiceName={voice?.name} />

      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[1.3fr_1fr] gap-[2vh] landscape:grid-cols-[1.7fr_1fr] landscape:grid-rows-1 landscape:gap-[2vw]">
        {/* Il tavolo occupa lo spazio disponibile mantenendo le proporzioni. */}
        <section className="grid min-h-0 place-items-center [container-type:size]">
          <div className="w-[min(100cqw,160cqh)]">
            <Table state={state} variant="tv" flash={flash} flashKey={game.history.length} animatePot />
          </div>
        </section>

        <div className="flex min-h-0 flex-col gap-[2vh]">
          <section className="min-h-0 shrink-0 overflow-hidden rounded-[1.2em] bg-night-800 ring-1 ring-white/5">
            <ol>
              {ranking.map((p, i) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-[0.6em] border-b border-white/5 px-[0.8em] py-[0.35em] last:border-0 ${p.active ? "" : "opacity-45"}`}
                >
                  <span className="tabular w-[1.2em] text-center text-[0.85em] font-black text-white/40">{i + 1}</span>
                  <Avatar name={p.name} seat={p.joinOrder} size="sm" />
                  <span className="flex min-w-0 flex-1 items-center gap-[0.4em] font-bold">
                    <span className="truncate">{p.name}</span>
                    {p.id === state.dealerId && !ended && (
                      <span className="rounded-full bg-gold-400 px-[0.4em] text-[0.6em] font-black text-black">D</span>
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
                  <Sparkline history={game.history} playerId={p.id} />
                  <span
                    className={`tabular w-[4.6em] text-right text-[1.1em] font-black ${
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

          <section className="min-h-0 flex-1 overflow-hidden rounded-[1.2em] bg-night-800 p-[1em] ring-1 ring-white/5">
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
function Sparkline({ history, playerId }: { history: HistoryEntry[]; playerId: PlayerId }) {
  const values = history.filter((h) => playerId in h.balances).map((h) => h.balances[playerId]);
  const W = 160;
  const H = 40;
  if (values.length < 2) return <svg width="4.5em" height="1.4em" aria-hidden />;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const x = (i: number) => (i / (values.length - 1)) * (W - 6) + 3;
  const y = (v: number) => H - 3 - ((v - min) / span) * (H - 6);
  const points = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const lastV = values[values.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="4.5em" height="1.4em" role="img" aria-label="Andamento del saldo nella serata">
      <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 4" strokeWidth="1" />
      <polyline points={points} fill="none" stroke="rgba(232,236,245,0.75)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(lastV)} r="4" fill={lastV < 0 ? "var(--color-loss)" : "var(--color-gain)"} stroke="var(--color-night-800)" strokeWidth="2" />
    </svg>
  );
}
