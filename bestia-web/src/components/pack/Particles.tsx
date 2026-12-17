"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

/**
 * Particelle su un canvas a tutto schermo: pezzetti di carta che girano e cadono, scintille che
 * brillano e svaniscono. Si comanda da fuori con `burst`; il ciclo di disegno gira solo finché
 * c'è qualcosa da disegnare. Con "riduci movimento" non disegna niente.
 */

export interface Burst {
  /** Punto di partenza, in pixel dello schermo. */
  x: number;
  y: number;
  count: number;
  colors: string[];
  kind?: "paper" | "spark";
  /** Velocità iniziale massima (px al fotogramma). */
  speed?: number;
  /** Direzione e apertura del getto, in radianti (default: tutto intorno). */
  angle?: number;
  spread?: number;
  /** Larghezza della zona di partenza (es. lungo la linea dello strappo). */
  width?: number;
  gravity?: number;
}

export interface ParticlesApi {
  burst: (b: Burst) => void;
}

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  life: number;
  max: number;
  kind: "paper" | "spark";
  g: number;
  phase: number;
}

/** Il motore: fuori da React, tiene le particelle e le disegna a ogni fotogramma. */
class Engine {
  private parts: P[] = [];
  private raf = 0;
  constructor(private canvas: HTMLCanvasElement) {}

  burst(b: Burst) {
    const kind = b.kind ?? "paper";
    const speed = b.speed ?? (kind === "spark" ? 9 : 7);
    const spread = b.spread ?? Math.PI * 2;
    const base = b.angle ?? -Math.PI / 2;
    for (let i = 0; i < b.count; i++) {
      const a = base + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.parts.push({
        x: b.x + (b.width ? (Math.random() - 0.5) * b.width : 0),
        y: b.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        size: kind === "spark" ? 1.5 + Math.random() * 2.5 : 4 + Math.random() * 6,
        color: b.colors[i % b.colors.length],
        life: 0,
        max: kind === "spark" ? 30 + Math.random() * 30 : 60 + Math.random() * 50,
        kind,
        g: b.gravity ?? (kind === "spark" ? 0.12 : 0.22),
        phase: Math.random() * Math.PI * 2,
      });
    }
    if (!this.raf) this.raf = requestAnimationFrame(this.draw);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.parts = [];
  }

  private draw = () => {
    const el = this.canvas;
    const ctx = el.getContext("2d");
    if (!ctx) return this.stop();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const alive: P[] = [];
    for (const p of this.parts) {
      p.life++;
      if (p.life > p.max || p.y > h + 40) continue;
      const drag = p.kind === "spark" ? 0.95 : 0.975;
      p.vx *= drag;
      p.vy = p.vy * drag + p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      const fade = 1 - Math.max(0, (p.life - p.max * 0.6) / (p.max * 0.4));
      ctx.globalAlpha = fade;
      if (p.kind === "spark") {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + 0.5 * Math.sin(p.life * 0.5 + p.phase)), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = fade * 0.25;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // pezzetto di carta: un rettangolo che gira su sé stesso (si schiaccia e si allarga)
        ctx.globalCompositeOperation = "source-over";
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.cos(p.life * 0.18 + p.phase));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        ctx.restore();
      }
      alive.push(p);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    this.parts = alive;
    this.raf = alive.length ? requestAnimationFrame(this.draw) : 0;
  };
}

export function Particles({ ref }: { ref?: Ref<ParticlesApi> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);

  useEffect(() => {
    // in jsdom (test) il canvas non disegna: niente motore
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!canvas.current || reduced || /jsdom/i.test(navigator.userAgent)) return;
    const e = new Engine(canvas.current);
    engine.current = e;
    return () => {
      e.stop();
      engine.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({ burst: (b) => engine.current?.burst(b) }), []);

  return <canvas ref={canvas} className="pointer-events-none fixed inset-0 z-40 h-full w-full" aria-hidden />;
}
