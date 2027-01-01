/**
 * Il computer che gioca: per ogni sua bilia e ogni buca cerca l'angolo giusto, scarta i tiri coperti, prova i migliori con
 * la fisica vera e poi sbaglia un po', come una persona.
 */
import { MAX_SPEED, sightOf, strike, type Outcome, type Strike } from "./physics";
import { canPlace, groupOf, other, targetsOf, type BiliardoState, type Group, type Side } from "./engine";
import { CUE_SPOT, HALF_L, HALF_W, HEAD_X, POCKETS, R, type Balls, type Point } from "./table";

export const LEVELS = {
  principiante: { label: "Principiante", error: 0.03, tries: 2, scratchy: true },
  bar: { label: "Da bar", error: 0.011, tries: 5, scratchy: false },
  campione: { label: "Campione", error: 0.0028, tries: 9, scratchy: false },
} as const;
export type Level = keyof typeof LEVELS;

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const len = ([x, y]: Point) => Math.hypot(x, y);
const unit = (p: Point): Point => [p[0] / len(p), p[1] / len(p)];

/** C'è una bilia che chiude la strada da `a` a `b`? */
function blocked(balls: Balls, a: Point, b: Point, skip: number[]): boolean {
  const line = sub(b, a), far = len(line), dir = unit(line);
  return Object.entries(balls).some(([n, at]) => {
    if (skip.includes(Number(n))) return false;
    const v = sub(at, a), along = v[0] * dir[0] + v[1] * dir[1];
    return along > 0 && along < far && v[0] ** 2 + v[1] ** 2 - along * along < (2 * R) ** 2;
  });
}

interface Idea { dir: Point; speed: number; worth: number; ball: number; /** Dove deve andare la bilia. */ line: Point }

function ideas(s: BiliardoState, balls: Balls): Idea[] {
  const cue = balls[0], out: Idea[] = [];
  for (const n of targetsOf(s, s.turn.side))
    for (const p of POCKETS) {
      const ball = balls[n], to = sub(p.mouth, ball), far = len(to), line = unit(to);
      const ghost: Point = [ball[0] - line[0] * 2 * R, ball[1] - line[1] * 2 * R];
      if (Math.abs(ghost[0]) > HALF_L - R || Math.abs(ghost[1]) > HALF_W - R) continue;
      const aim = sub(ghost, cue), near = len(aim);
      if (near < 0.001) continue;
      const dir = unit(aim), cut = dir[0] * line[0] + dir[1] * line[1];
      // Le buche di mezzo si prendono solo quasi di fronte.
      const entry = p.corner ? 1 : Math.abs(line[1]);
      if (cut < 0.2 || entry < 0.55 || blocked(balls, cue, ghost, [0, n]) || blocked(balls, ball, p.mouth, [0, n])) continue;
      const need = Math.sqrt(2 * 0.19 * (near * cut * cut + far) + 0.5) / cut;
      out.push({ dir, ball: n, line, speed: Math.min(MAX_SPEED * 0.6, 0.7 + need * 0.95), worth: cut * entry / (0.5 + near * 0.5 + far) });
    }
  return out.sort((a, b) => b.worth - a.worth);
}

/** La mira giusta per quella forza e quell'effetto: lo striscio porta la bilia un po' di lato, e si corregge. */
function corrected(balls: Balls, { dir, line, ball, speed }: Idea, spin: Point): Point {
  let want = line, now = dir;
  for (let i = 0; i < 3; i++) {
    const s = sightOf(balls, now, { speed, spin });
    if (s.ball !== ball || !s.out) return dir;
    const off = s.out[0] * line[1] - s.out[1] * line[0];
    want = unit([want[0] - want[1] * off, want[1] + want[0] * off]);
    now = unit(sub([balls[ball][0] - want[0] * 2 * R, balls[ball][1] - want[1] * 2 * R], balls[0]));
  }
  return now;
}

