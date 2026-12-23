import { anim, at, Bubble, Dust, FACE, Flash, holeMask, move, rect, Smoke, Stars, takeLayers, type Scene } from "./kit";
import { MORE_BY_BACK, MORE_SCENES } from "./scenes-more";
import { WIN_BY_BACK as WIN, WIN_SCENES } from "./scenes-win";
import { NEW_BY_BACK, NEW_SCENES, NEW_WIN_BY_BACK } from "./scenes-nuovi";

/** Le scenette, una per "dietro" più quella generica. Tempi in ms dall'inizio del momento. */

/* ——— drago: prende fiato, sputa fuoco e lascia il giocatore carbonizzato ——— */

const MOUTH = [0.22, 0.37] as const;
const FIRE_START = 1000;
const FIRE_MS = 1500;
const CHARRED = 2500;

function DragonFire() {
  const size = 0.17;
  const [tx, ty] = [FACE.center[0] - MOUTH[0], FACE.center[1] - MOUTH[1]];
  const length = Math.hypot(tx, ty) + 0.08;
  const angle = (Math.atan2(ty, tx) * 180) / Math.PI;
  return (
    <span className="bestia-fx">
      {/* la gola che si accende mentre prende fiato */}
      <span className="bestia-glow" style={{ ...at(MOUTH[0], MOUTH[1], 0.18), animation: anim("bestia-glow", FIRE_MS + 900, 450, "ease-in") }} />
      {/* il getto di fuoco */}
      <span
        className="bestia-jet"
        style={{
          position: "absolute",
          left: `${MOUTH[0] * 100}%`,
          top: `${(MOUTH[1] - 0.07) * 100}%`,
          width: `${length * 100}%`,
          height: "14%",
          transformOrigin: "0 50%",
          rotate: `${angle}deg`,
          animation: `${anim("bestia-jet", FIRE_MS, FIRE_START, "ease-out")}, ${anim("bestia-flicker", 90, FIRE_START, "linear", "infinite")}`,
        }}
      />
      {Array.from({ length: 26 }, (_, i) => {
        const dx = tx + ((i % 5) - 1.5) * 0.04;
        const dy = ty + (((i * 7) % 6) - 2.5) * 0.045;
        return (
          <span
            key={i}
            className="bestia-flame"
            style={{ ...at(MOUTH[0], MOUTH[1], size), ...move(dx, dy, size), animation: anim("bestia-flame", 520, FIRE_START + ((i * 53) % (FIRE_MS - 520)), "cubic-bezier(0.2,0.6,0.4,1)", 2) }}
          />
        );
      })}
    </span>
  );
}

/* ——— bara: il giocatore si adagia, il coperchio sbatte e si chiude ——— */

const SLAM = 2150;
const LID = { hingeL: 0.055, hingeR: 0.945 };

