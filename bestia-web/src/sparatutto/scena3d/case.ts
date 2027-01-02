/**
 * Le case attorno alla piazza. La pianta è quella vera (OpenStreetMap, © OpenStreetMap contributors, ODbL, da Overture
 * Maps), come le altezze; le facciate sono ridisegnate nello stile del gioco. Metri: x verso est, z verso sud.
 */
import { dice, painted, type Own } from "./batch";

export type Wall = "ocra" | "rosa" | "crema" | "pietra" | "giallo" | "serena";
export interface House { wall: Wall; high: number; /** Botteghe al piano terra. */ shops?: boolean; /** Merli invece del tetto. */ merlons?: boolean; at: readonly (readonly [number, number])[] }
export const HOUSES: readonly House[] = [
  // Palazzo Comunale, verso la piazza e verso piazza Signorelli.
  { wall: "pietra", high: 17.5, merlons: true, at: [[-11.7, -18.1], [-15.4, -20.4], [-20.7, -10.4], [-17.1, -8.3]] },
  { wall: "pietra", high: 15.3, at: [[-31.3, -28.8], [-35.1, -19], [-22.6, -12.5], [-23, -11.7], [-20.7, -10.4], [-15.4, -20.4]] },
  // L'ala oltre via Roma, e dietro.
  { wall: "pietra", high: 21.3, at: [[-22.9, 3.7], [-20.1, -2.6], [-26, -5.6], [-29.2, 1.6]] },
  { wall: "ocra", high: 19.3, at: [[-24.8, -8], [-32.8, -11.8], [-37.1, -0.6], [-29.2, 1.6], [-26, -5.6]] },
  { wall: "crema", high: 10.9, at: [[-37.1, -0.6], [-32.8, -11.8], [-49.2, -18.6], [-54.4, -5.6]] },
  // Tra via Ghibellina e via Guelfa.
  { wall: "giallo", high: 12.5, shops: true, at: [[-22.5, 8.5], [-42.4, 2.2], [-44.9, 7.9], [-35.4, 11.1], [-25.1, 14.5]] },
  { wall: "rosa", high: 17.2, at: [[-25.1, 14.5], [-35.4, 11.1], [-38.2, 17.1], [-31.7, 29.6]] },
  // Il lato di mezzogiorno.
  { wall: "ocra", high: 10.8, shops: true, at: [[-3.3, 15.3], [-18.2, 10.4], [-21, 16.4], [-15.9, 17.6], [-18, 22.9], [-10.7, 25.6], [-9.5, 21.8], [-6.3, 23.3]] },
  { wall: "rosa", high: 13.1, at: [[-18, 22.9], [-22.8, 20.5], [-25, 25.2], [-18.4, 28], [-10.7, 25.6]] },
  { wall: "crema", high: 10.5, shops: true, at: [[-1.1, 16.5], [-2.1, 19.1], [6.4, 22.1], [3.8, 28.8], [8.3, 30.5], [11.7, 21.5]] },
  { wall: "pietra", high: 15.1, at: [[5.5, 37.2], [3.8, 28.8], [6.4, 22.1], [-2.1, 19.1], [-6.9, 32.5]] },
  { wall: "giallo", high: 17, shops: true, at: [[29.7, 31.8], [14.8, 22.2], [10.7, 31.5], [15.2, 33.3], [23.8, 45.7]] },
  // Via Nazionale, e verso la loggetta.
  { wall: "crema", high: 14.7, shops: true, at: [[35.8, 15.7], [32, 11.5], [22.7, 20.8], [27.6, 24]] },
  { wall: "rosa", high: 10.1, shops: true, at: [[36.7, 17.9], [28.7, 25.2], [42.4, 35.1], [48.7, 28.4]] },
  { wall: "ocra", high: 13.1, shops: true, at: [[21.9, 7.4], [20, 5.4], [13.7, 9.9], [15.7, 13.5], [22.7, 20.8], [32, 11.5], [25.4, 4.1]] },
  // Dietro alla loggetta: palazzo Passerini, del Capitano del Popolo.
  { wall: "serena", high: 16.9, at: [[50.3, -2.5], [26.4, -6.9], [29.6, 4.3], [39.9, 15.6], [46, 8.6]] },
  { wall: "serena", high: 23, at: [[50.3, -21.5], [25, -19.1], [26.1, -8.8], [39.9, -9.1], [53.7, -8.7]] },
  // A settentrione.
  { wall: "giallo", high: 7.5, shops: true, at: [[23.3, -36.3], [18.7, -36.9], [17, -22.9], [24.6, -23.7]] },
  { wall: "pietra", high: 20, at: [[45.7, -47.8], [30.7, -35.4], [23.3, -36.3], [24.6, -23.7], [48, -26.5]] },
  { wall: "rosa", high: 10.3, at: [[14.8, -45.9], [2.1, -45], [1.1, -35.8], [14.1, -33.9]] },
  { wall: "crema", high: 13.3, shops: true, at: [[11.2, -23.1], [14.1, -33.9], [1.1, -35.8], [0, -26.3], [4.3, -25]] },
  { wall: "rosa", high: 12.1, shops: true, at: [[11.2, -23.1], [4.3, -25], [0.5, -17.4], [5.6, -14.2]] },
  { wall: "giallo", high: 9.7, shops: true, at: [[-5.2, -28.1], [-7.3, -21.2], [0.5, -17.4], [4.3, -25], [-2.2, -26.8]] },
  { wall: "ocra", high: 15.1, shops: true, at: [[1.9, -40.5], [-9.2, -47.1], [-10.8, -34.9], [-13, -24.2], [-7.3, -21.2], [-5.2, -28.1]] },
  // In fondo a piazza Signorelli.
  { wall: "crema", high: 15, at: [[-31.6, -33.1], [-45.6, -39.2], [-58.5, -26.7], [-37.5, -18]] },
  { wall: "pietra", high: 17, at: [[-16, -72], [-34, -66], [-36, -74], [-18, -80]] },
];

