import { describe, expect, it } from "vitest";
import { FIELDS, FRAME, MAX_SPEED, sightOf, strike, type Strike } from "./physics";
import { CUE_SPOT, HALF_L, HALF_W, POCKETS, R, rack, type Balls, type Point } from "./table";

const unit = ([x, y]: Point): Point => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
const straight = (balls: Balls, dir: Point, speed: number, spin: Point = [0, 0]) => strike(balls, { dir: unit(dir), speed, spin });
/** Numeri sempre uguali, per i test. */
export const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

describe("fisica delle bilie", () => {
  it("una bilia sola rallenta e si ferma dove deve", () => {
    const { outcome, seconds } = straight({ 0: [-0.9, 0] }, [1, 0], 0.5);
    // Striscia finché rotola (a 5/7 della velocità), poi si ferma piano: 3 cm più 48.
    expect(outcome.balls[0][0]).toBeCloseTo(-0.388, 2);
    expect(outcome.balls[0][1]).toBe(0);
    expect(seconds).toBeLessThan(6);
  });

  it("colpita in pieno, la bilia prende quasi tutta la velocità e va dritta", () => {
    const { outcome } = straight({ 0: [-0.5, 0], 3: [-0.2, 0] }, [1, 0], 1);
    expect(outcome.first).toBe(3);
    expect(outcome.balls[3][1]).toBeCloseTo(0, 4);
    expect(outcome.balls[3][0]).toBeGreaterThan(outcome.balls[0][0] + 0.3);
  });

  it("sotto torna indietro, sopra segue", () => {
    const balls: Balls = { 0: [-0.3, 0], 3: [0, 0] };
    const draw = straight(balls, [1, 0], 2.2, [0, -1]).outcome.balls[0][0], follow = straight(balls, [1, 0], 1.1, [0, 1]).outcome.balls[0][0];
    const stun = -2 * R;
    expect(draw).toBeLessThan(stun - 0.15);
    expect(follow).toBeGreaterThan(stun + 0.15);
  });

  it("l'effetto laterale cambia l'angolo sulla sponda", () => {
    const after = (side: number) => straight({ 0: [0.3, 0] }, [1, 0], 1.6, [side, 0]).outcome.balls[0][1];
    expect(after(0)).toBeCloseTo(0, 3);
    expect(after(1)).not.toBeCloseTo(0, 1);
    expect(after(1)).toBeCloseTo(-after(-1), 3);
  });

  it("mirata bene, la bilia entra in ogni buca", () => {
    POCKETS.forEach((p, i) => {
      const at: Point = p.corner ? [p.mouth[0] * 0.72, p.mouth[1] * 0.5] : [0.05, p.mouth[1] * 0.3];
      const to = unit([p.mouth[0] - at[0], p.mouth[1] - at[1]]), cue: Point = [at[0] - to[0] * 0.3, at[1] - to[1] * 0.3];
      for (const speed of [0.9, 2, 4]) expect(straight({ 0: cue, 5: at }, to, speed).outcome.potted, `buca ${i} a ${speed} m/s`).toContainEqual([5, i]);
    });
  });

  it("rasente alla sponda non cade nella buca di mezzo", () => {
    const { outcome } = straight({ 0: [-0.5, HALF_W - R - 0.001] }, [1, 0], 0.8);
    expect(outcome.potted).toEqual([]);
    expect(outcome.balls[0][0]).toBeGreaterThan(0.1);
  });

  it("la mira mostra la bilia che si colpisce e dove va", () => {
    const balls: Balls = { 0: [-0.5, 0], 3: [0, 0.03], 4: [0.5, 0] }, sight = sightOf(balls, [1, 0], { speed: 0.6, spin: [0, 0] });
    expect(sight.ball).toBe(3);
    const { outcome } = straight(balls, [1, 0], 0.6);
    expect(outcome.first).toBe(3);
    const moved = unit([outcome.balls[3][0] - 0, outcome.balls[3][1] - 0.03]);
    expect(moved[0]).toBeCloseTo(sight.out![0], 2);
    expect(moved[1]).toBeCloseTo(sight.out![1], 2);
    expect(sightOf({ 0: [0, 0] }, [1, 0])).toMatchObject({ ball: null, at: [HALF_L - R, 0] });
  });

  it("cento spaccate: niente sparisce, niente si accavalla, e ognuna si ripete identica", () => {
    let fallen = 0, longest = 0;
    for (let i = 1; i <= 100; i++) {
      const balls = rack(dice(i * 7919)), dir = unit([1, (i % 9) * 0.004 - 0.016]), shot = { dir, speed: MAX_SPEED * (0.6 + (i % 5) * 0.1), spin: [0, 0] as Point };
      const { outcome, seconds } = strike(balls, shot);
      const left = Object.entries(outcome.balls);
      expect(left.length + outcome.potted.length).toBe(16);
      for (const [n, [x, y]] of left) {
        expect(Math.abs(x), `bilia ${n}`).toBeLessThan(HALF_L + 0.05);
        expect(Math.abs(y), `bilia ${n}`).toBeLessThan(HALF_W + 0.08);
        for (const [m, [u, v]] of left) if (n < m) expect(Math.hypot(x - u, y - v)).toBeGreaterThan(2 * R - 0.001);
      }
      if (i <= 5) expect(strike(balls, shot).outcome).toEqual(outcome);
      fallen += outcome.potted.length;
      longest = Math.max(longest, seconds);
    }
    expect(fallen).toBeGreaterThan(40);
    expect(fallen).toBeLessThan(300);
    expect(longest).toBeLessThan(25);
  });

  it("il triangolo ha tutte le bilie, la nera in mezzo e gli angoli spaiati", () => {
    for (let i = 1; i < 30; i++) {
      const balls = rack(dice(i));
      expect(Object.keys(balls)).toHaveLength(16);
      expect(balls[0]).toEqual(CUE_SPOT);
      expect(balls[8][1]).toBeCloseTo(0, 2);
      const last = Object.entries(balls).sort(([, a], [, b]) => b[0] - a[0]).slice(0, 5).sort(([, a], [, b]) => a[1] - b[1]).map(([n]) => Number(n));
      expect(last[0] < 8).not.toBe(last[4] < 8);
    }
  });
});

