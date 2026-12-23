import type { Category, Layer } from "@/lib/avatar/catalog";
import type { SoundKind } from "@/lib/sounds";

/**
 * Attrezzi per le scenette della bestia.
 * Coordinate: frazioni (0..1) dell'immagine quadrata del personaggio (512×512).
 * Tempi: millisecondi dall'inizio del momento. Le animazioni sono in globals.css (`bestia-*`).
 */

/** Un pezzo del dietro ritagliato (clip-path) e animato per conto suo. */
export interface Piece {
  clip: string;
  animation?: string;
  origin?: string;
  /** Davanti al personaggio invece che dietro. */
  front?: boolean;
}

/** Una parte del personaggio (clip-path), per tagliarlo in pezzi che si muovono da soli. */
export interface BodyPart {
  clip: string;
  animation?: string;
  origin?: string;
  /** Effetti che si muovono insieme a questa parte (es. l'aureola dell'anima). */
  children?: React.ReactNode;
  style?: React.CSSProperties;
}

/** Quello che serve agli effetti che ridisegnano il personaggio (es. la foto del curioso). */
export interface SceneContext {
  body: Layer[];
}

export interface Scene {
  sound: SoundKind;
  /** Tutto il quadro (dietro + personaggio + effetti). */
  stage?: string;
  /** Sfuma il bordo di sotto del quadro: serve quando `stage` lo solleva e si vedrebbe il taglio del busto. */
  fadeBottom?: boolean;
  /** Solo il dietro. */
  back?: string;
  /** Il dietro intero non si disegna: lo compongono i `pieces`. */
  hideBack?: boolean;
  /** Maschera (immagine) del dietro, per toglierne un pezzo che poi si anima a parte. */
  backMask?: string;
  pieces?: Piece[];
  /** Il personaggio senza il dietro. */
  body?: string;
  /** Il personaggio tagliato in parti, al posto del corpo intero. */
  bodyParts?: BodyPart[];
  /** Stile (animazione) dei singoli livelli del personaggio, per categoria del pezzo. */
  layer?: (category: Category | "base" | "eyebrows") => React.CSSProperties | undefined;
  /** Sotto al dietro (es. per riempire il buco a forma di persona quando il personaggio si sposta). */
  behind?: React.ReactNode;
  /** Tra il dietro e il personaggio. */
  under?: React.ReactNode;
  /** Sopra a tutto. */
  fx?: React.ReactNode | ((ctx: SceneContext) => React.ReactNode);
  /** Fuori dal quadro animato da `stage` (non si muove con lui). */
  overlay?: React.ReactNode;
}

/** `animation` CSS: nome, durata, ritardo, curva, ripetizioni, riempimento. */
export const anim = (name: string, ms: number, delay = 0, ease = "ease", times: number | "infinite" = 1, fill: "both" | "forwards" = "both") =>
  `${name} ${ms}ms ${ease} ${delay}ms ${times} ${fill}`;

/** Posiziona un effetto quadrato di lato `size` centrato in (x, y). */
export const at = (x: number, y: number, size: number, height = size): React.CSSProperties => ({
  position: "absolute",
  left: `${(x - size / 2) * 100}%`,
  top: `${(y - height / 2) * 100}%`,
  width: `${size * 100}%`,
  height: `${height * 100}%`,
});

/** Spostamento (dx, dy, in frazioni dell'immagine) per un effetto di lato `size`, come variabili CSS. */
export const move = (dx: number, dy: number, size: number, height = size) =>
  ({ "--dx": `${(dx / size) * 100}%`, "--dy": `${(dy / height) * 100}%` }) as React.CSSProperties;

/** clip-path che tiene solo il rettangolo (x0, y0)–(x1, y1). */
export const rect = (x0: number, y0: number, x1: number, y1: number) =>
  `inset(${y0 * 100}% ${(1 - x1) * 100}% ${(1 - y1) * 100}% ${x0 * 100}%)`;

