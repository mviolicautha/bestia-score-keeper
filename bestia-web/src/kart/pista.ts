/**
 * La pista: dove passa, quanto è larga, quanto sale e cosa c'è sopra (turbo, rampe, casse, rotatorie). Ogni punto si dice
 * anche con `s`, i metri fatti dal traguardo, e `d`, quanto si sta a destra della mezzeria. Metri: x verso est, z verso sud,
 * y in alto; l'angolo 0 guarda a +z, e girando a destra scende. Niente disegno qui: la scena legge le stesse misure.
 * Le piste che ci sono stanno in piste.ts.
 */

const { abs, atan2, ceil, cos, floor, hypot, max, min, sin, sqrt } = Math;
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
/** Angolo tra -π e π. */
export const turnOf = (a: number) => atan2(sin(a), cos(a));

export interface Spot { /** Tratto. */ i: number; s: number; d: number; /** Direzione di marcia. */ tx: number; tz: number; /** Fin dove si può andare a sinistra e a destra. */ left: number; right: number }
/** Una rampa di legno: comincia a `s`, è lunga `long`, larga `half` per parte e finisce alta `high`. Se è un dosso sale fino a metà e poi scende: si salta da tutte e due le parti. */
export interface Ramp { s: number; d: number; half: number; long: number; high: number; hump?: boolean }
type Row = readonly number[];
/** Un posto sulla pista: metri dal traguardo, e quanto a destra della mezzeria. */
export interface Mark { readonly s: number; readonly d: number }
/** Di cosa è fatta una pista. `line`, `islands`, `ground` e `streets` li scrive kart-pipeline. */
export interface Plan {
  /** Un punto ogni due metri circa: x, z, quanto c'è a sinistra e a destra, e a destra senza contare le rotatorie. */
  readonly line: readonly Row[];
  /** Le rotatorie: x, z, raggio dell'isola, bordo esterno. */
  readonly islands: readonly Row[];
  /** Le quote in centimetri, una ogni `step` metri. */
  readonly ground: { readonly x: number; readonly z: number; readonly step: number; readonly rows: readonly Row[] };
  /** La quota della strada in ogni punto, in centimetri: dove c'è, il viale è in piano da un lato all'altro. */
  readonly profile?: readonly number[];
  /** Avanti e indietro sulla stessa strada: chi va incrocia chi torna. */
  readonly twoWay?: boolean;
  /** Da che metro comincia ogni via. */
  readonly streets: readonly (readonly [number, string])[];
  readonly ramps: readonly Ramp[];
  /** Strisce che danno il turbo. */
  readonly pads: readonly Mark[];
  /** Le casse con dentro un oggetto. */
  readonly crates: readonly Mark[];
}
/** Quanto è grande una striscia del turbo. */
export const PAD = { long: 4.2, half: 1.25 } as const;

