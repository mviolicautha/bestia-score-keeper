import type { Layer } from "@/lib/avatar/catalog";
import { LayerImg } from "../Character";
import { anim, at, Bubble, Confetti, Dust, Emoji, FACE, Flash, holeMask, move, rect, Smoke, Stars, Sweat, takeLayers, type Scene } from "./kit";

/**
 * Altre scenette, una per dietro. Coordinate in frazioni dell'immagine 512×512, tempi in ms
 * dall'inizio del momento (vedi kit.tsx).
 */

/* ——— albero spoglio: il puntale si stacca e gli cade in testa ——— */

const BONK = 1700;
const TOP_STAR = [0.86, 0.125] as const;

function FallingStar() {
  const size = 0.15;
  return (
    <span
      className="absolute"
      style={{ ...at(TOP_STAR[0], TOP_STAR[1], size), ...move(FACE.top[0] - TOP_STAR[0], FACE.top[1] - 0.03 - TOP_STAR[1], size), animation: anim("bestia-star-drop", 2000, BONK - 1400, "linear") }}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <linearGradient id="gold-star" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#fff1b0" />
            <stop offset="0.5" stopColor="#d9b25a" />
            <stop offset="1" stopColor="#8a6a2a" />
          </linearGradient>
        </defs>
        <path d="M50 4 L62 38 L97 38 L69 59 L79 94 L50 73 L21 94 L31 59 L3 38 L38 38 Z" fill="url(#gold-star)" stroke="#6b4f1a" strokeWidth="3" />
      </svg>
    </span>
  );
}

function Needles() {
  return (
    <span className="bestia-fx">
      {Array.from({ length: 12 }, (_, i) => {
        const [x, y] = [0.08 + ((i * 29) % 80) / 100, 0.25 + ((i * 17) % 40) / 100];
        return <span key={i} className="bestia-needle" style={{ ...at(x, y, 0.05, 0.012), ...move(((i % 3) - 1) * 0.03, 0.5, 0.05, 0.012), ["--rot" as string]: `${200 + i * 40}deg`, animation: anim("bestia-needle", 1600, 400 + i * 110, "ease-in") }} />;
      })}
    </span>
  );
}

/* ——— coro di angeli: cantano, e l'anima del giocatore sale in cielo ——— */

const SOUL = 1100;

export function Notes() {
  const notes = ["♪", "♫", "♪", "♬"];
  return (
    <span className="bestia-fx">
      {Array.from({ length: 10 }, (_, i) => (
        <Emoji key={i} e={notes[i % 4]} x={0.1 + ((i * 23) % 80) / 100} y={0.35 + ((i * 11) % 30) / 100} dx={((i % 3) - 1) * 0.05} dy={-0.25} from={200 + i * 260} ms={1400} size={0.09} className="bestia-note" />
      ))}
    </span>
  );
}

/* ——— ragazze arrabbiate: due schiaffi, uno per parte ——— */

const SLAPS = [1100, 1600];

/** L'impronta rossa di una mano sulla guancia. */
function Handprint({ x, from, flip = false }: { x: number; from: number; flip?: boolean }) {
  return (
    <span className="bestia-handprint" style={{ ...at(x, 0.5, 0.13, 0.15), ["--rot" as string]: `${flip ? 18 : -18}deg`, animation: anim("bestia-pop", 300, from, "ease-out") }}>
      <svg viewBox="0 0 60 70" className="h-full w-full" style={{ transform: flip ? "scaleX(-1)" : undefined }}>
        <g fill="#d50000">
          <ellipse cx="30" cy="48" rx="17" ry="18" />
          <rect x="11" y="10" width="8" height="32" rx="4" />
          <rect x="21" y="3" width="8" height="36" rx="4" />
          <rect x="31" y="4" width="8" height="35" rx="4" />
          <rect x="41" y="11" width="7" height="30" rx="3.5" />
          <rect x="44" y="38" width="14" height="7" rx="3.5" transform="rotate(-35 51 41)" />
        </g>
      </svg>
    </span>
  );
}

