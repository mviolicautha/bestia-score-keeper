import { anim, at, Bubble, Confetti, Dust, Emoji, Flash, holeMask, move, rect, Smoke, Stars, Sweat, type Scene } from "./kit";
import { cheer, CoinShower, GOLD, GoldGlow, Hearts, Twinkles } from "./scenes-win";

/**
 * Le scenette (bestia e vittoria) dei dietro di dicembre 2026. Quasi tutti sono stati generati
 * senza il personaggio, quindi il dietro non ha il buco a forma di persona: il personaggio può
 * essere sbalzato, risucchiato o buttato in mare e dietro si vede la scena intera.
 * Coordinate in frazioni dell'immagine 512×512, tempi in ms dall'inizio del momento (vedi kit.tsx).
 */

/* ——— cinghiale gigante: sbuffa, carica e lo sbalza fuori dal quadro ——— */

const BOAR_NOSE = [0.88, 0.54] as const;
/** Quando il cinghiale lo colpisce. */
const CHARGE = 1700;
const LAUNCH_MS = 2800;
/** Quando ricade giù (78% di bestia-boar-launch). */
const LAND = CHARGE + 0.78 * LAUNCH_MS;

/** Sbuffi dalle narici del cinghiale. */
function Snort({ from, times = 3 }: { from: number; times?: number }) {
  const size = 0.1;
  return (
    <span className="bestia-fx">
      {Array.from({ length: times * 2 }, (_, i) => (
        <span
          key={i}
          className="bestia-steam"
          style={{ ...at(BOAR_NOSE[0] - 0.03 + (i % 2) * 0.05, BOAR_NOSE[1], size), ...move(0.03 + (i % 2) * 0.05, 0.05, size), animation: anim("bestia-steam", 600, from + Math.floor(i / 2) * 380, "ease-out") }}
        />
      ))}
    </span>
  );
}

/* ——— 6 7: i numeri ballano su e giù, poi lo schiacciano in mezzo ——— */

const SIX = rect(0, 0, 0.47, 1);
const SEVEN = rect(0.53, 0, 1, 1);
const CLAP = 2700;

/* ——— miniera: lo mandano a lavorare in miniera e torna nero di carbone ——— */

const TUNNEL = [0.53, 0.45] as const;
const MINE_IN = 500;
const MINE_MS = 3800;
/** Quando riesce dalla galleria (90% di bestia-mine). */
const MINE_OUT = MINE_IN + 0.9 * MINE_MS;

/* ——— ragazza: si avvicina, "sai una cosa?"... "SFIGATO!" e se ne va ——— */

const TURN = 2050;

/** Il bacio stampato sulla guancia (si muove col personaggio). */
const Kiss = ({ from }: { from: number }) => (
  <span className="bestia-emoji" style={{ ...at(0.585, 0.5, 0.1), fontSize: "8cqw", rotate: "-15deg", animation: anim("bestia-pop", 400, from, "cubic-bezier(0.2,1.6,0.4,1)") }}>
    💋
  </span>
);

/* ——— vulcano: trema, erutta e lo ricopre di cenere ——— */

const CRATER = [0.63, 0.36] as const;
const ERUPT = 1500;

/** Lava che schizza fuori dal cratere (dietro al personaggio). */
function Lava({ from, count = 14 }: { from: number; count?: number }) {
  const size = 0.15;
  return (
    <span className="bestia-fx">
      <span className="bestia-glow" style={{ ...at(CRATER[0], CRATER[1], 0.2), animation: anim("bestia-glow", from + 1600, 300, "ease-in") }} />
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="bestia-flame"
          style={{ ...at(CRATER[0], CRATER[1], size), ...move(((i % 5) - 2) * 0.06, -0.3 - (i % 3) * 0.06, size), animation: anim("bestia-flame", 700, from + ((i * 97) % 900), "ease-out") }}
        />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <span
          key={`s${i}`}
          className="bestia-smoke"
          style={{ ...at(CRATER[0] + (i % 2) * 0.04, CRATER[1] - 0.04, 0.2), ...move(0.04 + (i % 3) * 0.04, -0.34, 0.2), animation: anim("bestia-smoke", 1500, from + i * 260, "ease-out") }}
        />
      ))}
    </span>
  );
}