type C = CanvasRenderingContext2D;
/** Una campata di facciata, un piano alla volta: riga il muro, colonna cosa c'è. */
export const CELLS = ["cieca", "accesa", "spenta", "chiusa", "portone", "bottega", "vetrina", "nicchia"] as const;
export type Cell = (typeof CELLS)[number];
const SIZE = 256;
export const ATLAS: Wall[] = ["ocra", "rosa", "crema", "pietra", "giallo", "serena"];
const PAINT: Record<Wall, { ink: readonly [number, number, number]; shutter: string; cloth: string }> = {
  ocra: { ink: [33, 52, 60], shutter: "#3f6b4b", cloth: "#8d2f2b" }, rosa: { ink: [17, 46, 60], shutter: "#4b5a6b", cloth: "#2f5d50" }, crema: { ink: [39, 50, 70], shutter: "#7a4a2b", cloth: "#3a4a7a" },
  pietra: { ink: [33, 22, 57], shutter: "#5b3b25", cloth: "#8d2f2b" }, giallo: { ink: [41, 64, 62], shutter: "#35604a", cloth: "#a3622a" }, serena: { ink: [36, 13, 51], shutter: "#4a3526", cloth: "#5b3b2b" },
};

/** Dove sta una campata nel disegno. */
export const cellOf = (w: Wall, c: Cell): readonly [number, number, number, number] => { const i = CELLS.indexOf(c), j = ATLAS.indexOf(w), e = 0.004; return [(i + e) / 8, 1 - (j + 1 - e) / 8, (i + 1 - e) / 8, 1 - (j + e) / 8]; };

