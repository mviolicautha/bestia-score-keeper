/** Le facciate di Camucia: palazzine intonacate del Novecento, con persiane, tapparelle, balconi e vetrine al piano terra. */
import { dice, grain, painted, type Own } from "@/sparatutto/scena3d/batch";

type C = CanvasRenderingContext2D;
export const PAINTS = ["ocra", "giallo", "crema", "rosa", "bianco", "cotto", "salvia", "pesca"] as const;
export type Paint = (typeof PAINTS)[number];
/** Una campata, un piano alla volta: riga il muro, colonna cosa c'è. */
export const BAYS = ["cieca", "persiane", "accesa", "tapparella", "portafinestra", "portone", "vetrina", "garage"] as const;
export type Bay = (typeof BAYS)[number];
const SIZE = 256;
const INK: Record<Paint, { wall: readonly [number, number, number]; shutter: string; cloth: string }> = {
  ocra: { wall: [33, 58, 62], shutter: "#3f6b4b", cloth: "#8d2f2b" }, giallo: { wall: [43, 66, 70], shutter: "#4a6b3a", cloth: "#2f5d50" }, crema: { wall: [40, 48, 78], shutter: "#6b4327", cloth: "#31568f" },
  rosa: { wall: [14, 52, 69], shutter: "#3f5f52", cloth: "#a3622a" }, bianco: { wall: [38, 22, 84], shutter: "#5b4332", cloth: "#b8352c" }, cotto: { wall: [16, 42, 50], shutter: "#4a3526", cloth: "#2f6b4f" },
  salvia: { wall: [72, 18, 66], shutter: "#5f4a35", cloth: "#7a3a5a" }, pesca: { wall: [24, 66, 71], shutter: "#47604f", cloth: "#31568f" },
};
/** Dove sta una campata nel disegno. */
export const bayOf = (p: Paint, b: Bay): readonly [number, number, number, number] => { const i = BAYS.indexOf(b), j = PAINTS.indexOf(p), e = 0.004; return [(i + e) / 8, 1 - (j + 1 - e) / 8, (i + 1 - e) / 8, 1 - (j + e) / 8]; };

