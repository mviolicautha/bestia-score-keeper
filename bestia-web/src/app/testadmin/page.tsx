"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronLeft, Dices, Play, Shuffle } from "lucide-react";
import { itemsOf, randomCharacter, type CharacterConfig } from "@/lib/avatar/catalog";
import { CharacterOverrides } from "@/lib/avatar/overrides";
import { characterKey } from "@/lib/avatar/store";
import { momentAt, type Moment } from "@/lib/moments";
import { unlock } from "@/lib/sounds";
import { GOOD_VOICE, unlockVoice, useItalianVoices, voiceScore } from "@/lib/announcer";
import { buildScenario, SCENARIOS } from "@/lib/testScenarios";
import { Character, CROPS } from "@/components/Character";
import { MomentPlayer, momentLength, useLeadScene } from "@/components/Moments";
import { BY_BACK, WIN_BY_BACK } from "@/components/bestia/scenes";

/**
 * Pagina di prova (non linkata): mostra i momenti della TV con serate finte, per vedere scenette,
 * prese in giro e durate senza giocare una partita vera. Le situazioni passano dal motore del
 * gioco (src/lib/testScenarios.ts), quindi frasi e importi sono quelli veri.
 */

const NO_CHARACTER = "__nessuno";
const NO_BACK = "__senza";
const BACKS = itemsOf("back");

