import { anim, at, Bubble, Confetti, Emoji, Flash, holeMask, move, Plaque, rect, type Scene } from "./kit";
import { getItem, type Layer } from "@/lib/avatar/catalog";
import { LayerImg } from "../Character";
import { Notes } from "./scenes-more";

/**
 * Le scenette della vittoria, una per dietro più quella generica: feste, non prese in giro.
 * Si vince spesso, quindi sono brevi: tutto entro ~3 s (WIN_SCENE_MS). Coordinate in frazioni
 * dell'immagine 512×512, tempi in ms dall'inizio del momento (vedi kit.tsx).
 */

/* ——— attrezzi della festa ——— */

export const GOLD = ["#ffd54a", "#ffb300", "#fff3b0", "#ffffff"];
const TRICOLORE = ["#009246", "#ffffff", "#ce2b37"];

/** Arrotonda (seno e coseno possono differire all'ultima cifra tra server e browser). */
const r4 = (n: number) => Math.round(n * 1e4) / 1e4;

/** Il personaggio salta di gioia `times` volte. */
export const cheer = (from: number, times = 2) => anim("bestia-cheer", 520, from, "ease-out", times);

/** Alone dorato dietro al personaggio. */
export const GoldGlow = ({ from, y = 0.45, size = 0.95 }: { from: number; y?: number; size?: number }) => (
  <span className="bestia-goldglow" style={{ ...at(0.5, y, size), animation: anim("bestia-glow-in", 600, from, "ease-out") }} />
);

/** Una corona d'oro che cade sulla testa. */
function Crown({ from, x = 0.5, y = 0.2, size = 0.24 }: { from: number; x?: number; y?: number; size?: number }) {
  return (
    <span className="absolute" style={{ ...at(x, y, size, size * 0.62), animation: anim("bestia-crown-drop", 700, from, "ease-out") }}>
      <svg viewBox="0 0 100 62" className="h-full w-full drop-shadow-[0_0.15em_0.2em_rgba(0,0,0,0.5)]">
        <path d="M6 56 L2 12 L26 32 L50 4 L74 32 L98 12 L94 56 Z" fill="#ffc928" stroke="#a86b00" strokeWidth="3" strokeLinejoin="round" />
        <rect x="6" y="46" width="88" height="12" rx="3" fill="#f2a900" stroke="#a86b00" strokeWidth="3" />
        <circle cx="50" cy="40" r="6" fill="#e53935" />
        <circle cx="25" cy="44" r="4" fill="#1e88e5" />
        <circle cx="75" cy="44" r="4" fill="#43a047" />
        <circle cx="2" cy="12" r="4" fill="#fff3b0" />
        <circle cx="50" cy="4" r="4" fill="#fff3b0" />
        <circle cx="98" cy="12" r="4" fill="#fff3b0" />
      </svg>
    </span>
  );
}

/** Scoppio di un fuoco d'artificio in (x, y). */
function Firework({ x, y, from, colors = GOLD, radius = 0.17, count = 14 }: { x: number; y: number; from: number; colors?: string[]; radius?: number; count?: number }) {
  const size = 0.028;
  return (
    <span className="bestia-fx">
      {Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2;
        const color = colors[i % colors.length];
        return (
          <span
            key={i}
            className="bestia-spark"
            style={{ ...at(x, y, size), ...move(r4(Math.cos(a) * radius), r4(Math.sin(a) * radius + 0.03), size), background: color, color, animation: anim("bestia-burst", 900, from, "cubic-bezier(0.1,0.7,0.3,1)") }}
          />
        );
      })}
    </span>
  );
}

/** Un razzo che sale da (x0, y0) a (x, y) e lì scoppia. */
function Rocket({ x0, y0, x, y, from, colors }: { x0: number; y0: number; x: number; y: number; from: number; colors?: string[] }) {
  const size = 0.03;
  const flight = 380;
  return (
    <>
      <span className="bestia-fx">
        <span className="bestia-spark" style={{ ...at(x0, y0, size), ...move(x - x0, y - y0, size), background: "#fff3b0", color: "#ffb300", animation: anim("bestia-rocket", flight, from - flight, "ease-out") }} />
      </span>
      <Firework x={x} y={y} from={from} colors={colors} />
    </>
  );
}

/** Stelline che brillano (a intermittenza) nei punti dati. */
export function Twinkles({ points, from, colors = GOLD, size = 0.05, times = 3 }: { points: readonly (readonly number[])[]; from: number; colors?: string[]; size?: number; times?: number }) {
  return (
    <span className="bestia-fx">
      {points.map(([x, y], i) => (
        <span key={i} className="bestia-twinkle" style={{ ...at(x, y, size), color: colors[i % colors.length], animation: anim("bestia-twinkle", 700, from + ((i * 137) % 600), "ease-in-out", times) }}>
          ✦
        </span>
      ))}
    </span>
  );
}

