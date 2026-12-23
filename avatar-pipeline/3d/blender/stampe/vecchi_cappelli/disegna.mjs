// Stoffe e paglie dei vecchi cappelli, disegnate da codice: node disegna.mjs [nome …]
import { createRequire } from "node:module";
const sharp = createRequire(new URL("../../../../../bestia-web/package.json", import.meta.url))("sharp");
const out = new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
const vuoi = process.argv.slice(2);
const si = (n) => !vuoi.length || vuoi.includes(n);

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mod = (a, n) => ((a % n) + n) % n;
const ss = (a, b, x) => ((x = Math.min(1, Math.max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
const caso = (x, y, s = 0) => { const k = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return k - Math.floor(k); };
// Rumore che si ripete ogni n celle: la stoffa si affianca senza giunte.
const rumore = (x, y, n, s) => {
  const i = Math.floor(x), j = Math.floor(y), a = ss(0, 1, x - i), b = ss(0, 1, y - j);
  const r = (p, q) => caso(mod(p, n), mod(q, n), s);
  return (r(i, j) * (1 - a) + r(i + 1, j) * a) * (1 - b) + (r(i, j + 1) * (1 - a) + r(i + 1, j + 1) * a) * b;
};
const frattale = (u, v, n, s) => (rumore(u * n, v * n, n, s) + 0.5 * rumore(u * n * 2, v * n * 2, n * 2, s + 1) + 0.25 * rumore(u * n * 4, v * n * 4, n * 4, s + 2)) / 1.75;

async function pittura(nome, w, h, f) {
  if (!si(nome)) return;
  const k = 2, b = Buffer.alloc(w * k * h * k * 3); // doppia misura, poi ridotta: bordi puliti
  for (let y = 0; y < h * k; y++) for (let x = 0; x < w * k; x++) {
    const c = f((x + 0.5) / (w * k), (y + 0.5) / (h * k));
    for (let i = 0; i < 3; i++) b[(y * w * k + x) * 3 + i] = Math.min(255, Math.max(0, c[i]));
  }
  const raw = { raw: { width: w * k, height: h * k, channels: 3 }, limitInputPixels: false };
  await sharp(b, raw).resize(w, h, { kernel: "lanczos3" }).png().toFile(`${out}stampa_${nome}.png`);
}

// Mimetica: quattro tinte a macchie nette e trama fine.
const camo = ["#6d6744", "#90865f", "#503d32", "#48452d"].map(hex);
await pittura("camo", 1024, 1024, (u, v) => {
  const x = u + 0.03 * (frattale(u, v, 8, 9) - 0.5), y = v + 0.03 * (frattale(u, v, 8, 4) - 0.5);
  let c = camo[0];
  if (frattale(x, y, 5, 1) > 0.565) c = camo[1];
  if (frattale(x, y, 5, 21) > 0.56) c = camo[3];
  if (frattale(x, y, 4, 33) > 0.575) c = camo[2];
  const t = Math.sin((u * 150 + v * 150) * 2 * Math.PI) * 0.5 + 0.5;
  return c.map((k) => k * (0.90 + 0.13 * t));
});

// Paglia intrecciata a spina, strisce larghe in diagonale.
await pittura("intreccio", 1024, 1024, (u, v) => {
  const n = 12, a = (u + v) * n, b = (u - v) * n, i = Math.floor(a), j = Math.floor(b);
  const sopra = mod(i + j, 4) < 2; // saia 2/2
  const [lungo, trav, filo, passo] = sopra ? [a, b - j, j, mod(i + j, 4)] : [b, a - i, i, mod(i + j, 4) - 2];
  const q = passo + (sopra ? a - i : b - j); // 0..2 lungo il tratto in vista
  const tondo = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(trav - 0.5) * 2, 3.5)), 0.6);
  const tuffo = ss(0, 0.35, q) * ss(2, 1.65, q);
  const id = mod(filo, 12);
  const fibra = rumore(mod(trav * 9 + id * 17, 256), mod(lungo * 1.5, 24), 24, id) * 0.18 + rumore(trav * 5 + 3, mod(lungo, 24) * 0.6, 512, id + 30) * 0.14;
  let c = mix(hex("#c8842f"), hex("#efc067"), 0.25 + 0.55 * caso(id, sopra ? 1 : 2) * 0.8 + fibra);
  return mix(hex("#7a4a1c"), c, 0.18 + 0.82 * tondo * (0.45 + 0.55 * tuffo));
});