/* ——— aura: si spegne come una lampadina fulminata ——— */

const AURA_OFF = 600;

/* ——— banca del seme: domanda respinta ——— */

const STAMP = 1400;

/* ——— curioso: spunta da dietro e scatta una foto ricordo ——— */

const SHOTS = [1500, 1900];

function Polaroid({ body }: { body: Layer[] }) {
  return (
    <span className="bestia-polaroid" style={{ position: "absolute", left: "4%", top: "52%", width: "34%", height: "42%", animation: anim("bestia-polaroid", 700, 2300, "cubic-bezier(0.2,1.2,0.4,1)") }}>
      <span className="relative block aspect-square w-full overflow-hidden bg-[#3a3f4a]">
        <span className="absolute" style={{ left: "-17%", top: "-8%", width: "134%", height: "134%" }}>
          {body.map((l) => (
            <LayerImg key={l.key} layer={l} />
          ))}
        </span>
      </span>
      <span className="bestia-polaroid-caption">BESTIA!</span>
    </span>
  );
}

/* ——— ali di drago: prende il volo... e precipita ——— */

const TAKEOFF = 600;
const CRASH = TAKEOFF + 0.85 * 3000;

/* ——— elfi: lo impacchettano come un regalo ——— */

const WRAP = 1000;

function GiftBox() {
  return (
    <span className="absolute" style={{ left: "10%", top: "60%", width: "80%", height: "42%", animation: anim("bestia-box-up", 650, WRAP, "cubic-bezier(0.2,1.3,0.4,1)") }}>
      <svg viewBox="0 0 400 210" className="h-full w-full" preserveAspectRatio="none">
        <defs>
          <linearGradient id="gift" x1="0" x2="1">
            <stop offset="0" stopColor="#9e1b1b" />
            <stop offset="0.5" stopColor="#d32f2f" />
            <stop offset="1" stopColor="#8e1616" />
          </linearGradient>
        </defs>
        <rect x="0" y="22" width="400" height="190" fill="url(#gift)" stroke="#5a0d0d" strokeWidth="4" />
        <rect x="-8" y="0" width="416" height="36" rx="4" fill="#c62828" stroke="#5a0d0d" strokeWidth="4" />
        <rect x="180" y="0" width="40" height="210" fill="#ffd54a" stroke="#b8860b" strokeWidth="3" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <circle key={i} cx={40 + i * 66} cy={120 + (i % 2) * 40} r="9" fill="#2e7d32" opacity="0.8" />
        ))}
        <rect x="250" y="70" width="110" height="44" rx="6" fill="#fff8e1" stroke="#8d6e63" strokeWidth="3" transform="rotate(-8 305 92)" />
        <text x="305" y="101" textAnchor="middle" fontSize="26" fontWeight="900" fill="#b71c1c" transform="rotate(-8 305 92)">
          BESTIA
        </text>
      </svg>
    </span>
  );
}

/* ——— ali di fata: diventa piccolo piccolo e vola via ——— */

const SHRINK = 900;

/* ——— ali di fenice: brucia, diventa cenere e rinasce... bruciacchiato ——— */

const ASH = 1200;
const REBIRTH = 3000;

function BodyFire() {
  const size = 0.16;
  return (
    <span className="bestia-fx">
      {Array.from({ length: 16 }, (_, i) => (
        <span
          key={i}
          className="bestia-flame"
          style={{ ...at(0.3 + (i % 5) * 0.1, 0.55 + ((i * 7) % 4) * 0.1, size), ...move(((i % 3) - 1) * 0.03, -0.3, size), animation: anim("bestia-flame", 700, ASH - 200 + ((i * 89) % 700), "ease-out", 2) }}
        />
      ))}
    </span>
  );
}

/* ——— gabrosa: il cavallo gli mangia i capelli ——— */

const BITE = 800 + 0.55 * 1200;

/* ——— il generale: "Attenti!" e medaglia al demerito ——— */

