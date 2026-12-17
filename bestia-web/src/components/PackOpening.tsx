"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Coins, Sparkles, X } from "lucide-react";
import { catalog, getItem } from "@/lib/avatar/catalog";
import { bestRarity, CARD_ART, CARD_BOX, PACKS, RARITIES, RARITY_INFO, type PackCard, type PackInfo, type PackKind, type Rarity } from "@/lib/avatar/packs";
import type { PackResult } from "@/lib/avatar/collection";
import { play, type PackSound } from "@/lib/sounds";
import { Character, cropAround } from "./Character";
import { Button } from "./Sheet";
import { Particles, type ParticlesApi } from "./pack/Particles";
import { TILT_STYLE, useTilt } from "./pack/useTilt";

/**
 * Apertura di una bustina, a tutto schermo:
 * 1. la bustina cade dall'alto e ondeggia; si inclina seguendo il dito e la lamina luccica;
 * 2. si strappa trascinando il dito sulla linea in alto (o con tre tocchi). Dallo strappo esce la
 *    luce del colore della carta più rara: un indizio! Con un'epica o una leggendaria fa scintille;
 * 3. la linguetta vola via, la carta si sbriciola in coriandoli e le carte escono dalla bustina;
 * 4. un tocco gira la carta: ogni rarità ha la sua entrata (la leggendaria oscura lo schermo, gira
 *    più volte e scende una colonna di luce);
 * 5. riepilogo con i pezzi nuovi e i doppioni.
 *
 * I doppioni (da 0015_doppioni.sql) finiscono nell'armadietto: sulla carta girata, o toccandoli nel
 * riepilogo, si sceglie se tenerli o scartarli per gettoni. Le scelte partono quando si esce
 * (onDiscard); chi non sceglie li tiene.
 *
 * Il risultato arriva dal database mentre si strappa la bustina (`result` null = in arrivo).
 */

const TAPS_TO_OPEN = 3;

type Stage = "sealed" | "tearing" | "cards" | "summary";

const vibrate = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* non supportato */
  }
};

const atLeast = (r: Rarity, min: Rarity) => RARITIES.indexOf(r) >= RARITIES.indexOf(min);
const alpha = (rgba: string, a: number) => rgba.replace(/[\d.]+\)$/, `${a})`);

/** Come si gira la carta, per rarità: durata, attesa prima di girare, quando arriva l'effetto, mezzi giri. */
const REVEAL: Record<Rarity, { flipMs: number; delayMs: number; fxMs: number; turns: number }> = {
  comune: { flipMs: 500, delayMs: 0, fxMs: 0, turns: 1 },
  rara: { flipMs: 600, delayMs: 0, fxMs: 380, turns: 1 },
  epica: { flipMs: 850, delayMs: 150, fxMs: 750, turns: 1 },
  // si carica (trema e brilla), poi fa un giro e mezzo
  leggendaria: { flipMs: 1100, delayMs: 550, fxMs: 1450, turns: 3 },
};

