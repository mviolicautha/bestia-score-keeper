/** Le piste: tutte strade vere. Dove passano lo scrive kart-pipeline; qui ci sono rampe, turbo e casse. */
import * as camucia from "./camucia/pista";
import * as cortona from "./cortona/pista";
import * as parterre from "./parterre/pista";
import { createTrack, type Mark, type Plan, type Track } from "./pista";

type Drawn = Pick<Plan, "ground" | "line" | "islands" | "streets">;
const drawn = ({ GROUND, LINE, ISLANDS, STREETS }: { GROUND: Drawn["ground"]; LINE: Drawn["line"]; ISLANDS: Drawn["islands"]; STREETS: Drawn["streets"] }): Drawn => ({ ground: GROUND, line: LINE, islands: ISLANDS, streets: STREETS });
/** Casse in fila: a che metro, e quanto a destra della mezzeria ognuna. */
const rows = (...list: readonly (readonly [number, readonly number[]])[]): Mark[] => list.flatMap(([s, ds]) => ds.map((d) => ({ s, d })));

const CAMUCIA = createTrack({
  ...drawn(camucia),
  ramps: [
    { s: 232, d: 0, half: 2.3, long: 5.5, high: 1.05 }, { s: 648, d: 0.4, half: 2.6, long: 6, high: 1.35 }, { s: 884, d: -1, half: 2, long: 5, high: 0.95 }, { s: 1062, d: 0.6, half: 2.3, long: 5.5, high: 1.1 },
  ],
  pads: [{ s: 52, d: 2.6 }, { s: 122, d: 31 }, { s: 196, d: -2.4 }, { s: 318, d: 1.6 }, { s: 476, d: -2.6 }, { s: 612, d: 2.4 }, { s: 742, d: -2 }, { s: 842, d: 2 }, { s: 1018, d: -2.6 }],
  // L'ultima fila sta dall'altra parte della rotatoria grande.
  crates: rows([158, [-3.6, -1.2, 1.2, 3.6]], [352, [-2.6, 0, 2.6]], [522, [-3.4, -1.1, 1.1, 3.4]], [706, [-2.8, 0, 2.8]], [926, [-3, -1, 1, 3]], [1112, [-3, 0, 3]], [116, [28.2, 31.6]]),
});
const CORTONA = createTrack({
  ...drawn(cortona),
  // In via Nazionale, a metà della discesa di via Guelfa, e sotto le mura in salita.
  ramps: [{ s: 62, d: 0.6, half: 1.9, long: 5, high: 0.95 }, { s: 268, d: 0, half: 2, long: 5, high: 0.9 }, { s: 566, d: -0.8, half: 2, long: 5.5, high: 1.2 }],
  pads: [{ s: 26, d: 1.7 }, { s: 206, d: -1.6 }, { s: 338, d: 1.6 }, { s: 468, d: 1.7 }, { s: 612, d: 1.7 }, { s: 690, d: -1.6 }, { s: 868, d: 1.6 }],
  crates: rows([96, [-2.3, 0, 2.3]], [238, [-2.3, 0, 2.3]], [372, [-2.2, 0, 2.2]], [508, [-2.4, 0, 2.4]], [650, [-2.3, 0, 2.3]], [796, [-2.6, 0, 2.6]]),
});
const PARTERRE = createTrack({
  ...drawn(parterre), profile: parterre.PROFILE, twoWay: true,
  // Dossi in mezzo alla strada: ci salta chi va e chi torna.
  ramps: [180, 470, 770].map((s) => ({ s, d: 0, half: 2.2, long: 6, high: 1.05, hump: true })),
  // Le strisce nella propria corsia, e due in quella di chi arriva: si va più forte, ma contromano.
  pads: [{ s: 66, d: 2.9 }, { s: 330, d: 2.9 }, { s: 610, d: -2.9 }, { s: 880, d: 2.9 }, { s: 1006, d: 1.5 }, { s: 1150, d: 2.9 }, { s: 1340, d: -2.9 }, { s: 1610, d: 2.9 }, { s: 1930, d: 2.9 }, { s: 2160, d: 1.5 }],
  crates: rows([126, [-3.6, -1.2, 1.2, 3.6]], [400, [-3, 0, 3]], [700, [-3.6, -1.2, 1.2, 3.6]], [990, [-1.6, 1.4, 4]], [1210, [-3, 0, 3]], [1480, [-3.6, -1.2, 1.2, 3.6]], [1760, [-3, 0, 3]], [2145, [-1.6, 1.4, 4]]),
});

export const TRACKS = {
  camucia: { name: "Camucia", about: "Larga e veloce, con due rotatorie", track: CAMUCIA, title: "Gran Premio di Camucia", laps: [2, 3, 5] },
  cortona: { name: "Cortona", about: "Stretta: giù da via Guelfa, su sotto le mura", track: CORTONA, title: "Gran Premio di Cortona", laps: [2, 3, 5] },
  parterre: { name: "Parterre", about: "Avanti e indietro, con la boa ai due capi: occhio ai frontali", track: PARTERRE, title: "Su e giù per il Parterre", laps: [1, 2, 3] },
} satisfies Record<string, { name: string; about: string; track: Track; /** Sull'arco della partenza. */ title: string; /** Quanti giri si possono fare. */ laps: readonly [number, number, number] }>;
export type TrackId = keyof typeof TRACKS;
export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];