/** Il coperchio della bara chiusa, disegnato (metà sinistra o destra). */
function CoffinLid({ side }: { side: "l" | "r" }) {
  const left = side === "l";
  return (
    <span
      className="absolute inset-0"
      style={{
        transformOrigin: `${(left ? LID.hingeL : LID.hingeR) * 100}% 50%`,
        animation: anim(left ? "bestia-lid-l" : "bestia-lid-r", 450, SLAM - 450, "cubic-bezier(0.55,0,0.9,0.5)"),
      }}
    >
      <svg viewBox="0 0 512 512" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id={`wood-${side}`} x1={left ? "0" : "1"} x2={left ? "1" : "0"} y1="0" y2="0">
            <stop offset="0" stopColor="#3b170d" />
            <stop offset="0.55" stopColor="#6e3220" />
            <stop offset="1" stopColor="#5a2617" />
          </linearGradient>
          <clipPath id={`half-${side}`}>
            <rect x={left ? 0 : 256} y="0" width="256" height="512" />
          </clipPath>
        </defs>
        <g clipPath={`url(#half-${side})`}>
          <path d="M128 18 L384 18 L486 160 L420 512 L92 512 L26 160 Z" fill={`url(#wood-${side})`} stroke="#22100a" strokeWidth="6" />
          <path d="M144 42 L368 42 L458 164 L398 494 L114 494 L54 164 Z" fill="none" stroke="#8e4a2f" strokeWidth="3" opacity="0.7" />
          {/* venature */}
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <path key={i} d={`M${70 + i * 66} 60 C ${90 + i * 60} 200, ${60 + i * 66} 330, ${90 + i * 62} 500`} stroke="#2a110a" strokeWidth="2" fill="none" opacity="0.25" />
          ))}
          <line x1="256" y1="18" x2="256" y2="512" stroke="#22100a" strokeWidth="3" />
          {/* croce */}
          <path d="M244 90 h24 v54 h40 v24 h-40 v110 h-24 v-110 h-40 v-24 h40 Z" fill="#c9a24a" stroke="#7a5a1c" strokeWidth="3" />
          {/* maniglie */}
          <rect x="24" y="250" width="14" height="60" rx="6" fill="#c9a24a" stroke="#6b4c16" strokeWidth="2" />
          <rect x="474" y="250" width="14" height="60" rx="6" fill="#c9a24a" stroke="#6b4c16" strokeWidth="2" />
        </g>
      </svg>
    </span>
  );
}

const COFFIN_DUST = [
  [0.12, 0.98, -0.1, 0.02],
  [0.3, 1, -0.05, 0.03],
  [0.5, 1, 0, 0.04],
  [0.7, 1, 0.05, 0.03],
  [0.88, 0.98, 0.1, 0.02],
  [0.05, 0.32, -0.12, -0.02],
  [0.95, 0.32, 0.12, -0.02],
  [0.25, 0.04, -0.06, -0.08],
  [0.75, 0.04, 0.06, -0.08],
];

/* ——— ghigliottina: la lama cade e la testa vola via (senza sangue, è un cartone) ——— */

const CHOP = 1140;
/** La lama nell'immagine (pixel): la tolgo dal dietro e la ridisegno, così può cadere. */
const BLADE: [number, number][] = [
  [166, 92],
  [346, 92],
  [346, 190],
  [166, 190],
];

function Blade() {
  return (
    <span className="absolute inset-0" style={{ animation: anim("bestia-blade", 240, CHOP - 240, "cubic-bezier(0.7,0,1,1)") }}>
      <svg viewBox="0 0 512 512" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="steel" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#5b636c" />
            <stop offset="0.6" stopColor="#9aa4ae" />
            <stop offset="1" stopColor="#d9e1e8" />
          </linearGradient>
        </defs>
        <rect x="168" y="96" width="172" height="14" rx="3" fill="#4a3322" stroke="#2a1a10" strokeWidth="2" />
        <path d="M172 110 L338 110 L338 122 L172 184 Z" fill="url(#steel)" stroke="#3d444b" strokeWidth="2" />
        <path d="M338 122 L172 184" stroke="#f4f8fb" strokeWidth="3" />
      </svg>
    </span>
  );
}

/* ——— squalo: lo risucchia in bocca, chiude le fauci e fa il ruttino ——— */

const GULP = 850;
const CHOMP = 1500;
/** Dove taglio lo squalo per chiudergli la bocca: metà di sopra giù, metà di sotto su. */
const JAW = 0.33;

/* ——— plotone d'esecuzione: quattro colpi, il giocatore crolla ——— */

const SHOTS = [1000, 1180, 1360, 1540];
const MUZZLES = [
  [0.345, 0.415],
  [0.64, 0.41],
  [0.345, 0.385],
  [0.64, 0.375],
];
const FALL = 1950;