/** Le leggi che conosce chi gioca davvero. */
describe("come su un tavolo vero", () => {
  const deg = ([x, y]: Point) => (Math.atan2(y, x) * 180) / Math.PI;
  /** La bianca arriva con quel taglio sulla 1, che sta al centro. */
  const cut = (degrees: number, far: number): Balls => { const a = (degrees * Math.PI) / 180; return { 0: [-far - 2 * R * Math.cos(a), -2 * R * Math.sin(a)], 1: [0, 0] }; };
  /** La velocità di una bilia un po' dopo il primo urto. */
  function after(balls: Balls, shot: Omit<Strike, "dir">, ball: number, wait = 0.01): Point {
    const s = strike(balls, { dir: [1, 0], ...shot }), row = s.numbers.length * FIELDS, k = s.numbers.indexOf(ball) * FIELDS;
    const i = Math.ceil((s.knocks.find((n) => n.kind === "bilia")!.t + wait) / FRAME) * row + k;
    return [(s.frames[i + row] - s.frames[i]) / FRAME, (s.frames[i + row + 1] - s.frames[i + 1]) / FRAME];
  }

  it("di striscio le due bilie partono quasi ad angolo retto", () => {
    for (const a of [20, 45]) {
      const balls = cut(a, 0.03), shot = { speed: 3, spin: [0, 0] as Point }, gap = deg(after(balls, shot, 1)) - deg(after(balls, shot, 0));
      expect(gap).toBeGreaterThan(80);
      expect(gap).toBeLessThan(91);
    }
  });

  it("la bianca che rotola, a mezza bilia, devia di circa 30 gradi", () => {
    for (const speed of [1, 1.6]) {
      const turn = Math.abs(deg(after(cut(30, 0.9), { speed, spin: [0, 0.8] }, 0, 0.7)));
      expect(turn).toBeGreaterThan(29);
      expect(turn).toBeLessThan(36);
    }
  });

  it("il taglio e l'effetto trascinano la bilia colpita, di più se si tira piano", () => {
    const thrown = (speed: number) => 45 - deg(after(cut(45, 0.05), { speed, spin: [0, 0] }, 1)), turned = (speed: number) => deg(after(cut(0, 0.05), { speed, spin: [0.6, 0] }, 1));
    for (const pull of [thrown, turned]) {
      expect(pull(0.8)).toBeGreaterThan(2);
      expect(pull(0.8)).toBeLessThan(6);
      expect(pull(5)).toBeGreaterThan(0.3);
      expect(pull(5)).toBeLessThan(pull(0.8) / 2);
    }
  });

  it("la linea della mira è quella che farà la bilia", () => {
    for (const a of [10, 40, 65]) for (const speed of [0.7, 2, 6]) for (const spin of [[0, 0], [0.7, 0], [-0.5, 0.5], [0, -0.8]] as Point[])
      expect(Math.abs(deg(sightOf(cut(a, 0.3), [1, 0], { speed, spin }).out!) - deg(after(cut(a, 0.3), { speed, spin }, 1)))).toBeLessThan(0.5);
  });

  it("dall'acchito, a passo d'uomo, va alla sponda di fondo e torna", () => {
    const { frames, count } = strike({ 0: [-HALF_L + R, 0.1] }, { dir: [1, 0], speed: 1.35, spin: [0, 0.8] });
    let far = 0;
    for (let i = 1; i < count; i++) far += Math.abs(frames[i * FIELDS] - frames[(i - 1) * FIELDS]);
    expect(far / (2 * HALF_L)).toBeGreaterThan(1.6);
    expect(far / (2 * HALF_L)).toBeLessThan(2.3);
  });

  it("la bianca che arriva piano alla sponda ma gira forte ci si appoggia, non ne schizza via", () => {
    // Prende quasi in pieno la 1, le lascia la velocità e si tiene il rotolamento: alla sponda ci arriva piano.
    const x = HALF_L - R - 0.06, s = strike({ 0: [x - 0.5, 0], 1: [x, 0.02] }, { dir: [1, 0], speed: 3, spin: [0, 1] }), row = s.numbers.length * FIELDS;
    const hit = s.knocks.find((k) => k.kind === "sponda" && k.ball === 0)!, at = Math.floor(hit.t / FRAME);
    const speed = (i: number) => (s.frames[(i + 1) * row] - s.frames[i * row]) / FRAME;
    expect(hit.force).toBeLessThan(1.2);
    // Il rotolamento che le resta la frena e la riporta verso la sponda.
    expect(speed(at + 2)).toBeLessThan(0);
    expect(speed(at + 12)).toBeGreaterThan(speed(at + 2) + 0.1);
  });

  it("nessun urto regala energia, e chi gira da fermo non fa aspettare", () => {
    for (let g = 1; g <= 25; g++) {
      const s = strike(rack(dice(g)), { dir: unit([Math.cos(g), Math.sin(g)]), speed: 6, spin: [0.8, 0.4] }), row = s.numbers.length * FIELDS, energy: number[] = [];
      let moved = 0;
      for (let i = 1; i < s.count; i++) {
        let e = 0;
        for (let k = 0; k < row; k += FIELDS) {
          const a = i * row + k, v = Math.hypot(s.frames[a] - s.frames[a - row], s.frames[a + 1] - s.frames[a - row + 1]) / FRAME;
          if (v > 1e-4) moved = i;
          e += v * v + 0.4 * R * R * (s.frames[a + 2] ** 2 + s.frames[a + 3] ** 2 + s.frames[a + 4] ** 2);
        }
        // Un urto a metà fotogramma confonde le velocità: si guarda il massimo degli ultimi.
        if (i > 6) expect(e).toBeLessThanOrEqual(Math.max(...energy.slice(-6)) * 1.02 + 0.01);
        energy.push(e);
      }
      expect((s.count - moved) * FRAME).toBeLessThan(0.6);
    }
  });
});