// Treccia di paglia: ogni riga è una treccia a lisca di pesce. Le righe seguono la s, si cuciono una sull'altra.
const treccia = (righe, denti, scuro, base, luce, incl) => (u, v) => {
  const y = v * righe, r = Math.floor(y), t = y - r;
  const lato = t < 0.5 ? 0 : 1, h = lato ? (1 - t) * 2 : t * 2; // 0 al bordo, 1 al centro
  const x = u * denti + (lato ? 0.5 : 0) + h * incl + caso(r, 3) * 7, i = Math.floor(x), f = x - i;
  const foglia = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f - 0.5) * 2, 3)), 0.6);
  const bordo = ss(0, 0.28, h), cuore = 1 - 0.35 * ss(0.8, 1, h);
  const id = caso(mod(i, denti), r, lato);
  const fibra = 0.22 * rumore(f * 6 + id * 90, h * 2, 997, r);
  const c = mix(hex(base), hex(luce), 0.15 + 0.6 * id + fibra);
  return mix(hex(scuro), c, (0.25 + 0.75 * foglia) * (0.35 + 0.65 * bordo) * cuore);
};
await pittura("treccia_chiara", 1024, 1024, treccia(8, 36, "#a07e55", "#d9bd8d", "#f3e2bd", 1.1));
await pittura("treccia_gialla", 1024, 1024, treccia(8, 30, "#93591f", "#dd9c3a", "#f8d078", 1.0));

// Tweed: lisca fitta grigia con bottoncini chiari e scuri.
await pittura("tweed", 1024, 1024, (u, v) => {
  const n = 64, x = u * n, y = v * n, col = Math.floor(x / 4) % 2;
  const d = mod((col ? x : -x) + y * 2, 4) / 4, f = Math.floor(x * 1), g = Math.floor(y * 2);
  const c = d < 0.5 ? hex("#74747b") : hex("#3b3b42");
  const k = 0.80 + 0.32 * caso(f, g) + 0.16 * (frattale(u, v, 6, 3) - 0.5);
  const p = caso(Math.floor(u * 170), Math.floor(v * 170), 7);
  return mix(c, p > 0.985 ? hex("#c4c2c2") : hex("#4d4c53"), p > 0.985 ? 0.55 : 0.22).map((q) => q * k);
});

// Serape: righe a gruppi, sfumate dal bianco al colore, con il filetto nero.
const gruppi = [["#1f7a43", "#e9f1e6"], ["#c3203f", "#f8dfe0"], ["#1f8a49", "#1f8a49"], ["#7d1430", "#f3b9c0"], ["#176b3b", "#f1f4ee"], ["#d02b43", "#d02b43"]];
await pittura("serape", 1024, 256, (u, v) => {
  const x = u * gruppi.length, g = Math.floor(x), f = x - g, [a, b] = gruppi[g].map(hex);
  let c = mix(a, b, Math.pow(1 - Math.abs(Math.floor(f * 11) / 10 * 2 - 1), 1.1));
  if (f < 0.035 || f > 0.965) c = hex("#20181c"); else if (f < 0.075 || f > 0.925) c = hex("#f4efe6");
  return c.map((k) => k * (0.86 + 0.16 * (0.5 + 0.5 * Math.sin(v * 48 * 2 * Math.PI)) + 0.05 * caso(Math.floor(u * 500), Math.floor(v * 48))));
});

