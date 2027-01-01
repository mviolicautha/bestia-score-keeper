/**
 * Il tavolo da biliardo in metri, visto dall'alto: l'origine è il centro del panno, x corre per il lungo e y per il largo.
 * Lo usano la fisica, le regole e i due disegni (3D e dall'alto).
 */
export type Point = readonly [number, number];
/** Le bilie sul panno, per numero: 0 è la bianca, 1-7 le piene, 8 la nera, 9-15 le mezze. */
export type Balls = Readonly<Record<number, Point>>;

/** Metà della superficie di gioco, da sponda a sponda. */
export const HALF_L = 1.17, HALF_W = 0.585;
/** Raggio di una bilia. */
export const R = 0.0286;
/** Dove si spacca: la bianca sta da questa parte della linea di testa. */
export const HEAD_X = -HALF_L / 2;
/** Dove sta la prima bilia del triangolo. */
export const FOOT: Point = [HALF_L / 2, 0];
export const CUE_SPOT: Point = [HEAD_X, 0];

export interface Pocket {
  /** Centro del buco e distanza da cui una bilia ci cade dentro. */
  at: Point;
  drop: number;
  /** In mezzo alla bocca: è il punto a cui si mira. */
  mouth: Point;
  corner: boolean;
}

/** Quanto la bocca delle buche d'angolo si mangia ogni sponda, e metà di quella delle buche di mezzo. */
const CUT = 0.0905, SIDE = 0.069;
/** Da qui in poi solo numeri scritti per esteso: seni e coseni possono cambiare di un'inezia da un telefono all'altro. */
const DEEP = 0.016, SIDE_DEEP = 0.044;

export const POCKETS: readonly Pocket[] = [
  ...([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]): Pocket => ({
    at: [sx * (HALF_L + DEEP), sy * (HALF_W + DEEP)], drop: 0.06, mouth: [sx * (HALF_L - CUT / 2 + 0.014), sy * (HALF_W - CUT / 2 + 0.014)], corner: true,
  })),
  ...([-1, 1] as const).map((sy): Pocket => ({ at: [0, sy * (HALF_W + SIDE_DEEP)], drop: 0.058, mouth: [0, sy * HALF_W], corner: false })),
];

export type Segment = readonly [Point, Point];
/** Sponde e bocche delle buche: le bilie rimbalzano su questi segmenti e sui loro spigoli. */
export const CUSHIONS: readonly Segment[] = (() => {
  const out: Segment[] = [];
  /** Lunghezza della bocca, e da che parte va: 38° per le buche d'angolo, 76° per quelle di mezzo. */
  const d = 0.062, [c38, s38, c76, s76] = [0.788, 0.6157, 0.2419, 0.9703];
  for (const sy of [-1, 1]) {
    const y = sy * HALF_W;
    for (const sx of [-1, 1]) {
      const a: Point = [sx * SIDE, y], b: Point = [sx * (HALF_L - CUT), y];
      out.push([a, b], [b, [b[0] + sx * d * c38, y + sy * d * s38]], [a, [a[0] - sx * d * c76, y + sy * d * s76]]);
    }
  }
  for (const sx of [-1, 1]) {
    const x = sx * HALF_L, e = HALF_W - CUT;
    out.push([[x, -e], [x, e]]);
    for (const sy of [-1, 1]) out.push([[x, sy * e], [x + sx * d * s38, sy * (e + d * c38)]]);
  }
  return out;
})();

/** Ci sta una bilia qui, senza toccarne altre? `behind`: solo dietro la linea di testa. */
export function isFree(balls: Balls, [x, y]: Point, { behind = false, except = -1 }: { behind?: boolean; except?: number } = {}): boolean {
  if (Math.abs(x) > HALF_L - R || Math.abs(y) > HALF_W - R || (behind && x > HEAD_X)) return false;
  return Object.entries(balls).every(([n, [bx, by]]) => Number(n) === except || (bx - x) ** 2 + (by - y) ** 2 > (2 * R + 0.0005) ** 2);
}

/** Il posto libero più vicino a `at` lungo il tavolo: lì torna la nera caduta sulla spaccata, o la bianca. */
export function nearestFree(balls: Balls, at: Point, except = -1): Point {
  for (let i = 0; i < 400; i++) {
    const p: Point = [at[0] + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.006, at[1]];
    if (isFree(balls, p, { except })) return p;
  }
  return at;
}

/** Il triangolo: la nera al centro, in fondo una piena e una mezza agli angoli, le altre a caso. */
export function rack(random: () => number = Math.random): Balls {
  const shuffle = <T,>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const k = Math.floor(random() * (i + 1));
      [list[i], list[k]] = [list[k], list[i]];
    }
    return list;
  };
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7]), stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);
  const [left, right] = random() < 0.5 ? [solids.pop()!, stripes.pop()!] : [stripes.pop()!, solids.pop()!];
  const rest = shuffle([...solids, ...stripes]);
  const balls: Record<number, Point> = { 0: CUE_SPOT };
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++) {
      const n = row === 2 && i === 1 ? 8 : row === 4 && i === 0 ? left : row === 4 && i === 4 ? right : rest.pop()!;
      // Un capello di aria, mai uguale: nessuna spaccata si ripete.
      const air = () => (random() - 0.5) * 0.0004;
      balls[n] = round([FOOT[0] + row * (R * 1.7321 + 0.0004) + air(), (i - row / 2) * (2 * R + 0.0006) + air()]);
    }
  return balls;
}

/** Cinque decimali: un centesimo di millimetro, e gli eventi restano corti. */
export const round = ([x, y]: Point): Point => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5];
