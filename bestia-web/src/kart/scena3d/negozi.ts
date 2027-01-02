/**
 * I negozi veri attorno alla pista: la vetrina secondo quello che vendono, l'insegna sopra la porta, quella a bandiera che si legge
 * arrivando, la tenda. Nomi e posti da OpenStreetMap e da elenchi pubblici; i disegni sono nostri, senza marchi.
 */
import { dice, grain, painted, type Own } from "@/sparatutto/scena3d/batch";

type C = CanvasRenderingContext2D;
type UV = readonly [number, number, number, number];
const GENRES = ["bar", "gelato", "tavola", "forno", "moda", "banca", "farmacia", "edicola", "ferramenta", "bellezza", "casa", "agenzia", "telefoni", "automatico", "alimentari", "bazar", "albergo", "galleria"] as const;
type Genre = (typeof GENRES)[number];
const OF: Record<string, Genre> = {
  bar: "bar", cafe: "bar", ice_cream: "gelato", restaurant: "tavola", bakery: "forno", pastry: "forno", confectionery: "forno", deli: "alimentari", clothes: "moda", shoes: "moda", sewing: "moda", bank: "banca", pharmacy: "farmacia", chemist: "farmacia",
  newsagent: "edicola", tobacco: "edicola", stationery: "edicola", hardware: "ferramenta", hairdresser: "bellezza", beauty: "bellezza", massage: "bellezza", cosmetics: "bellezza", furniture: "casa", houseware: "casa", estate_agent: "agenzia", travel_agency: "agenzia", telecommunication: "telefoni", vending_machine: "automatico",
  hotel: "albergo", conference_centre: "albergo", gallery: "galleria", convenience: "alimentari",
};
export const genreOf = (kind: string): Genre => OF[kind] ?? "bazar";
/** Fondo e scritta dell'insegna. */
const INK: Record<Genre, readonly [string, string]> = {
  bar: ["#4a2418", "#ffe3b0"], gelato: ["#f4bfd0", "#7a2a4a"], tavola: ["#8d2f2b", "#fff3da"], forno: ["#c07f26", "#fffaf0"], moda: ["#26262f", "#f6ecd4"], banca: ["#1f4a8a", "#ffffff"], farmacia: ["#1d7d44", "#ffffff"], edicola: ["#1b2a5a", "#ffffff"],
  ferramenta: ["#e09a2c", "#2a1a0c"], bellezza: ["#6d3a63", "#ffeaf4"], casa: ["#2f5d50", "#fff3da"], agenzia: ["#2b6ca3", "#ffffff"], telefoni: ["#123f9c", "#ffffff"], automatico: ["#c8362c", "#ffffff"], alimentari: ["#6b7a2a", "#fffbe8"], bazar: ["#3e7a4a", "#fffbe8"],
  albergo: ["#22385e", "#f6e7c0"], galleria: ["#e9e2d3", "#4a2a20"],
};
/** Dove il colore si sa: dalle foto, o perché è quello di sempre. */
const KNOWN: Record<string, readonly [string, string]> = {
  "Banca Popolare di Cortona": ["#0f5f3a", "#dff7e6"], "Intesa Sanpaolo": ["#f6f4ee", "#1f7a3f"], "Acqua & Sapone": ["#1e86c4", "#ffffff"], "Original Marines": ["#14306b", "#ffffff"], "Pizzeria San Lazzaro": ["#1d1e22", "#f4f2ec"], "Simone Del Principe": ["#17171b", "#f4f2ec"],
};
/** Nome, cos'è, x, z. */
export type Shop = readonly [string, string, number, number];
const colorsOf = ([name, kind]: Shop) => KNOWN[name] ?? INK[genreOf(kind)];
const EMBLEM: Record<Genre, string> = { bar: "BAR", gelato: "GELATI", tavola: "CUCINA", forno: "FORNO", moda: "MODA", banca: "BANCA", farmacia: "✚", edicola: "T", ferramenta: "UTENSILI", bellezza: "✂", casa: "CASA", agenzia: "i", telefoni: "TEL", automatico: "24h", alimentari: "TIPICO", bazar: "★", albergo: "HOTEL", galleria: "ARTE" };
const emblemOf = ([name, kind]: Shop) => kind === "newsagent" ? "EDICOLA" : kind === "stationery" ? "UFFICIO" : kind === "hairdresser" ? "✂" : genreOf(kind) === "bellezza" ? "✿" : kind === "conference_centre" ? "CONVEGNI" : kind === "sewing" ? "SARTORIA" : name === "Acqua & Sapone" ? "●" : EMBLEM[genreOf(kind)];