/** Quanto è andato bene un tiro per chi l'ha fatto. */
function value(s: BiliardoState, side: Side, o: Outcome): number {
  const mine = targetsOf(s, side), black = o.potted.some(([n]) => n === 8);
  const foul = !(0 in o.balls) || o.first === null || !mine.includes(o.first) || (!o.rail && o.potted.length === 0);
  if (black) return mine[0] === 8 && !foul ? 100 : -100;
  if (foul) return -8;
  const own = o.potted.filter(([n]) => mine.includes(n)).length, theirs = s.groups ? o.potted.filter(([n]) => groupOf(n) === s.groups![other(side)]).length : 0;
  if (own === 0) return -theirs * 2;
  // Meglio restare con un tiro facile.
  const first = groupOf(o.potted.find(([n]) => mine.includes(n))![0])!, groups = s.groups ?? ((first === "piene") === (side === 0) ? ["piene", "mezze"] : ["mezze", "piene"]) as [Group, Group];
  const next = ideas({ ...s, groups, balls: o.balls }, o.balls)[0]?.worth ?? 0;
  return 10 + own * 2 - theirs + Math.min(3, next * 3);
}

/** Pensa un pezzetto alla volta: ogni `yield` lascia disegnare un fotogramma, così sul telefono niente si blocca. */
export function* think(s: BiliardoState, level: Level, random: () => number = Math.random): Generator<void, Strike & { place?: Point }> {
  const { error, tries, scratchy } = LEVELS[level], side = s.turn.side;
  const gauss = () => (random() + random() + random() + random() - 2) * 1.2;
  const miss = (dir: Point, by: number): Point => unit([dir[0] - dir[1] * by, dir[1] + dir[0] * by]);

  if (s.breaking) {
    const place: Point = [HEAD_X - 0.06, (random() - 0.5) * 0.3];
    return { place, dir: miss(unit(sub(s.balls[1] ? [HALF_L / 2, 0] : CUE_SPOT, place)), gauss() * 0.004), speed: MAX_SPEED * (0.82 + random() * 0.16), spin: [0, 0] };
  }

  // Con la bilia in mano si prova qualche posto: dietro ogni bilia, in linea con una buca.
  const places: (Point | undefined)[] = [undefined];
  if (s.hand)
    for (const n of targetsOf(s, side))
      for (const p of POCKETS) {
        const line = unit(sub(p.mouth, s.balls[n])), at: Point = [s.balls[n][0] - line[0] * 0.32, s.balls[n][1] - line[1] * 0.32];
        if (canPlace(s, at)) places.push(at);
      }
  const options = places.flatMap((place) => {
    const balls = place ? { ...s.balls, 0: place } : s.balls;
    return ideas(s, balls).slice(0, place ? 1 : tries).map((idea) => ({ ...idea, place, balls }));
  }).sort((a, b) => b.worth - a.worth).slice(0, tries);

  let best: (Strike & { place?: Point }) | null = null, top = -Infinity;
  for (const o of options)
    for (const spinY of scratchy ? [0] : [0, -0.55, 0.45]) {
      const turn: Point = [0, spinY], shot = { dir: corrected(o.balls, o, turn), speed: o.speed, spin: turn }, v = value(s, side, strike(o.balls, shot).outcome) + o.worth;
      if (v > top) [top, best] = [v, { ...shot, ...(o.place && { place: o.place }) }];
      yield;
    }
  if (!best || top < 0) {
    // Niente da imbucare: si cerca almeno di toccare una bilia buona, anche di sponda.
    for (let i = 0; i < 14 + tries * 3; i++) {
      const t = targetsOf(s, side), ball = s.balls[t[Math.floor(random() * t.length)]], flat = i < 8 ? 0 : i % 4;
      const aim: Point = flat === 0 ? ball : flat === 1 ? [ball[0], 2 * (HALF_W - R) - ball[1]] : flat === 2 ? [ball[0], -2 * (HALF_W - R) - ball[1]] : [Math.sign(ball[0] || 1) * 2 * (HALF_L - R) - ball[0], ball[1]];
      const shot = { dir: miss(unit(sub(aim, s.balls[0])), gauss() * 0.03), speed: 1.3 + random() * 1.4, spin: [0, 0] as Point };
      const v = value(s, side, strike(s.balls, shot).outcome);
      if (v > top || !best) [top, best] = [v, shot];
      yield;
    }
  }
  return { ...best!, dir: miss(best!.dir, gauss() * error), speed: Math.min(MAX_SPEED, Math.max(0.5, best!.speed * (1 + gauss() * error * 2))) };
}

/** Tutto in una volta. */
export function computerShot(...args: Parameters<typeof think>) {
  const thought = think(...args);
  for (;;) {
    const step = thought.next();
    if (step.done) return step.value;
  }
}