/** Maschera che toglie dal dietro un poligono (punti in pixel dell'immagine 512×512). */
export const holeMask = (points: [number, number][]) => {
  const hole = `M${points.map(([x, y]) => `${x} ${y}`).join("L")}Z`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512' preserveAspectRatio='none'><path fill-rule='evenodd' d='M0 0H512V512H0Z${hole}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** Dove stanno le parti del personaggio base (base.webp). */
export const FACE = {
  eyes: [
    [0.445, 0.406],
    [0.561, 0.406],
  ],
  ears: [
    [0.36, 0.44],
    [0.645, 0.44],
  ],
  center: [0.5, 0.45],
  top: [0.5, 0.24],
  /** Il collo, sotto il mento. */
  neck: 0.6,
} as const;

/** Fumo che sale dalla testa (e, se `eyes`, due occhi sbarrati sul viso annerito). */
export function Smoke({ from, eyes = true, color = "bestia-smoke" }: { from: number; eyes?: boolean; color?: string }) {
  const size = 0.16;
  return (
    <span className="bestia-fx">
      {eyes &&
        FACE.eyes.map(([x, y], i) => <span key={i} className="bestia-eye" style={{ ...at(x, y, 0.05), animation: anim("bestia-eye", 1700, from + 150, "ease-out") }} />)}
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={color}
          style={{
            ...at(FACE.top[0] + ((i % 3) - 1) * 0.07, FACE.top[1] + 0.04, size),
            ...move(((i % 3) - 1) * 0.05, -0.22, size),
            animation: anim("bestia-smoke", 1500, from - 100 + i * 230, "ease-out", 2),
          }}
        />
      ))}
    </span>
  );
}

/** Sbuffi di polvere: [x, y, dx, dy] per ognuno. */
export function Dust({ puffs, from, size = 0.16 }: { puffs: number[][]; from: number; size?: number }) {
  return (
    <span className="bestia-fx">
      {puffs.map(([x, y, dx, dy], i) => (
        <span key={i} className="bestia-dust" style={{ ...at(x, y, size), ...move(dx, dy, size), animation: anim("bestia-dust", 1000, from, "ease-out") }} />
      ))}
    </span>
  );
}

/** Lampo bianco a tutto quadro. */
export const Flash = ({ from, ms = 350 }: { from: number; ms?: number }) => (
  <span className="bestia-fx bestia-flash absolute inset-0" style={{ animation: anim("bestia-flash", ms, from, "ease-out") }} />
);

/**
 * Larghezza (frazione del quadro) di una scritta di `chars` caratteri in grassetto con
 * caratteri di `font` cqw: serve a non farla uscire dal quadro.
 */
const textWidth = (chars: number, font: number) => (chars * 0.62 * font + font) / 100;

/**
 * Centro orizzontale per un'etichetta larga `width` attorno a `x`, spostato quanto basta per
 * restare dentro il quadro.
 */
const fitX = (x: number, width: number) => Math.min(Math.max(x, width / 2 + 0.03), 1 - width / 2 - 0.03);

/** Scritta da fumetto ("BANG!", "BURP"), larga quanto il testo e sempre dentro il quadro. */
export function Bubble({ x, y, text, from, tilt = -8 }: { x: number; y: number; text: string; from: number; tilt?: number }) {
  // i testi lunghi rimpiccioliscono un po', per non coprire tutta la scena
  const font = text.length > 9 ? 5.6 : 7;
  return (
    <span className="bestia-fx">
      <span
        className="bestia-bubble"
        style={{
          position: "absolute",
          left: `${fitX(x, textWidth(text.length, font)) * 100}%`,
          top: `${y * 100}%`,
          translate: "-50% -50%",
          fontSize: `${font}cqw`,
          rotate: `${tilt}deg`,
          animation: anim("bestia-bubble", 900, from, "ease-out"),
        }}
      >
        {text}
      </span>
    </span>
  );
}