/** Numeri casuali ripetibili, così il personaggio non cambia tra server e browser. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const faceOf = (seed: number): CharacterConfig => ({ ...randomCharacter(seeded(seed)), back: undefined });

export default function TestAdminPage() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [name, setName] = useState("Dario");
  const [variant, setVariant] = useState(0);
  const [back, setBack] = useState("back_dragon");
  const [faceSeed, setFaceSeed] = useState(7);
  const [customOn, setCustomOn] = useState(false);
  const [custom, setCustom] = useState("");
  const [sound, setSound] = useState(true);
  const [voice, setVoice] = useState(true);
  const voices = useItalianVoices();
  const [voiceName, setVoiceName] = useState("");
  const [short, setShort] = useState(false);
  const [run, setRun] = useState<{ n: number; moment: Moment } | null>(null);

  const heroName = name.trim() || "Dario";
  const moment = useMemo(() => {
    const { state, history } = buildScenario(scenarioId, heroName, variant);
    return momentAt(history, history.length - 1, state);
  }, [scenarioId, heroName, variant]);
  const shown: Moment | null = moment?.kind === "bestia" && customOn ? { ...moment, taunt: custom.trim() || null } : moment;

  // il protagonista col dietro scelto; gli altri con una faccia a caso e nessun dietro (scena generica)
  const hero = useMemo<CharacterConfig | null>(
    () => (back === NO_CHARACTER ? null : { ...faceOf(faceSeed), back: back === NO_BACK ? undefined : back }),
    [back, faceSeed],
  );
  const characters = useMemo(() => {
    if (!hero) return {};
    const out: Record<string, CharacterConfig> = { [characterKey(heroName)]: hero };
    for (const [i, n] of ["Anna", "Bruno", "Carla", "Elena"].entries()) out[characterKey(n)] = faceOf(faceSeed * 31 + i + 1);
    return out;
  }, [hero, heroName, faceSeed]);

  const play = async () => {
    if (!shown) return;
    if (voice) unlockVoice();
    if (sound) await unlock();
    setRun((r) => ({ n: (r?.n ?? 0) + 1, moment: { ...shown, key: (r?.n ?? 0) + 1 } }));
  };

  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const isBestia = moment?.kind === "bestia";

  return (
    <CharacterOverrides value={characters}>
      <main className="mx-auto min-h-dvh max-w-lg px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <Link href="/" className="-ml-2 mb-4 inline-flex items-center gap-1 rounded-full px-2 py-1 text-sm text-white/60 hover:bg-white/10">
          <ChevronLeft size={18} /> Home
        </Link>
        <h1 className="text-3xl font-black">Prova dei momenti TV</h1>
        <p className="mt-1 text-sm text-white/55">Serate finte per vedere scenette, prese in giro e durate come sulla TV. Non tocca nessuna partita.</p>

        <section className="mt-6 space-y-5">
          <Field label="Situazione">
            <select value={scenarioId} onChange={(e) => setScenarioId(e.target.value)} className={INPUT}>
              <optgroup label="Bestia">
                {SCENARIOS.filter((s) => !["vittoria", "piatto-oro", "passata", "diviso"].includes(s.id)).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Altri momenti">
                {SCENARIOS.filter((s) => ["vittoria", "piatto-oro", "passata", "diviso"].includes(s.id)).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>

          <Field label="Protagonista">
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} className={INPUT} />
          </Field>

          <Field label="Personaggio del protagonista">
            <div className="flex items-start gap-3">
              <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10">
                {hero ? <Character config={hero} crop={CROPS.full} className="size-24" /> : <span className="text-4xl">{scenarioId === "vittoria" || scenarioId === "piatto-oro" ? "🏆" : "🐗"}</span>}
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <select value={back} onChange={(e) => setBack(e.target.value)} className={INPUT}>
                  <option value={NO_CHARACTER}>Nessun personaggio (emoji)</option>
                  <option value={NO_BACK}>Senza dietro (scena generica)</option>
                  {BACKS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                      {sceneNote(b.id)}
                    </option>
                  ))}
                </select>
                <button type="button" onClick={() => setFaceSeed((s) => s + 1)} disabled={!hero} className={SMALL_BUTTON}>
                  <Shuffle size={15} /> Cambia faccia
                </button>
              </div>
            </div>
          </Field>

          {isBestia && (
            <Field label="Presa in giro">
              <div className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                {customOn ? (
                  <textarea value={custom} onChange={(e) => setCustom(e.target.value)} rows={3} placeholder="Scrivi la frase da provare" className={`${INPUT} resize-y`} />
                ) : (
                  <p className="text-[15px] italic leading-snug">“{moment.taunt}”</p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!customOn && (
                    <button type="button" onClick={() => setVariant((v) => v + 1)} className={SMALL_BUTTON}>
                      <Dices size={15} /> Altra variante
                    </button>
                  )}
                  <label className="inline-flex items-center gap-2 text-sm text-white/70">
                    <input type="checkbox" checked={customOn} onChange={(e) => setCustomOn(e.target.checked)} className="size-4 accent-gold-400" />
                    Frase personalizzata
                  </label>
                </div>
              </div>
            </Field>
          )}

          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="size-4 accent-gold-400" />
            Suono
          </label>
          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="size-4 accent-gold-400" />
            Annunciatore (dice i nomi)
          </label>
          {voice && (
            <label className="flex items-center gap-2 pl-6 text-sm text-white/70">
              <input type="checkbox" checked={short} onChange={(e) => setShort(e.target.checked)} className="size-4 accent-gold-400" />
              Frasi brevi («Bestia per Dario!»)
            </label>
          )}
          {voice && (
            <select value={voiceName} onChange={(e) => setVoiceName(e.target.value)} className="w-full rounded-xl bg-night-800 px-3 py-2 text-sm ring-1 ring-white/10">
              <option value="">La migliore disponibile{voices[0] ? ` (${voices[0].name})` : ""}</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                  {voiceScore(v) < GOOD_VOICE ? " · base" : ""}
                </option>
              ))}
            </select>
          )}

          <div>
            <button type="button" onClick={play} disabled={!shown} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gold-400 py-4 text-lg font-black text-night-950 active:scale-[0.99] disabled:opacity-40">
              <Play size={20} fill="currentColor" /> Mostra sulla TV
            </button>
            {shown && <Duration moment={shown} />}
            <p className="mt-1 text-center text-xs text-white/40">{scenario.label}</p>
          </div>
        </section>
      </main>

      {run && (
        // stessa grandezza del testo della pagina TV
        <div className="text-[clamp(14px,1.6vw,40px)]">
          <MomentPlayer key={run.n} moment={run.moment} sound={sound} voice={voice ? { name: voiceName || undefined, short } : null} onDone={() => setRun(null)} />
        </div>
      )}
    </CharacterOverrides>
  );
}

function sceneNote(id: string): string {
  const bestia = id in BY_BACK;
  const win = id in WIN_BY_BACK;
  if (bestia && win) return "";
  if (bestia) return " (vittoria generica)";
  if (win) return " (bestia generica)";
  return " (scene generiche)";
}

function Duration({ moment }: { moment: Moment }) {
  const ms = momentLength(moment, useLeadScene(moment));
  return <p className="mt-2 text-center text-sm text-white/55">Resta a schermo {(ms / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 })} s</p>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-white/45">{label}</p>
      {children}
    </div>
  );
}

const INPUT = "w-full rounded-xl bg-night-800 px-3 py-2.5 text-[15px] ring-1 ring-white/10 focus:outline-none focus:ring-gold-400/60";
const SMALL_BUTTON = "inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/15 disabled:opacity-40";
