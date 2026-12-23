"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import { Particles, type ParticlesApi } from "@/components/pack/Particles";
import { play, unlock, type SoundKind } from "@/lib/sounds";
import { ClockContext, type Clock } from "./clock";
import { shrikhand } from "./font";
import "./wrapped.css";

/** Cosa succede a tempo con la schermata: un suono, uno scoppio di coriandoli. */
export interface Cue {
  at: number;
  sound?: SoundKind;
  burst?: "coriandoli" | "scintille" | "monete";
}

export interface Slide {
  id: string;
  /** Per chi usa lo screen reader. */
  label: string;
  /** Sfondo, colore delle scritte e colore dei disegni di fondo. */
  colors: { bg: string; ink: string; c2: string };
  /** Attesa prima di svelare: millisecondi, oppure "tap" se si aspetta un tocco. */
  before?: number | "tap";
  /** Durata dopo aver svelato (o in tutto); senza, la schermata resta ferma. */
  ms: number | null;
  cues?: Cue[];
  /** Suono all'ingresso, durante l'attesa. */
  intro?: SoundKind;
  render: (revealed: boolean) => React.ReactNode;
}

const HOLD_MS = 280;
const GOLD = ["#f7b52c", "#ffe08a", "#fff1d6", "#d98a00"];
const PARTY = ["#c8102e", "#f7b52c", "#0b8a55", "#fff1d6", "#f59bb0"];

interface Pos {
  i: number;
  revealed: boolean;
  back: boolean;
  /** Cambia a ogni ingresso, anche tornando sulla stessa schermata. */
  n: number;
}

/**
 * Il palco: schermate a tutto schermo che vanno avanti da sole. Tocco a destra avanti (o svela),
 * a sinistra indietro, tenere premuto mette in pausa; frecce e spazio dalla tastiera.
 */