// Bandana: metà testa (s = 0 davanti, 1 dietro), specchiata nell'app. t = 0 in cima. Le larghezze si correggono con la circonferenza.
if (si("bandana")) {
  const W = 1024, H = 1024, L = 1.20, A = 0.72; // unità della testa coperte dalla stampa
  const px = W / L, py = H / A;
  const wh = "#eef4ea", gr = "#1d6b38";
  const goccia = (sc, dett = true) => `<g transform="scale(${sc})"><path d="M0,-46 C30,-44 42,-8 24,18 C10,38 -22,38 -30,14 C-37,-8 -16,-20 -6,-10 C2,-22 -4,-38 0,-46Z" fill="${wh}"/><path d="M4,-30 C22,-24 30,-6 18,12 C8,28 -14,28 -21,12 C-25,-2 -14,-8 -5,2 C8,-6 6,-22 4,-30Z" fill="${gr}"/>${dett ? `<path d="M5,-14 l3,7 7,-1 -4,6 5,6 -8,0 -3,7 -4,-6 -7,3 2,-7 -6,-4 7,-2 1,-7 5,4Z" fill="${wh}"/>` : ""}</g>`;
  const fiore = (r) => `<g>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="${-r * 0.62}" rx="${r * 0.36}" ry="${r * 0.42}" transform="rotate(${a})" fill="${wh}"/>`).join("")}<circle r="${r * 0.26}" fill="${gr}"/></g>`;
  // larghezza vera della cupola alla quota t (0 cima … 1 bordo): il motivo si allarga dove il giro è più corto
  const giro = (t) => Math.pow(Math.sin((Math.min(1, t / 0.80) * Math.PI) / 2), 0.8);
  const posto = (s, t, rot, corpo, k = 1) => `<g transform="translate(${s * W},${t * H}) scale(${((k * px) / 850 / giro(t)).toFixed(3)},${((k * py) / 850).toFixed(3)}) rotate(${rot})">${corpo}</g>`;
  // Fascia a V: dal centro davanti, sale ai lati, corre alta e riscende dietro.
  const fascia = (s) => 0.655 - 0.27 * Math.pow(Math.min(1, s / 0.36), 1.0) * (1 - 0.25 * ss(0.2, 0.36, s)) + 0.06 * ss(0.2, 0.36, s) + 0.10 * ss(0.62, 1.02, s);
  const linea = (o) => { let d = ""; for (let i = 0; i <= 80; i++) { const s = i / 80; d += `${i ? "L" : "M"}${(s * W).toFixed(1)},${((fascia(s) + o) * H).toFixed(1)}`; } return d; };
  let g = "";
  // Campo: goccioline sparse.
  for (const [s, t, r] of [[0.0, 0.50, -20], [0.155, 0.40, 25], [0.0, 0.34, 160], [0.30, 0.235, -30], [0.10, 0.20, 40], [0.47, 0.30, 15], [0.62, 0.20, -35], [0.66, 0.40, 160], [0.80, 0.30, 20], [0.90, 0.47, -20], [0.97, 0.22, 30]]) if (t < fascia(s) - 0.07) g += posto(s === 0 ? 0.045 : s, t, r, goccia(0.62));
  // Bordo: due file di filetti con la catena di anelli in mezzo.
  g += `<path d="${linea(0)}L${W},${H}L0,${H}Z" fill="${gr}"/>`;
  for (const [o, w] of [[-0.052, 5], [-0.040, 9], [0.040, 9], [0.052, 5]]) g += `<path d="${linea(o)}" fill="none" stroke="${wh}" stroke-width="${w}"/>`;
  for (let i = 0; i < 52; i++) { const s = (i + 0.5) / 52, d = (fascia(s + 0.004) - fascia(s - 0.004)) * H / (0.008 * W), a = (Math.atan(d) * 180) / Math.PI;
    g += `<g transform="translate(${s * W},${fascia(s) * H}) rotate(${a})"><ellipse rx="8.5" ry="19" fill="none" stroke="${wh}" stroke-width="4.5"/><ellipse rx="2.2" ry="8" fill="${wh}"/></g>`; }
  // Smerlo sotto la catena.
  for (let i = 0; i < 40; i++) { const s = (i + 0.5) / 40; g += `<path d="M${s * W - 12},${(fascia(s) + 0.062) * H} q12,26 24,0" fill="none" stroke="${wh}" stroke-width="4"/><circle cx="${s * W}" cy="${(fascia(s) + 0.090) * H}" r="3.4" fill="${wh}"/>`; }
  // Angoli: goccione con volute, fiori, rametti, puntini.
  const voluta = `<g fill="none" stroke="${wh}" stroke-width="4.5" stroke-linecap="round">${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path transform="rotate(${i * 36 - 100}) translate(0,-62)" d="M0,8 q-2,-14 9,-16 q9,1 5,9"/>`).join("")}</g>`;
  const grande = (k) => `<g transform="scale(${k})">${goccia(1.35)}<path d="M-2,-74 C48,-72 66,-14 38,30 C16,62 -38,60 -52,22" fill="none" stroke="${wh}" stroke-width="4.5"/><path d="M-2,-74 C48,-72 66,-14 38,30 C16,62 -38,60 -52,22" transform="scale(1.12)" fill="none" stroke="${wh}" stroke-width="6" stroke-dasharray="1 11" stroke-linecap="round"/>${voluta}</g>`;
  const foglia = `<g fill="${wh}">${[0, 1, 2, 3, 4].map((i) => `<path transform="translate(0,${-i * 13}) rotate(-48)" d="M0,0 q6,-14 0,-24 q-6,10 0,24Z"/><path transform="translate(0,${-i * 13}) rotate(48)" d="M0,0 q6,-14 0,-24 q-6,10 0,24Z"/>`).join("")}<path d="M0,6 L0,-66" stroke="${wh}" stroke-width="3"/></g>`;
  for (const [s, t, r, c, k] of [[0.245, 0.80, 20, grande(1), 0.92], [0.42, 0.70, -28, grande(1), 1.0], [0.60, 0.76, 24, grande(1), 1.0], [0.80, 0.86, -20, grande(1), 0.95], [0.335, 0.93, 30, foglia, 0.8], [0.155, 0.93, 62, foglia, 0.8], [0.50, 0.915, -30, foglia, 0.85], [0.70, 0.95, 20, foglia, 0.8], [0.345, 0.655, 0, fiore(15), 1], [0.325, 0.80, 0, fiore(16), 1], [0.505, 0.60, 0, fiore(16), 1], [0.515, 0.80, 0, fiore(17), 1], [0.69, 0.70, 0, fiore(16), 1], [0.70, 0.83, 0, fiore(17), 1], [0.19, 0.985, 0, fiore(13), 1], [0.42, 0.90, 0, fiore(17), 1], [0.60, 0.93, 0, fiore(17), 1], [0.255, 0.955, 0, fiore(15), 1], [0.90, 0.95, 0, fiore(16), 1]]) g += posto(s, t, r, c, k);
  let p = "";
  for (let i = 0; i < 900; i++) { const s = caso(i, 1), t = 0.4 + 0.6 * caso(i, 2); if (t > fascia(s) + 0.115) p += `<circle cx="${s * W}" cy="${t * H}" r="2.6"/>`; }
  g = g.replace(/^/, "") + "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${gr}"/><g fill="${wh}" opacity="0.0">${p}</g>${g}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`${out}stampa_bandana.png`);
}
