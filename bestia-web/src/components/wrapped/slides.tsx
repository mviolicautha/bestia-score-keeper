"use client";

import { useEffect, useRef } from "react";
import { formatCents } from "@/engine";
import { hasLook, type CharacterConfig } from "@/lib/avatar/catalog";
import { inStuff } from "@/lib/tvFacts";
import type { CastEntry, MyPart, Twist, Wrapped } from "@/lib/wrapped";
import { BestiaScene, sceneFor, sceneSound } from "@/components/BestiaScene";
import { Character, CROPS } from "@/components/Character";
import { CountUp, useProgress } from "./clock";
import type { Cue, Slide } from "./Player";

/** Le schermate di "Natale in Bestia", nell'ordine del film. */

export type Look = (key: string) => CharacterConfig | null;

const RED = { bg: "#c8102e", ink: "#fff1d6", c2: "#b00d27" };
const GREEN = { bg: "#0b5d3b", ink: "#fff1d6", c2: "#0f6e47" };
const GOLD = { bg: "#f7b52c", ink: "#4a0a14", c2: "#ffc550" };
const NIGHT = { bg: "#141a3c", ink: "#dfeeff", c2: "#24306b" };
const ICE = { bg: "#bfe0ee", ink: "#10254a", c2: "#d3edf7" };
const PINK = { bg: "#f59bb0", ink: "#5b0a18", c2: "#f8b1c1" };
const DARK = { bg: "#17060b", ink: "#fff1d6", c2: "#5b0a18" };
const VIOLET = { bg: "#2b0f4a", ink: "#f3e6ff", c2: "#5a1f8f" };
const ORANGE = { bg: "#e8501d", ink: "#fff1d6", c2: "#f0652f" };

const u = (n: number) => `calc(var(--u) * ${n})`;
const delay = (s: number) => ({ "--d": `${s}s` }) as React.CSSProperties;
const euro = (c: number) => formatCents(c);
/** "Bestia da Carla, 5 dicembre"; i titoli automatici hanno già la data e non si ripete. */
const dated = (title: string) => /\d{1,2}\/\d{1,2}/.test(title);
const when = (title: string, iso: string) => (dated(title) ? title : `${title}, ${day(iso)}`);
const day = (iso: string) => new Date(iso).toLocaleDateString("it-IT", { day: "numeric", month: "long", timeZone: "Europe/Rome" });
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
/** Numeri "casuali" ma fissi. */
const rand = (i: number, k: number) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return Math.round((v - Math.floor(v)) * 100) / 100; // pochi decimali: server e browser scrivono lo stesso stile
};

// ---------------------------------------------------------------- pezzi comuni

function Big({ size, children, className = "", style }: { size: number; children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <p className={`wr-display ${className}`} style={{ fontSize: u(size), ...style }}>
      {children}
    </p>
  );
}

/** Un nome su una riga, il più grande possibile: si misura e si rimpicciolisce finché ci sta tutto. */
function Name({ children, max = 23, className = "wr-slam", style }: { children: string; max?: number; className?: string; style?: React.CSSProperties }) {
  const el = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let alive = true;
    const fit = () => {
      const p = el.current;
      if (!alive || !p) return;
      p.style.fontSize = u(max);
      if (p.scrollWidth > p.clientWidth) p.style.fontSize = u(Math.max(6, (max * p.clientWidth * 0.97) / p.scrollWidth));
    };
    fit();
    void document.fonts?.ready.then(fit);
    return () => {
      alive = false;
    };
  }, [children, max]);
  return (
    <p ref={el} className={`wr-display w-full truncate ${className}`} style={{ fontSize: u(max), lineHeight: 1.25, ...style }}>
      {children}
    </p>
  );
}

const Rays = ({ y = "44%" }: { y?: string }) => <div className="wr-bd wr-bd-rays" style={{ "--ry": y } as React.CSSProperties} />;
const Paper = () => <div className="wr-bd wr-bd-paper" />;
const Spot = () => <div className="wr-bd wr-bd-spot" />;
function Suits() {
  return (
    <div className="wr-bd">
      {Array.from({ length: 12 }, (_, i) => (
        <span
          key={i}
          className="wr-suit"
          style={{ left: `${rand(i, 1) * 92}%`, top: "100%", fontSize: u(16 + rand(i, 2) * 26), animationDuration: `${11 + rand(i, 3) * 9}s`, animationDelay: `${-rand(i, 4) * 20}s` }}
        >
          {"♠♥♣♦"[i % 4]}
        </span>
      ))}
    </div>
  );
}
function Snow({ count = 34 }: { count?: number }) {
  return (
    <div className="wr-bd">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="wr-flake"
          style={{ left: `${rand(i, 5) * 100}%`, width: u(0.8 + rand(i, 6) * 1.6), height: u(0.8 + rand(i, 6) * 1.6), opacity: 0.4 + rand(i, 7) * 0.5, animationDuration: `${6 + rand(i, 8) * 8}s`, animationDelay: `${-rand(i, 9) * 14}s` }}
        />
      ))}
    </div>
  );
}