export type Track = ReturnType<typeof createTrack>;
export function createTrack({ line, islands, ground: grid, profile, twoWay = false, streets, ramps: planks, pads, crates }: Plan) {
  const N = line.length, at = (i: number) => line[((i % N) + N) % N];
  /** I tratti tra un punto e l'altro, con la direzione di marcia. */
  const LEGS = line.map(([x, z], i) => { const [a, b] = at(i + 1), long = hypot(a - x, b - z); return { x, z, tx: (a - x) / long, tz: (b - z) / long, long, s: 0 }; });
  LEGS.forEach((l, i) => { l.s = i ? LEGS[i - 1].s + LEGS[i - 1].long : 0; });
  /** Quanto è lungo un giro. */
  const LAP = LEGS[N - 1].s + LEGS[N - 1].long;
  const wrap = (s: number) => ((s % LAP) + LAP) % LAP;
  /** Da `a` a `b` per la strada più corta: negativo se è dietro. */
  const gap = (a: number, b: number) => { const d = wrap(b - a); return d > LAP / 2 ? d - LAP : d; };

  /** Dov'è un punto lungo la pista. Con `near` (il tratto di prima) si cerca solo lì attorno: due strade vicine non si confondono. */
  function locate(x: number, z: number, near?: number): Spot {
    let best = Infinity, leg = 0, along = 0;
    const from = near === undefined ? 0 : near - 10, to = near === undefined ? N : near + 11;
    for (let k = from; k < to; k++) {
      const i = ((k % N) + N) % N, l = LEGS[i], u = clamp((x - l.x) * l.tx + (z - l.z) * l.tz, 0, l.long), d = hypot(x - l.x - l.tx * u, z - l.z - l.tz * u);
      if (d < best - 1e-9) { best = d; leg = i; along = u; }
    }
    const l = LEGS[leg], k = along / l.long, n = LEGS[(leg + 1) % N], p = LEGS[(leg - 1 + N) % N];
    // La direzione cambia piano piano, non a ogni spigolo.
    const a = k < 0.5 ? 0.5 - k : k - 0.5, o = k < 0.5 ? p : n, tx = l.tx * (1 - a) + o.tx * a, tz = l.tz * (1 - a) + o.tz * a, t = hypot(tx, tz);
    const q = at(leg), r = at(leg + 1);
    return { i: leg, s: l.s + along, d: -(x - l.x) * l.tz + (z - l.z) * l.tx, tx: tx / t, tz: tz / t, left: q[2] + (r[2] - q[2]) * k, right: q[3] + (r[3] - q[3]) * k };
  }
  /** Il punto a `s` metri dal traguardo, `d` a destra della mezzeria. */
  function spotAt(s: number, d = 0): { x: number; z: number; tx: number; tz: number; yaw: number; left: number; right: number; /** A destra senza contare le rotatorie. */ road: number; /** Tratto. */ i: number } {
    const w = wrap(s);
    let i = min(N - 1, floor((w / LAP) * N));
    while (i < N - 1 && LEGS[i + 1].s <= w) i++;
    while (i > 0 && LEGS[i].s > w) i--;
    const l = LEGS[i], k = (w - l.s) / l.long, a = LEGS[(i - 1 + N) % N], b = LEGS[(i + 1) % N];
    const j = k < 0.5 ? 0.5 - k : k - 0.5, o = k < 0.5 ? a : b, x = l.tx * (1 - j) + o.tx * j, z = l.tz * (1 - j) + o.tz * j, t = hypot(x, z), tx = x / t, tz = z / t, p = at(i), q = at(i + 1);
    return { x: l.x + l.tx * l.long * k - tz * d, z: l.z + l.tz * l.long * k + tx * d, tx, tz, yaw: atan2(tx, tz), left: p[2] + (q[2] - p[2]) * k, right: p[3] + (q[3] - p[3]) * k, road: p[4] + (q[4] - p[4]) * k, i };
  }

  /** La pendenza vera, in metri sopra il traguardo: una curva liscia che passa vicino alle quote. */
  function slope(x: number, z: number): number {
    const { rows, step } = grid, u = clamp((x - grid.x) / step, 1, rows[0].length - 2.001), v = clamp((z - grid.z) / step, 1, rows.length - 2.001), i = floor(u), j = floor(v);
    const w = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(u - i), b = w(v - j);
    let y = 0;
    for (let n = 0; n < 4; n++) for (let m = 0; m < 4; m++) y += rows[j - 1 + n][i - 1 + m] * a[m] * b[n];
    return y / 100;
  }

  /** Dove la strada ha una quota sua (un terrazzo sul fianco della collina): i tratti vicini a ogni riquadro del terreno. */
  const SHELF = { flat: 12.5, end: 30, cell: 16 } as const, cells = new Map<string, number[]>();
  if (profile) LEGS.forEach((l, i) => {
    const far = SHELF.end + 2, c = SHELF.cell;
    for (let a = floor((l.x - far) / c); a <= floor((l.x + far) / c); a++) for (let b = floor((l.z - far) / c); b <= floor((l.z + far) / c); b++) { const key = `${a},${b}`, list = cells.get(key); if (list) list.push(i); else cells.set(key, [i]); }
  });
  /** Quanto è alto il terreno. Il viale è in piano da un lato all'altro, e poco più in là si raccorda alla collina. */
  function ground(x: number, z: number): number {
    const close = profile && cells.get(`${floor(x / SHELF.cell)},${floor(z / SHELF.cell)}`);
    if (!close) return slope(x, z);
    let best = Infinity, y = 0;
    for (const i of close) {
      const l = LEGS[i], u = clamp((x - l.x) * l.tx + (z - l.z) * l.tz, 0, l.long), d = hypot(x - l.x - l.tx * u, z - l.z - l.tz * u);
      if (d < best) { best = d; y = (profile[i] + ((profile[(i + 1) % N] - profile[i]) * u) / l.long) / 100; }
    }
    if (best <= SHELF.flat) return y;
    const t = min(1, (best - SHELF.flat) / (SHELF.end - SHELF.flat)), k = t * t * (3 - 2 * t);
    return k < 1 ? y + (slope(x, z) - y) * k : slope(x, z);
  }

  /** In che via si è, a tanti metri dal traguardo. */
  const streetAt = (s: number) => { const k = ((s % LAP) + LAP) % LAP; return streets.findLast(([from]) => from <= k)?.[1] ?? streets[0][1]; };
  /** Le isole delle rotatorie: ci si gira attorno da una parte o dall'altra. */
  const ROUNDS = islands.map(([x, z, r, out]) => ({ x, z, r, out }));

  /** Lo stesso posto per chi corre nell'altro verso: a quanti metri dal traguardo. */
  function twin(s: number): number {
    const p = spotAt(s);
    let best = Infinity, at = s;
    for (const l of LEGS) { const d = hypot(l.x - p.x, l.z - p.z); if (l.tx * p.tx + l.tz * p.tz < -0.5 && d < best) { best = d; at = l.s + (p.x - l.x) * l.tx + (p.z - l.z) * l.tz; } }
    return wrap(at);
  }
  // Su una strada a due sensi lo stesso dosso si trova all'andata e al ritorno.
  const ramps: readonly Ramp[] = twoWay ? planks.flatMap((r) => { const mid = r.s + r.long / 2; return [r, { ...r, s: wrap(twin(mid) - r.long / 2), d: -r.d }]; }) : planks;
  /** Quanto alza la rampa in quel punto. */
  function ramp(s: number, d: number): number {
    for (const r of ramps) {
      const u = gap(r.s, s);
      if (u >= 0 && u <= r.long && abs(d - r.d) <= r.half) return (r.hump ? 1 - abs((2 * u) / r.long - 1) : u / r.long) ** 1.25 * r.high;
    }
    return 0;
  }
  /** Quanto è alta la pista, rampe comprese. */
  const surface = (x: number, z: number, p: Pick<Spot, "s" | "d">) => ground(x, z) + ramp(p.s, p.d);

  /** Tra dove e dove passa la linea migliore. A due sensi si tiene la destra, e attorno alla boa si sta larghi dall'isola. */
  const lane = (i: number): [number, number] => {
    const [x, z, left, , road] = at(i);
    if (!twoWay) return [-(left - 1.5), road - 1.5];
    const o = ROUNDS.find((o) => hypot(x - o.x, z - o.z) < o.out);
    return [o ? o.r + 1.7 - hypot(x - o.x, z - o.z) : 1.3, road - 1.5];
  };
  /** La linea migliore: quanto stare a destra della mezzeria, punto per punto. Si tira come un elastico dentro alla strada. */
  const draw = () => {
    const lanes = line.map((_, i) => lane(i)), d = new Float64Array(N).fill(twoWay ? 2.5 : 0), pos = (i: number): [number, number] => { const k = ((i % N) + N) % N, l = LEGS[k], p = LEGS[(k - 1 + N) % N], tx = (l.tx + p.tx) / 2, tz = (l.tz + p.tz) / 2, t = hypot(tx, tz); return [l.x - (tz / t) * d[k], l.z + (tx / t) * d[k]]; };
    for (let turn = 0; turn < 900; turn++)
      for (let i = 0; i < N; i++) {
        const [ax, az] = pos(i - 4), [bx, bz] = pos(i + 4), [x, z] = pos(i), l = LEGS[i], want = d[i] + (-((ax + bx) / 2 - x) * l.tz + ((az + bz) / 2 - z) * l.tx) * 0.5;
        d[i] = clamp(want, ...lanes[i]);
      }
    return d;
  };
  // Ci vuole un attimo: si fa solo per la pista dove si corre.
  let race: Float64Array | null = null;
  function raceLine(s: number): number {
    race ??= draw();
    const u = (wrap(s) / LAP) * N, i = floor(u) % N, k = u - floor(u);
    return race[i] * (1 - k) + race[(i + 1) % N] * k;
  }
  /** Di quanto gira la strada tra `s` e `s + reach`: positivo a destra. */
  const bend = (s: number, reach: number) => -turnOf(spotAt(s + reach).yaw - spotAt(s).yaw);

  /** Da dove si parte, in metri. Avanti e indietro le griglie sono due, una per verso: tutti fanno la stessa strada, e ci si incrocia due volte a giro. */
  const STARTS: readonly number[] = twoWay ? [0, LAP / 2] : [0];
  /** I posti in griglia, dal primo all'ultimo di `n`; l'ultimo, che è di chi gioca, parte sempre da 0. */
  const gridAt = (i: number, n: number) => { const start = STARTS[(n - 1 - i) % STARTS.length], row = floor(i / STARTS.length); return { ...spotAt(start - 5 - row * 3.6, row % 2 ? 2 : -2), start }; };
  /** I punti della pista, per la piantina. */
  const OUTLINE: readonly (readonly [number, number])[] = Array.from({ length: ceil(LAP / 8) }, (_, i) => { const p = spotAt((i * LAP) / ceil(LAP / 8)); return [p.x, p.z]; });

  /** Porta dentro alla pista un tondo di raggio `r`. Dice contro cosa ha sbattuto: la direzione che va verso il muro. */
  function fence(p: { x: number; z: number }, r: number, near?: number): { spot: Spot; nx: number; nz: number } | null {
    let spot = locate(p.x, p.z, near), nx = 0, nz = 0;
    const over = spot.d - (spot.right - r), under = -spot.d - (spot.left - r);
    if (over > 0 || under > 0) {
      const k = over > 0 ? 1 : -1, by = max(over, under);
      nx = -spot.tz * k; nz = spot.tx * k;
      p.x -= nx * by; p.z -= nz * by;
    }
    for (const o of ROUNDS) {
      const dx = p.x - o.x, dz = p.z - o.z, q = dx * dx + dz * dz, want = o.r + r;
      if (q >= want * want) continue;
      const d = sqrt(q) || 1e-6;
      nx = -dx / d; nz = -dz / d;
      p.x = o.x - nx * want; p.z = o.z - nz * want;
    }
    if (!nx && !nz) return null;
    spot = locate(p.x, p.z, spot.i);
    return { spot, nx, nz };
  }

  return { twoWay, LAP, STARTS, wrap, gap, locate, spotAt, ground, streetAt, ROUNDS, surface, raceLine, bend, gridAt, OUTLINE, fence, LINE: line, STREETS: streets, RAMPS: ramps, PADS: pads, CRATES: crates };
}