/** Tutte le facciate in un disegno solo: di giorno, e quello che di sera fa luce. */
export function atlas(own: Own, tools: { grain: (c: C, w: number, h: number, seed: number, n: number, dark?: number, light?: number) => void; stones: (c: C, w: number, h: number, seed: number, base: readonly [number, number, number], row: number) => void }) {
  const draw = (glow: boolean) => (c: C) => {
    if (glow) { c.fillStyle = "#000"; c.fillRect(0, 0, SIZE * 8, SIZE * 8); c.scale(1, 1); }
    ATLAS.forEach((w, row) => CELLS.forEach((cell, col) => {
      c.save();
      c.beginPath();
      c.rect(col * SIZE, row * SIZE, SIZE, SIZE);
      c.clip();
      c.translate(col * SIZE, row * SIZE);
      bay(c, w, cell, row * 8 + col, glow, tools);
      c.restore();
    }));
  };
  return { day: painted(SIZE * 8, SIZE * 8, draw(false), own), night: painted(SIZE * 4, SIZE * 4, (c) => { c.scale(0.5, 0.5); draw(true)(c); }, own) };
}
function bay(c: C, wall: Wall, cell: Cell, seed: number, glow: boolean, { grain, stones }: Parameters<typeof atlas>[1]) {
  const { ink, shutter, cloth } = PAINT[wall], r = dice(seed * 37 + 5), stone = wall === "pietra" || wall === "serena", lit = "#ffcf7a";
  const ground = cell === "portone" || cell === "bottega" || cell === "vetrina", trim = wall === "serena" ? "#a59a86" : "#dccdb0";
  if (!glow) {
    if (stone) stones(c, SIZE, SIZE, seed * 3 + 7, ink, 21.34);
    else {
      c.fillStyle = `hsl(${ink[0]} ${ink[1]}% ${ink[2]}%)`;
      c.fillRect(0, 0, SIZE, SIZE);
      grain(c, SIZE, SIZE, seed + 3, 130, 0.08, 0.08);
      if (ground) { c.fillStyle = "rgba(70,45,30,.3)"; c.fillRect(0, SIZE - 34, SIZE, 34); }
      // Intonaco caduto: sotto c'è la pietra.
      if (r() < 0.4) {
        c.save();
        c.beginPath();
        c.ellipse(30 + r() * 190, 215, 20 + r() * 26, 12 + r() * 14, r(), 0, 7);
        c.clip();
        stones(c, SIZE, SIZE, seed + 90, [33, 22, 54], 16);
        c.restore();
      }
    }
  }
  const pane = (x: number, y: number, w: number, h: number, on: boolean, bars = true) => {
    c.fillStyle = on ? lit : glow ? "#000" : "#2b3544";
    c.fillRect(x, y, w, h);
    c.fillStyle = glow ? "#000" : "#f3ead6";
    if (bars) { c.fillRect(x + w / 2 - 2.5, y, 5, h); c.fillRect(x, y + h * 0.42, w, 5); }
  };
  if (cell === "cieca") return;
  if (cell === "nicchia") {
    // Uno stemma murato.
    if (glow) return;
    c.fillStyle = trim; c.beginPath(); c.moveTo(94, 70); c.lineTo(162, 70); c.lineTo(162, 120); c.quadraticCurveTo(160, 158, 128, 172); c.quadraticCurveTo(96, 158, 94, 120); c.fill();
    c.fillStyle = ["#a8352c", "#2f5f8d", "#3f6b3b"][seed % 3]; c.beginPath(); c.moveTo(102, 78); c.lineTo(154, 78); c.lineTo(154, 120); c.quadraticCurveTo(152, 150, 128, 162); c.quadraticCurveTo(104, 150, 102, 120); c.fill();
    c.fillStyle = "#e8c15a"; c.fillRect(102, 106, 52, 11);
    return;
  }
  if (!ground) {
    const on = cell === "accesa", x = 91, y = 56, w = 74, h = 124;
    if (glow) { if (on) pane(x, y, w, h, true); return; }
    c.fillStyle = trim;
    c.fillRect(x - 10, y - 11, w + 20, h + 14);
    if (wall === "serena") { c.beginPath(); c.moveTo(x - 20, y - 11); c.lineTo(x + w / 2, y - 34); c.lineTo(x + w + 20, y - 11); c.fill(); }
    if (cell === "chiusa") { c.fillStyle = shutter; c.fillRect(x, y, w, h); c.fillStyle = "rgba(0,0,0,.25)"; for (let k = 0; k < 13; k++) c.fillRect(x + 4, y + 4 + k * 9.2, w - 8, 3); c.fillRect(x + w / 2 - 1.5, y, 3, h); }
    else {
      pane(x, y, w, h, on);
      if (wall !== "serena") for (const sx of [x - 45, x + w + 9]) { c.fillStyle = shutter; c.fillRect(sx, y - 5, 36, h + 8); c.fillStyle = "rgba(0,0,0,.25)"; for (let k = 0; k < 13; k++) c.fillRect(sx + 3, y + 2 + k * 9, 30, 3); }
    }
    c.fillStyle = trim;
    c.fillRect(x - 15, y + h + 1, w + 30, 10);
    if (!stone && r() < 0.7) for (let k = 0; k < 20; k++) { c.fillStyle = ["#4f8a3c", "#3f7a34", "#e0474c", "#f2b6c6"][Math.floor(r() * 4)]; c.beginPath(); c.arc(x - 8 + r() * (w + 16), y + h - 3 - r() * 15, 5 + r() * 4, 0, 7); c.fill(); }
    return;
  }
  // Piano terra: arco di pietra, e dentro un portone o una bottega.
  const wide = cell === "portone" ? 46 : 84, spring = cell === "portone" ? 112 : 118, arch = (k: number) => { c.beginPath(); c.moveTo(128 - wide - k, SIZE); c.lineTo(128 - wide - k, spring); c.ellipse(128, spring, wide + k, (wide + k) * (cell === "portone" ? 1 : 0.62), 0, Math.PI, 0); c.lineTo(128 + wide + k, SIZE); c.fill(); };
  if (!glow) { c.fillStyle = trim; arch(13); c.strokeStyle = "rgba(60,40,25,.35)"; c.lineWidth = 2; for (let y = spring; y < SIZE; y += 24) { c.beginPath(); c.moveTo(128 - wide - 13, y); c.lineTo(128 - wide, y); c.moveTo(128 + wide, y); c.lineTo(128 + wide + 13, y); c.stroke(); } }
  if (cell === "portone") {
    if (glow) return;
    c.fillStyle = "#5b3419"; arch(0);
    c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(126, 70, 4, SIZE);
    for (const px of [92, 134]) for (const py of [124, 190]) c.strokeRect(px, py, 30, 52);
    c.fillStyle = "#d9a53c"; c.beginPath(); c.arc(119, 186, 5, 0, 7); c.fill();
    return;
  }
  c.fillStyle = glow ? "#7d5a2b" : "#ffdd9a"; arch(0);
  if (glow) return;
  if (cell === "bottega") {
    c.fillStyle = "#6b4023"; c.fillRect(44, 206, 168, 50);
    for (let i = 0; i < 21; i++) { c.fillStyle = ["#b6472f", "#7c9a3c", "#c98a2e", "#8a5a33", "#8a3b6b"][Math.floor(r() * 5)]; c.beginPath(); c.arc(58 + (i % 7) * 23, 198 - Math.floor(i / 7) * 34, 10, 0, 7); c.fill(); }
  } else {
    c.fillStyle = "#4a3220"; c.fillRect(124, 60, 8, 196); c.fillRect(44, 150, 168, 7);
    c.fillStyle = "#3a4d3a"; for (let i = 0; i < 12; i++) c.fillRect(52 + i * 13 + (i > 5 ? 10 : 0), 116, 7, 34);
    c.fillStyle = "#7d2f35"; for (let i = 0; i < 12; i++) c.fillRect(52 + i * 13 + (i > 5 ? 10 : 0), 222, 7, 34);
  }
  for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? "#f4ead2" : cloth; c.fillRect(38 + i * 20, 66, 20.3, 34); c.beginPath(); c.arc(48 + i * 20, 100, 10, 0, Math.PI); c.fill(); }
}