function Volley() {
  return (
    <span className="bestia-fx">
      {SHOTS.map((t, i) => {
        const [x, y] = MUZZLES[i];
        return (
          <span key={i}>
            <span className="bestia-muzzle" style={{ ...at(x, y, 0.16), animation: anim("bestia-muzzle", 220, t, "ease-out") }} />
            <span className="bestia-smoke" style={{ ...at(x, y, 0.12), ...move(0, -0.12, 0.12), animation: anim("bestia-smoke", 1100, t + 60, "ease-out") }} />
          </span>
        );
      })}
    </span>
  );
}

/* ——— meteorite: arriva dal cielo e lo spiaccica ——— */

const IMPACT = 1300;

/* ——— casa in fiamme: gli prendono fuoco i capelli e salta in giro ——— */

function HouseFire() {
  return (
    <span className="bestia-fx">
      {Array.from({ length: 14 }, (_, i) => {
        const size = 0.16;
        return (
          <span
            key={i}
            className="bestia-flame"
            style={{ ...at(0.08 + (i % 7) * 0.14, 0.62 - (i % 2) * 0.12, size), ...move(((i % 3) - 1) * 0.03, -0.32, size), animation: anim("bestia-flame", 900, (i * 137) % 900, "ease-out", "infinite") }}
          />
        );
      })}
    </span>
  );
}

function HairFire({ from }: { from: number }) {
  const size = 0.17;
  return (
    <span className="bestia-fx">
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={i}
          className="bestia-flame"
          style={{ ...at(0.41 + (i % 5) * 0.045, 0.25, size), ...move(((i % 3) - 1) * 0.02, -0.16, size), animation: anim("bestia-flame", 600, from + ((i * 97) % 600), "ease-out", "infinite") }}
        />
      ))}
    </span>
  );
}

/* ——— esattori delle tasse: lo sommergono di cartelle e si portano via tutto ——— */

const TAKE = 1900;
const HANDS = [
  [0.3, 0.52],
  [0.84, 0.45],
];

function Papers() {
  return (
    <span className="bestia-fx">
      {Array.from({ length: 7 }, (_, i) => {
        const [x, y] = HANDS[i % 2];
        const [w, h] = [0.1, 0.13];
        const [tx, ty] = [0.4 + ((i * 3) % 5) * 0.05, 0.56 + ((i * 2) % 4) * 0.07];
        return (
          <span
            key={i}
            className="bestia-paper"
            style={{
              ...at(x, y, w, h),
              ...move(tx - x, ty - y, w, h),
              ["--rot" as string]: `${((i * 47) % 60) - 30}deg`,
              animation: `${anim("bestia-paper", 420, 700 + i * 150, "cubic-bezier(0.2,0.7,0.4,1)")}, ${anim("bestia-vanish", 250, TAKE - 100, "ease-in", 1, "forwards")}`,
            }}
          />
        );
      })}
    </span>
  );
}

function Money({ from }: { from: number }) {
  return (
    <span className="bestia-fx">
      {Array.from({ length: 6 }, (_, i) => {
        const size = 0.12;
        return (
          <span
            key={i}
            className="bestia-money"
            style={{ ...at(0.38 + (i % 4) * 0.08, 0.66, size), ...move((i % 2 ? 1 : -1) * (0.1 + (i % 3) * 0.08), -0.62, size), animation: anim("bestia-money", 1300, from + i * 160, "ease-out") }}
          >
            💸
          </span>
        );
      })}
    </span>
  );
}

/** Dove va a finire ogni pezzo strappato dagli esattori: [dx, dy, giri, ritardo]. */
const TAKEN: Partial<Record<string, [number, number, number, number]>> = {
  hat: [-0.42, -0.3, -50, 0],
  glasses: [-0.38, -0.05, -30, 150],
  costume: [0.42, -0.12, 40, 300],
  outfit: [0.42, -0.12, 40, 300],
  extra: [0.4, 0.05, 30, 450],
};

/* ——— generica: diventa rosso e gli esce il fumo dalle orecchie ——— */

