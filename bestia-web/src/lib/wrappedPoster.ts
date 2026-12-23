import { layersFor, type CharacterConfig } from "./avatar/catalog";
import { characterCanvas, fit, roundRect, spaced } from "./reportCard";
import type { Wrapped } from "./wrapped";

/** La locandina di "Natale in Bestia" (PNG verticale 1080×1920, da storia): cast in posa, titolo e titoli. */

const W = 1080;
const H = 1920;
const C = { red: "#c8102e", dark: "#5b0a18", deep: "#2a0409", cream: "#fff1d6", gold: "#f7b52c" };
/** Quanti stanno in posa: gli altri restano nell'elenco dei nomi. */
const POSED = 9;
const MAX_CREDITS = 12;

export async function drawPoster(w: Wrapped, groupName: string, characterOf: (key: string) => CharacterConfig | null, displayFont: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas non disponibile");
  try {
    await document.fonts?.load(`100px ${displayFont}`);
    await document.fonts?.ready;
  } catch {
    /* si usa il carattere di sistema */
  }
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (px: number, weight = 700) => `${weight} ${px}px ${family}`;
  const display = (px: number) => `400 ${px}px ${displayFont}, Georgia, serif`;

  // sfondo a raggi, con la luce dietro al cast
  ctx.fillStyle = C.red;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, 900);
  ctx.fillStyle = "#b00d27";
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 1500, (i * Math.PI) / 12, ((i + 0.5) * Math.PI) / 12);
    ctx.fill();
  }
  ctx.restore();
  const light = ctx.createRadialGradient(W / 2, 860, 60, W / 2, 860, 620);
  light.addColorStop(0, "rgba(255,214,120,0.85)");
  light.addColorStop(1, "rgba(255,214,120,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);

  // neve: posizioni fisse, così la locandina è sempre la stessa
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 90; i++) {
    const r = (k: number) => {
      const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    ctx.globalAlpha = 0.35 + r(3) * 0.5;
    ctx.beginPath();
    ctx.arc(r(1) * W, r(2) * 1250, 3 + r(4) * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // chi presenta e titolo
  ctx.textAlign = "center";
  ctx.fillStyle = C.cream;
  ctx.font = font(34, 700);
  ctx.fillText(fit(ctx, `${groupName} presenta`, W - 160), W / 2, 104);
  const title = (text: string, size: number, y: number) => {
    ctx.font = display(size);
    ctx.fillStyle = C.dark;
    for (let k = 14; k > 0; k -= 2) ctx.fillText(text, W / 2 + k * 0.7, y + k);
    ctx.fillStyle = C.cream;
    ctx.fillText(text, W / 2, y);
  };
  title("Natale in", 130, 236);
  title("Bestia", 300, 474);

  // il cast in posa: il protagonista davanti al centro, quattro ai suoi lati, gli altri dietro.
  // Senza "dietro": un drago coprirebbe mezza compagnia.
  const posed = w.credits.slice(0, POSED);
  const place = async (who: (typeof posed)[number], cx: number, bottom: number, size: number, dim: number) => {
    const config = characterOf(who.key);
    const layers = config ? layersFor({ ...config, back: undefined }) : [];
    if (layers.length) {
      const art = await characterCanvas(layers);
      // le spalle sfumano in basso: niente tagli netti dove non c'è nessuno davanti
      const ac = art.getContext("2d")!;
      const end = ac.createLinearGradient(0, art.height * 0.8, 0, art.height);
      end.addColorStop(0, "rgba(0,0,0,0)");
      end.addColorStop(1, "#000");
      ac.globalCompositeOperation = "destination-out";
      ac.fillStyle = end;
      ac.fillRect(0, 0, art.width, art.height);
      if (dim > 0) {
        ac.globalCompositeOperation = "source-atop";
        ac.fillStyle = `rgba(91,10,24,${dim})`;
        ac.fillRect(0, 0, art.width, art.height);
      }
      ctx.save();
      ctx.shadowColor = "rgba(60,0,10,0.55)";
      ctx.shadowBlur = 28;
      ctx.drawImage(art, cx - size / 2, bottom - size, size, size);
      ctx.restore();
    } else {
      const r = size * 0.19;
      const yc = bottom - size * 0.55;
      ctx.beginPath();
      ctx.arc(cx, yc, r, 0, Math.PI * 2);
      ctx.fillStyle = C.dark;
      ctx.fill();
      ctx.lineWidth = size * 0.025;
      ctx.strokeStyle = C.gold;
      ctx.stroke();
      ctx.fillStyle = C.cream;
      ctx.font = display(size * 0.22);
      ctx.fillText(who.name.trim().charAt(0).toUpperCase() || "?", cx, yc + size * 0.075);
    }
  };
  const rear = posed.slice(5);
  for (const [i, p] of rear.entries()) await place(p, rear.length === 1 ? W / 2 : 215 + (650 * i) / (rear.length - 1), 1050, 450, 0.3);
  const SIDES = [350, 730, 150, 930];
  // prima i più esterni, così chi è vicino al centro resta davanti
  for (const [i, p] of [...posed.slice(1, 5).entries()].reverse()) await place(p, SIDES[i], i < 2 ? 1240 : 1210, 450, 0.12);
  if (posed[0]) await place(posed[0], W / 2, 1320, 600, 0);

  // il fondo scuro copre il taglio dei busti
  const fade = ctx.createLinearGradient(0, 1080, 0, 1290);
  fade.addColorStop(0, "rgba(42,4,9,0)");
  fade.addColorStop(1, C.deep);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 1080, W, 211);
  ctx.fillStyle = C.deep;
  ctx.fillRect(0, 1290, W, H - 1290);

  // nomi e parti su due colonne
  const listed = w.credits.slice(0, MAX_CREDITS);
  const half = Math.ceil(listed.length / 2);
  const step = Math.min(104, 410 / Math.max(1, half));
  for (const [i, c] of listed.entries()) {
    const single = listed.length % 2 === 1 && i === listed.length - 1;
    const x = single ? W / 2 : i % 2 === 0 ? W * 0.27 : W * 0.73;
    const y = 1326 + Math.floor(i / 2) * step;
    ctx.fillStyle = C.gold;
    ctx.font = font(24, 600);
    ctx.fillText(fit(ctx, c.role, W * 0.42), x, y);
    ctx.fillStyle = C.cream;
    ctx.font = font(42, 900);
    ctx.fillText(fit(ctx, c.name, W * 0.42), x, y + 40);
  }
  const more = w.credits.length - listed.length;

  // in fondo i numeri della stagione
  ctx.fillStyle = C.gold;
  roundRect(ctx, 90, 1744, W - 180, 92, 46);
  ctx.fill();
  ctx.fillStyle = C.dark;
  ctx.font = font(38, 900);
  const n = (v: number, one: string, many: string) => `${v} ${v === 1 ? one : many}`;
  ctx.fillText(fit(ctx, `${n(w.nights, "serata", "serate")} · ${n(w.hands, "mano", "mani")} · ${n(w.bestie, "bestia", "bestie")}`, W - 240), W / 2, 1803);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,241,214,0.7)";
  ctx.font = font(24, 600);
  const foot = more > 0 ? `e altri ${more} · stagione 2026` : "stagione 2026";
  spaced(ctx, foot, W / 2 - (ctx.measureText(foot).width + foot.length * 2) / 2, 1880, 2);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Immagine non creata"))), "image/png"));
}
