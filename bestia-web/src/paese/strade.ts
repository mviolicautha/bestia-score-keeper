/**
 * Le strade di Camucia come le vede chi ci vive: gli incroci, le corsie delle macchine e i marciapiedi. Le linee sono quelle
 * vere di mappe/camucia.ts; corsie e marciapiedi si calcolano la prima volta che servono, spostandosi dove non c'è niente in mezzo.
 */
import type { Flat } from "@/sparatutto/arena";
import { CAMUCIA, driven, ROADS, type Road, type Way } from "@/sparatutto/mappe/camucia";
import { HALF } from "@/sparatutto/mappe/camucia-vero";

const { hypot, min, max, ceil, floor } = Math;

/** Un pezzo di strada tra due incroci. `oneway`: si va solo da `a` a `b`. */
export interface Edge { id: number; road: Road; a: number; b: number; at: readonly Flat[]; long: number; oneway: boolean; cars: boolean }
/** Dove si cammina o si guida: un punto ogni `STEP` metri, nel verso in cui si va. */
export interface Lane { edge: Edge; from: number; to: number; at: readonly Flat[]; speed: number }
export const STEP = 2.5;

const keyOf = ([x, z]: Flat) => `${x.toFixed(1)},${z.toFixed(1)}`;
const length = (at: readonly Flat[]) => { let n = 0; for (let i = 1; i < at.length; i++) n += hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]); return n; };
/** Metri al secondo: in paese si va piano, sul viale a passo d'uomo svelto. */
const SPEED: Partial<Record<Way, number>> = { primary: 12, secondary: 11, tertiary: 10.5, living_street: 5.5 };

export const NODES: Flat[] = [];
export const EDGES: readonly Edge[] = (() => {
  const roads = ROADS.filter((r) => r.kind !== "track"), uses = new Map<string, number>(), index = new Map<string, number>(), out: Edge[] = [];
  for (const r of roads) for (const p of r.at) uses.set(keyOf(p), (uses.get(keyOf(p)) ?? 0) + 1);
  const node = (p: Flat) => { const k = keyOf(p); let i = index.get(k); if (i === undefined) { index.set(k, (i = NODES.length)); NODES.push(p); } return i; };
  for (const road of roads) {
    // Gli anelli delle rotatorie e le loro rampe strette vanno in un verso solo, quello in cui sono disegnati.
    const ring = keyOf(road.at[0]) === keyOf(road.at[road.at.length - 1]), oneway = road.kind === "primary" && (ring || road.wide < 6);
    for (let i = 1, from = 0; i < road.at.length; i++) {
      if (i < road.at.length - 1 && uses.get(keyOf(road.at[i]))! < 2) continue;
      const at = road.at.slice(from, i + 1);
      out.push({ id: out.length, road, a: node(at[0]), b: node(at[at.length - 1]), at, long: length(at), oneway, cars: driven(road) && road.kind !== "service" });
      from = i;
    }
  }
  return out;
})();
const AT: Edge[][] = NODES.map(() => []);
for (const e of EDGES) { AT[e.a].push(e); if (e.b !== e.a) AT[e.b].push(e); }
export const edgesAt = (node: number): readonly Edge[] => AT[node];

/** Le vie da cui si arriva dappertutto: qualche vialetto sulla mappa non tocca nessun'altra strada. */
const LINKED: readonly Edge[] = (() => {
  const seen = new Set<number>();
  let best: Edge[] = [];
  for (let s = 0; s < NODES.length; s++) {
    if (seen.has(s)) continue;
    const on = new Set<Edge>(), todo = [s];
    seen.add(s);
    for (let n = todo.pop(); n !== undefined; n = todo.pop()) for (const e of AT[n]) { on.add(e); for (const m of [e.a, e.b]) if (!seen.has(m)) { seen.add(m); todo.push(m); } }
    if (on.size > best.length) best = [...on];
  }
  return best;
})();