export function Player({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const [pos, setPos] = useState<Pos>({ i: 0, revealed: slides[0].before === undefined, back: false, n: 0 });
  const [old, setOld] = useState<Pos | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const elapsed = useRef(0);
  const particles = useRef<ParticlesApi>(null);
  const bar = useRef<HTMLElement>(null);
  const press = useRef<{ at: number; timer: number } | null>(null);
  const clock = useMemo<Clock>(() => ({ now: () => elapsed.current }), []);
  const slide = slides[pos.i];

  const go = useCallback(
    (i: number) => {
      if (i < 0 || i >= slides.length) return;
      elapsed.current = 0;
      setOld(pos);
      setPos({ i, revealed: slides[i].before === undefined, back: i < pos.i, n: pos.n + 1 });
    },
    [pos, slides],
  );
  const reveal = useCallback(() => {
    elapsed.current = 0;
    setPos((p) => ({ ...p, revealed: true }));
  }, []);
  const forward = useCallback(() => {
    if (!pos.revealed) {
      if (slide.before === "tap") void unlock();
      reveal();
    } else go(pos.i + 1);
  }, [pos, slide, reveal, go]);

  // la schermata vecchia resta sotto finché la nuova non l'ha coperta
  useEffect(() => {
    if (!old) return;
    const t = window.setTimeout(() => setOld(null), 850);
    return () => window.clearTimeout(t);
  }, [old]);

  // il tempo che passa: suoni e coriandoli a tempo, poi si svela o si va avanti
  const mutedRef = useRef(muted);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    if (paused) return;
    let raf = 0;
    let last = performance.now();
    let from = elapsed.current === 0 ? -1 : elapsed.current;
    const total = pos.revealed ? slide.ms : slide.before === "tap" ? null : (slide.before ?? 0);
    const wait = typeof slide.before === "number" ? slide.before : 0;
    const tick = (now: number) => {
      // un fotogramma lunghissimo (scheda in secondo piano) non deve far saltare la schermata
      elapsed.current += Math.min(100, Math.max(0, now - last));
      last = now;
      const t = elapsed.current;
      if (pos.revealed)
        for (const c of slide.cues ?? []) {
          if (c.at <= from || c.at > t) continue;
          if (c.sound && !mutedRef.current) play(c.sound);
          if (c.burst) burst(particles.current, c.burst);
        }
      else if (from < 0 && slide.intro && !mutedRef.current) play(slide.intro);
      from = t;
      const whole = wait + (slide.ms ?? 0);
      const done = pos.revealed ? (slide.ms === null ? 1 : (wait + t) / whole) : total === null ? 0 : t / whole;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, done)})`;
      if (total !== null && t >= total) return pos.revealed ? go(pos.i + 1) : reveal();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pos, paused, slide, go, reveal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // sui pulsanti Invio e spazio devono restare un clic
      const onControl = (e.target as HTMLElement | null)?.closest?.("button, a");
      if (e.key === "ArrowRight" || (!onControl && (e.key === " " || e.key === "Enter"))) {
        e.preventDefault();
        if (!e.repeat) forward();
      } else if (e.key === "ArrowLeft") go(pos.i - 1);
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [forward, go, onClose, pos.i]);

  // cambiando app ci si ferma; al ritorno si riprende
  useEffect(() => {
    const onVisible = () => setPaused(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const isControl = (e: React.PointerEvent) => !!(e.target as HTMLElement).closest("button, a");
  const cancelPress = () => {
    if (!press.current) return;
    window.clearTimeout(press.current.timer);
    press.current = null;
    setPaused(false);
  };

  return (
    <div
      className={`wr-stage ${shrikhand.variable} ${paused ? "wr-paused" : ""}`}
      role="region"
      aria-roledescription="storia"
      aria-label="Natale in Bestia"
      data-slide={slide.id}
      data-index={pos.i}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (isControl(e) || !e.isPrimary) return;
        press.current = { at: performance.now(), timer: window.setTimeout(() => setPaused(true), HOLD_MS) };
      }}
      onPointerUp={(e) => {
        const p = press.current;
        if (!p) return;
        cancelPress();
        if (performance.now() - p.at >= HOLD_MS) return;
        if (e.clientX < window.innerWidth * 0.3 && pos.i > 0) go(pos.i - 1);
        else forward();
      }}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
    >
      <ClockContext.Provider value={clock}>
        {[old, pos].map((p) => {
          if (!p) return null;
          const s = slides[p.i];
          const current = p === pos;
          return (
            <section
              key={p.n}
              aria-hidden={!current}
              inert={!current}
              aria-label={s.label}
              className={`wr-slide ${current ? (p.back ? "wr-enter-back" : p.n > 0 ? "wr-enter" : "") : "wr-old"}`}
              style={{ "--bg": s.colors.bg, "--ink": s.colors.ink, "--c2": s.colors.c2 } as React.CSSProperties}
            >
              {s.render(p.revealed)}
            </section>
          );
        })}
      </ClockContext.Provider>
      <Particles ref={particles} />
      <div className="wr-top">
        <div className="wr-bars" aria-hidden>
          {slides.map((s, i) => (
            <span key={s.id} className="wr-bar">
              <i key={i === pos.i ? pos.n : "ferma"} ref={i === pos.i ? bar : undefined} style={{ transform: `scaleX(${i < pos.i ? 1 : 0})` }} />
            </span>
          ))}
        </div>
        <div className="wr-tools">
          <button className="wr-tool" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Attiva i suoni" : "Togli i suoni"}>
            {muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
          </button>
          <button className="wr-tool" onClick={onClose} aria-label="Chiudi">
            <X size={24} />
          </button>
        </div>
      </div>
    </div>
  );
}

function burst(api: ParticlesApi | null, kind: NonNullable<Cue["burst"]>) {
  if (!api) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const k = Math.min(2, Math.max(1, h / 800));
  if (kind === "coriandoli") {
    for (const [x, angle] of [[0, -Math.PI / 3.2], [w, -Math.PI + Math.PI / 3.2]] as const)
      api.burst({ x, y: h * 0.72, count: 70, colors: PARTY, speed: 22 * k, angle, spread: 0.9 });
  } else if (kind === "scintille") api.burst({ x: w / 2, y: h * 0.42, count: 90, colors: GOLD, kind: "spark", speed: 17 * k });
  else api.burst({ x: w / 2, y: -10, count: 90, colors: GOLD, speed: 6, angle: Math.PI / 2, spread: 1.6, width: w, gravity: 0.3 });
}