/** Cenere che cade su tutto il quadro. */
function Ash({ from, count = 22 }: { from: number; count?: number }) {
  const size = 0.022;
  return (
    <span className="bestia-fx">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="bestia-ashflake"
          style={{
            ...at(0.04 + ((i * 41) % 92) / 100, -0.03, size),
            ...move(((i % 5) - 2) * 0.03, 0.75 + ((i * 7) % 25) / 100, size),
            animation: anim("bestia-ashfall", 1900, from + ((i * 89) % 1300), "linear"),
          }}
        />
      ))}
    </span>
  );
}

/* ——— nuvola speedy: ci salta sopra, ma solo i puri di cuore ci restano ——— */

const NIMBUS_IN = 400;
const NIMBUS_MS = 4000;
/** Quando la nuvola se ne va senza di lui. */
const NIMBUS_AWAY = 2900;
/** Quando risale dal fondo del quadro (100% di bestia-nimbus-fall). */
const NIMBUS_BACK = NIMBUS_IN + NIMBUS_MS;

/* ——— bilancia: la bestia pesa più dell'oro ——— */

/** Il perno della bilancia; sotto CUT c'è solo l'asta, coperta dal corpo. */
const PIVOT = "48% 14%";
const SCALE_CUT = 0.74;
const TIP = 300 + 0.58 * 2600;
const VERDICT = 2400;

/* ——— nave pirata: ammutinamento, lo buttano in mare e salpano senza di lui ——— */

const OVERBOARD = 1400;
const OVERBOARD_MS = 3000;
const SPLASH = OVERBOARD + 0.33 * OVERBOARD_MS;
const SAIL = 2900;

/** Il mare che sale dal fondo, con le onde. */
function Sea({ from }: { from: number }) {
  return (
    <span className="absolute" style={{ left: "-6%", width: "112%", bottom: "-2%", height: "22%", animation: anim("bestia-sea-up", 500, from, "ease-out") }}>
      <svg viewBox="0 0 560 110" preserveAspectRatio="none" className="h-full w-full" style={{ animation: anim("bestia-waves", 1400, from, "ease-in-out", "infinite") }}>
        <defs>
          <linearGradient id="sea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#4fc3f7" />
            <stop offset="0.5" stopColor="#0288d1" />
            <stop offset="1" stopColor="#01579b" />
          </linearGradient>
        </defs>
        <path d="M0 22 Q35 4 70 22 T140 22 T210 22 T280 22 T350 22 T420 22 T490 22 T560 22 V110 H0 Z" fill="url(#sea)" />
        <path d="M0 22 Q35 4 70 22 T140 22 T210 22 T280 22 T350 22 T420 22 T490 22 T560 22" fill="none" stroke="#e1f5fe" strokeWidth="5" />
      </svg>
    </span>
  );
}

/** Spruzzi d'acqua che saltano su da (x, y). */
function Splash({ x, y, from }: { x: number; y: number; from: number }) {
  return (
    <>
      {[-0.16, -0.06, 0.05, 0.15].map((dx, i) => (
        <Emoji key={i} e="💦" x={x} y={y} from={from + i * 40} dx={dx} dy={-0.2 - (i % 2) * 0.08} rot={dx * 200} size={0.1} ms={800} />
      ))}
    </>
  );
}

/* ——— flebo di Ludopatina: la sacca si svuota e gli viene la crisi d'astinenza ——— */

/** La sacca (pixel dell'immagine 512×512): la tolgo dal dietro e la ridisegno, così si sgonfia. */
const BAG: [number, number][] = [
  [74, 62],
  [150, 62],
  [150, 212],
  [74, 212],
];
const BAG_CLIP = rect(74 / 512, 62 / 512, 150 / 512, 212 / 512);
const BAG_ORIGIN = "21% 13%";
const DRIP = [0.205, 0.43] as const;
const EMPTY = 2200;

/** Gocce che scendono dalla sacca. */
const Drips = ({ from, count = 7, every = 260 }: { from: number; count?: number; every?: number }) => (
  <>
    {Array.from({ length: count }, (_, i) => (
      <Emoji key={i} e="💧" x={DRIP[0]} y={DRIP[1]} from={from + i * every} dy={0.09} size={0.045} ms={600} />
    ))}
  </>
);