/** I punti di una linea a passi uguali, con la sua direzione. */
function walk(at: readonly Flat[], step: number): { x: number; z: number; tx: number; tz: number }[] {
  const all = length(at), n = max(1, ceil(all / step)), out: { x: number; z: number; tx: number; tz: number }[] = [];
  let i = 1, done = 0;
  for (let k = 0; k <= n; k++) {
    const want = (all * k) / n;
    for (;;) {
      const [x, z] = at[i - 1], [a, b] = at[i], l = hypot(a - x, b - z) || 1e-6;
      if (want <= done + l + 1e-6 || i === at.length - 1) { const u = min(1, (want - done) / l); out.push({ x: x + (a - x) * u, z: z + (b - z) * u, tx: (a - x) / l, tz: (b - z) / l }); break; }
      done += l; i++;
    }
  }
  return out;
}
/** Di fianco alla linea, a destra di chi la percorre, alla prima delle distanze `off` dove c'è posto; null se un tratto è chiuso. */
function beside(at: readonly Flat[], off: readonly number[], r: number, trim: number, gaps: number): Flat[] | null {
  const pts = walk(at, STEP), cut = min(floor((pts.length - 1) / 3), ceil(trim / STEP)), out: Flat[] = [];
  let was = 0, shut = 0;
  for (const p of pts.slice(cut, pts.length - cut)) {
    // Meglio restare dove si era che andare a zig zag tra un palo e l'altro.
    const o = [off[was], ...off].findIndex((v) => !CAMUCIA.blocked(p.x - p.tz * v, p.z + p.tx * v, r));
    if (o < 0) { if (++shut > gaps) return null; continue; }
    shut = 0;
    if (o > 0) was = o - 1;
    out.push([p.x - p.tz * off[was], p.z + p.tx * off[was]]);
  }
  if (out.length < 2) return null;
  return out.map(([x, z], i) => { const a = out[max(0, i - 1)], b = out[min(out.length - 1, i + 1)]; return [(a[0] + x * 2 + b[0]) / 4, (a[1] + z * 2 + b[1]) / 4] as const; });
}
const back = (at: readonly Flat[]) => [...at].reverse();
const memo = (make: (e: Edge, ahead: boolean) => Lane | null) => { const kept = new Map<number, Lane | null>(); return (e: Edge, ahead: boolean) => { const k = e.id * 2 + (ahead ? 1 : 0); let l = kept.get(k); if (l === undefined) kept.set(k, (l = make(e, ahead))); return l; }; };
const between = (e: Edge, ahead: boolean, at: Flat[] | null, speed: number): Lane | null => at && { edge: e, from: ahead ? e.a : e.b, to: ahead ? e.b : e.a, at, speed };

const lane = memo((e, ahead) => {
  if (!e.cars || (e.oneway && !ahead)) return null;
  const w = e.road.kind === "living_street" ? 2 * HALF : e.road.wide, o = e.oneway ? 0 : min(1.95, w / 4);
  return between(e, ahead, beside(ahead ? e.at : back(e.at), e.oneway ? [0, 0.4, -0.4] : [o, o - 0.4, o - 0.8, o - 1.2], 0.95, 4, 0), SPEED[e.road.kind] ?? 8);
});
/** Tutte le corsie buone: chi guida non si infila dove poi non si esce, quindi si tolgono una dopo l'altra quelle che finiscono nel nulla. */
export const LANES: readonly Lane[] = (() => {
  let on = EDGES.flatMap((e) => [lane(e, true), lane(e, false)].filter((l) => l !== null));
  for (;;) { const starts = new Map<number, Set<Edge>>(); for (const l of on) starts.set(l.from, (starts.get(l.from) ?? new Set()).add(l.edge)); const left = on.filter((l) => [...(starts.get(l.to) ?? [])].some((e) => e !== l.edge)); if (left.length === on.length) return on; on = left; }
})();
const GOOD = new Set(LANES);
/** La corsia di destra di una strada, `ahead` nel verso in cui è disegnata. */
export const carLane = (e: Edge, ahead: boolean) => { const l = lane(e, ahead); return l && GOOD.has(l) ? l : null; };
/** Il marciapiede che si ha a destra andando in quel verso; sui vialetti si va in mezzo. */
export const footLane = memo((e, ahead) => {
  const path = !driven(e.road), o = e.road.kind === "living_street" ? 5.2 : e.road.wide / 2 + 0.9;
  return between(e, ahead, beside(ahead ? e.at : back(e.at), path ? [0.4, 0, 0.8, -0.4] : [o, o + 0.5, o + 1, o + 1.6, o - 0.5, o - 1, o - 1.5], 0.34, path ? 0 : 1.5, 2), 1.3);
});