/** Scintille che salgono dal basso (energia, fiamme dorate). */
function Rising({ from, colors = GOLD, count = 12 }: { from: number; colors?: string[]; count?: number }) {
  const size = 0.025;
  return (
    <span className="bestia-fx">
      {Array.from({ length: count }, (_, i) => {
        const color = colors[i % colors.length];
        return (
          <span
            key={i}
            className="bestia-spark"
            style={{
              ...at(0.18 + ((i * 29) % 64) / 100, 0.95, size),
              ...move(((i % 3) - 1) * 0.04, -0.55 - ((i * 7) % 20) / 100, size),
              background: color,
              color,
              animation: anim("bestia-burst", 1100, from + ((i * 113) % 1200), "ease-out"),
            }}
          />
        );
      })}
    </span>
  );
}

/** Cuori che salgono. */
export const Hearts = ({ from, count = 6 }: { from: number; count?: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <Emoji key={i} e={i % 3 ? "❤️" : "💖"} x={0.2 + ((i * 31) % 60) / 100} y={0.62} from={from + i * 160} dx={((i % 3) - 1) * 0.08} dy={-0.45} size={0.09} ms={1300} />
    ))}
  </>
);

/** Pioggia di monete dall'alto. */
export const CoinShower = ({ from, count = 9 }: { from: number; count?: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <Emoji key={i} e="🪙" x={0.1 + ((i * 37) % 80) / 100} y={0.02} from={from + ((i * 151) % 900)} dy={0.85} rot={((i % 2) * 2 - 1) * 200} size={0.09} ms={1200} />
    ))}
  </>
);

/** Una medaglia d'oro col nastro (colori del nastro a strisce). */
function GoldMedal({ x, y, from, ribbon }: { x: number; y: number; from: number; ribbon: string[] }) {
  const w = 40 / ribbon.length;
  return (
    <span className="absolute" style={{ ...at(x, y, 0.14, 0.2), animation: anim("bestia-pop", 450, from, "cubic-bezier(0.2,1.5,0.4,1)") }}>
      <svg viewBox="0 0 60 86" className="h-full w-full drop-shadow-[0_0.2em_0.2em_rgba(0,0,0,0.5)]">
        {ribbon.map((c, i) => (
          <rect key={i} x={10 + i * w} y="0" width={w + 0.5} height="40" fill={c} />
        ))}
        <circle cx="30" cy="58" r="24" fill="#ffc928" stroke="#a86b00" strokeWidth="3" />
        <circle cx="30" cy="58" r="17" fill="none" stroke="#fff3b0" strokeWidth="2" />
        <path d="M30 45 L34 54 L44 55 L36.5 61.5 L39 71 L30 66 L21 71 L23.5 61.5 L16 55 L26 54 Z" fill="#fff3b0" />
      </svg>
    </span>
  );
}

/* ——— le coordinate dei dietro (dalle scene della bestia) ——— */

const DRAGON_MOUTH = [0.22, 0.37] as const;
const MUZZLES = [
  [0.345, 0.415],
  [0.64, 0.41],
  [0.345, 0.385],
  [0.64, 0.375],
];
const TAX_HANDS = [
  [0.3, 0.52],
  [0.84, 0.45],
];
const BLADE: [number, number][] = [
  [166, 92],
  [346, 92],
  [346, 190],
  [166, 190],
];
const TREE_STAR = [0.86, 0.125] as const;
/** Punti sui rami dell'albero spoglio (presi dove l'immagine è piena). */
const TREE_LIGHTS = [
  [0.71, 0.23],
  [0.78, 0.3],
  [0.71, 0.38],
  [0.78, 0.45],
  [0.71, 0.52],
  [0.78, 0.6],
  [0.71, 0.67],
  [0.78, 0.75],
  [0.86, 0.2],
  [0.11, 0.82],
  [0.19, 0.89],
  [0.25, 0.7],
];
const DEMON_EYES = [
  [0.67, 0.22],
  [0.8, 0.27],
];
const SMOOTH_CUT = 0.43;
/** Le teste delle ragazze arrabbiate, e quando spariscono nel fumo. */
const ANGRY_HEADS = [
  [0.16, 0.2],
  [0.86, 0.22],
];
const POOF = 1400;
/** Le ragazze "normali" (back_girls), in cui si trasformano le ragazze arrabbiate. */
const CALM = getItem("back_girls");
const CALM_GIRLS: Layer | undefined = CALM && { key: CALM.id, src: CALM.src };
/** La testa del meteorite nel suo dietro, e quando scoppia. */
const METEOR = [0.72, 0.34] as const;
const METEOR_POP = 1000;