function EarSteam() {
  const size = 0.12;
  return (
    <span className="bestia-fx">
      {FACE.ears.flatMap(([x, y], side) =>
        [0, 1, 2].map((i) => (
          <span
            key={`${side}-${i}`}
            className="bestia-steam"
            style={{ ...at(x, y, size), ...move((side ? 1 : -1) * 0.16, -0.1, size), animation: anim("bestia-steam", 900, 1100 + i * 300, "ease-out", 3) }}
          />
        )),
      )}
    </span>
  );
}

/** Scene dedicate, per id del dietro. */
export const BY_BACK: Record<string, SceneId> = {
  back_dragon: "drago",
  back_bara: "bara",
  back_ghigliottina: "ghigliottina",
  back_squalo: "squalo",
  back_plotone: "plotone",
  back_meteorite: "meteorite",
  back_casa_fuoco: "casa",
  back_esattori: "esattori",
  ...MORE_BY_BACK,
  ...NEW_BY_BACK,
};

const BASE_SCENES = {
  drago: {
    sound: "drago",
    back: anim("bestia-dragon", 2600, 300, "ease-in-out"),
    body: anim("bestia-char", 1500, FIRE_START + 300, "ease-out"),
    fx: (
      <>
        <DragonFire />
        <Smoke from={CHARRED} />
      </>
    ),
  },
  bara: {
    sound: "bara",
    stage: anim("bestia-thud", 450, SLAM, "ease-out"),
    back: anim("bestia-dim", 250, SLAM, "ease-out"),
    body: anim("bestia-sink", 1000, 800, "ease-in-out"),
    fx: (
      <>
        <CoffinLid side="l" />
        <CoffinLid side="r" />
        <Dust puffs={COFFIN_DUST} from={SLAM} />
        <span className="bestia-fx">
          <span className="bestia-rip" style={{ position: "absolute", left: "31%", top: "61%", width: "38%", height: "10%", animation: anim("bestia-rip", 500, SLAM + 450, "cubic-bezier(0.2,1.5,0.4,1)") }}>
            R.I.P.
          </span>
        </span>
      </>
    ),
  },
  ghigliottina: {
    sound: "ghigliottina",
    stage: `${anim("bestia-tremble", 110, 0, "linear", 8)}, ${anim("bestia-thud", 450, CHOP, "ease-out", 1, "forwards")}`,
    backMask: holeMask(BLADE),
    bodyParts: [
      { clip: rect(0, 0, 1, FACE.neck), animation: anim("bestia-head-off", 1500, CHOP + 10, "cubic-bezier(0.3,0.6,0.5,1)", 1, "forwards"), origin: "50% 42%" },
      { clip: rect(0, FACE.neck, 1, 1) },
    ],
    // dietro al personaggio: cade proprio dove c'era il collo
    under: <Blade />,
    fx: (
      <>
        <Flash from={CHOP} />
        <Bubble x={0.8} y={0.16} text="ZAC!" from={CHOP} tilt={10} />
      </>
    ),
  },
  squalo: {
    sound: "squalo",
    stage: `${anim("bestia-lunge", 800, 600, "ease-in-out")}, ${anim("bestia-chew", 380, CHOMP + 300, "ease-in-out", 3, "forwards")}`,
    hideBack: true,
    behind: <span className="bestia-maw" style={at(0.5, 0.37, 0.48, 0.3)} />,
    body: `${anim("bestia-tremble", 110, 0, "linear", 7)}, ${anim("bestia-swallow", 650, GULP, "cubic-bezier(0.5,0,0.9,0.5)", 1, "forwards")}`,
    pieces: [
      { clip: rect(0, JAW, 1, 0.6), animation: anim("bestia-jaw-low", 1700, CHOMP, "ease-in-out") },
      { clip: rect(0, 0, 1, JAW), animation: anim("bestia-jaw", 1700, CHOMP, "ease-in-out") },
    ],
    fx: <Bubble x={0.8} y={0.14} text="BURP!" from={3100} tilt={8} />,
  },
  plotone: {
    sound: "plotone",
    back: anim("bestia-recoil", 180, SHOTS[0], "ease-out", SHOTS.length),
    bodyParts: [
      {
        clip: "none",
        origin: "50% 92%",
        animation: `${anim("bestia-jolt", 180, SHOTS[0], "ease-out", SHOTS.length)}, ${anim("bestia-fall", 750, FALL, "cubic-bezier(0.55,0,1,0.45)", 1, "forwards")}`,
      },
    ],
    fx: (
      <>
        <Volley />
        <Bubble x={0.18} y={0.16} text="BANG!" from={SHOTS[0]} tilt={-10} />
        <Bubble x={0.82} y={0.14} text="BANG!" from={SHOTS[1]} tilt={9} />
        <Dust
          from={FALL + 700}
          puffs={[
            [0.15, 0.95, -0.08, 0],
            [0.3, 0.95, 0, -0.03],
            [0.45, 0.95, 0.06, 0],
          ]}
        />
      </>
    ),
  },
  meteorite: {
    sound: "meteorite",
    stage: anim("bestia-thud", 450, IMPACT, "ease-out"),
    back: `${anim("bestia-meteor", 1100, IMPACT - 1100, "cubic-bezier(0.45,0,1,1)")}, ${anim("bestia-vanish", 80, IMPACT, "linear", 1, "forwards")}`,
    bodyParts: [{ clip: "none", origin: "50% 98%", animation: anim("bestia-squash", 650, IMPACT, "cubic-bezier(0.2,1.5,0.4,1)") }],
    fx: (
      <>
        <span className="bestia-fx">
          <span className="bestia-boom" style={{ ...at(0.55, 0.36, 0.5), animation: anim("bestia-boom", 800, IMPACT, "ease-out") }} />
        </span>
        <Flash from={IMPACT} />
        <Dust
          from={IMPACT + 50}
          puffs={[
            [0.15, 0.96, -0.12, -0.02],
            [0.35, 0.98, -0.06, -0.05],
            [0.65, 0.98, 0.06, -0.05],
            [0.85, 0.96, 0.12, -0.02],
          ]}
        />
        <Stars x={0.5} y={0.64} from={IMPACT + 600} />
      </>
    ),
  },
  casa: {
    sound: "casa",
    back: anim("bestia-blaze", 260, 0, "ease-in-out", "infinite"),
    under: <HouseFire />,
    body: `${anim("bestia-hop", 420, 700, "ease-in-out", 5)}, ${anim("bestia-toast", 1200, 2300, "ease-in", 1, "forwards")}`,
    fx: (
      <>
        <HairFire from={900} />
        <Bubble x={0.8} y={0.14} text="AIUTO!" from={950} tilt={8} />
        <Smoke from={3300} eyes={false} />
      </>
    ),
  },
  esattori: {
    sound: "esattori",
    back: anim("bestia-yell", 240, 400, "ease-in-out", 6),
    body: anim("bestia-pale", 800, TAKE + 900, "ease-in", 1, "forwards"),
    layer: takeLayers(TAKEN, TAKE),
    fx: (
      <>
        <Papers />
        <Bubble x={0.82} y={0.08} text="PAGARE!" from={500} tilt={6} />
        <Money from={TAKE + 900} />
      </>
    ),
  },
  generica: {
    sound: "bestia",
    stage: anim("bestia-rage", 1800, 500, "ease-in-out"),
    body: anim("bestia-red", 1400, 700, "ease-in"),
    fx: <EarSteam />,
  },
} satisfies Record<string, Scene>;

export const SCENES = { ...BASE_SCENES, ...MORE_SCENES, ...WIN_SCENES, ...NEW_SCENES } satisfies Record<string, Scene>;

/** Le scene di vittoria, per dietro (chi non c'è ha "v_generica"). */
export const WIN_BY_BACK: Record<string, SceneId> = { ...WIN, ...NEW_WIN_BY_BACK };
export type SceneId = keyof typeof SCENES;