/** Targhetta (sotto una medaglia, un monumento...), larga quanto il testo. */
export function Plaque({ x, y, text, from, className = "bestia-plaque" }: { x: number; y: number; text: string; from: number; className?: string }) {
  return (
    <span
      className={className}
      style={{ position: "absolute", left: `${fitX(x, textWidth(text.length, 3.6)) * 100}%`, top: `${y * 100}%`, translate: "-50% -50%", animation: anim("bestia-pop", 400, from, "ease-out") }}
    >
      {text}
    </span>
  );
}

/** Un'emoji che compare in (x, y) e vola di (dx, dy) svanendo, o resta lì (`stay`). */
export function Emoji({
  e,
  x,
  y,
  from,
  size = 0.12,
  dx = 0,
  dy = 0,
  rot = 0,
  ms = 1200,
  stay = false,
  className = "",
}: {
  e: string;
  x: number;
  y: number;
  from: number;
  size?: number;
  dx?: number;
  dy?: number;
  rot?: number;
  ms?: number;
  stay?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`bestia-emoji ${className}`}
      style={{
        ...at(x, y, size),
        ...move(dx, dy, size),
        ["--rot" as string]: `${rot}deg`,
        fontSize: `${size * 80}cqw`,
        animation: anim(stay ? "bestia-pop" : "bestia-fly", stay ? 450 : ms, from, stay ? "cubic-bezier(0.2,1.5,0.4,1)" : "ease-out"),
      }}
    >
      {e}
    </span>
  );
}

/** Coriandoli colorati che esplodono da (x, y). */
const RAINBOW = ["#e40303", "#ff8c00", "#ffed00", "#008026", "#004dff", "#750787", "#ffffff"];

export function Confetti({ x, y, from, count = 24, colors = RAINBOW }: { x: number; y: number; from: number; count?: number; colors?: string[] }) {
  const size = 0.04;
  return (
    <span className="bestia-fx">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="bestia-confetto"
          style={{
            ...at(x, y, size, size * 0.5),
            ...move(((i * 37) % 100) / 100 - 0.5, -0.45 - ((i * 13) % 40) / 100, size, size * 0.5),
            ["--rot" as string]: `${(i * 97) % 720}deg`,
            background: colors[i % colors.length],
            animation: anim("bestia-confetti", 1600, from + ((i * 41) % 400), "cubic-bezier(0.2,0.7,0.4,1)"),
          }}
        />
      ))}
    </span>
  );
}

/**
 * Pezzi del personaggio che gli vengono strappati e volano via: per categoria
 * [dx, dy, giri in gradi, ritardo in ms] rispetto a `from`.
 */
export function takeLayers(map: Partial<Record<string, [number, number, number, number]>>, from: number, ms = 650) {
  return (category: string): React.CSSProperties | undefined => {
    const taken = map[category];
    if (!taken) return undefined;
    const [dx, dy, turn, delay] = taken;
    return {
      ["--tx" as string]: `${dx * 100}%`,
      ["--ty" as string]: `${dy * 100}%`,
      ["--rot" as string]: `${turn}deg`,
      animation: anim("bestia-take", ms, from + delay, "cubic-bezier(0.4,0,0.7,1)"),
    };
  };
}

/** Goccia di sudore che scivola giù dalla fronte. */
export const Sweat = ({ from, x = 0.6, y = 0.3 }: { from: number; x?: number; y?: number }) => <Emoji e="💧" x={x} y={y} from={from} size={0.08} dy={0.12} ms={1400} />;

/** Stelline che girano attorno alla testa (stordito). */
export function Stars({ x, y, from }: { x: number; y: number; from: number }) {
  return (
    <span className="bestia-fx">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="bestia-star"
          style={{ ...at(x, y, 0.08), animation: `${anim("bestia-orbit", 1000, from - i * 333, "linear", "infinite")}, ${anim("bestia-appear", 200, from, "ease-out")}` }}
        >
          ★
        </span>
      ))}
    </span>
  );
}