export const NEW_BY_BACK = {
  back_cinghiale: "cinghiale",
  back_67: "sei_sette",
  back_miniera: "miniera",
  back_ragazza: "ragazza",
  back_vulcano: "vulcano",
  back_nuvola_speedy: "nuvola",
  back_bilancia: "bilancia",
  back_nave_pirata: "nave",
  back_flebo: "flebo",
} as const;

export const NEW_WIN_BY_BACK = {
  back_cinghiale: "v_cinghiale",
  back_67: "v_sei_sette",
  back_miniera: "v_miniera",
  back_ragazza: "v_ragazza",
  back_vulcano: "v_vulcano",
  back_nuvola_speedy: "v_nuvola",
  back_bilancia: "v_bilancia",
  back_nave_pirata: "v_nave",
  back_flebo: "v_flebo",
} as const;

export const NEW_SCENES = {
  /* ——— bestia ——— */
  cinghiale: {
    sound: "cinghiale",
    back: `${anim("bestia-yell", 240, 300, "ease-in-out", 4)}, ${anim("bestia-boar-charge", 1400, CHARGE - 700, "ease-in-out", 1, "forwards")}`,
    bodyParts: [
      {
        clip: "none",
        origin: "50% 100%",
        animation: `${anim("bestia-tremble", 110, 500, "linear", 9)}, ${anim("bestia-boar-launch", LAUNCH_MS, CHARGE, "linear", 1, "forwards")}`,
      },
    ],
    fx: (
      <>
        <Snort from={300} />
        <Bubble x={0.82} y={0.1} text="GRRR!" from={300} tilt={8} />
        <Bubble x={0.25} y={0.14} text="SBAM!" from={CHARGE} tilt={-10} />
        <Dust
          from={LAND}
          puffs={[
            [0.2, 0.97, -0.1, -0.02],
            [0.5, 0.99, 0, -0.05],
            [0.8, 0.97, 0.1, -0.02],
          ]}
        />
        <Stars x={0.5} y={0.17} from={LAND + 150} />
      </>
    ),
    overlay: <Flash from={CHARGE} ms={250} />,
  },
  sei_sette: {
    sound: "sei_sette",
    hideBack: true,
    pieces: [
      { clip: SIX, origin: "23% 72%", animation: `${anim("bestia-67", 700, 300, "ease-in-out", 3)}, ${anim("bestia-clap-r", 1400, CLAP - 420, "ease-in-out", 1, "forwards")}` },
      { clip: SEVEN, origin: "78% 70%", animation: `${anim("bestia-67", 700, 650, "ease-in-out", 3)}, ${anim("bestia-clap-l", 1400, CLAP - 420, "ease-in-out", 1, "forwards")}` },
    ],
    bodyParts: [
      {
        clip: "none",
        origin: "50% 100%",
        animation: `${anim("bestia-67-sway", 700, 300, "ease-in-out", 3)}, ${anim("bestia-squeeze", 1100, CLAP, "ease-out", 1, "forwards")}`,
      },
    ],
    fx: (
      <>
        <Bubble x={0.2} y={0.1} text="SIX!" from={300} tilt={-8} />
        <Bubble x={0.8} y={0.1} text="SEVEN!" from={650} tilt={8} />
        <Bubble x={0.2} y={0.1} text="SIX!" from={1700} tilt={-8} />
        <Bubble x={0.8} y={0.1} text="SEVEN!" from={2050} tilt={8} />
        <Bubble x={0.5} y={0.08} text="CLAP!" from={CLAP} tilt={-4} />
        <Stars x={0.5} y={0.17} from={CLAP + 700} />
      </>
    ),
    stage: anim("bestia-thud", 400, CLAP, "ease-out"),
  },
  miniera: {
    sound: "miniera",
    bodyParts: [{ clip: "none", origin: "50% 50%", animation: anim("bestia-mine", MINE_MS, MINE_IN, "ease-in-out", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.25} y={0.12} text="AL LAVORO!" from={300} tilt={-6} />
        {[1900, 2350, 2800].map((t, i) => (
          <span key={t}>
            <Emoji e="✨" x={TUNNEL[0] + ((i % 2) * 2 - 1) * 0.04} y={TUNNEL[1]} from={t} size={0.08} ms={500} />
            <Bubble x={[0.22, 0.8, 0.5][i]} y={[0.2, 0.22, 0.1][i]} text="TING!" from={t} tilt={[-8, 8, -3][i]} />
          </span>
        ))}
        <Dust
          from={MINE_OUT - 500}
          puffs={[
            [0.42, 0.55, -0.1, 0],
            [0.64, 0.55, 0.1, 0],
            [0.53, 0.5, 0, -0.06],
          ]}
        />
        <Smoke from={MINE_OUT} />
        <Bubble x={0.8} y={0.14} text="COFF!" from={MINE_OUT + 300} tilt={8} />
      </>
    ),
  },
  ragazza: {
    sound: "ragazza",
    back: anim("bestia-girl-snub", 3000, 400, "ease-in-out", 1, "forwards"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-droop", 900, TURN + 300, "ease-in", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.76} y={0.1} text="Sai una cosa?" from={700} tilt={6} />
        <Emoji e="💗" x={0.34} y={0.24} from={1000} dy={-0.08} size={0.1} ms={900} />
        <Bubble x={0.74} y={0.12} text="SFIGATO!" from={TURN - 150} tilt={8} />
        <Emoji e="💔" x={0.5} y={0.12} from={TURN + 700} size={0.16} stay />
        <Emoji e="💧" x={0.56} y={0.43} from={TURN + 900} size={0.06} dy={0.14} ms={1300} />
      </>
    ),
  },
  vulcano: {
    sound: "vulcano",
    stage: `${anim("bestia-tremble", 100, 200, "linear", 13)}, ${anim("bestia-thud", 450, ERUPT, "ease-out", 1, "forwards")}`,
    under: <Lava from={ERUPT} />,
    body: anim("bestia-ashen", 1400, ERUPT + 600, "ease-in", 1, "forwards"),
    fx: (
      <>
        <Ash from={ERUPT + 200} />
        <Bubble x={0.82} y={0.1} text="BOOOM!" from={ERUPT} tilt={8} />
        <Emoji e="💨" x={0.48} y={0.53} from={3800} dx={-0.14} dy={0.02} size={0.1} />
        <Bubble x={0.2} y={0.14} text="COFF!" from={3800} tilt={-8} />
      </>
    ),
    overlay: <Flash from={ERUPT} ms={300} />,
  },
  nuvola: {
    sound: "nuvola",
    back: anim("bestia-nimbus-away", 700, NIMBUS_AWAY, "ease-in", 1, "forwards"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-nimbus-fall", NIMBUS_MS, NIMBUS_IN, "linear", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.5} y={0.18} text="IMPURO!" from={2150} tilt={-6} />
        <Emoji e="💨" x={0.45} y={0.45} from={NIMBUS_AWAY + 150} dx={-0.25} size={0.14} ms={800} />
        <Stars x={0.5} y={0.17} from={NIMBUS_BACK - 100} />
      </>
    ),
  },
  bilancia: {
    sound: "bilancia",
    hideBack: true,
    pieces: [
      { clip: rect(0, 0, 1, SCALE_CUT), origin: PIVOT, animation: anim("bestia-scale-boar", 2600, 300, "ease-in-out", 1, "forwards") },
      { clip: rect(0, SCALE_CUT, 1, 1) },
    ],
    stage: anim("bestia-thud", 400, TIP, "ease-out"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-droop", 900, VERDICT + 300, "ease-in", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.2} y={0.3} text="BESTIA!" from={TIP} tilt={-8} />
        <span className="bestia-fx">
          <span className="bestia-stamp-red" style={{ position: "absolute", left: "6%", top: "74%", width: "48%", height: "12%", animation: anim("bestia-stamp-slam", 380, VERDICT - 380, "cubic-bezier(0.6,0,1,0.8)") }}>
            COLPEVOLE
          </span>
        </span>
        <Sweat from={VERDICT + 600} x={0.6} y={0.3} />
      </>
    ),
  },
  nave: {
    sound: "nave",
    back: `${anim("bestia-sway", 900, 0, "ease-in-out", 3)}, ${anim("bestia-sail-away", 1700, SAIL, "ease-in", 1, "forwards")}`,
    bodyParts: [{ clip: "none", origin: "50% 50%", animation: anim("bestia-overboard", OVERBOARD_MS, OVERBOARD, "linear", 1, "forwards") }],
    fx: (
      <>
        <Bubble x={0.35} y={0.1} text="AMMUTINAMENTO!" from={400} tilt={-6} />
        <Sea from={SPLASH - 250} />
        <Splash x={0.2} y={0.88} from={SPLASH} />
        <Bubble x={0.3} y={0.62} text="SPLASH!" from={SPLASH} tilt={-8} />
        <Bubble x={0.42} y={0.3} text="ASPETTATE!" from={3800} tilt={-6} />
      </>
    ),
  },
  flebo: {
    sound: "flebo",
    backMask: holeMask(BAG),
    pieces: [{ clip: BAG_CLIP, origin: BAG_ORIGIN, animation: anim("bestia-bag-drain", 1600, 600, "ease-in", 1, "forwards") }],
    bodyParts: [
      {
        clip: "none",
        animation: `${anim("bestia-tremble", 90, EMPTY, "linear", 18)}, ${anim("bestia-pale", 900, EMPTY, "ease-in", 1, "forwards")}`,
      },
    ],
    fx: (
      <>
        <Drips from={300} />
        <Bubble x={0.75} y={0.12} text="ANCORA UNA!" from={EMPTY + 200} tilt={8} />
        {["🎰", "🃏", "🎲"].map((e, i) => (
          <Emoji key={e} e={e} x={0.72 + (i % 2) * 0.12} y={0.42 + i * 0.08} from={EMPTY + 900 + i * 300} dy={-0.12} rot={(i - 1) * 20} size={0.1} ms={1300} />
        ))}
        <Sweat from={EMPTY + 500} x={0.6} y={0.3} />
        <Sweat from={EMPTY + 1300} x={0.42} y={0.3} />
      </>
    ),
  },

  /* ——— vittoria (brevi: entro ~3 s) ——— */
  v_cinghiale: {
    sound: "v_cinghiale",
    back: anim("bestia-boar-nuzzle", 900, 300, "ease-in-out", 2),
    body: cheer(900),
    fx: (
      <>
        <Bubble x={0.82} y={0.1} text="OINK!" from={400} tilt={8} />
        {Array.from({ length: 5 }, (_, i) => (
          <Emoji key={i} e={i % 2 ? "💕" : "❤️"} x={0.78 + (i % 3) * 0.05} y={0.36} from={500 + i * 220} dx={((i % 3) - 1) * 0.06} dy={-0.3} size={0.09} ms={1200} />
        ))}
        <Confetti x={0.5} y={0.35} from={1200} colors={[...GOLD, "#e53935", "#8d6e63"]} />
      </>
    ),
  },
  v_sei_sette: {
    sound: "v_sei_sette",
    hideBack: true,
    pieces: [
      { clip: SIX, origin: "23% 72%", animation: anim("bestia-67", 600, 200, "ease-in-out", 4) },
      { clip: SEVEN, origin: "78% 70%", animation: anim("bestia-67", 600, 500, "ease-in-out", 4) },
    ],
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: anim("bestia-67-sway", 600, 200, "ease-in-out", 4) }],
    fx: (
      <>
        <Bubble x={0.5} y={0.08} text="SIX SEVEN!" from={700} tilt={-5} />
        <Confetti x={0.5} y={0.4} from={1100} count={28} />
      </>
    ),
  },
  v_miniera: {
    sound: "v_miniera",
    under: <GoldGlow from={300} y={TUNNEL[1]} size={0.7} />,
    body: cheer(1000),
    fx: (
      <>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return (
            <Emoji
              key={i}
              e={i % 3 ? "🪙" : "💎"}
              x={TUNNEL[0]}
              y={TUNNEL[1]}
              from={400 + i * 110}
              dx={Math.round(Math.cos(a) * 4500) / 10000}
              dy={Math.round(Math.sin(a) * 4000) / 10000}
              rot={((i % 2) * 2 - 1) * 180}
              size={0.11}
              ms={1100}
            />
          );
        })}
        <Bubble x={0.8} y={0.12} text="ORO!" from={900} tilt={8} />
        <Twinkles points={[[0.3, 0.2], [0.72, 0.18], [0.5, 0.08]]} from={1500} times={2} />
      </>
    ),
  },
  v_ragazza: {
    sound: "v_ragazza",
    back: anim("bestia-girl-kiss", 1500, 300, "ease-in-out"),
    bodyParts: [{ clip: "none", origin: "50% 100%", animation: cheer(1300), children: <Kiss from={950} /> }],
    fx: (
      <>
        <Bubble x={0.8} y={0.12} text="SMACK!" from={950} tilt={8} />
        <Hearts from={1200} count={5} />
      </>
    ),
  },
  v_vulcano: {
    sound: "v_vulcano",
    stage: anim("bestia-tremble", 100, 300, "linear", 6),
    body: cheer(1300),
    under: (
      <span className="bestia-fx">
        <span className="bestia-glow" style={{ ...at(CRATER[0], CRATER[1], 0.2), animation: anim("bestia-glow", 1400, 600, "ease-in") }} />
      </span>
    ),
    fx: (
      <>
        <Confetti x={CRATER[0]} y={CRATER[1] - 0.02} from={1000} count={30} colors={[...GOLD, "#ff7043", "#e53935"]} />
        <CoinShower from={1300} count={8} />
        <Bubble x={0.85} y={0.12} text="BOOM!" from={1000} tilt={8} />
      </>
    ),
    overlay: <Flash from={1000} ms={220} />,
  },
  v_nuvola: {
    sound: "v_nuvola",
    stage: anim("bestia-nimbus-ride", 2400, 300, "ease-in-out"),
    fadeBottom: true,
    fx: (
      <>
        <Bubble x={0.5} y={0.1} text="YAHOO!" from={600} tilt={-6} />
        <Twinkles points={[[0.12, 0.3], [0.88, 0.28], [0.2, 0.62], [0.82, 0.6]]} from={500} colors={["#fff59d", "#ffd54a", "#ffffff"]} times={3} />
      </>
    ),
  },
  v_bilancia: {
    sound: "v_bilancia",
    hideBack: true,
    pieces: [
      { clip: rect(0, 0, 1, SCALE_CUT), origin: PIVOT, animation: anim("bestia-scale-gold", 1500, 300, "ease-in-out", 1, "forwards") },
      { clip: rect(0, SCALE_CUT, 1, 1) },
    ],
    body: cheer(1300),
    fx: (
      <>
        <Twinkles points={[[0.74, 0.58], [0.86, 0.6], [0.8, 0.52]]} from={1300} />
        <Bubble x={0.22} y={0.1} text="ASSOLTO!" from={1200} tilt={-8} />
        <CoinShower from={1400} count={7} />
      </>
    ),
  },
  v_nave: {
    sound: "v_nave",
    back: anim("bestia-sway", 600, 0, "ease-in-out", 4),
    body: cheer(900),
    fx: (
      <>
        <Bubble x={0.25} y={0.12} text="ARRR!" from={500} tilt={-8} />
        <CoinShower from={1000} />
        <Confetti x={0.5} y={0.35} from={1300} colors={[...GOLD, "#212121", "#e53935"]} />
      </>
    ),
  },
  v_flebo: {
    sound: "v_flebo",
    backMask: holeMask(BAG),
    pieces: [{ clip: BAG_CLIP, origin: BAG_ORIGIN, animation: `${anim("bestia-yell", 300, 300, "ease-in-out", 3)}, ${anim("bestia-gild", 800, 300, "ease-out", 1, "forwards")}` }],
    body: `${cheer(1200)}, ${anim("bestia-rainbow", 1400, 1200, "linear")}`,
    under: <GoldGlow from={300} y={0.27} size={0.35} />,
    fx: (
      <>
        <Drips from={300} count={6} every={140} />
        <Bubble x={0.75} y={0.12} text="CARICO!" from={1100} tilt={8} />
        <CoinShower from={1500} count={6} />
      </>
    ),
  },
} satisfies Record<string, Scene>;