const ROWS = Math.ceil(GENRES.length / 4), cell = (i: number, cols: number, rows: number): UV => { const x = i % cols, y = Math.floor(i / cols), e = 0.002; return [x / cols + e, 1 - (y + 1) / rows + e, (x + 1) / cols - e, 1 - y / rows - e]; };
const CLOTH: Partial<Record<Genre, string>> = { bar: "#7a2f22", gelato: "#d9668c", tavola: "#8d2f2b", forno: "#c07f26", edicola: "#1f3a7a", alimentari: "#5f7a2a", casa: "#2f5d50", ferramenta: "#b8501f" };
const CLOTHS = Object.keys(CLOTH) as Genre[];

/** Scrive un nome su una o più righe, il più grande che ci sta. */
function fit(c: C, text: string, x: number, y: number, w: number, h: number, lines: number, most: number) {
  const words = text.split(" ");
  for (let size = most; size > 12; size -= 2) {
    c.font = `800 ${size}px system-ui, sans-serif`;
    const out: string[] = [];
    for (const word of words) { const last = out[out.length - 1]; if (last !== undefined && c.measureText(`${last} ${word}`).width <= w) out[out.length - 1] = `${last} ${word}`; else out.push(word); }
    if (out.length > lines || out.length * size * 1.08 > h || out.some((t) => c.measureText(t).width > w)) continue;
    out.forEach((t, k) => c.fillText(t, x, y + (k - (out.length - 1) / 2) * size * 1.08));
    return;
  }
}

/** I disegni dei negozi di un paese, e dove stanno dentro la vetrina, l'insegna, la bandiera e la tenda di ognuno. */
export function shopArt(own: Own, shops: readonly Shop[]) {
  // Grandi quanto serve ai negozi che ci sono.
  const up = Math.max(1, Math.ceil(shops.length / 4)), across = Math.max(1, Math.ceil(shops.length / 8));
  const plates = painted(2048, up * 128, (c) => shops.forEach((shop, i) => {
    const [name] = shop, [back, ink] = colorsOf(shop), x = (i % 4) * 512, y = Math.floor(i / 4) * 128;
    c.fillStyle = back; c.fillRect(x, y, 512, 128); c.fillStyle = "rgba(255,255,255,.1)"; c.fillRect(x, y, 512, 44);
    c.strokeStyle = ink; c.lineWidth = 4; c.strokeRect(x + 8, y + 8, 496, 112);
    c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle"; fit(c, name.toLocaleUpperCase("it"), x + 256, y + 67, 466, 100, 2, 78);
  }), own);
  const blades = painted(2048, across * 256, (c) => shops.forEach((shop, i) => {
    const [name] = shop, [back, ink] = colorsOf(shop), x = (i % 8) * 256, y = Math.floor(i / 8) * 256, top = emblemOf(shop);
    c.fillStyle = back; c.fillRect(x, y, 256, 256); c.fillStyle = ink; c.fillRect(x + 8, y + 8, 240, 84);
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = back; fit(c, top, x + 128, y + 54, 220, 90, 1, 72);
    c.fillStyle = ink; fit(c, name.toLocaleUpperCase("it"), x + 128, y + 174, 232, 150, 3, 62);
    c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(x + 6, y + 6, 244, 244);
  }), own);
  const windows = painted(2048, ROWS * 320, (c) => GENRES.forEach((g, i) => { c.save(); c.beginPath(); c.rect((i % 4) * 512, Math.floor(i / 4) * 320, 512, 320); c.clip(); c.translate((i % 4) * 512, Math.floor(i / 4) * 320); front(c, g, i); c.restore(); }), own);
  const cloth = painted(256, CLOTHS.length * 64, (c) => CLOTHS.forEach((g, k) => { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? "#f6ecd4" : CLOTH[g]!; c.fillRect(i * 16, k * 64, 16, 64); } c.fillStyle = "rgba(0,0,0,.14)"; c.fillRect(0, k * 64 + 48, 256, 16); }), own);
  return {
    plates, blades, windows, cloth,
    frontOf: (i: number) => cell(GENRES.indexOf(genreOf(shops[i][1])), 4, ROWS),
    plateOf: (i: number) => cell(i, 4, up),
    bladeOf: (i: number) => cell(i, 8, across),
    /** La tenda: solo dove di solito c'è. */
    clothOf: (i: number): UV | null => { const k = CLOTHS.indexOf(genreOf(shops[i][1])); return k < 0 || i % 4 === 3 ? null : [0, 1 - (k + 0.96) / CLOTHS.length, 1, 1 - (k + 0.04) / CLOTHS.length]; },
  };
}