export function PackOpening({
  kind,
  result,
  error,
  onClose,
  onWear,
  againLabel,
  onAgain,
  onDiscard,
}: {
  kind: PackKind;
  result: PackResult | null;
  error: string | null;
  onClose: () => void;
  /** "Prova addosso": apre l'editor del personaggio. */
  onWear?: () => void;
  /** "Apri un'altra" (se si può). */
  againLabel?: string;
  onAgain?: () => void;
  /** I doppioni da scartare, quando si esce (chiudi, prova addosso, un'altra). */
  onDiscard?: (dupIds: number[]) => void;
}) {
  const pack = PACKS[kind];
  const tearY = tearYOf(pack);
  const [stage, setStage] = useState<Stage>("sealed");
  const [progress, setProgress] = useState(0); // quanto è strappata: 0 → 1
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [boom, setBoom] = useState(0); // coriandoli + scossa per le leggendarie
  const [discard, setDiscard] = useState<ReadonlySet<number>>(() => new Set());
  const cards = useMemo(() => result?.cards ?? [], [result]);
  const best = bestRarity(cards);
  const fx = useRef<ParticlesApi>(null);
  const packRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const lastEmit = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const sfx = useCallback((s: PackSound) => play(s), []);
  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  function toggleDiscard(card: PackCard, on: boolean) {
    if (card.dupId === undefined || discard.has(card.dupId) === on) return;
    const next = new Set(discard);
    if (on) {
      next.add(card.dupId);
      sfx("coins");
      vibrate(15);
    } else next.delete(card.dupId);
    setDiscard(next);
  }

  // si esce: prima le scelte sui doppioni (una volta sola), poi l'azione
  const leave = useCallback(
    (then: () => void) => () => {
      const ids = cards.filter((c) => c.dupId !== undefined && discard.has(c.dupId)).map((c) => c.dupId!);
      if (ids.length) onDiscard?.(ids);
      then();
    },
    [cards, discard, onDiscard],
  );
  const close = leave(onClose);

  /** Il punto dello strappo, sullo schermo, a una certa percentuale della linea. */
  const tearPoint = useCallback(
    (p: number) => {
      const r = packRef.current?.getBoundingClientRect();
      if (!r || !r.width) return null;
      return {
        x: r.left + r.width * (0.04 + 0.92 * p),
        y: r.top + r.height * (tearY / 100),
        w: r.width,
      };
    },
    [tearY],
  );

  const glow = RARITY_INFO[best].glow;
  const hint = result ? glow : "rgba(255,255,255,0.8)";

  // strappata del tutto e risultato arrivato: via la linguetta
  useEffect(() => {
    if (stage !== "sealed" || progress < 1 || !result) return;
    const t = setTimeout(() => {
      setStage("tearing");
      sfx("rip");
      vibrate([20, 30, 60]);
      const at = tearPoint(0.5);
      if (at) {
        const { from, via, ink } = pack.colors;
        fx.current?.burst({
          x: at.x,
          y: at.y,
          width: at.w,
          count: 70,
          colors: [from, via, ink, "#ffffff"],
          speed: 11,
          kind: "paper",
        });
        fx.current?.burst({
          x: at.x,
          y: at.y,
          width: at.w * 0.6,
          count: 40,
          colors: [alpha(glow, 1), "#ffffff"],
          speed: 13,
          kind: "spark",
        });
      }
    }, 0);
    return () => clearTimeout(t);
  }, [stage, progress, result, sfx, tearPoint, pack.colors, glow]);

  // finito lo strappo, escono le carte
  const empty = cards.length === 0;
  useEffect(() => {
    if (stage !== "tearing") return;
    const t = setTimeout(() => setStage(empty ? "summary" : "cards"), 1000);
    return () => clearTimeout(t);
  }, [stage, empty]);

  // con un'epica o una leggendaria dentro, la bustina chiusa fa scintille (appena si sa)
  useEffect(() => {
    if (stage !== "sealed" || !result || !atLeast(best, "epica")) return;
    const t = setInterval(
      () => {
        const r = packRef.current?.getBoundingClientRect();
        if (!r || !r.width) return;
        const side = Math.random() < 0.5 ? 0 : 1;
        fx.current?.burst({
          x: r.left + r.width * side,
          y: r.top + r.height * (0.2 + Math.random() * 0.6),
          count: best === "leggendaria" ? 6 : 3,
          colors: [alpha(glow, 1), "#ffffff"],
          kind: "spark",
          speed: 4,
          angle: side ? 0 : Math.PI,
          spread: 1.6,
        });
      },
      best === "leggendaria" ? 260 : 520,
    );
    return () => clearInterval(t);
  }, [stage, result, best, glow]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  /** Lo strappo avanza fino a `p`: fruscio a ogni terzo, pezzetti di carta lungo la linea. */
  function tearTo(p: number) {
    const next = Math.min(1, p);
    if (stage !== "sealed" || next <= progress) return;
    const step = (v: number) => Math.floor(v * TAPS_TO_OPEN + 1e-6);
    if (step(next) > step(progress)) {
      sfx("shake");
      vibrate(12 + step(next) * 10);
    }
    if (next - lastEmit.current > 0.04 || next === 1) {
      lastEmit.current = next;
      const at = tearPoint(next);
      if (at)
        fx.current?.burst({
          x: at.x,
          y: at.y,
          count: 5,
          colors: [pack.colors.via, pack.colors.ink, "#ffffff"],
          speed: 4,
          kind: "paper",
        });
    }
    setProgress(next);
  }

  function tapPack() {
    // un tocco = un terzo di strappo
    tearTo(Math.floor(progress * TAPS_TO_OPEN + 1e-6) / TAPS_TO_OPEN + 1 / TAPS_TO_OPEN);
  }

  function tapCard() {
    const card = cards[index];
    if (!card || leaving) return;
    if (!flipped) {
      setFlipped(true);
      const rv = REVEAL[card.rarity];
      later(() => sfx("flip"), rv.delayMs);
      const burstAtCard = (count: number, speed: number) => {
        const r = cardRef.current?.getBoundingClientRect();
        if (!r || !r.width) return;
        const colors = [RARITY_INFO[card.rarity].color, alpha(RARITY_INFO[card.rarity].glow, 1), "#ffffff"];
        fx.current?.burst({
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          width: r.width * 0.8,
          count,
          colors,
          speed,
          kind: "spark",
        });
      };
      if (card.rarity === "leggendaria") {
        vibrate([10, 40, 10, 40, 10, 40]);
        later(() => sfx("legendary"), rv.fxMs - 650); // la fanfara parte col rullo: l'accordo arriva con la carta
        later(() => {
          setBoom((b) => b + 1);
          burstAtCard(90, 15);
          vibrate([40, 60, 40, 60, 120]);
        }, rv.fxMs);
      } else if (card.rarity === "epica") {
        later(() => {
          sfx("epic");
          burstAtCard(50, 11);
          vibrate([30, 40, 60]);
        }, rv.fxMs);
      } else if (card.rarity === "rara") {
        later(() => {
          sfx("rare");
          burstAtCard(18, 7);
        }, rv.fxMs);
      }
      // i doppioni di prima di 0015 diventavano subito gettoni
      if (!card.isNew && card.dupId === undefined) later(() => sfx("coins"), rv.delayMs + rv.flipMs + 200);
      return;
    }
    // carta già girata: vola via, avanti la prossima
    setLeaving(true);
    setTimeout(() => {
      setLeaving(false);
      setFlipped(false);
      if (index + 1 >= cards.length) setStage("summary");
      else setIndex(index + 1);
    }, 380);
  }

  const current = stage === "cards" ? cards[index] : undefined;
  const spotlight = current?.rarity === "leggendaria" && flipped && !leaving;
  const raysColor = stage === "sealed" ? (result && progress > 0 ? alpha(glow, 0.35) : `${pack.colors.via}55`) : alpha(glow, 0.4);

  return (
    <div
      className="fixed inset-0 z-[60] flex touch-manipulation flex-col overflow-hidden bg-night-950 text-white"
      role="dialog"
      aria-modal="true"
      aria-label={`Apertura: ${pack.name}`}
      style={{
        backgroundImage: `radial-gradient(circle at 50% 42%, ${stage === "sealed" ? `${pack.colors.via}40` : alpha(glow, 0.28)}, transparent 65%), linear-gradient(rgba(13,18,32,0.45), rgba(13,18,32,0.8)), url(${CARD_ART.background})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div key={boom} className={`relative flex flex-1 flex-col ${boom ? "animate-screen-shake motion-reduce:animate-none" : ""}`}>
        <header className="relative z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-white/50">{pack.name}</p>
          <button onClick={close} className="rounded-full p-2 text-white/60 hover:bg-white/10" aria-label="Chiudi">
            <X size={22} />
          </button>
        </header>

        {/* raggi di luce dietro a tutto */}
        {stage !== "summary" && <Rays color={raysColor} fast={stage !== "sealed" || progress > 0} />}

        {/* leggendaria: lo schermo si oscura e scende una colonna di luce */}
        {current?.rarity === "leggendaria" && flipped && (
          <div className={`pointer-events-none absolute inset-0 z-[5] transition-opacity duration-500 ${spotlight ? "opacity-100" : "opacity-0"}`} aria-hidden>
            <div className="absolute inset-0 bg-black/75" />
            <div
              className="absolute left-1/2 top-0 h-full w-[min(70vw,300px)] animate-beam motion-reduce:animate-none"
              style={{
                animationDelay: `${REVEAL.leggendaria.fxMs - 150}ms`,
                background: `linear-gradient(to bottom, ${alpha(RARITY_INFO.leggendaria.glow, 0.9)}, ${alpha(RARITY_INFO.leggendaria.glow, 0.25)} 60%, transparent)`,
                maskImage: "linear-gradient(to right, transparent, black 30%, black 70%, transparent)",
                WebkitMaskImage: "linear-gradient(to right, transparent, black 30%, black 70%, transparent)",
              }}
            />
          </div>
        )}

        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4">
          {error ? (
            <div className="max-w-xs text-center">
              <p className="text-lg font-bold">Bustina non aperta</p>
              <p className="mt-2 text-sm text-white/60">{error}</p>
              <Button className="mt-6 w-full" onClick={close}>
                Ok
              </Button>
            </div>
          ) : stage === "sealed" || stage === "tearing" ? (
            <SealedPack
              ref={packRef}
              pack={pack}
              progress={progress}
              tearing={stage === "tearing"}
              waiting={progress >= 1 && !result}
              onTap={tapPack}
              onDrag={tearTo}
              glow={glow}
              hint={hint}
            />
          ) : stage === "cards" ? (
            <CardStack
              ref={cardRef}
              cards={cards}
              index={index}
              flipped={flipped}
              leaving={leaving}
              onTap={tapCard}
              discard={discard}
              onDiscard={toggleDiscard}
            />
          ) : (
            <Summary cards={cards} pack={pack} discard={discard} onDiscard={toggleDiscard} />
          )}
        </div>

        <footer className="relative z-20 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {stage === "cards" && (
            <div className="flex items-center justify-between gap-3">
              <Dots cards={cards} index={index} flipped={flipped} />
              <button
                onClick={() => setStage("summary")}
                className="rounded-full px-4 py-2 text-sm font-semibold text-white/60 ring-1 ring-white/15 hover:bg-white/10"
              >
                Rivela tutto
              </button>
            </div>
          )}
          {stage === "summary" && (
            <div className="mx-auto flex max-w-sm flex-col gap-2">
              {onWear && (
                <Button className="flex items-center justify-center gap-2" onClick={leave(onWear)}>
                  <Sparkles size={18} /> Prova addosso
                </Button>
              )}
              {onAgain && (
                <Button variant="secondary" onClick={leave(onAgain)}>
                  {againLabel ?? "Apri un'altra"}
                </Button>
              )}
              <Button variant="ghost" onClick={close}>
                Chiudi
              </Button>
            </div>
          )}
        </footer>

        {boom > 0 && <Confetti key={`c${boom}`} />}
      </div>
      <Particles ref={fx} />
    </div>
  );
}

// ---------------------------------------------------------------- bustina

/**
 * Il disegno della bustina (si usa anche, piccolo, nella pagina delle bustine e nei regali).
 * Col disegno di Nano Banana il nome va sul nastro e i pezzi sotto; senza, è tutta in CSS.
 * `live`: riflessi olografici che seguono l'inclinazione (variabili --mx/--my di useTilt).
 */
export function PackArt({ pack, className = "", style, live = false }: { pack: PackInfo; className?: string; style?: React.CSSProperties; live?: boolean }) {
  const { from, via, to, ink } = pack.colors;
  if (pack.art) {
    const shape = { inset: 0, ...maskOf(pack.art) };
    return (
      <div className={`@container relative aspect-[678/960] drop-shadow-[0_18px_24px_rgba(0,0,0,0.55)] ${className}`} style={style} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pack.art} alt="" className="absolute inset-0 h-full w-full select-none" draggable={false} />
        {/* il nome sul nastro, i pezzi sotto */}
        <div className="absolute inset-x-[20%] top-[71.5%] flex h-[7%] items-center justify-center" style={{ color: pack.artInk ?? ink }}>
          <span className="truncate text-[9cqw] font-black leading-none drop-shadow-[0_2px_0_rgba(0,0,0,0.45)]">{pack.short}</span>
        </div>
        <div className="absolute inset-x-0 top-[83%] flex justify-center">
          <span className="rounded-full bg-black/45 px-[0.7em] py-[0.2em] text-[5cqw] font-bold uppercase tracking-wider text-white/90 ring-1 ring-white/25">
            {pack.size} pezzi
          </span>
        </div>
        {/* lamina: un riflesso che passa, solo sulla bustina (non sullo sfondo trasparente) */}
        <div
          className="absolute inset-0 animate-foil mix-blend-overlay motion-reduce:animate-none"
          style={{
            ...shape,
            background: "linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.75) 50%, transparent 65%)",
            backgroundSize: "250% 100%",
          }}
        />
        {live && <Holo frame={shape} />}
      </div>
    );
  }
  const crimp = "repeating-linear-gradient(90deg, rgba(0,0,0,0.28) 0 3px, rgba(255,255,255,0.14) 3px 6px)";
  return (
    <div
      className={`relative aspect-[5/7] overflow-hidden rounded-[12%/8.5%] shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8)] ${className}`}
      style={{
        background: `linear-gradient(160deg, ${from}, ${via} 48%, ${to})`,
        ...style,
      }}
      aria-hidden
    >
      {/* righe diagonali e cuciture dentellate */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background: "repeating-linear-gradient(135deg, rgba(255,255,255,0.18) 0 2px, transparent 2px 14px)",
        }}
      />
      <div className="absolute inset-x-0 top-0 h-[7%]" style={{ background: crimp }} />
      <div className="absolute inset-x-0 bottom-0 h-[7%]" style={{ background: crimp }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center" style={{ color: ink }}>
        <span className="text-[2.6em] leading-none drop-shadow-[0_3px_0_rgba(0,0,0,0.25)]">♠</span>
        <span className="mt-[0.3em] text-[0.62em] font-black uppercase tracking-[0.4em]">Bestia</span>
        <span className="mt-[0.9em] px-[0.6em] text-[0.78em] font-black leading-tight">{pack.short}</span>
        <span
          className="mt-[0.5em] rounded-full px-[0.7em] py-[0.15em] text-[0.5em] font-bold uppercase tracking-wider ring-1"
          style={{
            borderColor: ink,
            ["--tw-ring-color" as string]: `${ink}88`,
          }}
        >
          {pack.size} pezzi
        </span>
      </div>
      <div
        className="absolute inset-0 animate-foil mix-blend-overlay motion-reduce:animate-none"
        style={{
          background: "linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.75) 50%, transparent 65%)",
          backgroundSize: "250% 100%",
        }}
      />
      {live && <Holo />}
    </div>
  );
}

/** Un livello che si vede solo dove l'immagine è piena (per i riflessi sui disegni scontornati). */
const maskOf = (url: string): React.CSSProperties => ({
  maskImage: `url(${url})`,
  WebkitMaskImage: `url(${url})`,
  maskSize: "100% 100%",
  WebkitMaskSize: "100% 100%",
});

/**
 * Riflessi della lamina: arcobaleno e bagliore che si spostano con l'inclinazione.
 * `frame`: stile (posizione e maschera) per stare solo sopra a un disegno scontornato. La maschera
 * va su ogni livello: messa su un contenitore lo isolerebbe e i livelli non si fonderebbero col disegno.
 */
function Holo({ strong = false, frame }: { strong?: boolean; frame?: React.CSSProperties }) {
  const place = frame ?? { inset: 0 };
  return (
    <>
      <div
        className={`pointer-events-none absolute mix-blend-color-dodge ${strong ? "opacity-45" : "opacity-[0.18]"}`}
        style={{
          ...place,
          background: "repeating-linear-gradient(115deg, #ff6ad5 0%, #c774e8 6%, #8795e8 12%, #94d0ff 18%, #b8ffd9 24%, #ffe0a3 30%, #ff6ad5 36%)",
          backgroundSize: "300% 300%",
          backgroundPosition: "var(--mx, 50%) var(--my, 50%)",
        }}
      />
      <div
        className={`pointer-events-none absolute mix-blend-overlay ${strong ? "opacity-80" : "opacity-45"}`}
        style={{
          ...place,
          background: "radial-gradient(circle at var(--mx, 50%) var(--my, 30%), rgba(255,255,255,0.8), transparent 45%)",
        }}
      />
    </>
  );
}

// strappo a zig-zag poco sotto il bordo superiore (sul disegno: subito sotto la cucitura d'argento)
const tearYOf = (pack: PackInfo) => (pack.art ? 10.5 : 17);
const zigzag = (y: number) => Array.from({ length: 13 }, (_, i) => `${(i * 100) / 12}% ${y + (i % 2 ? 1.4 : -1.4)}%`);
const capClip = (y: number) => `polygon(0 0, 100% 0, ${zigzag(y).reverse().join(", ")})`;
const bodyClip = (y: number) => `polygon(${zigzag(y).join(", ")}, 100% 100%, 0 100%)`;

function SealedPack({
  ref,
  pack,
  progress,
  tearing,
  waiting,
  onTap,
  onDrag,
  glow,
  hint,
}: {
  ref: React.Ref<HTMLDivElement>;
  pack: PackInfo;
  progress: number;
  tearing: boolean;
  waiting: boolean;
  onTap: () => void;
  onDrag: (p: number) => void;
  glow: string;
  /** Colore della luce che esce dallo strappo. */
  hint: string;
}) {
  const tilt = useTilt<HTMLDivElement>(!tearing, 12);
  const drag = useRef<{
    x: number;
    start: number;
    w: number;
    moved: boolean;
  } | null>(null);
  const dragged = useRef(false);
  const taps = Math.floor(progress * TAPS_TO_OPEN + 1e-6);
  const size = "w-[min(62vw,250px)] text-[min(9vw,38px)]";
  const p = tearing ? 1 : progress;
  const tearY = tearYOf(pack);

  return (
    <div className="flex flex-col items-center">
      <button
        onClick={() => {
          // dopo un trascinamento il browser manda anche un click: non è un tocco
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onTap();
        }}
        onPointerDown={(e) => {
          if (tearing) return;
          drag.current = {
            x: e.clientX,
            start: progress,
            w: e.currentTarget.getBoundingClientRect().width || 250,
            moved: false,
          };
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = Math.abs(e.clientX - d.x);
          if (dx > 10) d.moved = true;
          if (d.moved) onDrag(d.start + dx / (d.w * 0.85));
        }}
        onPointerUp={() => {
          if (drag.current?.moved) dragged.current = true;
          drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
        disabled={tearing}
        className="relative touch-none select-none outline-none"
        style={{ perspective: "900px" }}
        aria-label={`Tocca per aprire (${Math.max(0, TAPS_TO_OPEN - taps)} tocchi)`}
      >
        <div ref={tilt} style={TILT_STYLE}>
          <div className="animate-pack-drop motion-reduce:animate-none">
            <div className={tearing ? "" : "animate-pack-float motion-reduce:animate-none"}>
              <div
                key={taps}
                className={waiting ? "animate-pack-rumble" : taps > 0 && !tearing ? "animate-pack-shake motion-reduce:animate-none" : ""}
                style={{ ["--amp" as string]: String(1 + taps * 0.8) }}
              >
                <div ref={ref} className={`relative ${size}`}>
                  {/* le carte dentro: escono dall'apertura mentre la bustina cade */}
                  {tearing && (
                    <div className={`absolute inset-x-[10%] top-[12%] ${CARD_ASPECT} animate-cards-rise motion-reduce:animate-none`}>
                      {[2, 1, 0].map((i) => (
                        <div
                          key={i}
                          className="absolute inset-0"
                          style={{
                            transform: `translate(${i * 4}px, ${i * -4}px) rotate(${i * 2}deg)`,
                          }}
                        >
                          <CardBack />
                        </div>
                      ))}
                    </div>
                  )}
                  {/* corpo e linguetta: due copie ritagliate, così la linguetta può volare via */}
                  <div className={`relative z-10 ${tearing ? "animate-body-drop" : ""}`} style={{ clipPath: bodyClip(tearY) }}>
                    <PackArt pack={pack} live />
                  </div>
                  {/* luce che esce dallo strappo, dietro la linguetta che si alza */}
                  <div
                    className="pointer-events-none absolute left-[3%] z-10 h-[9%] rounded-full blur-[6px] transition-[width] duration-150"
                    style={{
                      top: `${tearY - 7}%`,
                      width: `${p * 94}%`,
                      background: hint,
                      opacity: p > 0 && !tearing ? 1 : 0,
                    }}
                  />
                  <div
                    className={`absolute inset-0 z-20 ${tearing ? "animate-cap-fly" : "transition-transform duration-150"}`}
                    style={{
                      clipPath: capClip(tearY),
                      transformOrigin: `100% ${tearY}%`,
                      ["--lift" as string]: `${-p * 7}px`,
                      ["--tilt" as string]: `${-p * 8}deg`,
                      transform: "translateY(var(--lift)) rotate(var(--tilt))",
                    }}
                  >
                    <PackArt pack={pack} live />
                  </div>
                  {/* la linea da seguire col dito: tratteggiata, si accende dove è strappata */}
                  {!tearing && (
                    <div className="pointer-events-none absolute inset-x-[4%] z-30" style={{ top: `${tearY}%` }}>
                      <div
                        className="h-[3px] -translate-y-1/2 drop-shadow-[0_0_2px_rgba(0,0,0,0.9)]"
                        style={{
                          background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.95) 0 7px, transparent 7px 12px)",
                        }}
                      />
                      <div
                        className="absolute left-0 top-0 h-[3px] -translate-y-1/2 rounded-full bg-white transition-[width] duration-150"
                        style={{
                          width: `${progress * 100}%`,
                          boxShadow: `0 0 12px 3px ${hint}`,
                        }}
                      />
                      {progress === 0 && !waiting && (
                        <span className="absolute top-1 -translate-x-1/2 animate-swipe-hint text-[0.8em] drop-shadow-lg motion-reduce:hidden" aria-hidden>
                          👆
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        {tearing && (
          <span
            className="pointer-events-none absolute left-1/2 z-30 h-80 w-80 -translate-x-1/2 -translate-y-1/2 animate-flash rounded-full"
            style={{
              top: `${tearY}%`,
              background: `radial-gradient(circle, white 0%, ${glow} 35%, transparent 70%)`,
            }}
          />
        )}
      </button>
      <p className={`mt-10 h-6 text-center text-sm font-semibold text-white/75 ${tearing ? "opacity-0" : "animate-bounce-soft motion-reduce:animate-none"}`}>
        {waiting ? "Un attimo…" : progress === 0 ? "Trascina il dito sulla linea per strapparla" : progress < 0.6 ? "Ancora!" : "Strappala!"}
      </p>
      <p className={`mt-1 h-4 text-center text-xs text-white/35 ${progress > 0 || tearing ? "opacity-0" : ""}`}>oppure toccala tre volte</p>
    </div>
  );
}

function Rays({ color, fast }: { color: string; fast: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div
        className="absolute left-1/2 top-[45%] h-[170vmax] w-[170vmax] animate-rays motion-reduce:animate-none"
        style={{
          background: `repeating-conic-gradient(${color} 0deg 6deg, transparent 6deg 20deg)`,
          maskImage: "radial-gradient(circle, black 0%, transparent 42%)",
          WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 42%)",
          animationDuration: fast ? "9s" : "22s",
          transform: "translate(-50%, -50%)",
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- carte

const CARD_SIZE = "w-[min(66vw,260px)]";
/** Proporzioni della carta: quelle della cornice (CARD_BOX). */
const CARD_ASPECT = "aspect-[690/943]";

function CardStack({
  ref,
  cards,
  index,
  flipped,
  leaving,
  onTap,
  discard,
  onDiscard,
}: {
  ref: React.Ref<HTMLDivElement>;
  cards: PackCard[];
  index: number;
  flipped: boolean;
  leaving: boolean;
  onTap: () => void;
  discard: ReadonlySet<number>;
  onDiscard: (card: PackCard, on: boolean) => void;
}) {
  const tilt = useTilt<HTMLDivElement>(true, 10);
  const rest = cards.slice(index + 1, index + 4);
  const card = cards[index];
  if (!card) return null;
  const rv = REVEAL[card.rarity];
  const tease = !flipped && atLeast(card.rarity, "epica");
  const charging = flipped && card.rarity === "leggendaria";
  const info = RARITY_INFO[card.rarity];
  return (
    <div className="flex flex-col items-center">
      {/*
        La carta in 3D non riceve tocchi: girata di 180° Chrome non la trova più e il tocco finisce
        al contenitore. Li raccoglie un pulsante piatto e trasparente sopra.
      */}
      <div className="relative">
        <div className="pointer-events-none" style={{ perspective: "1000px" }}>
          <div ref={tilt} style={TILT_STYLE}>
            <div ref={ref} className={`relative ${CARD_SIZE} ${CARD_ASPECT}`}>
              {/* le carte che aspettano, sfalsate dietro (anche in profondità: nella scena 3D lo z-index non conta) */}
              {rest
                .map((c, i) => (
                  <div
                    key={`${index + 1 + i}-${c.id}`}
                    className="absolute inset-0"
                    style={{
                      transform: `translate3d(${(i + 1) * 7}px, ${(i + 1) * -7}px, ${(i + 1) * -12}px) rotate(${(i + 1) * 2.5}deg)`,
                      zIndex: 3 - i,
                    }}
                  >
                    <CardBack />
                  </div>
                ))
                .reverse()}
              {/* onda d'urto all'arrivo di una carta epica o leggendaria */}
              {flipped && atLeast(card.rarity, "epica") && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-0 aspect-square w-full -translate-x-1/2 -translate-y-1/2" aria-hidden>
                  <span
                    className="absolute inset-0 animate-shock rounded-full border-4 motion-reduce:hidden"
                    style={{
                      borderColor: info.color,
                      boxShadow: `0 0 40px 10px ${info.glow}, inset 0 0 30px 6px ${info.glow}`,
                      animationDelay: `${rv.fxMs}ms`,
                    }}
                  />
                </div>
              )}
              <div
                key={index}
                className={`absolute inset-0 z-10 motion-reduce:animate-none ${leaving ? "animate-card-out" : index === 0 ? "animate-card-settle" : "animate-card-next"}`}
                style={{ transformStyle: "preserve-3d" }}
              >
                {/* chi trema e chi gira sono due elementi: l'animazione del tremolio sovrascriverebbe la rotazione */}
                <div
                  className={`relative h-full w-full motion-reduce:animate-none ${tease ? "animate-pack-rumble" : charging ? "animate-card-charge" : ""}`}
                  style={{ transformStyle: "preserve-3d", ["--amp" as string]: card.rarity === "leggendaria" ? "0.7" : "0.3" }}
                >
                  <div
                    className="relative h-full w-full transition-transform motion-reduce:transition-none"
                    style={{
                      transformStyle: "preserve-3d",
                      transform: flipped ? `rotateY(${180 * rv.turns}deg)` : "rotateY(0deg)",
                      transitionDuration: `${rv.flipMs}ms`,
                      transitionDelay: flipped ? `${rv.delayMs}ms` : "0ms",
                      transitionTimingFunction: card.rarity === "leggendaria" ? "cubic-bezier(0.5, 0, 0.2, 1)" : "cubic-bezier(0.3, 1.4, 0.5, 1)",
                    }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{
                        backfaceVisibility: "hidden",
                        WebkitBackfaceVisibility: "hidden",
                      }}
                    >
                      <CardBack glow={tease || charging ? info.glow : card.rarity === "rara" ? RARITY_INFO.rara.glow : undefined} />
                    </div>
                    <div
                      className="absolute inset-0"
                      style={{
                        backfaceVisibility: "hidden",
                        WebkitBackfaceVisibility: "hidden",
                        transform: "rotateY(180deg)",
                      }}
                    >
                      <CardFront
                        card={card}
                        big
                        revealed={flipped}
                        discarded={card.dupId !== undefined && discard.has(card.dupId)}
                        sheenDelay={rv.delayMs + rv.flipMs * 0.6}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <button
          onClick={onTap}
          className="absolute inset-0 z-20 touch-none select-none rounded-[4%] outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          aria-label={flipped ? `${getItem(card.id)?.label ?? card.id}: tocca per la prossima` : "Tocca per girare la carta"}
        />
      </div>
      {flipped && card.dupId !== undefined ? (
        <DuplicateChoice card={card} discarded={discard.has(card.dupId)} onDiscard={onDiscard} />
      ) : (
        <p className="mt-8 h-5 text-sm font-semibold text-white/60">
          {flipped ? (index + 1 < cards.length ? "Tocca per la prossima" : "Tocca per il riepilogo") : "Tocca per girare"}
        </p>
      )}
    </div>
  );
}

/** Sotto la carta doppione girata: tenerla nell'armadietto o scartarla per gettoni. */
function DuplicateChoice({ card, discarded, onDiscard }: { card: PackCard; discarded: boolean; onDiscard: (card: PackCard, on: boolean) => void }) {
  const base = "flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-bold ring-1 transition active:scale-[0.97]";
  return (
    <div className="mt-5 w-[min(80vw,300px)] animate-pop-in motion-reduce:animate-none">
      <p className="mb-2 text-center text-xs font-semibold text-white/55">Doppione: lo tieni per gli scambi o lo scarti?</p>
      <div className="flex gap-2" role="radiogroup" aria-label="Cosa fare del doppione">
        <button
          role="radio"
          aria-checked={!discarded}
          onClick={() => onDiscard(card, false)}
          className={`${base} ${!discarded ? "bg-sky-400 text-night-950 ring-sky-300" : "bg-night-800 text-white/70 ring-white/15"}`}
        >
          <Archive size={16} /> Conserva
        </button>
        <button
          role="radio"
          aria-checked={discarded}
          onClick={() => onDiscard(card, true)}
          className={`${base} ${discarded ? "bg-gold-400 text-night-950 ring-gold-300" : "bg-night-800 text-white/70 ring-white/15"}`}
        >
          <Coins size={16} /> Scarta +{card.value ?? 0}
        </button>
      </div>
    </div>
  );
}

function CardBack({ glow }: { glow?: string }) {
  return (
    <div
      className={`relative h-full w-full rounded-[4.5%/3.3%] ${glow ? "animate-tease motion-reduce:animate-none" : ""}`}
      style={{
        ["--glow" as string]: glow,
        boxShadow: glow ? undefined : "0 18px 40px -12px rgba(0,0,0,0.8)",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CARD_ART.back} alt="" className="absolute inset-0 h-full w-full select-none" draggable={false} />
    </div>
  );
}

/** Dove va la tela della cornice (1024×1024) rispetto alla carta: gli ornamenti escono dai bordi. */
const FRAME_POS: React.CSSProperties = {
  left: `${(-CARD_BOX.x / CARD_BOX.w) * 100}%`,
  top: `${(-CARD_BOX.y / CARD_BOX.h) * 100}%`,
  width: `${(1024 / CARD_BOX.w) * 100}%`,
  height: `${(1024 / CARD_BOX.h) * 100}%`,
};
/** La finestra della cornice (dove sta il pezzo) e la targhetta (nome e rarità), in % della carta. */
const WINDOW = "left-[8%] right-[8%] top-[7.2%] bottom-[34%]";
const PLATE = "left-[10%] right-[10%] top-[74%] bottom-[5.5%]";
/** Colore delle scritte sulla targhetta: scuro sull'argento e sull'oro, chiaro sul blu e sul viola. */
const PLATE_INK: Record<Rarity, string> = {
  comune: "#1f2633",
  rara: "#ffffff",
  epica: "#ffffff",
  leggendaria: "#4a2c00",
};

/** La carta girata: il pezzo nella cornice della sua rarità, e "Nuovo!", "Doppione" oppure i gettoni del doppione scartato. */
export function CardFront({
  card,
  big = false,
  revealed = true,
  discarded = false,
  sheenDelay,
}: {
  card: PackCard;
  big?: boolean;
  revealed?: boolean;
  discarded?: boolean;
  /** Carta grande appena girata: un riflesso la attraversa dopo questi millisecondi. */
  sheenDelay?: number;
}) {
  const item = getItem(card.id);
  const r = RARITY_INFO[card.rarity];
  const category = catalog.categories.find((c) => c.id === item?.category)?.label;
  const legendary = card.rarity === "leggendaria";
  const shiny = atLeast(card.rarity, "epica");
  const frame = CARD_ART.frames[card.rarity];
  const onFrame = { ...FRAME_POS, ...maskOf(frame) };
  const stampDelay = sheenDelay !== undefined ? { animationDelay: `${sheenDelay + 150}ms` } : undefined;
  const stamp = `absolute right-[10%] top-[9.5%] z-10 animate-stamp rounded-lg font-black shadow-lg motion-reduce:animate-none ${big ? "px-2.5 py-1 text-sm" : "px-1 py-0.5 text-[8px]"}`;
  return (
    <div className="relative h-full w-full">
      {/* alone della rarità */}
      <div
        className="absolute inset-[2%] rounded-[4%]"
        style={{
          boxShadow: revealed && card.rarity !== "comune" ? `0 0 ${big ? 50 : 18}px ${big ? 8 : 2}px ${r.glow}` : "0 14px 30px -10px rgba(0,0,0,0.8)",
        }}
      />
      {/* il pezzo, nella finestra */}
      <div className={`absolute ${WINDOW} overflow-hidden bg-gradient-to-b from-night-600 to-night-900`}>
        {shiny && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 55%, ${r.glow}, transparent 70%)`,
            }}
          />
        )}
        {item && <Character config={{ [item.category]: item.id }} crop={cropAround(item.box, 1.2)} className="absolute inset-0 m-auto h-full" />}
        {legendary && (
          <div
            className="pointer-events-none absolute inset-0 animate-holo mix-blend-color-dodge opacity-60 motion-reduce:animate-none"
            style={{
              background:
                "linear-gradient(115deg, transparent 20%, rgba(255,240,180,0.7) 35%, rgba(255,120,220,0.5) 45%, rgba(120,220,255,0.5) 55%, transparent 70%)",
              backgroundSize: "200% 100%",
            }}
          />
        )}
        {big && shiny && <Holo strong />}
      </div>
      {/* la targhetta sotto la cornice (si vede dal disegno) e la cornice sopra a tutto */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frame} alt="" className="pointer-events-none absolute max-w-none select-none" style={FRAME_POS} draggable={false} />
      {/* il metallo della cornice luccica con l'inclinazione; appena girata la attraversa un riflesso */}
      {big && <Holo frame={onFrame} strong={shiny} />}
      {big && revealed && sheenDelay !== undefined && (
        <div
          className="pointer-events-none absolute animate-sheen mix-blend-overlay motion-reduce:hidden"
          style={{
            ...onFrame,
            animationDelay: `${sheenDelay}ms`,
            background: "linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.95) 50%, transparent 70%)",
            backgroundSize: "250% 100%",
            backgroundPosition: "160% 0",
          }}
        />
      )}
      <div className={`absolute ${PLATE} flex flex-col items-center justify-center text-center`} style={{ color: PLATE_INK[card.rarity] }}>
        <p className={`w-full truncate font-black leading-tight ${big ? "text-lg" : "text-[10px]"}`}>{item?.label ?? card.id}</p>
        <p className={`font-bold uppercase tracking-wider opacity-75 ${big ? "mt-0.5 text-xs" : "text-[7px]"}`}>
          {r.label}
          {big && category ? ` · ${category}` : null}
        </p>
      </div>
      {revealed &&
        (card.isNew ? (
          <span className={`${stamp} bg-gain uppercase text-night-950`} style={stampDelay}>
            Nuovo!
          </span>
        ) : card.dupId !== undefined && !discarded ? (
          <span key="dup" className={`${stamp} flex items-center gap-1 bg-night-950/90 uppercase text-sky-300 ring-1 ring-sky-300/50`} style={stampDelay}>
            <Archive size={big ? 15 : 9} /> Doppione
          </span>
        ) : (
          <span key="coins" className={`${stamp} flex items-center gap-1 bg-night-950/90 text-gold-400 ring-1 ring-gold-400/50`}>
            <Coins size={big ? 15 : 9} /> +{card.dupId !== undefined ? (card.value ?? 0) : card.coins}
          </span>
        ))}
      {revealed && discarded && <div className="pointer-events-none absolute inset-0 rounded-[4%] bg-night-950/55" aria-hidden />}
    </div>
  );
}