/** Il personaggio, o un gettone con l'iniziale per chi non ce l'ha. */
function Actor({ name, look, crop = CROPS.full, size = 66 }: { name: string; look: CharacterConfig | null; crop?: typeof CROPS.full | typeof CROPS.head; size?: number }) {
  if (hasLook(look)) return <Character config={look} crop={crop as typeof CROPS.full} className="h-full w-full" />;
  return (
    <span className="wr-initial" aria-hidden>
      <span className="wr-display" style={{ fontSize: u(size * 0.42), lineHeight: 1 }}>
        {name.trim().charAt(0).toUpperCase() || "?"}
      </span>
    </span>
  );
}

function Face({ name, look, size = 17, className = "", style }: { name: string; look: CharacterConfig | null; size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={`wr-bubble block shrink-0 ${className}`} style={{ width: u(size), ...style }}>
      <Actor name={name} look={look} crop={CROPS.head} size={size} />
    </span>
  );
}

// ---------------------------------------------------------------- apertura e numeri

function Cover({ group, opened }: { group: string; opened: boolean }) {
  return (
    <div className={opened ? "wr-opened" : ""}>
      <Paper />
      <Snow />
      <div className="wr-col" style={{ gap: u(9) }}>
        <div>
          <p className="wr-up font-bold">{group} presenta</p>
          <Big size={15} className="wr-up" style={{ ...delay(0.1), marginTop: u(2) }}>
            Natale in
          </Big>
          <Big size={27} className="wr-pop" style={delay(0.25)}>
            Bestia
          </Big>
        </div>
        <div className="wr-gift" aria-hidden>
          {opened && <span className="wr-beam" />}
          <div className="wr-gift-box" />
          <div className="wr-gift-lid">
            <svg className="wr-bow" viewBox="0 0 100 50">
              <path d="M50 46C20 52 2 34 10 16C18 0 42 14 50 46C58 14 82 0 90 16C98 34 80 52 50 46Z" fill="#f7b52c" />
              <path d="M50 46C32 44 18 34 21 24C26 16 42 26 50 46C58 26 74 16 79 24C82 34 68 44 50 46Z" fill="#d98a00" />
              <circle cx="50" cy="43" r="8" fill="#ffd36b" />
            </svg>
          </div>
        </div>
        <button type="button" tabIndex={-1} className="wr-btn wr-up pointer-events-none" style={{ ...delay(0.6), visibility: opened ? "hidden" : undefined }}>
          Tocca per scartare
        </button>
      </div>
    </div>
  );
}

function Numbers({ w }: { w: Wrapped }) {
  const row = (value: number, text: string, side: "wr-left" | "wr-right", d: number, size: number) => (
    <div className={`${side} flex items-baseline justify-center`} style={{ ...delay(d), gap: u(3) }}>
      <Big size={size}>
        <CountUp value={value} delay={d * 1000 + 150} />
      </Big>
      <Big size={11}>{text}</Big>
    </div>
  );
  return (
    <>
      <Suits />
      <div className="wr-col" style={{ gap: u(3) }}>
        <p className="wr-up font-bold" style={{ fontSize: u(5), marginBottom: u(4) }}>
          {w.nights > 1 ? `Dal ${day(w.firstAt)} al ${day(w.lastAt)}` : `Il ${day(w.firstAt)}`} vi siete fatti
        </p>
        {row(w.nights, plural(w.nights, "serata", "serate"), "wr-left", 0.4, 29)}
        {row(w.hands, plural(w.hands, "mano", "mani"), "wr-right", 1.4, 29)}
        {row(w.bestie, plural(w.bestie, "bestia", "bestie"), "wr-left", 2.4, 29)}
        <p className="wr-up font-bold" style={{ ...delay(3.7), fontSize: u(5), marginTop: u(5) }}>
          E nessuno che abbia studiato le carte.
        </p>
      </div>
    </>
  );
}

const STUFF_EMOJI: [RegExp, string][] = [[/pizz/, "🍕"], [/spritz/, "🍹"], [/caff/, "☕"]];