/** Una vetrina intera, 512 × 320: la porta a destra, la merce dietro al vetro. */
function front(c: C, g: Genre, seed: number) {
  const r = dice(seed * 71 + 5), W = 512, H = 320, [back] = INK[g], pick = (list: readonly string[]) => list[Math.floor(r() * list.length)];
  const rect = (color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const disc = (color: string, x: number, y: number, k: number) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, k, 0, 7); c.fill(); };
  const write = (t: string, x: number, y: number, w: number, size: number, color: string) => { c.fillStyle = color; c.textAlign = "center"; c.textBaseline = "middle"; fit(c, t, x, y, w, size * 1.2, 1, size); };
  const wood = g === "tavola" || g === "forno" || g === "alimentari" || g === "bar", frame = wood ? "#5b3a22" : g === "banca" || g === "telefoni" ? "#8f979f" : g === "moda" || g === "bellezza" ? "#23232a" : "#4f5a5c";
  rect("#cfc2a8", 0, 0, W, H); grain(c, W, H, seed + 40, 90, 0.06, 0.06); rect("#a99c86", 0, H - 26, W, 26);
  rect(frame, 10, 6, W - 20, H - 6);
  const glass = c.createLinearGradient(0, 10, 0, H); glass.addColorStop(0, g === "banca" || g === "farmacia" || g === "telefoni" ? "#e6f1f2" : "#ffe9b8"); glass.addColorStop(1, g === "banca" || g === "telefoni" ? "#a8bcc4" : "#dcae6a");
  c.fillStyle = glass; c.fillRect(22, 16, 320, H - 50); c.fillRect(366, 16, 124, H - 20);
  const shelf = (y: number, each: number, draw: (x: number) => void) => { rect("#8a6a48", 24, y, 316, 5); for (let x = 34; x < 332; x += each) draw(x); };
  if (g === "bar") {
    for (const y of [70, 118]) shelf(y, 15, (x) => { const k = 20 + r() * 16; rect(pick(["#2f5d3a", "#7a2f22", "#c98a2e", "#e9dcc0", "#31568f"]), x, y - k, 8, k); rect("#3a2414", x + 2, y - k - 7, 4, 8); });
    rect("#6b3f22", 24, 196, 316, 90); rect("#3a2214", 24, 190, 316, 10); rect("#b9bec4", 60, 146, 84, 46); rect("#3a3d40", 68, 156, 68, 12); for (let i = 0; i < 5; i++) { disc("#fff8ea", 176 + i * 30, 184, 7); rect("#d9c49a", 168 + i * 30, 188, 16, 3); }
  } else if (g === "gelato") {
    rect("#f8e6ec", 24, 180, 316, 106); for (let i = 0; i < 9; i++) for (const y of [188, 214]) disc(pick(["#f6ecd4", "#7a4a2a", "#9ccf9a", "#f2a0b4", "#f2d06a", "#c98fc0", "#8a2f3a"]), 48 + i * 34, y, 17);
    for (const [x, a] of [[80, "#f2a0b4"], [180, "#f6ecd4"], [280, "#9ccf9a"]] as const) { c.fillStyle = "#d9a25a"; c.beginPath(); c.moveTo(x - 24, 86); c.lineTo(x + 24, 86); c.lineTo(x, 158); c.fill(); disc(a, x - 12, 76, 20); disc("#7a4a2a", x + 13, 74, 20); disc("#f2d06a", x, 54, 20); }
  } else if (g === "tavola") {
    for (let i = 0; i < 2; i++) { const x = 100 + i * 150; c.fillStyle = "#b8352c"; c.fillRect(x - 56, 200, 112, 60); for (let k = 0; k < 14; k++) for (let j = 0; j < 7; j++) if ((k + j) % 2) rect("#fff8ea", x - 56 + k * 8, 200 + j * 8.5, 8, 8.5); rect("#5b3419", x - 44, 260, 8, 28); rect("#5b3419", x + 36, 260, 8, 28); disc("#fff8ea", x, 196, 12); rect("#7a2030", x + 24, 168, 9, 32); disc("#ffd68a", x, 66, 18); rect("#3a2414", x - 1, 16, 3, 34); }
    c.fillStyle = "rgba(255,250,235,.85)"; c.fillRect(24, 110, 316, 40); write("PRANZO · CENA", 182, 131, 290, 26, back);
  } else if (g === "forno") {
    for (const y of [92, 148, 204]) shelf(y, 36, (x) => { c.fillStyle = pick(["#c98a3e", "#b5742c", "#e0aa5c", "#8f5522"]); c.beginPath(); c.ellipse(x + 12, y - 11, 16, 11, 0, 0, 7); c.fill(); c.strokeStyle = "rgba(255,240,210,.7)"; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + 4, y - 15); c.lineTo(x + 10, y - 7); c.moveTo(x + 13, y - 16); c.lineTo(x + 19, y - 8); c.stroke(); });
    for (let i = 0; i < 6; i++) { rect("#fff8ea", 44 + i * 50, 244, 36, 20); disc(pick(["#f2a0b4", "#7a4a2a", "#f2d06a"]), 62 + i * 50, 242, 12); disc("#cf3a2e", 62 + i * 50, 229, 4); }
  } else if (g === "moda") {
    for (let i = 0; i < 4; i++) { const x = 66 + i * 78, color = pick(["#8d2f2b", "#31568f", "#e9dcc0", "#2f5d50", "#c98a2e", "#6d3a63"]); disc("#e8cfae", x, 72, 13); rect("#e8cfae", x - 4, 82, 8, 12); c.fillStyle = color; c.beginPath(); c.moveTo(x - 24, 94); c.lineTo(x + 24, 94); c.lineTo(x + 18, 158); c.lineTo(x + 30, i % 2 ? 158 : 226); c.lineTo(x - 30, i % 2 ? 158 : 226); c.lineTo(x - 18, 158); c.fill(); if (i % 2) { rect("#2b3350", x - 17, 158, 14, 92); rect("#2b3350", x + 3, 158, 14, 92); } rect("#3a3d40", x - 2, i % 2 ? 250 : 226, 4, i % 2 ? 14 : 38); }
    rect("#6b5a48", 24, 262, 316, 24);
  } else if (g === "banca") {
    rect("#5f737f", 236, 70, 92, 200); rect("#cfe6f2", 250, 88, 64, 44); rect("#23323c", 250, 146, 64, 20); for (let i = 0; i < 12; i++) rect("#e6edf0", 256 + (i % 3) * 19, 178 + Math.floor(i / 3) * 16, 14, 11); write("BANCOMAT", 282, 60, 96, 19, "#1f3a5a");
    for (let i = 0; i < 14; i++) rect("rgba(255,255,255,.55)", 32 + i * 14, 30, 7, 220); rect(back, 24, 150, 200, 34); write("PRESTITI · MUTUI", 124, 168, 188, 20, "#ffffff");
  } else if (g === "farmacia") {
    for (const y of [84, 134, 184, 234]) shelf(y, 19, (x) => { const k = 18 + r() * 16; rect(pick(["#ffffff", "#8fd0b0", "#7ab6e0", "#f2c0cc", "#f2e08a"]), x, y - k, 14, k); rect(pick(["#1d7d44", "#31568f", "#cf3a2e"]), x, y - k * 0.6, 14, 4); });
  } else if (g === "edicola") {
    for (const y of [80, 144, 208, 272]) for (let x = 30; x < 330; x += 33) { rect(pick(["#cf3a2e", "#31568f", "#f2c13a", "#fff8ea", "#2f8a5a", "#e88fb0", "#1c1a1d"]), x, y - 52, 29, 46); rect("#fff8ea", x + 3, y - 48, 23, 8); rect(pick(["#e8cfae", "#9fc4e0", "#f6ecd4"]), x + 5, y - 34, 19, 22); }
  } else if (g === "ferramenta") {
    rect("#d9c8a2", 24, 18, 316, 262); for (let i = 0; i < 9; i++) { const x = 46 + i * 34; rect("#7a4a24", x - 3, 60, 7, 66); if (i % 3 === 0) rect("#7f868c", x - 14, 48, 28, 14); else if (i % 3 === 1) { rect("#9aa1a7", x - 4, 34, 9, 30); disc("#9aa1a7", x, 36, 10); disc("#d9c8a2", x, 32, 5); } else { c.fillStyle = "#aab0b5"; c.beginPath(); c.moveTo(x - 14, 126); c.lineTo(x + 14, 126); c.lineTo(x, 166); c.fill(); } }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { const x = 32 + i * 38, y = 196 + j * 44; rect("#d5d9dc", x, y, 31, 38); rect(pick(["#cf3a2e", "#31568f", "#f2c13a", "#2f8a5a", "#ffffff", "#e0792a"]), x, y + 10, 31, 19); }
  } else if (g === "bellezza") {
    for (let i = 0; i < 2; i++) { const x = 100 + i * 158; rect("#fdf6ec", x - 46, 44, 92, 118); rect("#b9d6e2", x - 38, 52, 76, 102); c.fillStyle = "rgba(255,255,255,.5)"; c.beginPath(); c.moveTo(x - 38, 120); c.lineTo(x + 20, 52); c.lineTo(x + 36, 52); c.lineTo(x - 38, 142); c.fill(); rect("#33333c", x - 26, 190, 52, 46); rect("#33333c", x - 32, 176, 64, 18); rect("#8f979f", x - 4, 236, 8, 34); rect("#8f979f", x - 20, 268, 40, 6); }
    for (let i = 0; i < 9; i++) rect(pick(["#f2a0b4", "#c98fc0", "#f6ecd4", "#9ccf9a"]), 152 + i * 7, 148 - r() * 14, 5, 22);
  } else if (g === "casa") {
    rect("#8d4a3a", 44, 190, 150, 50); rect("#a65a47", 44, 160, 150, 36); rect("#7a3d30", 34, 176, 20, 70); rect("#7a3d30", 184, 176, 20, 70); rect("#f2d06a", 70, 172, 30, 28); rect("#3a2414", 52, 246, 8, 20); rect("#3a2414", 178, 246, 8, 20);
    rect("#7a5230", 226, 210, 96, 9); rect("#7a5230", 234, 219, 7, 50); rect("#7a5230", 308, 219, 7, 50); disc("#2f6b8f", 274, 194, 17); rect("#2f6b8f", 268, 168, 12, 18); for (let i = 0; i < 5; i++) disc(pick(["#cf3a2e", "#f2c13a", "#f2a0b4"]), 258 + i * 8, 158 - (i % 2) * 9, 7);
    rect("#3a3d40", 118, 16, 3, 40); c.fillStyle = "#fff3da"; c.beginPath(); c.moveTo(96, 86); c.lineTo(142, 86); c.lineTo(130, 54); c.lineTo(108, 54); c.fill(); rect("#c9a46a", 232, 62, 84, 62); rect("#8fb8cf", 239, 69, 70, 28); rect("#7c9a3c", 239, 97, 70, 20);
  } else if (g === "agenzia") {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = 34 + i * 61, y = 30 + j * 80; rect("#ffffff", x, y, 54, 70); rect(pick(["#8fb8cf", "#9cc7e6", "#e8b07a"]), x + 4, y + 4, 46, 26); rect(pick(["#c9774a", "#7c9a3c", "#e9dcc0"]), x + 10, y + 16, 30, 14); rect("#31568f", x + 4, y + 36, 40, 5); rect("#a9a295", x + 4, y + 46, 46, 3); rect("#a9a295", x + 4, y + 53, 34, 3); rect("#cf3a2e", x + 28, y + 60, 22, 6); }
  } else if (g === "telefoni") {
    for (const y of [120, 196, 268]) shelf(y, 38, (x) => { rect("#1c1f2a", x, y - 48, 24, 44); rect(pick(["#3f86dd", "#e04a4a", "#57b98a", "#f2c13a"]), x + 2, y - 45, 20, 36); }); rect(back, 24, 20, 316, 40); write("FIBRA · 5G", 182, 41, 290, 28, "#ffffff");
  } else if (g === "automatico") {
    for (let k = 0; k < 3; k++) { const x = 32 + k * 102; rect(["#c8362c", "#2a3350", "#c8362c"][k], x, 30, 94, 246); rect("#fdf1d0", x + 8, 42, 60, 172); for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) rect(pick(["#cf3a2e", "#f2c13a", "#31568f", "#2f8a5a", "#7a4a2a"]), x + 11 + i * 14, 50 + j * 27, 11, 20); rect("#1c1f2a", x + 73, 80, 15, 40); rect("#1c1f2a", x + 8, 228, 60, 26); }
  } else if (g === "alimentari") {
    for (let i = 0; i < 8; i++) { const x = 46 + i * 38; rect("#3a2414", x, 16, 2, 22); if (i % 2) { c.fillStyle = "#8a3a2a"; c.beginPath(); c.ellipse(x, 66, 15, 30, 0.1, 0, 7); c.fill(); rect("#e9d3b0", x - 4, 92, 8, 12); } else for (let k = 0; k < 4; k++) disc("#7a2f22", x, 46 + k * 16, 9); }
    for (const y of [174, 226]) shelf(y, 34, (x) => { if (r() < 0.5) { disc("#e9c46a", x + 12, y - 14, 15); rect("#d9a53c", x - 2, y - 6, 29, 6); } else { rect("#3d5a2a", x + 4, y - 34, 11, 34); rect("#e9dcc0", x + 4, y - 20, 11, 10); } }); for (let i = 0; i < 12; i++) disc(pick(["#cf3a2e", "#e0792a", "#7c9a3c"]), 40 + i * 26, 268, 11);
  } else if (g === "albergo") {
    // L'ingresso con il bancone, le chiavi appese e una lampada.
    rect("#7a3d30", 24, 16, 316, 150); rect("#5b3419", 60, 196, 244, 90); rect("#3a2414", 52, 186, 260, 12); for (let i = 0; i < 12; i++) { const x = 92 + (i % 6) * 32, y = 52 + Math.floor(i / 6) * 44; rect("#3a2414", x - 11, y - 12, 24, 34); disc("#e8c15a", x, y - 2, 5); rect("#e8c15a", x - 1, y, 3, 16); }
    rect("#d9a53c", 250, 152, 5, 34); c.fillStyle = "#fff3da"; c.beginPath(); c.moveTo(230, 156); c.lineTo(276, 156); c.lineTo(266, 128); c.lineTo(240, 128); c.fill(); disc("#d9a53c", 110, 180, 9); write("RECEPTION", 182, 242, 220, 30, "#f6e7c0");
  } else if (g === "galleria") {
    rect("#f4efe4", 24, 16, 316, 270); for (const [x, y, w, h] of [[44, 44, 84, 108], [150, 34, 74, 74], [246, 52, 76, 96], [150, 130, 74, 60]] as const) { rect("#b8862f", x - 6, y - 6, w + 12, h + 12); rect(pick(["#9fc4e0", "#e8c98a", "#d9a08a"]), x, y, w, h); rect(pick(["#7c9a3c", "#c98a2e", "#8a3b2f"]), x, y + h * 0.6, w, h * 0.4); disc(pick(["#fff3da", "#cf3a2e", "#f2c13a"]), x + w * (0.3 + r() * 0.4), y + h * 0.35, 9); }
    rect("#d8cfbe", 250, 200, 62, 86); c.fillStyle = "#8a7a66"; c.beginPath(); c.ellipse(281, 178, 15, 24, 0.2, 0, 7); c.fill();
  } else {
    for (const y of [84, 148, 212, 272]) shelf(y, 30, (x) => { const k = 20 + r() * 26; rect(pick(["#7c9a3c", "#f2e08a", "#2f8a5a", "#e9dcc0", "#c98a2e", "#8fb8cf"]), x, y - k, 22, k); rect("rgba(255,255,255,.5)", x + 4, y - k * 0.65, 14, 7); });
  }
  // La porta, i montanti, i riflessi.
  rect("rgba(70,45,25,.28)", 378, 30, 100, 190); rect(frame, 344, 6, 22, H); rect(frame, 366, 218, 124, 8); rect(frame, 180, 16, 5, H - 50); rect(frame, 22, H - 36, 322, 12); rect("#d9a53c", 376, 150, 6, 46);
  rect("#fff8ea", 404, 84, 52, 26); write("APERTO", 430, 98, 46, 14, "#1d7d44");
  c.fillStyle = "rgba(255,255,255,.17)"; for (const [x, w] of [[40, 46], [110, 16], [396, 30]] as const) { c.beginPath(); c.moveTo(x, H - 36); c.lineTo(x + 96, 16); c.lineTo(x + 96 + w, 16); c.lineTo(x + w, H - 36); c.fill(); }
}
