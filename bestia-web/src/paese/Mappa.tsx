"use client";

/** La mappa di Camucia: piccola in un angolo, e intera quando si apre. Con la strada della consegna, i banchi del lavoro e chi c'è in giro. */
import { useEffect, useEffectEvent, useRef } from "react";
import { COVER, driven, HOMES, PLACES, RAILS, ROADS } from "@/sparatutto/mappe/camucia";
import { SQUARE_EDGE } from "@/sparatutto/mappe/camucia-vero";
import { STUFF } from "@/sparatutto/roba";
import type { Turn } from "@/sparatutto/verso";
import { CARDS } from "./carte";
import { DESKS } from "./lavori";
import type { Paese } from "./paese";

/** Pixel per metro del disegno intero. */
const INK = 1.5, { x: X, z: Z } = COVER, W = COVER.wide * COVER.step, H = COVER.high * COVER.step;
const NAMES = [...PLACES].sort((a, b) => Number(!!b.big) - Number(!!a.big));
let sheet: HTMLCanvasElement | null = null;
/** Il paese visto dall'alto, disegnato una volta sola. */
function town() {
  if (sheet) return sheet;
  sheet = document.createElement("canvas");
  sheet.width = W * INK; sheet.height = H * INK;
  // Lo disegna il processore: qui la scheda grafica ha già il paese da preparare.
  const c = sheet.getContext("2d", { willReadFrequently: true });
  if (!c) return sheet;
  const small = document.createElement("canvas"), img = c.createImageData(COVER.wide, COVER.high), inks = [[214, 208, 196], [170, 188, 134], [142, 168, 112], [200, 184, 148]];
  small.width = COVER.wide; small.height = COVER.high;
  COVER.at.forEach((k, i) => img.data.set([...inks[k], 255], i * 4));
  small.getContext("2d", { willReadFrequently: true })?.putImageData(img, 0, 0);
  c.drawImage(small, 0, 0, sheet.width, sheet.height);
  c.setTransform(INK, 0, 0, INK, -X * INK, -Z * INK);
  c.lineJoin = c.lineCap = "round";
  const trace = (at: readonly (readonly [number, number])[]) => { c.beginPath(); at.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); };
  for (const [more, ink] of [[3, "#a39c8d"], [0, "#fbf8f0"]] as const) for (const r of ROADS) { if (!driven(r) && more) continue; trace(r.at); c.strokeStyle = ink; c.lineWidth = (driven(r) ? r.wide : 2) + more; c.stroke(); }
  for (const at of RAILS) { trace(at); c.strokeStyle = "#6d675f"; c.lineWidth = 3; c.stroke(); }
  trace(SQUARE_EDGE); c.fillStyle = "#f0dcae"; c.fill();
  for (const h of HOMES) { trace(h.at); c.closePath(); c.fillStyle = h.kind === "chiesa" || h.kind === "stazione" || h.kind === "scuola" ? "#b06a4c" : h.kind === "garage" ? "#b3a898" : "#94877a"; c.fill(); }
  return sheet;
}