function Money({ cents }: { cents: number }) {
  const stuff = inStuff(cents);
  const emoji = STUFF_EMOJI.find(([r]) => r.test(stuff))?.[1] ?? "🍕";
  const n = Math.min(60, parseInt(stuff, 10) || 1);
  const size = n > 40 ? 6.6 : n > 20 ? 8.2 : n > 8 ? 11 : 15;
  return (
    <>
      <Rays y="30%" />
      <div className="wr-col">
        <p className="wr-up font-bold" style={{ fontSize: u(5) }}>
          Sul tavolo sono passati
        </p>
        <Big size={25} className="wr-pop" style={{ ...delay(0.3), whiteSpace: "nowrap", fontSize: u(Math.min(25, 138 / euro(cents).length)) }}>
          <CountUp value={cents} format={euro} ms={2000} delay={300} />
        </Big>
        <Big size={8.5} className="wr-up" style={{ ...delay(2.4), marginTop: u(8) }}>
          Cioè {stuff}
        </Big>
        <div className="flex flex-wrap justify-center" style={{ marginTop: u(4), gap: u(1), lineHeight: 1.1 }} aria-hidden>
          {Array.from({ length: n }, (_, i) => (
            <span key={i} className="wr-pop" style={{ ...delay(2.6 + (i / n) * 1.6), fontSize: u(size) }}>
              {emoji}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

function Longest({ night }: { night: NonNullable<Wrapped["longest"]> }) {
  const long = useRef<SVGLineElement>(null);
  const short = useRef<SVGLineElement>(null);
  const moon = useRef<HTMLDivElement>(null);
  // dalle nove di sera alle quattro di mattina
  useProgress((p) => {
    const e = 1 - Math.pow(1 - p, 2);
    const hours = 9 + 7 * e;
    long.current?.setAttribute("transform", `rotate(${hours * 360} 50 50)`);
    short.current?.setAttribute("transform", `rotate(${hours * 30} 50 50)`);
    if (moon.current) {
      moon.current.style.left = `${-10 + 98 * e}%`;
      moon.current.style.top = `${34 - Math.sin(Math.PI * e * 0.85) * 26}%`;
    }
  }, 4200, 300);
  return (
    <>
      <Snow count={26} />
      <div ref={moon} className="absolute rounded-full" style={{ width: u(20), height: u(20), background: "#fff6d8", boxShadow: `0 0 ${u(14)} ${u(3)} rgba(255,240,190,.45)` }} aria-hidden />
      <div className="wr-col" style={{ gap: u(5) }}>
        <svg viewBox="0 0 100 100" className="wr-pop" style={{ width: u(50), marginTop: u(16) }} aria-hidden>
          <circle cx="50" cy="50" r="46" fill="#fff1d6" stroke="#f7b52c" strokeWidth="5" />
          {Array.from({ length: 12 }, (_, i) => (
            <line key={i} x1="50" y1="10" x2="50" y2={i % 3 ? 14 : 18} stroke="#141a3c" strokeWidth="2.5" transform={`rotate(${i * 30} 50 50)`} />
          ))}
          <line ref={short} x1="50" y1="54" x2="50" y2="29" stroke="#141a3c" strokeWidth="6" strokeLinecap="round" />
          <line ref={long} x1="50" y1="56" x2="50" y2="17" stroke="#c8102e" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="50" cy="50" r="4.5" fill="#141a3c" />
        </svg>
        <div>
          <p className="wr-up font-bold" style={{ ...delay(0.5), fontSize: u(5) }}>
            La serata che non finiva mai
          </p>
          <Name max={13} className="wr-up" style={delay(0.8)}>
            {night.title}
          </Name>
          {!dated(night.title) && (
            <p className="wr-up" style={{ ...delay(1), opacity: 0.8 }}>
              {day(night.endedAt)}
            </p>
          )}
        </div>
        <div className="wr-pop flex items-baseline" style={{ ...delay(2.2), gap: u(3), color: "#f7b52c" }}>
          <Big size={30}>
            <CountUp value={night.hands} delay={2200} />
          </Big>
          <Big size={11}>{plural(night.hands, "mano", "mani")}</Big>
        </div>
        <p className="wr-up font-bold" style={delay(3.6)}>
          «Dai, l&apos;ultima e poi si va.»
        </p>
      </div>
    </>
  );
}

function Jackpot({ j, look }: { j: NonNullable<Wrapped["jackpot"]>; look: CharacterConfig | null }) {
  return (
    <>
      <Rays y="58%" />
      <div className="wr-col">
        <p className="wr-up font-bold" style={{ fontSize: u(5) }}>
          Il colpo grosso
        </p>
        <Big size={25} className="wr-pop" style={{ ...delay(0.2), fontSize: u(Math.min(26, 138 / euro(j.cents).length)), whiteSpace: "nowrap" }}>
          <CountUp value={j.cents} format={euro} ms={1700} delay={200} />
        </Big>
        <p className="wr-up font-bold" style={delay(0.6)}>
          in un piatto solo, tutto per
        </p>
        <div className="wr-actor wr-pop" style={{ ...delay(1.9), width: u(70) }}>
          <Actor name={j.name} look={look} size={70} />
        </div>
        <Name className="wr-slam" style={delay(2.2)}>
          {j.name}
        </Name>
        <p className="wr-up" style={delay(2.6)}>
          {when(j.night, j.endedAt)}
        </p>
      </div>
    </>
  );
}

function Curtain() {
  return (
    <>
      <Spot />
      <div className="wr-col">
        <p className="wr-up font-bold" style={{ ...delay(1.7), fontSize: u(5) }}>
          E adesso, signore e signori
        </p>
        <Big size={22} className="wr-pop" style={{ ...delay(2), whiteSpace: "nowrap" }}>
          Il cast
        </Big>
      </div>
      <div className="wr-curtain wr-curtain-l" />
      <div className="wr-curtain wr-curtain-r" />
      <div className="wr-valance" />
    </>
  );
}

// ---------------------------------------------------------------- il cast

/** "Il / Protagonista": l'articolo sopra, la parte più grande possibile sotto. */
function Title({ text }: { text: string }) {
  const [, article, role] = /^(L'|\S+ )(.*)$/.exec(text) ?? [null, "", text];
  return (
    <div className="wr-slam w-full" style={delay(0.25)}>
      <Big size={9}>{article.trim()}</Big>
      {role.split(" ").map((word) => (
        <Name key={word} max={18} className="" style={{ lineHeight: 1.1 }}>
          {word}
        </Name>
      ))}
    </div>
  );
}

/** L'attesa: la domanda, e una pellicola di sagome che scorre e rallenta. */
function Suspense({ c, w, look }: { c: CastEntry; w: Wrapped; look: Look }) {
  const frames = Array.from({ length: 16 }, (_, i) => w.people[(i * 3 + c.name.length) % w.people.length]);
  return (
    <>
      <div className="wr-film" style={{ top: "42%" }} aria-hidden>
        <div className="wr-film-run">
          {frames.map((p, i) => (
            <span key={i} className="wr-frame">
              <Actor name={p.name} look={look(p.key)} crop={CROPS.head} size={34} />
            </span>
          ))}
        </div>
      </div>
      <div className="wr-col" style={{ justifyContent: "space-between", paddingBottom: u(26) }}>
        <Title text={c.title} />
        <p className="wr-up font-bold" style={{ ...delay(0.6), fontSize: u(6.4), lineHeight: 1.2 }}>
          {c.question}
        </p>
      </div>
    </>
  );
}

const CAST_STYLE: Record<CastEntry["id"], { colors: Slide["colors"]; backdrop: React.ReactNode }> = {
  comparsa: { colors: ICE, backdrop: <Snow /> },
  stuntman: { colors: ORANGE, backdrop: <Paper /> },
  compagno: { colors: PINK, backdrop: <Rays /> },
  antagonista: { colors: VIOLET, backdrop: <Spot /> },
  bestia: { colors: RED, backdrop: <Rays /> },
  finanziatore: { colors: GREEN, backdrop: <Suits /> },
  protagonista: { colors: GOLD, backdrop: <Rays /> },
};

/** Il personaggio in scena, con la trovata del suo ruolo. */
function Stunt({ c, look }: { c: CastEntry; look: Look }) {
  const me = look(c.key);
  const actor = <Actor name={c.name} look={me} />;
  switch (c.id) {
    case "comparsa":
      return (
        <div className="wr-actor overflow-hidden">
          <div className="wr-peek h-full w-full">{actor}</div>
        </div>
      );
    case "stuntman":
      return (
        <div className="wr-actor">
          <div className="wr-tumble h-full w-full">{actor}</div>
        </div>
      );
    case "antagonista":
      return (
        <div className="wr-actor" style={{ width: u(52) }}>
          <div className="wr-shadow">{actor}</div>
          <div className="wr-pop relative h-full w-full">{actor}</div>
        </div>
      );
    case "compagno": {
      const mate = c.others[0];
      return (
        <div className="relative flex" style={{ width: u(94) }}>
          <div className="wr-bump-l relative z-10" style={{ width: "58%" }}>
            {actor}
          </div>
          <div className="wr-bump-r" style={{ width: "50%", marginLeft: "-8%", alignSelf: "end" }}>
            {mate && <Actor name={mate.name} look={look(mate.key)} size={48} />}
          </div>
          <svg viewBox="0 0 32 30" className="wr-heart z-20" style={{ width: u(18) }} aria-hidden>
            <path d="M16 29C4 20 1 14 1 9a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 5-3 11-15 20Z" fill="#c8102e" stroke="#fff1d6" strokeWidth="1.6" />
          </svg>
        </div>
      );
    }
    case "finanziatore":
      return (
        <div className="wr-actor" style={{ width: u(58) }}>
          {Array.from({ length: 9 }, (_, i) => (
            <span
              key={i}
              className="wr-note"
              style={{ animationDelay: `${0.3 + i * 0.21}s`, "--dx": u((i % 2 ? 1 : -1) * (34 + rand(i, 1) * 30)), "--r": `${(rand(i, 2) - 0.5) * 140}deg` } as React.CSSProperties}
              aria-hidden
            >
              €
            </span>
          ))}
          <div className="wr-pop relative h-full w-full">{actor}</div>
        </div>
      );
    default: {
      // chi ha un personaggio recita la scenetta del suo "dietro", come sulla TV
      const mood = c.id === "bestia" ? "bestia" : "vittoria";
      return <div className="wr-actor">{sceneFor(me, mood) ? <BestiaScene config={me} mood={mood} className="h-full w-full" /> : <div className="wr-pop h-full w-full">{actor}</div>}</div>;
    }
  }
}

function Reveal({ c, look }: { c: CastEntry; look: Look }) {
  const format = c.unit === "cents" ? euro : c.unit === "percent" ? (n: number) => `${n}%` : String;
  return (
    <div className="wr-col" style={{ gap: u(1.5) }}>
      <Big size={9.5} className="relative z-10">{c.title}</Big>
      <Stunt c={c} look={look} />
      <Name style={{ ...delay(0.15), marginTop: u(-3) }}>{c.name}</Name>
      {c.id === "finanziatore" ? (
        <div className="wr-check wr-up" style={{ ...delay(0.9), width: u(80), marginBottom: u(3) }}>
          <p style={{ fontSize: u(3.4) }}>Assegno della produzione</p>
          <p className="wr-display" style={{ fontSize: u(13), whiteSpace: "nowrap" }}>
            <CountUp value={c.value} format={format} ms={1600} delay={900} />
          </p>
          {c.others[0] && (
            <p className="truncate" style={{ fontSize: u(3.8), borderTop: "2px dashed #17321f55", marginTop: u(1.5), paddingTop: u(1.5) }}>
              La fetta più grossa a <b>{c.others[0].name}</b>: {euro(c.others[0].value)}
            </p>
          )}
        </div>
      ) : (
        <div className={`wr-up flex items-center justify-center ${c.unit === "cents" ? "flex-col" : ""}`} style={{ ...delay(0.7), gap: u(c.unit === "cents" ? 0 : 3) }}>
          <Big size={c.unit === "cents" ? 14 : 17} style={{ whiteSpace: "nowrap" }}>
            <CountUp value={c.value} format={format} delay={700} />
          </Big>
          <p className={`font-bold ${c.unit === "cents" ? "" : "text-left"}`} style={{ maxWidth: u(c.unit === "cents" ? 80 : 34), lineHeight: 1.15 }}>
            {c.label}
          </p>
        </div>
      )}
      {c.id === "antagonista" && (
        <div className="flex justify-center" style={{ gap: u(5) }}>
          {c.others.map((o, i) => (
            <div key={o.key} style={{ width: u(20) }}>
              <div className="wr-dead mx-auto w-fit" style={delay(1.6 + i * 0.4)}>
                <Face name={o.name} look={look(o.key)} size={15} />
              </div>
              <p className="wr-up truncate font-bold" style={{ ...delay(1.8 + i * 0.4), fontSize: u(3.7), marginTop: u(1) }}>
                {o.name} ×{o.value}
              </p>
            </div>
          ))}
        </div>
      )}
      <p className="wr-up font-semibold" style={{ ...delay(1.7), fontSize: u(4.6), textWrap: "balance" }}>
        {c.line}
      </p>
      {c.note && (
        <p className="wr-up" style={{ ...delay(2.6), fontSize: u(3.5), opacity: 0.8, textWrap: "balance" }}>
          {c.note}
        </p>
      )}
    </div>
  );
}

const CAST_CUES: Record<CastEntry["id"], Cue[]> = {
  comparsa: [{ at: 3500, sound: "rare" }],
  stuntman: [{ at: 0, sound: "rip" }, { at: 1000, sound: "rare", burst: "scintille" }],
  compagno: [{ at: 450, sound: "epic", burst: "scintille" }],
  antagonista: [{ at: 0, sound: "pass" }, { at: 1000, sound: "epic" }],
  bestia: [],
  finanziatore: [{ at: 300, sound: "coins" }, { at: 1500, sound: "coins" }],
  protagonista: [{ at: 0, sound: "legendary", burst: "coriandoli" }, { at: 1100, burst: "coriandoli" }, { at: 2300, burst: "monete" }],
};

// ---------------------------------------------------------------- colpi di scena

/** Il saldo di una serata che si disegna, con la faccia che ci corre sopra. */
function Rollercoaster({ t, look }: { t: Twist; look: CharacterConfig | null }) {
  const line = useRef<SVGPolylineElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const lo = Math.min(0, ...t.points);
  const hi = Math.max(0, ...t.points);
  const span = Math.max(1, hi - lo);
  const last = t.points.length - 1;
  const xy = (i: number): [number, number] => [(i / Math.max(1, last)) * 100, 60 - ((t.points[i] - lo) / span) * 60];
  const all = t.points.map((_, i) => xy(i));
  useProgress((p) => {
    const at = p * last;
    const i = Math.min(last, Math.floor(at));
    const f = at - i;
    const [x0, y0] = xy(i);
    const [x1, y1] = xy(Math.min(last, i + 1));
    const x = x0 + (x1 - x0) * f;
    const y = y0 + (y1 - y0) * f;
    line.current?.setAttribute("points", [...all.slice(0, i + 1), [x, y]].map((q) => q.join(",")).join(" "));
    if (face.current) {
      face.current.style.left = `${x}%`;
      face.current.style.top = `${(y / 60) * 100}%`;
    }
    if (label.current) label.current.textContent = formatCents(t.points[Math.round(at)], { signed: true });
  }, 3600, 700);
  const up = t.kind === "rimonta";
  const color = up ? "#69f0ae" : "#ff8a7a";
  const zero = 60 - ((0 - lo) / span) * 60;
  return (
    <>
      <Spot />
      <div className="wr-col" style={{ gap: u(4) }}>
        <p className="wr-up font-bold" style={{ fontSize: u(5) }}>
          Colpo di scena
        </p>
        <Big size={16} className="wr-slam" style={{ ...delay(0.2), whiteSpace: "nowrap" }}>
          {up ? "La rimonta" : "Il crollo"}
        </Big>
        <Name max={14} className="wr-up" style={delay(0.4)}>
          {t.name}
        </Name>
        <div className="relative" style={{ width: u(74), height: u(43), marginBlock: u(7) }}>
          <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden>
            <line x1="-4" x2="104" y1={zero} y2={zero} stroke="#ffffff66" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            <polyline ref={line} points={all.map((q) => q.join(",")).join(" ")} fill="none" stroke={color} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <div ref={face} className="absolute" style={{ left: "100%", top: `${(all[last][1] / 60) * 100}%`, transform: "translate(-50%, -50%)" }}>
            <Face name={t.name} look={look} size={19} style={{ background: color }} />
          </div>
        </div>
        <Big size={16} style={{ color, whiteSpace: "nowrap" }}>
          <span ref={label as React.Ref<HTMLSpanElement>} className="tabular">
            {formatCents(t.toCents, { signed: true })}
          </span>
        </Big>
        <p className="wr-up font-semibold" style={{ ...delay(4.3), fontSize: u(4.6), textWrap: "balance" }}>
          {up
            ? `Da ${formatCents(t.fromCents, { signed: true })} a ${formatCents(t.toCents, { signed: true })} in una sera sola. Mai dare qualcuno per morto.`
            : `Era a ${formatCents(t.fromCents, { signed: true })}. Bastava andare a letto prima.`}
        </p>
        <p className="wr-up" style={{ ...delay(4.5), opacity: 0.75 }}>
          {when(t.night, t.endedAt)}
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- finale

function Podium({ w, look }: { w: Wrapped; look: Look }) {
  const [first, second, third] = w.people;
  const steps = [
    { p: second, n: 2, h: 38, d: 1, bg: "#dfe6ee" },
    { p: first, n: 1, h: 50, d: 1.8, bg: "#f7b52c" },
    { p: third, n: 3, h: 29, d: 0.3, bg: "#e39a62" },
  ];
  const rest = w.people.slice(3, 11);
  return (
    <>
      <Snow />
      <div className="wr-col">
        <Big size={12} className="wr-up" style={{ whiteSpace: "nowrap" }}>
          Il botteghino
        </Big>
        <div className="flex items-end justify-center" style={{ width: u(88), gap: u(2), marginTop: u(3) }}>
          {steps.map(({ p, n, h, d, bg }) =>
            p ? (
              <div key={p.key} className="min-w-0 flex-1">
                <div className="wr-pop mx-auto" style={{ ...delay(d + 0.5), width: "100%" }}>
                  <Actor name={p.name} look={look(p.key)} size={28} />
                </div>
                <div className="wr-bar3 flex flex-col items-center justify-start" style={{ ...delay(d), height: u(h), background: bg, color: "#3d0710", padding: u(2) }}>
                  <span className="wr-display" style={{ fontSize: u(13) }}>
                    {n}
                  </span>
                  <span className="max-w-full shrink-0 truncate font-black" style={{ fontSize: u(4.2) }}>
                    {p.name}
                  </span>
                  <span className="tabular font-bold" style={{ fontSize: u(3.7) }}>
                    {formatCents(p.totalCents, { signed: true })}
                  </span>
                </div>
              </div>
            ) : null,
          )}
        </div>
        <ol className="w-full" style={{ marginTop: u(3), columns: rest.length > 5 ? 2 : 1, columnGap: u(6) }}>
          {rest.map((p, i) => (
            <li key={p.key} className="wr-up flex items-baseline break-inside-avoid" style={{ ...delay(2.9 + i * 0.12), gap: u(2), paddingBlock: u(0.9), fontSize: u(4) }}>
              <span className="font-bold" style={{ opacity: 0.65 }}>
                {i + 4}
              </span>
              <span className="min-w-0 flex-1 truncate text-left font-bold">{p.name}</span>
              <span className="tabular">{formatCents(p.totalCents, { signed: true })}</span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

function Mine({ m, look }: { m: MyPart; look: CharacterConfig | null }) {
  const p = m.person;
  const played = p.handsPresent ? Math.round((p.handsPlayed / p.handsPresent) * 100) : 0;
  const cells: [string, string][] = [
    [`${m.rank}°`, "in classifica"],
    [formatCents(p.totalCents, { signed: true }), "il tuo cachet"],
    [`${played}%`, "di mani giocate"],
    [String(p.bestie), plural(p.bestie, "volta in bestia", "volte in bestia")],
  ];
  const facts = [
    m.nemesis && `${m.nemesis.name} ti ha mandato in bestia ${m.nemesis.value} ${plural(m.nemesis.value, "volta", "volte")}.`,
    m.partner && `Con ${m.partner.name} hai vinto ${m.partner.value} ${plural(m.partner.value, "mano", "mani")} in società.`,
    m.payee && `A ${m.payee.name} hai lasciato ${euro(m.payee.value)}.`,
  ].filter(Boolean) as string[];
  return (
    <>
      <Rays y="28%" />
      <div className="wr-col" style={{ gap: u(2.5) }}>
        <p className="wr-up font-bold" style={{ fontSize: u(5) }}>
          E tu? La tua parte è stata
        </p>
        <Name max={13} className="wr-slam" style={delay(0.5)}>
          {m.role}
        </Name>
        <div className="wr-actor wr-pop" style={{ ...delay(0.8), width: u(46) }}>
          <Actor name={p.name} look={look} size={46} />
        </div>
        <dl className="grid w-full grid-cols-2" style={{ gap: u(2) }}>
          {cells.map(([value, label], i) => (
            <div key={label} className="wr-pop flex flex-col-reverse" style={{ ...delay(1.3 + i * 0.3), background: "#fff1d6", color: "#5b0a18", borderRadius: u(3), padding: `${u(2)} ${u(1)}` }}>
              <dt style={{ fontSize: u(3.6) }}>{label}</dt>
              <dd className="wr-display" style={{ fontSize: u(Math.min(9.5, 64 / value.length)), whiteSpace: "nowrap" }}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <div className="font-semibold">
          {facts.map((f, i) => (
            <p key={f} className="wr-up" style={{ ...delay(2.8 + i * 0.5), fontSize: u(4.2) }}>
              {f}
            </p>
          ))}
        </div>
      </div>
    </>
  );
}

function Credits({ w }: { w: Wrapped }) {
  return (
    <div className="wr-roll absolute inset-x-0 text-center">
      <div className="mx-auto" style={{ width: u(86) }}>
        <Big size={12} style={{ marginBottom: u(12), whiteSpace: "nowrap" }}>
          Titoli di coda
        </Big>
        {w.credits.map((c) => (
          <div key={c.key} style={{ marginBottom: u(7) }}>
            <p style={{ fontSize: u(4), opacity: 0.75 }}>{c.role}</p>
            <p className="truncate font-black" style={{ fontSize: u(7) }}>
              {c.name}
            </p>
          </div>
        ))}
        <div style={{ marginTop: u(16), display: "grid", gap: u(5), fontSize: u(4) }}>
          <p>Nessun piatto è stato maltrattato durante le riprese. I portafogli sì.</p>
          <p>Ogni riferimento a mazzieri distratti è puramente voluto.</p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- la scaletta

export function buildSlides({ w, group, look, me, finale }: { w: Wrapped; group: string; look: Look; me: string | null; finale: React.ReactNode }): Slide[] {
  const cast = w.cast.map((c): Slide => {
    const { colors, backdrop } = CAST_STYLE[c.id];
    const scene = c.id === "bestia" ? sceneFor(look(c.key)) : null;
    return {
      id: c.id,
      label: `${c.title}: ${c.name}`,
      colors,
      before: 2600,
      ms: c.id === "protagonista" ? 9000 : 8000,
      intro: "shake",
      cues: c.id === "bestia" ? [{ at: 0, sound: scene ? sceneSound(scene) : "bestia" }] : CAST_CUES[c.id],
      render: (revealed) => (
        <>
          {backdrop}
          {revealed ? <Reveal c={c} look={look} /> : <Suspense c={c} w={w} look={look} />}
        </>
      ),
    };
  });
  const twist = (kind: Twist["kind"]) =>
    w.twists
      .filter((t) => t.kind === kind)
      .map((t): Slide => ({
        id: kind,
        label: `Colpo di scena: ${t.name}`,
        colors: kind === "rimonta" ? { ...GREEN, bg: "#062e20", c2: "#0b5d3b" } : DARK,
        ms: 8000,
        intro: undefined,
        cues: [{ at: 200, sound: "flip" }, kind === "rimonta" ? { at: 4300, sound: "epic", burst: "scintille" } : { at: 4300, sound: "bestia" }],
        render: () => <Rollercoaster t={t} look={look(t.key)} />,
      }));
  // i colpi di scena spezzano la sfilata del cast
  const mid = Math.min(3, cast.length);
  const late = Math.max(mid, cast.length - 2);
  const mine = me ? w.parts[me] : undefined;

  return [
    { id: "copertina", label: "Copertina", colors: RED, before: "tap", ms: 1300, cues: [{ at: 0, sound: "shake" }, { at: 350, sound: "epic", burst: "coriandoli" }], render: (opened) => <Cover group={group} opened={opened} /> },
    { id: "numeri", label: "I numeri della stagione", colors: GREEN, ms: 7000, cues: [400, 1400, 2400].map((at) => ({ at, sound: "flip" as const })), render: () => <Numbers w={w} /> },
    ...(w.movedCents > 0
      ? [{ id: "soldi", label: "I soldi passati di mano", colors: GOLD, ms: 6800, cues: [{ at: 300, sound: "coins" as const, burst: "monete" as const }, { at: 1500, sound: "coins" as const }], render: () => <Money cents={w.movedCents} /> }]
      : []),
    ...(w.longest ? [{ id: "lunga", label: "La serata più lunga", colors: NIGHT, ms: 7200, cues: [{ at: 2200, sound: "rare" as const }], render: () => <Longest night={w.longest!} /> }] : []),
    ...(w.jackpot
      ? [{ id: "colpo", label: `Il colpo grosso: ${w.jackpot.name}`, colors: RED, ms: 6800, cues: [{ at: 200, sound: "coins" as const }, { at: 2100, sound: "big" as const, burst: "monete" as const }], render: () => <Jackpot j={w.jackpot!} look={look(w.jackpot!.key)} /> }]
      : []),
    ...(cast.length ? [{ id: "sipario", label: "Il cast", colors: DARK, ms: 4600, cues: [{ at: 1900, sound: "big" as const, burst: "scintille" as const }], render: () => <Curtain /> }] : []),
    ...cast.slice(0, mid),
    ...twist("rimonta"),
    ...cast.slice(mid, late),
    ...twist("crollo"),
    ...cast.slice(late),
    { id: "podio", label: "La classifica", colors: NIGHT, ms: 8500, cues: [{ at: 300, sound: "flip" }, { at: 1000, sound: "flip" }, { at: 1900, sound: "win", burst: "coriandoli" }], render: () => <Podium w={w} look={look} /> },
    ...(mine ? [{ id: "tu", label: "La tua parte", colors: RED, ms: 9500, cues: [{ at: 500, sound: "rare" as const }], render: () => <Mine m={mine} look={look(me!)} /> }] : []),
    { id: "coda", label: "Titoli di coda", colors: { ...DARK, bg: "#0a0405" }, ms: 13000, render: () => <Credits w={w} /> },
    { id: "locandina", label: "La locandina", colors: DARK, ms: null, cues: [{ at: 300, sound: "legendary", burst: "coriandoli" }], render: () => finale },
  ];
}