/** La lama della ghigliottina, ridisegnata (tolta dal dietro) per farla volare via. */
function FlyingBlade({ from }: { from: number }) {
  return (
    <span className="absolute inset-0" style={{ animation: anim("bestia-blade-up", 1200, from, "ease-in-out") }}>
      <svg viewBox="0 0 512 512" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="steel-win" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5b636c" />
            <stop offset="0.6" stopColor="#9aa4ae" />
            <stop offset="1" stopColor="#d9e1e8" />
          </linearGradient>
        </defs>
        <rect x="168" y="96" width="172" height="14" rx="3" fill="#4a3322" stroke="#2a1a10" strokeWidth="2" />
        <path d="M172 110 L338 110 L338 122 L172 184 Z" fill="url(#steel-win)" stroke="#3d444b" strokeWidth="2" />
        <path d="M338 122 L172 184" stroke="#f4f8fb" strokeWidth="3" />
      </svg>
    </span>
  );
}

/** Il marshmallow sullo stecco, che si abbrustolisce sul fuoco della casa. */
function Marshmallow() {
  return (
    <span className="absolute" style={{ ...at(0.78, 0.72, 0.44, 0.56), animation: anim("bestia-doc-in", 500, 400, "ease-out") }}>
      <svg viewBox="0 0 100 125" className="h-full w-full drop-shadow-[0_0.2em_0.2em_rgba(0,0,0,0.6)]">
        <line x1="98" y1="125" x2="34" y2="30" stroke="#5d4037" strokeWidth="8" strokeLinecap="round" />
        <line x1="98" y1="125" x2="34" y2="30" stroke="#d7b48a" strokeWidth="5" strokeLinecap="round" />
        <g style={{ animation: anim("bestia-mallow", 1600, 900, "ease-in", 1, "forwards") }}>
          <rect x="8" y="2" width="40" height="34" rx="13" fill="#fffaf2" stroke="#d9c8b0" strokeWidth="2.5" transform="rotate(-33 28 19)" />
        </g>
      </svg>
    </span>
  );
}

/** Il pacco degli elfi: si apre e ne esce la coppa. */
function Present({ from }: { from: number }) {
  return (
    <>
      <span className="absolute" style={{ ...at(0.5, 0.9, 0.36, 0.22), animation: anim("bestia-pop", 450, from, "cubic-bezier(0.2,1.4,0.4,1)") }}>
        <svg viewBox="0 0 100 60" className="h-full w-full drop-shadow-[0_0.2em_0.3em_rgba(0,0,0,0.5)]">
          <rect x="4" y="4" width="92" height="56" rx="3" fill="#c62828" stroke="#7f1010" strokeWidth="3" />
          <rect x="44" y="4" width="12" height="56" fill="#ffd54a" />
        </svg>
      </span>
      <span className="absolute" style={{ ...at(0.5, 0.8, 0.4, 0.07), animation: `${anim("bestia-pop", 450, from, "ease-out")}, ${anim("bestia-lid-off", 600, from + 600, "ease-out", 1, "forwards")}` }}>
        <svg viewBox="0 0 100 18" className="h-full w-full">
          <rect x="1" y="1" width="98" height="16" rx="3" fill="#e53935" stroke="#7f1010" strokeWidth="2" />
          <rect x="44" y="1" width="12" height="16" fill="#ffd54a" />
        </svg>
      </span>
      <span className="absolute" style={{ ...at(0.5, 0.6, 0.3), animation: anim("bestia-rise", 700, from + 650, "cubic-bezier(0.2,1.3,0.4,1)") }}>
        <span className="bestia-emoji h-full w-full drop-shadow-[0_0_0.15em_#ffd54a]" style={{ fontSize: "24cqw" }}>
          🏆
        </span>
      </span>
    </>
  );
}