const MEDAL = 1800;

function Medal() {
  return (
    <span style={{ ...at(0.6, 0.73, 0.14, 0.2), animation: anim("bestia-pop", 450, MEDAL, "cubic-bezier(0.2,1.5,0.4,1)") }} className="absolute">
      <svg viewBox="0 0 60 86" className="h-full w-full drop-shadow-[0_0.2em_0.2em_rgba(0,0,0,0.5)]">
        <path d="M10 0 H50 L40 40 H20 Z" fill="#1565c0" stroke="#0d3c78" strokeWidth="2" />
        <path d="M24 0 H36 L33 40 H27 Z" fill="#fdd835" />
        <circle cx="30" cy="58" r="24" fill="#b0773a" stroke="#6d4416" strokeWidth="3" />
        <circle cx="30" cy="58" r="17" fill="none" stroke="#e0b070" strokeWidth="2" />
        <text x="30" y="67" textAnchor="middle" fontSize="26" fontWeight="900" fill="#5d3a12">
          B
        </text>
      </svg>
    </span>
  );
}

/* ——— ragazze: salutano e se ne vanno ——— */

const LEAVE = 2000;

/* ——— demone del gioco: ride e si prende tutti i soldi ——— */

const CASH = [0.17, 0.4] as const;
const DEMON_EYES = [
  [0.67, 0.22],
  [0.8, 0.27],
];

/* ——— uomo alto: si avvicina, l'immagine si guasta ——— */

const GLITCH = 800;

/* ——— con i ragazzi: lo prendono in giro tutti insieme ——— */

const LAUGH = [
  [0.14, 0.1, -10, "AHAHAH!"],
  [0.84, 0.12, 9, "AHAH!"],
  [0.2, 0.82, -6, "BESTIA!"],
  [0.82, 0.8, 7, "LOL"],
] as const;

/* ——— il presidente: la domanda di grazia viene respinta ——— */

const DOC = 1200;
const SIGN = 1900;
const DENIED = 2900;

function Decreto() {
  return (
    <span className="absolute" style={{ ...at(0.3, 0.76, 0.52, 0.4), animation: anim("bestia-doc-in", 600, DOC, "cubic-bezier(0.2,1.2,0.4,1)") }}>
      <svg viewBox="0 0 200 154" className="h-full w-full drop-shadow-[0_0.3em_0.4em_rgba(0,0,0,0.55)]">
        <rect x="2" y="2" width="196" height="150" rx="4" fill="#fbf4e2" stroke="#c9b68a" strokeWidth="2" />
        <rect x="2" y="2" width="14" height="150" fill="#009246" />
        <rect x="16" y="2" width="14" height="150" fill="#fff" />
        <rect x="30" y="2" width="14" height="150" fill="#ce2b37" />
        <text x="122" y="26" textAnchor="middle" fontSize="15" fontWeight="900" fill="#2b2b2b">DOMANDA</text>
        <text x="122" y="44" textAnchor="middle" fontSize="15" fontWeight="900" fill="#2b2b2b">DI GRAZIA</text>
        <g stroke="#b9ab8a" strokeWidth="2.5" strokeLinecap="round">
          <line x1="58" y1="62" x2="186" y2="62" />
          <line x1="58" y1="76" x2="180" y2="76" />
          <line x1="58" y1="90" x2="170" y2="90" />
        </g>
        <text x="122" y="114" textAnchor="middle" fontSize="9" fontStyle="italic" fill="#555">Il Presidente della Repubblica</text>
        <path
          className="bestia-sign"
          d="M66 138 C76 120 84 120 82 136 C80 146 92 126 100 128 C108 130 100 142 112 136 C122 130 126 122 130 134 C134 144 146 124 156 130 C164 135 170 128 186 126"
          fill="none"
          stroke="#1a3a8a"
          strokeWidth="3"
          strokeLinecap="round"
          style={{ animation: anim("bestia-sign", 800, SIGN, "ease-in-out") }}
        />
      </svg>
    </span>
  );
}