function Dots({ cards, index, flipped }: { cards: PackCard[]; index: number; flipped: boolean }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`Carta ${index + 1} di ${cards.length}`}>
      {cards.map((c, i) => {
        const shown = i < index || (i === index && flipped);
        return (
          <span
            key={i}
            className={`h-2.5 rounded-full transition-all ${i === index ? "w-6" : "w-2.5"}`}
            style={{
              background: shown ? RARITY_INFO[c.rarity].color : "rgba(255,255,255,0.18)",
            }}
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- riepilogo

function Summary({
  cards,
  pack,
  discard,
  onDiscard,
}: {
  cards: PackCard[];
  pack: PackInfo;
  discard: ReadonlySet<number>;
  onDiscard: (card: PackCard, on: boolean) => void;
}) {
  const fresh = cards.filter((c) => c.isNew).length;
  const isOut = (c: PackCard) => c.dupId !== undefined && discard.has(c.dupId);
  const coins = cards.reduce((s, c) => s + c.coins + (isOut(c) ? (c.value ?? 0) : 0), 0);
  const kept = cards.filter((c) => c.dupId !== undefined && !isOut(c)).length;
  const choosable = cards.some((c) => c.dupId !== undefined);
  const sorted = [...cards].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
  const chipsAt = { animationDelay: `${sorted.length * 110 + 250}ms` };
  return (
    <div className="w-full max-w-md text-center">
      <p className="text-xs font-bold uppercase tracking-[0.25em] text-gold-400">{pack.name}</p>
      <h2 className="mt-1 animate-pop-in text-3xl font-black motion-reduce:animate-none">
        {fresh === 0 ? "Tutti doppioni!" : fresh === cards.length ? "Tutti nuovi!" : "Ecco cosa c'era"}
      </h2>
      {/* le carte arrivano una alla volta, come distribuite */}
      <div
        className="mx-auto mt-6 grid max-w-sm gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${Math.min(3, cards.length)}, minmax(0, 1fr))`,
        }}
      >
        {sorted.map((c, i) =>
          c.dupId !== undefined ? (
            <button
              key={c.id}
              onClick={() => onDiscard(c, !isOut(c))}
              className={`${CARD_ASPECT} animate-deal outline-none transition active:scale-95 motion-reduce:animate-none`}
              style={{ animationDelay: `${i * 110}ms` }}
              aria-label={`${getItem(c.id)?.label ?? c.id}: ${isOut(c) ? `scartato per ${c.value ?? 0} gettoni, tocca per tenerlo` : `conservato, tocca per scartarlo (+${c.value ?? 0})`}`}
            >
              <CardFront card={c} discarded={isOut(c)} />
            </button>
          ) : (
            <div key={c.id} className={`${CARD_ASPECT} animate-deal motion-reduce:animate-none`} style={{ animationDelay: `${i * 110}ms` }}>
              <CardFront card={c} />
            </div>
          ),
        )}
      </div>
      {choosable && <p className="mt-3 text-xs text-white/45">Tocca un doppione per scartarlo o tenerlo</p>}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm">
        {fresh > 0 && (
          <span className="animate-pop-in rounded-full bg-gain/15 px-3 py-1.5 font-bold text-gain motion-reduce:animate-none" style={chipsAt}>
            {fresh} {fresh === 1 ? "pezzo nuovo" : "pezzi nuovi"}
          </span>
        )}
        {kept > 0 && (
          <span
            className="flex animate-pop-in items-center gap-1.5 rounded-full bg-sky-400/15 px-3 py-1.5 font-bold text-sky-300 motion-reduce:animate-none"
            style={chipsAt}
          >
            <Archive size={15} /> {kept} {kept === 1 ? "doppione nell'armadietto" : "doppioni nell'armadietto"}
          </span>
        )}
        {coins > 0 && (
          <span className="flex items-center gap-1.5 rounded-full bg-gold-400/15 px-3 py-1.5 font-bold text-gold-400">
            <Coins size={15} /> +{coins} {choosable ? "dagli scartati" : "dai doppioni"}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- coriandoli

const CONFETTI_COLORS = ["#ffbf2e", "#ffd54a", "#fff3c4", "#c06cff", "#4fa8ff", "#69f0ae", "#ff6b6b"];

function seeded(i: number, salt: number) {
  const v = Math.sin(i * 91.17 + salt * 13.73) * 43758.5453;
  return v - Math.floor(v);
}

function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden motion-reduce:hidden" aria-hidden>
      {Array.from({ length: 60 }, (_, i) => {
        const angle = seeded(i, 1) * Math.PI * 2;
        const dist = 90 + seeded(i, 2) * 180;
        const w = 6 + seeded(i, 3) * 7;
        return (
          <span
            key={i}
            className="absolute left-1/2 top-[42%] animate-confetti"
            style={{
              width: w,
              height: w * (seeded(i, 4) > 0.5 ? 0.45 : 1),
              borderRadius: seeded(i, 5) > 0.7 ? "50%" : 2,
              background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              ["--dx" as string]: `${Math.cos(angle) * dist}px`,
              ["--dy" as string]: `${Math.sin(angle) * dist - 80}px`,
              ["--r" as string]: `${(seeded(i, 6) - 0.5) * 1080}deg`,
              animationDelay: `${seeded(i, 7) * 0.15}s`,
            }}
          />
        );
      })}
    </div>
  );
}