/** La slot machine del demone: tre rulli che si fermano sul 7. */
function Slot({ from }: { from: number }) {
  const reel = ["🍒", "🔔", "🍋", "⭐", "🍒", "7"];
  return (
    <span className="absolute" style={{ ...at(0.25, 0.78, 0.42, 0.28), animation: anim("bestia-pop", 400, from, "cubic-bezier(0.2,1.4,0.4,1)") }}>
      <span className="bestia-slot">
        {[0, 1, 2].map((i) => (
          <span key={i} className="bestia-reel">
            <span className="bestia-reel-strip" style={{ animation: anim("bestia-reel", 700 + i * 250, from + 200, "cubic-bezier(0.2,0.6,0.3,1)", 1, "forwards") }}>
              {reel.map((e, j) => (
                <span key={j} className={e === "7" ? "bestia-seven" : undefined}>
                  {e}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** La nuvola di fumo in cui spariscono le ragazze arrabbiate (copre i due lati del quadro). */
function Poof({ from }: { from: number }) {
  const puffs = [
    [0.12, 0.25],
    [0.2, 0.5],
    [0.1, 0.75],
    [0.28, 0.85],
    [0.25, 0.15],
    [0.88, 0.25],
    [0.8, 0.5],
    [0.9, 0.75],
    [0.72, 0.85],
    [0.75, 0.15],
    [0.05, 0.45],
    [0.95, 0.45],
    [0.3, 0.6],
    [0.7, 0.62],
  ];
  return (
    <span className="bestia-fx">
      {puffs.map(([x, y], i) => (
        <span key={i} className="bestia-poof" style={{ ...at(x, y, 0.34), animation: anim("bestia-poof", 1000, from + (i % 5) * 40, "ease-out"), rotate: `${i * 47}deg` }} />
      ))}
      {puffs.map(([x, y], i) => (
        <span key={`s${i}`} className="bestia-twinkle" style={{ ...at(x, y, 0.06), color: "#fff3b0", animation: anim("bestia-twinkle", 600, from + 500 + i * 40, "ease-in-out") }}>
          ✦
        </span>
      ))}
    </span>
  );
}

/* ——— le scene ——— */

export const WIN_BY_BACK = {
  back_albero_secco: "v_albero",
  back_angeli: "v_angeli",
  back_angry_girls: "v_poof",
  back_aura: "v_aura",
  back_banca_del_seme: "v_banca",
  back_bara: "v_bara",
  back_casa_fuoco: "v_casa",
  back_curioso: "v_curioso",
  back_dragon: "v_drago",
  back_dragon_wings: "v_ali_drago",
  back_elfi: "v_elfi",
  back_esattori: "v_esattori",
  back_fairy_wings: "v_fata",
  back_fenice: "v_fenice",
  back_gabrosa: "v_cavallo",
  back_generale: "v_generale",
  back_ghigliottina: "v_ghigliottina",
  back_girls: "v_ragazze",
  back_lgbt_flag: "v_arcobaleno",
  back_ludopatia: "v_demone",
  back_meteorite: "v_meteorite",
  back_plotone: "v_plotone",
  back_presidente: "v_presidente",
  back_slender: "v_uomo_alto",
  back_smooth: "v_fiero",
  back_squalo: "v_squalo",
  back_with_the_guys: "v_ragazzi",
} as const;

export const WIN_SCENES = {
  v_generica: {
    sound: "v_generica",
    under: <GoldGlow from={300} />,
    body: cheer(900),
    fx: (
      <>
        <Crown from={500} />
        <Confetti x={0.5} y={0.35} from={1000} colors={[...GOLD, "#e53935", "#1e88e5"]} />
      </>
    ),
  },
  v_drago: {
    sound: "v_drago",
    body: cheer(1100),
    fx: (
      <>
        <span className="bestia-fx">
          <span className="bestia-glow" style={{ ...at(DRAGON_MOUTH[0], DRAGON_MOUTH[1], 0.14), animation: anim("bestia-glow-in", 300, 200, "ease-out") }} />
        </span>
        <Rocket x0={DRAGON_MOUTH[0]} y0={DRAGON_MOUTH[1]} x={0.32} y={0.13} from={800} colors={["#ff5252", "#ffd54a", "#fff"]} />
        <Rocket x0={DRAGON_MOUTH[0]} y0={DRAGON_MOUTH[1]} x={0.74} y={0.12} from={1150} colors={["#40c4ff", "#b388ff", "#fff"]} />
        <Rocket x0={DRAGON_MOUTH[0]} y0={DRAGON_MOUTH[1]} x={0.54} y={0.07} from={1500} />
        <Rocket x0={DRAGON_MOUTH[0]} y0={DRAGON_MOUTH[1]} x={0.86} y={0.3} from={1850} colors={["#69f0ae", "#ffd54a", "#fff"]} />
      </>
    ),
  },
  v_bara: {
    sound: "v_bara",
    body: cheer(1000),
    fx: (
      <>
        {Array.from({ length: 6 }, (_, i) => (
          <Emoji key={i} e="🦇" x={0.4 + (i % 3) * 0.1} y={0.28} from={300 + i * 110} dx={(i % 2 ? 1 : -1) * (0.35 + (i % 3) * 0.06)} dy={-0.2 - (i % 3) * 0.06} size={0.14} ms={1000} />
        ))}
        <Confetti x={0.5} y={0.3} from={950} />
        <Bubble x={0.78} y={0.12} text="RISORTO!" from={1200} tilt={8} />
      </>
    ),
  },
  v_ghigliottina: {
    sound: "v_ghigliottina",
    backMask: holeMask(BLADE),
    body: cheer(1400),
    under: <FlyingBlade from={300} />,
    fx: (
      <>
        <Bubble x={0.8} y={0.14} text="SALVO!" from={1300} tilt={8} />
        <Confetti x={0.5} y={0.3} from={1400} />
      </>
    ),
  },
  v_squalo: {
    sound: "v_squalo",
    body: cheer(1300),
    fx: (
      <>
        {Array.from({ length: 6 }, (_, i) => (
          <Emoji key={i} e="🫧" x={0.15 + ((i * 29) % 70) / 100} y={0.9} from={200 + i * 180} dy={-0.5} dx={((i % 3) - 1) * 0.05} size={0.07} ms={1300} />
        ))}
        <Crown from={700} y={0.2} />
        <Twinkles points={[[0.3, 0.12], [0.7, 0.14], [0.5, 0.06]]} from={1350} times={2} />
      </>
    ),
  },
  v_plotone: {
    sound: "v_plotone",
    back: anim("bestia-recoil", 180, 800, "ease-out", 4),
    body: cheer(1500),
    fx: (
      <>
        {MUZZLES.map(([x, y], i) => (
          <Confetti key={i} x={x} y={y} from={800 + i * 180} count={12} />
        ))}
        <Bubble x={0.22} y={0.1} text="HURRÀ!" from={1500} tilt={-8} />
      </>
    ),
  },
  v_meteorite: {
    // il meteorite del dietro arriva dal cielo, si fa d'oro e scoppia in una pioggia di monete
    sound: "v_meteorite",
    back: `${anim("bestia-meteor-in", 900, 100, "cubic-bezier(0.35,0,0.75,0.75)")}, ${anim("bestia-statue", 700, 250, "ease-in", 1, "forwards")}, ${anim("bestia-vanish", 80, METEOR_POP, "linear", 1, "forwards")}`,
    body: cheer(METEOR_POP + 150),
    fx: (
      <>
        <span className="bestia-fx">
          <span className="bestia-goldglow" style={{ ...at(METEOR[0], METEOR[1], 0.6), animation: anim("bestia-flashbulb", 700, METEOR_POP, "ease-out") }} />
        </span>
        <Firework x={METEOR[0]} y={METEOR[1]} from={METEOR_POP} radius={0.3} count={18} />
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <Emoji key={i} e="🪙" x={METEOR[0]} y={METEOR[1]} from={METEOR_POP + (i % 3) * 40} dx={r4(Math.cos(a) * 0.3)} dy={r4(Math.sin(a) * 0.3 + 0.15)} rot={360} size={0.09} ms={900} />;
        })}
        <CoinShower from={METEOR_POP + 300} count={10} />
        <Bubble x={0.5} y={0.09} text="CHE FORTUNA!" from={METEOR_POP + 200} tilt={-4} />
      </>
    ),
    overlay: <Flash from={METEOR_POP} ms={300} />,
  },
  v_casa: {
    sound: "v_casa",
    body: anim("bestia-sway", 1400, 900, "ease-in-out", 2),
    fx: (
      <>
        <Marshmallow />
        <span className="absolute" style={{ ...at(0.503, 0.405, 0.25, 0.12), animation: anim("bestia-crown-drop", 600, 700, "ease-out") }}>
          <span className="bestia-emoji h-full w-full" style={{ fontSize: "21cqw" }}>
            🕶️
          </span>
        </span>
        <Bubble x={0.24} y={0.12} text="Che tepore!" from={1600} tilt={-7} />
      </>
    ),
  },
  v_esattori: {
    sound: "v_esattori",
    body: cheer(1700),
    fx: (
      <>
        {Array.from({ length: 8 }, (_, i) => {
          const [x, y] = TAX_HANDS[i % 2];
          return <Emoji key={i} e="💵" x={x} y={y} from={500 + i * 140} dx={0.5 - x + ((i % 3) - 1) * 0.06} dy={0.72 - y} rot={((i % 2) * 2 - 1) * 25} size={0.11} ms={800} />;
        })}
        <Bubble x={0.5} y={0.1} text="RIMBORSO!" from={1500} tilt={-5} />
      </>
    ),
  },
  v_albero: {
    sound: "v_albero",
    body: cheer(1500),
    fx: (
      <>
        <span className="bestia-fx">
          {TREE_LIGHTS.map(([x, y], i) => (
            <span
              key={i}
              className="bestia-bulb"
              style={{ ...at(x, y, 0.035), color: ["#ff5252", "#ffd54a", "#40c4ff", "#69f0ae"][i % 4], animation: anim("bestia-bulb", 600, 300 + i * 70, "ease-in-out", "infinite") }}
            />
          ))}
          <span className="bestia-goldglow" style={{ ...at(TREE_STAR[0], TREE_STAR[1], 0.3), animation: anim("bestia-glow-in", 500, 900, "ease-out") }} />
        </span>
        <Twinkles points={[TREE_STAR]} from={1000} size={0.12} times={3} />
        <Emoji e="🎁" x={0.14} y={0.86} from={1400} size={0.15} stay />
        <Emoji e="🎁" x={0.88} y={0.88} from={1600} size={0.13} rot={8} stay />
      </>
    ),
  },
  v_angeli: {
    sound: "v_angeli",
    body: `${anim("bestia-gild", 900, 1100, "ease-out", 1, "forwards")}`,
    under: <span className="bestia-beam" style={{ ...at(0.5, 0.35, 0.6, 0.7), animation: anim("bestia-glow-in", 700, 300, "ease-out") }} />,
    fx: (
      <>
        <span className="bestia-halo" style={{ ...at(0.5, 0.2, 0.22, 0.06), animation: anim("bestia-halo-down", 900, 500, "ease-out") }} />
        <Notes />
        <Bubble x={0.78} y={0.1} text="ALLELUIA!" from={1400} tilt={7} />
      </>
    ),
  },
  v_poof: {
    // si arrabbiano ancora di più, esplodono in una nuvola di fumo e tornano ragazze normali
    sound: "v_poof",
    back: `${anim("bestia-rage", 420, 200, "linear", 3)}, ${anim("bestia-red", 900, 200, "ease-in", 1, "forwards")}, ${anim("bestia-vanish", 60, POOF, "linear", 1, "forwards")}`,
    under: CALM_GIRLS && <LayerImg layer={CALM_GIRLS} style={{ animation: anim("bestia-appear", 60, POOF) }} />,
    body: cheer(POOF + 400),
    fx: (
      <>
        <Bubble x={0.22} y={0.08} text="GRRR!" from={300} tilt={-10} />
        {ANGRY_HEADS.map(([x, y], i) => (
          <Emoji key={i} e="💢" x={x} y={y} from={500 + i * 200} size={0.1} stay />
        ))}
        <Poof from={POOF - 250} />
        <Hearts from={POOF + 500} count={5} />
        <Bubble x={0.8} y={0.1} text="CIAO, CAMPIONE!" from={POOF + 600} tilt={8} />
      </>
    ),
  },
  v_aura: {
    sound: "v_aura",
    back: anim("bestia-aura-up", 2200, 300, "ease-in-out", 1, "forwards"),
    behind: <GoldGlow from={300} size={1} />,
    body: `${cheer(1500)}, ${anim("bestia-gild", 800, 1200, "ease-out", 1, "forwards")}`,
    fx: (
      <>
        <Rising from={500} />
        <Bubble x={0.8} y={0.12} text="CARICO!" from={1500} tilt={8} />
      </>
    ),
  },
  v_banca: {
    sound: "v_banca",
    stage: anim("bestia-thud", 400, 1000, "ease-out"),
    body: cheer(1400),
    fx: (
      <>
        <span className="bestia-fx">
          <span className="bestia-stamp-green" style={{ position: "absolute", left: "4%", top: "19%", width: "46%", height: "13%", animation: anim("bestia-stamp-slam", 380, 620, "cubic-bezier(0.6,0,1,0.8)") }}>
            APPROVATO
          </span>
        </span>
        <Confetti x={0.5} y={0.3} from={1300} />
      </>
    ),
  },
  v_curioso: {
    sound: "v_curioso",
    back: anim("bestia-peek", 600, 200, "cubic-bezier(0.2,1.4,0.4,1)"),
    body: anim("bestia-pose", 500, 900, "ease-out", 1, "forwards"),
    fx: (
      <>
        <Emoji e="📸" x={0.86} y={0.48} from={700} size={0.13} rot={-12} stay />
        <span className="bestia-fx">
          {[
            [0.15, 0.3],
            [0.85, 0.2],
            [0.1, 0.65],
            [0.9, 0.7],
            [0.3, 0.12],
            [0.7, 0.85],
          ].map(([x, y], i) => (
            <span key={i} className="bestia-flashbulb" style={{ ...at(x, y, 0.16), animation: anim("bestia-flashbulb", 350, 900 + i * 170, "ease-out") }} />
          ))}
        </span>
        <Bubble x={0.5} y={0.09} text="SUPERSTAR!" from={1500} tilt={-4} />
      </>
    ),
    overlay: (
      <>
        <Flash from={950} ms={220} />
        <Flash from={1450} ms={220} />
      </>
    ),
  },
  v_ali_drago: {
    sound: "v_ali_drago",
    stage: anim("bestia-loop", 2200, 400, "ease-in-out"),
    fadeBottom: true,
    back: anim("bestia-flap", 220, 300, "ease-in-out", 10),
    fx: <Twinkles points={[[0.2, 0.7], [0.8, 0.65], [0.3, 0.85], [0.7, 0.9], [0.5, 0.95]]} from={700} times={2} />,
    overlay: <Bubble x={0.78} y={0.14} text="YUHUU!" from={1100} tilt={8} />,
  },
  v_elfi: {
    sound: "v_elfi",
    back: anim("bestia-hop", 420, 200, "ease-in-out", 6),
    fx: (
      <>
        <Present from={400} />
        <Confetti x={0.5} y={0.7} from={1200} />
        <Bubble x={0.8} y={0.12} text="PER TE!" from={1300} tilt={8} />
      </>
    ),
  },
  v_fata: {
    sound: "v_fata",
    back: anim("bestia-flap", 160, 200, "ease-in-out", 16),
    body: anim("bestia-golden", 900, 1200, "ease-out", 1, "forwards"),
    fx: (
      <>
        <Emoji e="🪄" x={0.84} y={0.3} from={400} size={0.14} rot={-20} stay />
        {Array.from({ length: 6 }, (_, i) => (
          <Emoji key={i} e="✨" x={0.8} y={0.27} from={800 + i * 90} dx={-0.3 - (i % 3) * 0.04} dy={0.08 + (i % 2) * 0.1} size={0.08} ms={600} />
        ))}
        <Twinkles points={[[0.3, 0.3], [0.68, 0.35], [0.4, 0.6], [0.62, 0.7], [0.5, 0.2]]} from={1300} times={2} />
        <Bubble x={0.2} y={0.1} text="MAGIA!" from={1400} tilt={-8} />
      </>
    ),
  },
  v_fenice: {
    sound: "v_fenice",
    back: anim("bestia-aura-up", 2200, 300, "ease-in-out", 1, "forwards"),
    behind: <GoldGlow from={600} size={1} />,
    body: anim("bestia-gild", 800, 1000, "ease-out", 1, "forwards"),
    fx: (
      <>
        <Rising from={300} colors={["#ffb300", "#ff7043", "#ffd54a", "#fff3b0"]} count={16} />
        <Bubble x={0.8} y={0.1} text="LEGGENDA!" from={1400} tilt={7} />
      </>
    ),
    overlay: <Flash from={1000} ms={400} />,
  },
  v_cavallo: {
    sound: "v_cavallo",
    stage: anim("bestia-statue", 900, 1000, "ease-in-out", 1, "forwards"),
    fx: <Bubble x={0.2} y={0.1} text="IIIIH!" from={300} tilt={-8} />,
    overlay: (
      <>
        <span className="bestia-shine absolute inset-0" style={{ animation: anim("bestia-shine", 800, 1900, "ease-in-out") }} />
        <Plaque x={0.5} y={0.93} text="AL VINCITORE" from={1700} />
      </>
    ),
  },
  v_generale: {
    sound: "v_generale",
    body: cheer(1800, 1),
    fx: (
      <>
        <Bubble x={0.2} y={0.1} text="BRAVO!" from={500} tilt={-8} />
        <GoldMedal x={0.6} y={0.73} from={1200} ribbon={["#1565c0", "#fdd835", "#1565c0"]} />
        <Plaque x={0.6} y={0.86} text="PROMOSSO" from={1600} className="bestia-plaque bestia-plaque-green" />
        <Twinkles points={[[0.3, 0.72], [0.72, 0.62], [0.5, 0.15]]} from={1700} times={2} />
      </>
    ),
  },
  v_ragazze: {
    sound: "v_ragazze",
    hideBack: true,
    pieces: [
      { clip: rect(0, 0, 0.5, 1), animation: anim("bestia-hug-l", 700, 500, "ease-out", 1, "forwards") },
      { clip: rect(0.5, 0, 1, 1), animation: anim("bestia-hug-r", 700, 500, "ease-out", 1, "forwards") },
    ],
    body: cheer(1300),
    fx: (
      <>
        <Hearts from={900} count={7} />
        <Bubble x={0.5} y={0.09} text="CHE CAMPIONE!" from={1300} tilt={-4} />
      </>
    ),
  },
  v_arcobaleno: {
    sound: "v_arcobaleno",
    back: anim("bestia-wave", 700, 0, "ease-in-out", "infinite"),
    body: `${cheer(700, 3)}, ${anim("bestia-rainbow", 1500, 700, "linear")}`,
    fx: (
      <>
        <Confetti x={0.25} y={0.4} from={600} />
        <Confetti x={0.75} y={0.4} from={1000} />
        <Twinkles points={[[0.2, 0.2], [0.8, 0.18], [0.5, 0.1], [0.15, 0.6], [0.85, 0.62]]} from={800} colors={["#ff8c00", "#ffed00", "#40c4ff", "#e040fb"]} />
        <Bubble x={0.5} y={0.09} text="FESTA!" from={1400} tilt={-5} />
      </>
    ),
  },
  v_demone: {
    sound: "v_demone",
    body: cheer(1800),
    fx: (
      <>
        <span className="bestia-fx">
          {DEMON_EYES.map(([x, y], i) => (
            <span key={i} className="bestia-glow" style={{ ...at(x, y, 0.09), animation: anim("bestia-glow-in", 400, 300, "ease-out") }} />
          ))}
        </span>
        <Slot from={300} />
        <Bubble x={0.75} y={0.08} text="JACKPOT!" from={1550} tilt={7} />
        {Array.from({ length: 8 }, (_, i) => (
          <Emoji key={i} e="🪙" x={0.25} y={0.72} from={1600 + i * 90} dx={((i % 4) - 1.5) * 0.12} dy={-0.35 - (i % 3) * 0.08} rot={300} size={0.08} ms={900} />
        ))}
      </>
    ),
  },
  v_presidente: {
    sound: "v_presidente",
    body: cheer(2000, 1),
    fx: (
      <>
        <Bubble x={0.22} y={0.1} text="ONORE!" from={500} tilt={-6} />
        <GoldMedal x={0.6} y={0.73} from={1100} ribbon={TRICOLORE} />
        <Plaque x={0.5} y={0.9} text="CAVALIERE DELLA BESTIA" from={1500} />
        <Confetti x={0.5} y={0.3} from={1700} colors={TRICOLORE} />
      </>
    ),
  },
  v_uomo_alto: {
    sound: "v_uomo_alto",
    stage: anim("bestia-glitch", 160, 300, "steps(2)", 3),
    body: cheer(2000, 1),
    fx: (
      <>
        {[600, 1000, 1400].map((t, i) => (
          <Emoji key={i} e="👏" x={0.84} y={0.52} from={t} dy={-0.08} size={0.1} ms={500} />
        ))}
        <Bubble x={0.78} y={0.12} text="clap... clap..." from={700} tilt={6} />
        <Emoji e="🎈" x={0.82} y={0.6} from={1700} dx={-0.12} dy={-0.6} size={0.14} ms={1500} />
      </>
    ),
  },
  v_fiero: {
    sound: "v_fiero",
    backMask: holeMask([
      [0, 0],
      [512, 0],
      [512, SMOOTH_CUT * 512],
      [0, SMOOTH_CUT * 512],
    ]),
    pieces: [{ clip: rect(0, 0, 1, SMOOTH_CUT), origin: `50% ${SMOOTH_CUT * 100}%`, animation: anim("bestia-stand-tall", 1000, 400, "ease-out", 1, "forwards") }],
    body: cheer(1500),
    fx: (
      <>
        <Emoji e="🍾" x={0.85} y={0.32} from={900} size={0.16} rot={-25} stay />
        <Firework x={0.8} y={0.2} from={1350} colors={["#fffaf0", "#fff3b0", "#ffffff"]} radius={0.12} />
        <Bubble x={0.2} y={0.1} text="POP!" from={1350} tilt={-8} />
        <Confetti x={0.5} y={0.3} from={1450} colors={GOLD} />
      </>
    ),
  },
  v_ragazzi: {
    sound: "v_ragazzi",
    stage: anim("bestia-toss", 1600, 600, "ease-in-out"),
    fadeBottom: true,
    fx: (
      <>
        <Bubble x={0.2} y={0.12} text="OLÉ!" from={700} tilt={-10} />
        <Bubble x={0.8} y={0.12} text="OLÉ!" from={1300} tilt={10} />
        <Confetti x={0.5} y={0.4} from={1000} />
      </>
    ),
  },
} satisfies Record<string, Scene>;