/* ——— liscio: si ammoscia ——— */

const WILT = 900;
/** Dove si taglia il pezzo che si piega: sotto c'è la testa che copre il taglio. */
const WILT_CUT = 0.43;

export const MORE_BY_BACK = {
  back_albero_secco: "albero",
  back_angeli: "angeli",
  back_angry_girls: "schiaffi",
  back_aura: "aura",
  back_banca_del_seme: "banca",
  back_curioso: "curioso",
  back_dragon_wings: "ali_drago",
  back_elfi: "elfi",
  back_fairy_wings: "fata",
  back_fenice: "fenice",
  back_gabrosa: "cavallo",
  back_generale: "generale",
  back_girls: "ragazze",
  back_lgbt_flag: "arcobaleno",
  back_ludopatia: "demone",
  back_presidente: "presidente",
  back_smooth: "ammoscia",
  back_slender: "uomo_alto",
  back_with_the_guys: "ragazzi",
} as const;

export const MORE_SCENES = {
  albero: {
    sound: "albero",
    backMask: holeMask([
      [396, 22],
      [482, 22],
      [482, 106],
      [396, 106],
    ]),
    body: anim("bestia-bonk", 420, BONK, "ease-out"),
    under: <Needles />,
    fx: (
      <>
        <FallingStar />
        <Bubble x={0.2} y={0.1} text="BONK!" from={BONK} tilt={-8} />
        <span className="bestia-fx">
          <span className="bestia-bump" style={{ ...at(0.55, 0.235, 0.09), animation: anim("bestia-pop", 400, BONK + 80, "cubic-bezier(0.2,1.6,0.4,1)") }} />
        </span>
        <Stars x={0.5} y={0.17} from={BONK + 250} />
      </>
    ),
  },
  angeli: {
    sound: "angeli",
    bodyParts: [
      { clip: "none", animation: anim("bestia-limp", 1200, SOUL - 200, "ease-in", 1, "forwards") },
      {
        clip: "none",
        animation: anim("bestia-soul", 2800, SOUL, "ease-in-out"),
        // coda da fantasmino: sfuma verso il basso (e non si vede il taglio del busto)
        style: { maskImage: "linear-gradient(to bottom, #000 45%, transparent 80%)", WebkitMaskImage: "linear-gradient(to bottom, #000 45%, transparent 80%)" },
        children: <span className="bestia-halo" style={{ ...at(0.5, 0.2, 0.22, 0.06), animation: anim("bestia-appear", 400, SOUL + 300, "ease-out") }} />,
      },
    ],
    fx: <Notes />,
  },
  schiaffi: {
    sound: "schiaffi",
    back: anim("bestia-yell", 240, 300, "ease-in-out", 6),
    bodyParts: [
      {
        clip: "none",
        origin: "50% 90%",
        animation: `${anim("bestia-slap-l", 350, SLAPS[0], "ease-out", 1, "forwards")}, ${anim("bestia-slap-r", 350, SLAPS[1], "ease-out", 1, "forwards")}`,
        children: (
          <>
            <Handprint x={0.43} from={SLAPS[0] + 40} />
            <Handprint x={0.58} from={SLAPS[1] + 40} flip />
          </>
        ),
      },
    ],
    fx: (
      <>
        <Bubble x={0.2} y={0.1} text="SCIAFF!" from={SLAPS[0]} tilt={-10} />
        <Bubble x={0.8} y={0.1} text="SCIAFF!" from={SLAPS[1]} tilt={10} />
        <Stars x={0.5} y={0.18} from={SLAPS[1] + 500} />
      </>
    ),
  },
  aura: {
    sound: "aura",
    back: anim("bestia-aura-out", 2200, AURA_OFF, "linear", 1, "forwards"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-droop", 900, AURA_OFF + 2000, "ease-in", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.8} y={0.12} text="pfff..." from={AURA_OFF + 2100} tilt={6} />
        <Emoji e="💨" x={0.62} y={0.26} from={AURA_OFF + 2000} dx={0.12} dy={-0.06} size={0.1} />
      </>
    ),
  },
  banca: {
    sound: "banca",
    stage: anim("bestia-thud", 400, STAMP, "ease-out"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-blush", 800, STAMP + 200, "ease-in-out", 1, "forwards") }],
    fx: (
      <>
        <span className="bestia-fx">
          <span className="bestia-stamp-red" style={{ position: "absolute", left: "5%", top: "19%", width: "44%", height: "13%", animation: anim("bestia-stamp-slam", 380, STAMP - 380, "cubic-bezier(0.6,0,1,0.8)") }}>
            RESPINTO
          </span>
        </span>
        <Sweat from={STAMP + 500} x={0.62} y={0.3} />
      </>
    ),
  },
  presidente: {
    sound: "presidente",
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-droop", 900, DENIED + 250, "ease-in", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.22} y={0.12} text="GRAZIA?" from={500} tilt={-6} />
        <Decreto />
        <span className="bestia-fx">
          <span className="bestia-stamp-red" style={{ position: "absolute", left: "11%", top: "73%", width: "40%", height: "12%", animation: anim("bestia-stamp-slam", 380, DENIED - 380, "cubic-bezier(0.6,0,1,0.8)") }}>
            RESPINTA
          </span>
        </span>
        <Sweat from={DENIED + 600} x={0.6} y={0.3} />
      </>
    ),
  },
  ammoscia: {
    sound: "ammoscia",
    backMask: holeMask([
      [0, 0],
      [512, 0],
      [512, WILT_CUT * 512],
      [0, WILT_CUT * 512],
    ]),
    pieces: [{ clip: rect(0, 0, 1, WILT_CUT), origin: `50% ${WILT_CUT * 100}%`, animation: anim("bestia-wilt", 1900, WILT, "ease-in-out", 1, "forwards") }],
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-blush", 800, WILT + 1500, "ease-in-out", 1, "forwards") }],
    fx: (
      <>
        <Emoji e="💨" x={0.72} y={0.1} from={WILT + 500} dx={0.14} dy={-0.05} size={0.1} />
        <Bubble x={0.8} y={0.14} text="pfffuuu..." from={WILT + 400} tilt={6} />
        <Bubble x={0.2} y={0.12} text="Ops..." from={WILT + 1700} tilt={-6} />
        <Sweat from={WILT + 1900} x={0.62} y={0.3} />
      </>
    ),
  },
  curioso: {
    sound: "curioso",
    back: anim("bestia-peek", 700, 400, "cubic-bezier(0.2,1.4,0.4,1)"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-blush", 800, SHOTS[1] + 200, "ease-in-out", 1, "forwards") }],
    fx: ({ body }) => (
      <>
        <Emoji e="📸" x={0.86} y={0.48} from={1100} size={0.13} rot={-12} stay />
        <Bubble x={0.82} y={0.2} text="CLICK!" from={SHOTS[0]} tilt={8} />
        <Polaroid body={body} />
      </>
    ),
    overlay: (
      <>
        <Flash from={SHOTS[0]} ms={260} />
        <Flash from={SHOTS[1]} ms={260} />
      </>
    ),
  },
  ali_drago: {
    sound: "ali_drago",
    stage: anim("bestia-fly-crash", 3000, TAKEOFF, "ease-in-out", 1, "forwards"),
    fadeBottom: true,
    back: anim("bestia-flap", 220, TAKEOFF, "ease-in-out", 9),
    fx: (
      <>
        <Stars x={0.5} y={0.18} from={CRASH + 200} />
      </>
    ),
    overlay: (
      <>
        <Dust
          from={CRASH}
          puffs={[
            [0.2, 0.97, -0.1, -0.02],
            [0.5, 0.99, 0, -0.05],
            [0.8, 0.97, 0.1, -0.02],
          ]}
        />
        <Bubble x={0.8} y={0.12} text="SBAM!" from={CRASH} tilt={9} />
      </>
    ),
  },
  elfi: {
    sound: "elfi",
    back: anim("bestia-hop", 420, 300, "ease-in-out", 6),
    fx: (
      <>
        <GiftBox />
        <Emoji e="🎀" x={0.5} y={0.17} from={WRAP + 900} size={0.2} rot={-8} stay />
        {[0.2, 0.8, 0.35, 0.68].map((x, i) => (
          <Emoji key={i} e="✨" x={x} y={0.55 + (i % 2) * 0.1} from={WRAP + 700 + i * 150} size={0.08} dy={-0.08} ms={900} />
        ))}
      </>
    ),
  },
  fata: {
    sound: "fata",
    stage: anim("bestia-fairy", 2800, SHRINK, "ease-in-out", 1, "forwards"),
    fadeBottom: true,
    back: anim("bestia-flap", 160, SHRINK, "ease-in-out", 18),
    overlay: (
      <span className="bestia-fx">
        {Array.from({ length: 9 }, (_, i) => (
          <Emoji key={i} e="✨" x={0.25 + ((i * 31) % 55) / 100} y={0.7 - i * 0.07} from={SHRINK + 400 + i * 220} size={0.08} dy={-0.05} ms={800} />
        ))}
      </span>
    ),
  },
  fenice: {
    sound: "fenice",
    back: `${anim("bestia-blaze", 260, 0, "ease-in-out", "infinite")}, ${anim("bestia-flare", 800, ASH - 400, "ease-out")}`,
    bodyParts: [
      {
        clip: "none",
        origin: "50% 100%",
        animation: `${anim("bestia-ash", 1300, ASH, "ease-in")}, ${anim("bestia-reborn", 600, REBIRTH, "cubic-bezier(0.2,1.4,0.4,1)", 1, "forwards")}`,
      },
    ],
    under: <BodyFire />,
    fx: <Smoke from={REBIRTH + 300} />,
    overlay: <Flash from={REBIRTH} ms={400} />,
  },
  cavallo: {
    sound: "cavallo",
    back: `${anim("bestia-horse-bite", 1200, 800, "ease-in-out")}, ${anim("bestia-chew", 300, 2100, "ease-in-out", 5, "forwards")}`,
    layer: takeLayers(
      {
        hair: [0.3, 0.3, 50, 0],
        hat: [0.3, 0.3, 50, 0],
        costume: [0.3, 0.3, 50, 0],
      },
      BITE,
      550,
    ),
    fx: (
      <>
        <Bubble x={0.25} y={0.1} text="GNAM!" from={BITE} tilt={-8} />
        <Bubble x={0.78} y={0.08} text="IIIHH!" from={2500} tilt={8} />
        <Sweat from={BITE + 700} x={0.58} y={0.28} />
      </>
    ),
  },
  generale: {
    sound: "generale",
    back: anim("bestia-yell", 240, 400, "ease-in-out", 6),
    bodyParts: [
      {
        clip: "none",
        origin: "50% 100%",
        animation: anim("bestia-attenti", 500, 900, "cubic-bezier(0.2,1.6,0.4,1)", 1, "forwards"),
        children: (
          <>
            <Medal />
            <span className="bestia-tag" style={{ ...at(0.6, 0.86, 0.24, 0.06), animation: anim("bestia-pop", 400, MEDAL + 350, "cubic-bezier(0.2,1.5,0.4,1)") }}>
              DEMERITO
            </span>
          </>
        ),
      },
    ],
    fx: <Bubble x={0.3} y={0.07} text="ATTENTI!" from={400} tilt={-6} />,
  },
  ragazze: {
    sound: "ragazze",
    hideBack: true,
    pieces: [
      { clip: "inset(0 50% 0 0)", animation: anim("bestia-leave-l", 900, LEAVE, "ease-in") },
      { clip: "inset(0 0 0 50%)", animation: anim("bestia-leave-r", 900, LEAVE, "ease-in") },
    ],
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-droop", 900, LEAVE + 600, "ease-in", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.2} y={0.08} text="CIAO!" from={LEAVE - 600} tilt={-8} />
        <Bubble x={0.8} y={0.08} text="BYE!" from={LEAVE - 400} tilt={8} />
        <Emoji e="💔" x={0.5} y={0.13} from={LEAVE + 900} size={0.16} stay />
        <Emoji e="💧" x={0.56} y={0.43} from={LEAVE + 1100} size={0.06} dy={0.14} ms={1300} />
      </>
    ),
  },
  arcobaleno: {
    sound: "big",
    back: anim("bestia-wave", 900, 0, "ease-in-out", "infinite"),
    body: `${anim("bestia-hop", 500, 1200, "ease-in-out", 3)}, ${anim("bestia-rainbow", 1500, 1200, "linear")}`,
    fx: (
      <>
        <Confetti x={0.5} y={0.9} from={1000} count={30} />
        <Confetti x={0.2} y={0.95} from={1600} count={14} />
        <Confetti x={0.8} y={0.95} from={1800} count={14} />
      </>
    ),
  },
  demone: {
    sound: "demone",
    back: anim("bestia-yell", 200, 300, "ease-in-out", 8),
    bodyParts: [{ clip: "none", animation: `${anim("bestia-pale", 900, 2200, "ease-in", 1, "forwards")}` }],
    fx: (
      <>
        <span className="bestia-fx">
          {DEMON_EYES.map(([x, y], i) => (
            <span key={i} className="bestia-glow" style={{ ...at(x, y, 0.09), animation: anim("bestia-glow", 3000, 300, "ease-in") }} />
          ))}
        </span>
        {Array.from({ length: 6 }, (_, i) => (
          <Emoji key={i} e="💵" x={0.46 + (i % 3) * 0.05} y={0.68} from={1200 + i * 180} dx={CASH[0] - 0.5} dy={CASH[1] - 0.68} rot={-30} size={0.1} ms={900} />
        ))}
        {["🃏", "🎲", "🂡", "🎲"].map((e, i) => (
          <Emoji key={`c${i}`} e={e} x={0.88} y={0.45} from={700 + i * 250} dx={-0.3 - i * 0.08} dy={((i % 2) * 2 - 1) * 0.2} rot={360} size={0.1} ms={1300} />
        ))}
        <Bubble x={0.72} y={0.07} text="MUAHAHA!" from={600} tilt={6} />
        <Sweat from={2400} x={0.6} y={0.3} />
      </>
    ),
  },
  uomo_alto: {
    sound: "uomo_alto",
    stage: anim("bestia-glitch", 160, GLITCH, "steps(2)", 12),
    back: anim("bestia-approach", 2600, 600, "ease-in", 1, "forwards"),
    body: `${anim("bestia-tremble", 90, GLITCH, "linear", 20)}, ${anim("bestia-pale", 1500, GLITCH + 200, "ease-in", 1, "forwards")}`,
    overlay: <span className="bestia-fx bestia-static absolute inset-0" style={{ animation: anim("bestia-static", 2800, GLITCH, "linear", 1, "forwards") }} />,
  },
  ragazzi: {
    sound: "ragazzi",
    back: anim("bestia-yell", 200, 400, "ease-in-out", 10),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-shrink", 900, 1800, "ease-in-out", 1, "forwards") }],
    fx: (
      <>
        {LAUGH.map(([x, y, tilt, text], i) => (
          <Bubble key={i} x={x} y={y} text={text} from={700 + i * 300} tilt={tilt} />
        ))}
        {[0.1, 0.9, 0.25, 0.75].map((x, i) => (
          <Emoji key={i} e="😂" x={x} y={0.45 + (i % 2) * 0.1} from={900 + i * 250} size={0.11} dy={-0.1} ms={1300} />
        ))}
        <Sweat from={2400} x={0.6} y={0.38} />
      </>
    ),
  },
} satisfies Record<string, Scene>;