/** Tutte le facciate in un disegno solo: di giorno, e le luci accese. */
export function facades(own: Own) {
  const draw = (glow: boolean) => (c: C) => {
    if (glow) { c.fillStyle = "#000"; c.fillRect(0, 0, SIZE * 8, SIZE * 8); }
    PAINTS.forEach((p, row) => BAYS.forEach((b, col) => {
      c.save();
      c.beginPath(); c.rect(col * SIZE, row * SIZE, SIZE, SIZE); c.clip();
      c.translate(col * SIZE, row * SIZE);
      bay(c, p, b, row * 8 + col, glow);
      c.restore();
    }));
  };
  return { day: painted(SIZE * 8, SIZE * 8, draw(false), own), night: painted(SIZE * 2, SIZE * 2, (c) => { c.scale(0.25, 0.25); draw(true)(c); }, own) };
}
function bay(c: C, paint: Paint, what: Bay, seed: number, glow: boolean) {
  const { wall: [h, s, l], shutter, cloth } = INK[paint], r = dice(seed * 53 + 11), lit = "#ffd68a", trim = paint === "bianco" ? "#d8c9ae" : "#f1e7d2", low = what === "portone" || what === "vetrina" || what === "garage";
  if (!glow) {
    c.fillStyle = `hsl(${h} ${s}% ${l}%)`;
    c.fillRect(0, 0, SIZE, SIZE);
    if (paint === "cotto") for (let y = 0; y < 32; y++) for (let x = -1; x < 9; x++) { c.fillStyle = `hsl(${h + r() * 7} ${s + r() * 8}% ${l - 6 + r() * 12}%)`; c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 8 + 1, 30, 6.4); }
    grain(c, SIZE, SIZE, seed + 3, 90, 0.05, 0.07);
    // La fascia del solaio tra un piano e l'altro, e lo zoccolo.
    c.fillStyle = trim; c.fillRect(0, 0, SIZE, 7); c.fillStyle = "rgba(60,40,25,.22)"; c.fillRect(0, 7, SIZE, 4);
    if (low) { c.fillStyle = "#b9ac97"; c.fillRect(0, SIZE - 30, SIZE, 30); c.fillStyle = "rgba(60,40,25,.25)"; c.fillRect(0, SIZE - 32, SIZE, 3); }
  }
  const glass = (x: number, y: number, w: number, k: number, on: boolean, panes = 2) => {
    c.fillStyle = on ? lit : glow ? "#000" : "#2f3d4d"; c.fillRect(x, y, w, k);
    if (!glow && !on) { c.fillStyle = "rgba(190,215,235,.28)"; c.beginPath(); c.moveTo(x, y + k * 0.7); c.lineTo(x + w * 0.7, y); c.lineTo(x + w, y); c.lineTo(x, y + k); c.fill(); }
    c.fillStyle = glow ? "#000" : "#f7f0e2"; for (let i = 1; i < panes; i++) c.fillRect(x + (w * i) / panes - 2.5, y, 5, k);
    c.fillRect(x, y, w, 4); c.fillRect(x, y + k - 4, w, 4); c.fillRect(x, y, 4, k); c.fillRect(x + w - 4, y, 4, k);
  };
  const slats = (x: number, y: number, w: number, k: number, color: string) => { c.fillStyle = color; c.fillRect(x, y, w, k); c.fillStyle = "rgba(0,0,0,.24)"; for (let i = y + 5; i < y + k - 3; i += 8) c.fillRect(x + 3, i, w - 6, 3); };
  const frame = (x: number, y: number, w: number, k: number) => { if (glow) return; c.fillStyle = trim; c.fillRect(x - 9, y - 9, w + 18, k + 12); };
  if (what === "cieca") return;
  if (what === "persiane" || what === "accesa" || what === "tapparella") {
    const x = 88, y = 62, w = 80, k = 112, on = what === "accesa";
    frame(x, y, w, k);
    glass(x, y, w, k, on);
    if (glow) return;
    if (what === "tapparella") slats(x + 2, y, w - 4, k * (0.35 + r() * 0.6), "#d9cfba");
    else for (const sx of [x - 48, x + w + 10]) slats(sx, y - 4, 38, k + 7, shutter);
    c.fillStyle = trim; c.fillRect(x - 15, y + k + 3, w + 30, 9); c.fillStyle = "rgba(60,40,25,.3)"; c.fillRect(x - 15, y + k + 12, w + 30, 4);
    return;
  }
  if (what === "portafinestra") {
    frame(70, 60, 116, 196);
    glass(70, 60, 116, 196, r() < 0.4, 2);
    if (!glow) for (const sx of [24, 192]) slats(sx, 56, 40, 200, shutter);
    return;
  }
  if (what === "portone") {
    if (glow) { c.fillStyle = "#8a6a35"; c.fillRect(84, 62, 88, 30); return; }
    c.fillStyle = trim; c.fillRect(68, 48, 120, 208);
    c.fillStyle = "#ffdd9a"; c.fillRect(84, 62, 88, 30);
    c.fillStyle = seed % 2 ? "#5b3419" : "#3d5247"; c.fillRect(84, 98, 88, 158);
    c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(126, 98, 4, 158);
    c.strokeStyle = "rgba(0,0,0,.35)"; c.lineWidth = 4; for (const px of [92, 134]) for (const py of [108, 180]) c.strokeRect(px, py, 30, 58);
    c.fillStyle = "#d9a53c"; c.beginPath(); c.arc(120, 176, 5, 0, 7); c.fill();
    return;
  }
  if (what === "garage") { if (glow) return; c.fillStyle = trim; c.fillRect(26, 62, 204, 194); slats(36, 72, 184, 184, "#8f9a94"); return; }
  // Vetrina: larga, con la tenda a righe sopra e la merce dietro al vetro.
  if (!glow) { c.fillStyle = "#4b4038"; c.fillRect(14, 52, 228, 204); }
  c.fillStyle = glow ? "#a9803f" : "#ffe2a6"; c.fillRect(24, 62, 208, 194);
  if (glow) return;
  for (let i = 0; i < 26; i++) { c.fillStyle = ["#b6472f", "#7c9a3c", "#c98a2e", "#31568f", "#8a3b6b", "#f4ead2"][Math.floor(r() * 6)]; const x = 34 + r() * 120, y = 150 + Math.floor(r() * 3) * 30; c.fillRect(x, y - 8 - r() * 12, 8 + r() * 14, 20); }
  c.fillStyle = "#6b4a2f"; for (const y of [162, 192, 222]) c.fillRect(24, y, 140, 5);
  c.fillStyle = "#4b4038"; c.fillRect(164, 62, 8, 194); c.fillRect(24, 226, 140, 30); c.fillRect(94, 62, 5, 164);
  c.fillStyle = "#d9a53c"; c.fillRect(178, 160, 6, 30);
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? "#f6ecd4" : cloth; c.fillRect(8 + i * 20, 46, 20.3, 34); c.beginPath(); c.arc(18 + i * 20, 80, 10, 0, Math.PI); c.fill(); }
}