/** `where`: il nome di dove si è, per chi ascolta. */
export function TownMap({ paese, where, touch, turn, open, onOpen }: { paese: Paese; where: string; touch: boolean; turn: Turn; open: boolean; onOpen: (open: boolean) => void }) {
  const { world } = paese;
  const small = useRef<HTMLCanvasElement>(null), big = useRef<HTMLCanvasElement>(null);
  const draw = useEffectEvent((canvas: HTMLCanvasElement | null, whole: boolean) => {
    // Anche questa al processore, come il foglio: da uno all'altra ogni ridisegno costerebbe trenta volte tanto.
    const c = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !c) return;
    const dots = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dots), h = Math.round(canvas.clientHeight * dots);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const { me } = world, k = whole ? Math.min(w / W, h / H) : (0.62 * dots), ox = whole ? w / 2 - (X + W / 2) * k : w / 2 - me.x * k, oz = whole ? h / 2 - (Z + H / 2) * k : h / 2 - me.z * k, at = (x: number, z: number) => [x * k + ox, z * k + oz] as const;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = "#93a673"; c.fillRect(0, 0, w, h);
    c.drawImage(town(), ...at(X, Z), W * k, H * k);
    const dot = (x: number, z: number, r: number, ink: string) => { const [a, b] = at(x, z); if (a < -9 || b < -9 || a > w + 9 || b > h + 9) return; c.beginPath(); c.arc(a, b, r * dots, 0, 7); c.fillStyle = ink; c.fill(); c.lineWidth = dots; c.strokeStyle = "rgba(20,22,30,.75)"; c.stroke(); };
    const { job } = paese;
    if (job) {
      c.beginPath(); job.way.forEach(([x, z], i) => { const [a, b] = at(x, z); if (i) c.lineTo(a, b); else c.moveTo(a, b); }); c.lineTo(...at(...job.to));
      c.lineCap = "round"; c.lineWidth = 5.5 * dots; c.strokeStyle = "rgba(20,60,35,.55)"; c.stroke(); c.lineWidth = 3.2 * dots; c.strokeStyle = "#2fd97b"; c.stroke();
    }
    for (const p of world.pads) if (p.back <= 0) dot(p.x, p.z, whole ? 2.2 : 2.8, STUFF[p.what].color);
    if (!job) for (const d of DESKS) dot(d.x, d.z, whole ? 3.4 : 4, "#ffcf3f");
    // Le carte si vedono solo quando ci si è quasi sopra.
    for (const [i, [x, z]] of CARDS.entries()) if (Math.hypot(x - me.x, z - me.z) < 45 && !paese.purse.cards.includes(i)) { const [a, b] = at(x, z), k = dots * 1.2; c.fillStyle = "#fff"; c.strokeStyle = "#b3282d"; c.lineWidth = 1.4 * dots; c.beginPath(); c.rect(a - 3 * k, b - 4.4 * k, 6 * k, 8.8 * k); c.fill(); c.stroke(); }
    if (job) {
      // Fuori dalla mappa piccola il traguardo sta sul bordo, dalla sua parte.
      const [a, b] = at(...job.to), m = 9 * dots, x = Math.min(w - m, Math.max(m, a)), y = Math.min(h - m, Math.max(m, b));
      c.beginPath(); c.arc(x, y, 6 * dots, 0, 7); c.fillStyle = "#2fd97b"; c.fill(); c.lineWidth = 2 * dots; c.strokeStyle = "#fff"; c.stroke();
    }
    for (const g of paese.people.list) if (g.mood === "mira") dot(g.x, g.z, 4.5, "#ff4438");
    for (const f of world.fighters) if (f !== me && f.out <= 0) dot(f.x, f.z, 5, "#ff8f3d");
    c.textAlign = "center"; c.lineJoin = "round";
    // Prima i posti grossi: chi non trova spazio resta senza nome.
    const taken: [number, number, number, number][] = [];
    for (const p of NAMES) {
      if (!whole && !p.big) continue;
      const [a, b] = at(p.x, p.z), size = (whole ? Math.max(9, Math.min(14, w / dots / 62)) : 9) * dots;
      if (a < -60 || b < -20 || a > w + 60 || b > h + 20) continue;
      c.font = `bold ${size}px system-ui, sans-serif`;
      const half = c.measureText(p.name).width / 2 + 3 * dots, mine: [number, number, number, number] = [a - half, b - 6 * dots - size, a + half, b - 2 * dots];
      if (taken.some((t) => t[0] < mine[2] && t[2] > mine[0] && t[1] < mine[3] && t[3] > mine[1])) continue;
      taken.push(mine);
      c.lineWidth = 3 * dots; c.strokeStyle = "rgba(255,252,244,.9)"; c.fillStyle = "#2b2622"; c.strokeText(p.name, a, b - 5 * dots); c.fillText(p.name, a, b - 5 * dots);
    }
    if (whole) for (const f of world.fighters) if (f !== me && f.out <= 0) { const [a, b] = at(f.x, f.z); c.font = `bold ${12 * dots}px system-ui, sans-serif`; c.lineWidth = 3.5 * dots; c.strokeStyle = "#fff"; c.fillStyle = "#b34a00"; c.strokeText(f.name, a, b - 8 * dots); c.fillText(f.name, a, b - 8 * dots); }
    // Chi gioca: una freccia che dice dove guarda.
    const [a, b] = at(me.x, me.z);
    c.save(); c.translate(a, b); c.rotate(Math.PI - (paese.mine?.yaw ?? me.yaw)); c.scale(dots * 1.15, dots * 1.15); c.beginPath(); c.moveTo(0, -8); c.lineTo(5.5, 6); c.lineTo(0, 3); c.lineTo(-5.5, 6); c.closePath(); c.fillStyle = "#1565ff"; c.fill(); c.lineWidth = 1.6; c.strokeStyle = "#fff"; c.stroke(); c.restore();
  });
  const look = useEffectEvent(() => { draw(small.current, false); if (open) draw(big.current, true); });
  useEffect(() => {
    const first = requestAnimationFrame(() => look()), t = setInterval(() => look(), 90);
    return () => { cancelAnimationFrame(first); clearInterval(t); };
  }, [open, turn]);
  return (
    <>
      <button type="button" aria-label="Apri la mappa" aria-expanded={open} tabIndex={touch ? 0 : -1} onClick={() => onOpen(true)} className={`pointer-events-auto absolute right-[max(0.5rem,var(--sr))] top-[max(0.5rem,var(--st))] overflow-hidden rounded-2xl ring-2 ring-night-950/60 ${touch ? "h-24 w-24 wide:h-28 wide:w-28" : "h-44 w-44"}`}>
        <canvas ref={small} className="h-full w-full" />
      </button>
      {open && (
        <div className="pointer-events-auto absolute inset-x-0 top-0 z-20 grid h-[100cqh] place-items-center bg-black/80 p-3" onClick={() => onOpen(false)}>
          <figure className="flex max-h-full w-[min(100%,calc(82cqh*1.425))] max-w-5xl flex-col gap-2">
            <canvas ref={big} role="img" aria-label={`Mappa di Camucia: sei in ${where}`} className="aspect-[1340/940] w-full rounded-2xl ring-1 ring-white/20" />
            <figcaption className="text-center text-sm font-bold text-white/80">{touch ? "Tocca per chiudere" : "M per chiudere"}. In giallo i lavori, in arancione chi c&apos;è, in verde la tua consegna</figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
