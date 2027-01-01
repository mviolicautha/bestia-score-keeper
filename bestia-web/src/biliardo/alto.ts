/**
 * Il tavolo dall'alto, disegnato su un canvas. È comodo per vedere dove sono le bilie, ma a mirare non aiuta: la linea
 * parte dalla bianca e si ferma poco dopo, senza dire che cosa si colpisce.
 */
import { BALL_COLORS } from "./colori";
import type { BiliardoState } from "./engine";
import type { Regia } from "./regia";
import { CUSHIONS, FOOT, HALF_L, HALF_W, HEAD_X, POCKETS, R, type Point } from "./table";
import type { TableView } from "./vista";

/** Legno attorno al panno, e lunghezza del pezzetto di mira. */
const RIM = 0.13, STUB = 0.2;
const TAU = Math.PI * 2;

export function createTop(canvas: HTMLCanvasElement, regia: Regia, aiming: () => boolean): TableView & { resize: () => void } {
  const c = canvas.getContext("2d")!;
  let scale = 1, upright = false, w = 0, h = 0;
  const resize = () => {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    [w, h] = [canvas.clientWidth, canvas.clientHeight];
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    upright = h > w;
    const [long, wide] = [2 * (HALF_L + RIM), 2 * (HALF_W + RIM)];
    scale = upright ? Math.min(w / wide, h / long) : Math.min(w / long, h / wide);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  /** Dal tavolo allo schermo; in verticale il tavolo sta in piedi, con il triangolo in alto. */
  const on = ([x, y]: Point): Point => (upright ? [w / 2 - y * scale, h / 2 - x * scale] : [w / 2 + x * scale, h / 2 - y * scale]);
  const circle = (p: Point, r: number, fill: string) => {
    const [x, y] = on(p);
    c.fillStyle = fill;
    c.beginPath();
    c.arc(x, y, r * scale, 0, TAU);
    c.fill();
  };
  const line = (pts: readonly Point[], width: number, stroke: string) => {
    c.strokeStyle = stroke;
    c.lineWidth = width * scale;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(...on(p)) : c.moveTo(...on(p))));
    c.stroke();
  };
  const slab = (x: number, y: number, r: number, fill: string) => {
    const [a, b] = [on([-x, y]), on([x, -y])];
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), r * scale);
    c.fill();
  };

  const table = () => {
    slab(HALF_L + RIM, HALF_W + RIM, 0.09, "#4a2414");
    slab(HALF_L + RIM - 0.012, HALF_W + RIM - 0.012, 0.08, "#6b3820");
    slab(HALF_L + 0.05, HALF_W + 0.05, 0.02, "#0c4a31");
    slab(HALF_L, HALF_W, 0, "#1b7a51");
    line([[HEAD_X, -HALF_W], [HEAD_X, HALF_W]], 0.004, "rgba(255,255,255,.2)");
    circle(FOOT, 0.008, "rgba(255,255,255,.3)");
    for (const p of POCKETS) { circle(p.at, 0.07, "#c9a14a"); circle(p.at, 0.064, "#070504"); }
    c.lineCap = "round";
    for (const [a, b] of CUSHIONS) line([a, b], 0.006, "#0a3d28");
    for (const k of [1, 2, 3, 5, 6, 7]) for (const s of [-1, 1]) circle([-HALF_L + (k * HALF_L) / 4, s * (HALF_W + 0.1)], 0.007, "#f4ecd8");
    for (const k of [1, 2, 3]) for (const s of [-1, 1]) circle([s * (HALF_L + 0.1), -HALF_W + (k * HALF_W) / 2], 0.007, "#f4ecd8");
  };
  const ball = (n: number, p: Point, size = 1) => {
    const [x, y] = on(p), r = R * size * scale;
    c.fillStyle = "rgba(0,0,0,.35)";
    c.beginPath();
    c.arc(x + r * 0.18, y + r * 0.26, r * 1.04, 0, TAU);
    c.fill();
    const disc = (radius: number, fill: string | CanvasGradient) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, radius, 0, TAU); c.fill(); };
    disc(r, n === 0 || n > 8 ? "#f6efdd" : BALL_COLORS[n]);
    if (n > 8) {
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.clip();
      c.fillStyle = BALL_COLORS[n];
      c.fillRect(x - r, y - r * 0.58, r * 2, r * 1.16);
      c.restore();
    }
    if (n > 0) {
      disc(r * 0.5, "#f6efdd");
      c.fillStyle = "#15120f";
      c.font = `bold ${r * (n > 9 ? 0.62 : 0.74)}px Arial, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(n), x, y + r * 0.05);
    }
    const shine = c.createRadialGradient(x - r * 0.4, y - r * 0.45, 0, x - r * 0.4, y - r * 0.45, r * 0.9);
    shine.addColorStop(0, "rgba(255,255,255,.55)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    disc(r, shine);
  };
  const cue = (s: BiliardoState) => {
    const { phase } = regia;
    if (s.phase !== "gioco" || phase === "esito" || (phase === "bilie" && regia.time > 0.25)) return;
    const [x, y] = regia.cue, [dx, dy] = regia.aim.dir, back = R + Math.max(0, regia.draw), at = (t: number): Point => [x - dx * t, y - dy * t];
    if (phase === "mira" && aiming()) line([[x + dx * R * 1.4, y + dy * R * 1.4], [x + dx * (R + STUB), y + dy * (R + STUB)]], 0.005, "rgba(255,255,255,.75)");
    c.lineCap = "butt";
    if (phase === "bilie") return;
    line([at(back), at(back + 0.012)], 0.012, "#3d78a8");
    line([at(back + 0.012), at(back + 0.72)], 0.014, "#dcb77c");
    line([at(back + 0.72), at(back + 1.4)], 0.02, "#2a1610");
  };

  return {
    resize,
    frame() {
      if (!w || !h) return;
      const s = regia.state;
      c.clearRect(0, 0, w, h);
      table();
      for (const [n, b] of regia.balls) {
        const fall = b.drop ? Math.min(1, b.drop.since / 0.3) : 0;
        if (fall < 1) ball(n, b.drop ? [b.x + (POCKETS[b.drop.pocket].at[0] - b.x) * fall, b.y + (POCKETS[b.drop.pocket].at[1] - b.y) * fall] : [b.x, b.y], 1 - fall * 0.45);
      }
      if (s.hand && regia.phase === "mira" && aiming()) {
        const [x, y] = on(regia.cue);
        c.strokeStyle = "rgba(255,255,255,.8)";
        c.lineWidth = 2;
        c.setLineDash([5, 5]);
        c.beginPath();
        c.arc(x, y, R * scale * 1.9, 0, TAU);
        c.stroke();
        c.setLineDash([]);
      }
      cue(s);
    },
    pick(px, py) {
      const box = canvas.getBoundingClientRect(), [x, y] = [px - box.left - w / 2, py - box.top - h / 2];
      const p: Point = upright ? [-y / scale, -x / scale] : [x / scale, -y / scale];
      return Math.abs(p[0]) < HALF_L + RIM && Math.abs(p[1]) < HALF_W + RIM ? p : null;
    },
    orbit() {},
    zoom() {},
    sweep: () => Math.PI / 2,
  };
}