/** Da un incrocio, da dove si può ripartire senza tornare indietro (se non è l'unico modo). */
export function exits(lane: Lane, of: (e: Edge, ahead: boolean) => Lane | null): Lane[] {
  const out: Lane[] = [];
  for (const e of edgesAt(lane.to)) for (const ahead of [true, false]) {
    if ((ahead ? e.a : e.b) !== lane.to || (e === lane.edge && e.a !== e.b)) continue;
    const l = of(e, ahead);
    if (l) out.push(l);
  }
  return out;
}

/** La strada più corta tra due punti, per le vie: gli incroci da passare e quanti metri sono. */
export function route(from: Flat, to: Flat): { at: Flat[]; long: number } {
  const near = ([x, z]: Flat) => { let best = Infinity, edge = LINKED[0], k = 0, on: Flat = [x, z]; for (const e of LINKED) { let s = 0; for (let i = 1; i < e.at.length; i++) { const [ax, az] = e.at[i - 1], ex = e.at[i][0] - ax, ez = e.at[i][1] - az, l = hypot(ex, ez) || 1e-6, u = max(0, min(1, ((x - ax) * ex + (z - az) * ez) / (l * l))), d = hypot(x - ax - ex * u, z - az - ez * u); if (d < best) { best = d; edge = e; k = s + l * u; on = [ax + ex * u, az + ez * u]; } s += l; } } return { edge, k, on }; };
  const a = near(from), b = near(to), dist = new Float64Array(NODES.length).fill(Infinity), via: (readonly [number, Edge] | null)[] = NODES.map(() => null), open = new Set<number>();
  const reach = (n: number, d: number, by: readonly [number, Edge] | null) => { if (d < dist[n]) { dist[n] = d; via[n] = by; open.add(n); } };
  reach(a.edge.a, a.k, null); reach(a.edge.b, a.edge.long - a.k, null);
  while (open.size) {
    let n = -1;
    for (const i of open) if (n < 0 || dist[i] < dist[n]) n = i;
    open.delete(n);
    for (const e of edgesAt(n)) reach(e.a === n ? e.b : e.a, dist[n] + e.long, [n, e]);
  }
  const cut = (e: Edge, s0: number, s1: number): Flat[] => { const out: Flat[] = []; let s = 0; for (let i = 0; i < e.at.length; i++) { if (i) s += hypot(e.at[i][0] - e.at[i - 1][0], e.at[i][1] - e.at[i - 1][1]); if (s > min(s0, s1) && s < max(s0, s1)) out.push(e.at[i]); } return s1 < s0 ? out.reverse() : out; };
  const end = dist[b.edge.a] + b.k <= dist[b.edge.b] + b.edge.long - b.k ? b.edge.a : b.edge.b, total = end === b.edge.a ? dist[end] + b.k : dist[end] + b.edge.long - b.k;
  if (a.edge === b.edge && Math.abs(a.k - b.k) <= total) return { at: [from, a.on, ...cut(a.edge, a.k, b.k), b.on, to], long: Math.abs(a.k - b.k) };
  const legs: Flat[][] = [[b.on, to]];
  let n = end;
  for (let v = via[n]; v; v = via[n]) { const [p, e] = v; legs.unshift(e.a === p ? [...e.at] : back(e.at)); n = p; }
  return { at: [from, a.on, NODES[n], ...legs.flat()], long: total };
}
