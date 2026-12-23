// Stampe di vecchie_giacche.py, disegnate da codice: node disegna.mjs [nome …]
import { createRequire } from "node:module";
const sharp = createRequire(new URL("../../../../../bestia-web/package.json", import.meta.url))("sharp");
const out = new URL(".", import.meta.url).pathname.slice(1);
const want = process.argv.slice(2);
const svg = (w, h, body, defs = "") => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`);
const D = {};

// Gessato: una riga chiara per ripetizione.
D.gessato = () => sharp(svg(128, 32, `<rect width="128" height="32" fill="#2b2c35"/><rect x="59" width="10" height="32" fill="#8d8c9b"/><rect x="61" width="6" height="32" fill="#a3a2b1"/>`)).png().toFile(out + "stampa_gessato.png");

// Cravatta: righe per ripetizione (azzurra, verde, arancio) su blu.
D.cravatta = () => sharp(svg(32, 512, `<rect width="32" height="512" fill="#1f2a4a"/>` + [[60, "#6fa9d6"], [230, "#2f8a45"], [400, "#e0652a"]].map(([y, c]) => `<rect y="${y}" width="32" height="30" fill="${c}"/>`).join(""))).png().toFile(out + "stampa_cravatta.png");

// Livello 2D a piena misura (solo lettura) come pixel RGBA.
const LAYERS = "C:/Users/matte/bestia-dietro/avatar-pipeline/output/layers/";
async function layer(path, left, top, width, height) {
  const { data } = await sharp(LAYERS + path).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: width, h: height, at: (x, y) => { const i = (Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; } };
}
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function ramp(stops, t) {
  if (t <= stops[0][0]) return hex(stops[0][1]);
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const k = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]), a = hex(stops[i - 1][1]), b = hex(stops[i][1]); return a.map((v, j) => v + (b[j] - v) * k); }
  return hex(stops.at(-1)[1]);
}

// Bella Gianda: dalla macchia 2D si prende solo la sagoma (senza cordini); arcobaleno e lettere sono ridisegnati.
D.bellagianda = async () => {
  const X = 690, Y = 1470, W = 660, H = 640, src = await layer("outfit/outfit_bellagianda.png", X, Y, W, 2048 - Y);
  const on = (x, y) => Math.max(...src.at(x, y).slice(0, 3)) > 78;
  const m = Buffer.alloc(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v;
    const cord = y + Y < 1796 ? [919, 1131].find((c) => Math.abs(x + X - c) < 21) : 0;
    if (y >= src.h - 6) { // sotto il taglio dell'immagine: le gocce finiscono a punta
      const d = y - (src.h - 6), run = 14 + 22 * Math.abs(Math.sin(x * 0.045)) ** 3;
      v = on(x, src.h - 7) && d < run && on(x - Math.round(d * 0.25), src.h - 7) && on(x + Math.round(d * 0.25), src.h - 7);
    } else v = cord ? on(cord - 22 - X, y) && on(cord + 22 - X, y) : on(x, y);
    m[y * W + x] = v && y > 14 ? 255 : 0;
  }
  const alpha = await sharp(m, { raw: { width: W, height: H, channels: 1 } }).median(5).blur(1.1).raw().toBuffer();
  // Dove passavano i cordini il contorno si arrotonda: niente gradini.
  const soft = await sharp(m, { raw: { width: W, height: H, channels: 1 } }).blur(9).raw().toBuffer();
  const ch = alpha.length / (W * H), px = Buffer.alloc(W * H * 4);
  const R = [[-215, "#f3ea1c"], [-190, "#b9dd1e"], [-165, "#4fc12c"], [-135, "#2fc0b0"], [-105, "#2f9fe0"], [-78, "#4a62d8"], [-58, "#9a3fc4"], [-38, "#e0249a"], [-14, "#ee1f3c"], [30, "#f2502a"], [70, "#f7941d"]];
  for (let i = 0; i < W * H; i++) {
    const cx = ((i % W) + X - 324) / 1.75, cy = (Math.floor(i / W) + Y - 1068) / 1.75;
    const near = Math.min(...[919, 1131].map((q) => Math.abs((i % W) + X - q))), k2 = Math.floor(i / W) + Y < 1800 ? step(34, 22, near) : 0;
    const al = alpha[i * ch] * (1 - k2) + soft[i * ch] * k2;
    const c = ramp(R, 0.55 * cx - 0.83 * cy);
    c.forEach((v, j) => (px[i * 4 + j] = v)); px[i * 4 + 3] = Math.round(step(90, 165, al) * 255);
  }
  const L = ["M100,90 L155,72 C225,60 262,85 262,130 C262,160 245,178 230,185 C258,195 264,225 255,250 C245,290 200,305 160,305 C130,305 100,298 92,290 Z M160,118 L160,165 C205,160 205,112 160,118 Z M160,230 L160,262 C200,258 198,226 160,230 Z",
    "M272,85 L415,72 L412,130 L340,135 L340,155 L408,153 L405,208 L338,212 L338,235 L415,232 L410,292 C360,300 310,300 280,290 Z", "M432,75 L495,65 L487,185 L560,182 L555,268 L430,288 Z", "M575,65 L640,50 L632,175 L705,172 L703,255 L580,275 Z",
    "M770,70 L848,64 L893,255 L830,285 L815,232 L785,232 L768,272 L710,235 Z M802,140 L788,186 L814,186 Z",
    "M182,340 C100,320 18,385 18,470 C18,545 75,580 178,548 L184,430 L108,428 L108,480 L128,482 L126,505 C100,512 82,490 85,455 C88,420 120,395 180,400 Z", "M202,342 a33,31 0 1 0 66,0 a33,31 0 1 0 -66,0 Z M190,388 L262,385 L262,545 L195,552 Z",
    "M318,338 L395,336 L445,515 L380,552 L362,500 L333,500 L318,545 L266,515 Z M352,400 L338,447 L368,447 Z", "M470,340 L525,335 L560,440 L562,330 L620,322 L605,530 L560,548 L515,440 L510,540 L447,520 Z",
    "M632,325 C740,295 785,360 782,430 C778,510 720,540 625,532 Z M692,382 L686,450 C730,446 732,376 692,382 Z", "M835,340 L912,345 L955,540 L905,568 L880,515 L850,515 L838,550 L782,505 Z M862,405 L846,457 L880,457 Z"].map((d) => `<path fill-rule="evenodd" d="${d}"/>`).join("");
  const k = 360 / 1000, text = svg(W, H, `<g transform="translate(${850 - X} ${1720 - Y}) scale(${k})"><g transform="translate(-13 9)" fill="#121013" stroke="#121013" stroke-width="15" stroke-linejoin="round">${L}</g><g fill="#121013" stroke="#121013" stroke-width="12" stroke-linejoin="round">${L}</g><g fill="#f7f4f8">${L}</g></g>`);
  await sharp(px, { raw: { width: W, height: H, channels: 4 } }).composite([{ input: text }]).png().toFile(out + "bellagianda.png");
};

// Cortona Camucia: marchio e scritte bianche, stemma e scritta arancio, ritagliati per colore; misure del livello 2D.
D.cortona = async () => {
  const X = 560, Y = 1440, W = 920, H = 330, k = 2, s = await sharp(LAYERS + "outfit/outfit_cortona_camucia.png").extract({ left: X, top: Y, width: W, height: H }).removeAlpha().resize(W * k, H * k, { kernel: "lanczos3" }).raw().toBuffer();
  const px = Buffer.alloc(W * H * k * k * 4);
  // Scudo (coordinate del livello): sagoma chiusa.
  const sc = [[1323, 1486], [1378, 1480], [1437, 1491], [1445, 1545], [1436, 1580], [1417, 1612], [1389, 1639], [1361, 1612], [1343, 1580], [1332, 1545]];
  const inside = (x, y) => { let r = false; sc.forEach(([ax, ay], i) => { const [bx, by] = sc[(i + 1) % sc.length]; if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) r = !r; }); return r; };
  for (let i = 0; i < W * H * k * k; i++) {
    const x = (i % (W * k)) / k + X, y = Math.floor(i / (W * k)) / k + Y, [r, g, b] = [s[i * 3], s[i * 3 + 1], s[i * 3 + 2]];
    let c = [r, g, b], a = 0;
    if (inside(x, y)) a = 1;
    else if (x < 1000) { a = x < 880 ? step(120, 190, Math.min(r, g, b)) : 0; c = hex("#f4f1f5"); }
    else if (y > 1645) { a = step(90, 170, r) * step(20, 60, r - b); c = hex("#f0702a"); }
    c.forEach((v, j) => (px[i * 4 + j] = v)); px[i * 4 + 3] = Math.round(a * 255);
  }
  const bordo = svg(W * k, H * k, `<polygon points="${sc.map(([x, y]) => `${(x - X) * k},${(y - Y) * k}`).join(" ")}" fill="none" stroke="#a63c4c" stroke-width="9" stroke-linejoin="round"/>`);
  await sharp(px, { raw: { width: W * k, height: H * k, channels: 4 } }).composite([{ input: bordo }]).png().toFile(out + "cortona.png");
};

// ---- Giorno dei morti: ricamo ridisegnato (misure in mm)
const NERO = "#1a181d", CREMA = "#f3e4c6", BLU = "#2f86c9", ARA = "#f07a1e", GIA = "#f7b92e", ROS = "#d92f2f", VER = "#4a9a35", TUR = "#36b5b0", FUC = "#d6337c";
const g = (x, y, body, rot = 0, k = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${body}</g>`;
const ell = (cx, cy, rx, ry, f, rot = 0) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${f}" transform="rotate(${rot} ${cx} ${cy})"/>`;
const giro = (n, f) => Array.from({ length: n }, (_, i) => f((360 / n) * i, i)).join("");
let DENSO = 1; // quanto sono grandi fiori e rami
const fiore = (R, c1 = ARA, c2 = "#d9500f") => `<g transform="scale(${DENSO})">` + [[1, 12, c2], [0.86, 12, c1], [0.62, 10, c2], [0.5, 9, c1]].map(([k, n, c], j) => giro(n, (a) => `<ellipse cx="0" cy="${-R * k * 0.68}" rx="${R * 0.24 * (0.6 + k * 0.4)}" ry="${R * k * 0.36}" fill="${c}" transform="rotate(${a + j * 13})"/>`)).join("") + `<circle r="${R * 0.2}" fill="${GIA}"/></g>`;
const foglia = (l, w, c) => `<path d="M0,0 C${w},${-l * 0.35} ${w * 0.7},${-l * 0.8} 0,${-l} C${-w * 0.7},${-l * 0.8} ${-w},${-l * 0.35} 0,0Z" fill="${c}"/>`;
const ramo = (L, cs = [VER, TUR, ROS, GIA], s = 1) => `<g transform="scale(${DENSO})"><path d="M0,0 C${8 * s},${-L * 0.35} ${-6 * s},${-L * 0.6} ${5 * s},${-L}" fill="none" stroke="${VER}" stroke-width="1.7" stroke-linecap="round"/>` + [0.18, 0.36, 0.54, 0.72, 0.9].map((t, i) => g(3 * s * Math.sin(t * 6), -L * t, foglia(11 - i, 3.4, cs[i % cs.length]), (i % 2 ? 58 : -58) * s)).join("") + g(5 * s, -L, foglia(9, 3, cs[1]), 8 * s) + `</g>`;
const ricciolo = (c, k = 1, s = 1) => `<path transform="scale(${s * k} ${k})" d="M0,0 C2,-10 14,-12 14,-3 C14,4 5,4 6,-2" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
const razzo = (R) => giro(16, (a, i) => { const c = [ROS, ARA, TUR, GIA, BLU, FUC][i % 6], r = R * (i % 2 ? 0.72 : 1); return `<g transform="rotate(${a})"><line y1="${-R * 0.2}" y2="${-r * 0.82}" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/><circle cy="${-r * 0.97}" r="1.2" fill="${c}"/></g>`; }) + `<circle r="1.8" fill="${GIA}"/>`;
const nappe = (w, n) => `<rect x="${-w / 2}" y="-2" width="${w}" height="4.2" rx="1.6" fill="${BLU}"/>` + Array.from({ length: n }, (_, i) => { const x = -w / 2 + (w * (i + 0.5)) / n, c = [ROS, GIA, TUR, ARA, VER][i % 5]; return `<circle cx="${x}" cy="4.4" r="1.7" fill="${c}"/><path d="M${x - 1.4},5.6 L${x + 1.4},5.6 L${x + 2.6},13 L${x - 2.6},13Z" fill="${c}"/>`; }).join("");
// Osso verticale lungo L, col bordo azzurro e la vena arancio.
const osso = (L, w) => { const h = L / 2, e = w * 1.15, d = `M${-w * 0.55},${-h + e * 1.5} C${-w * 1.9},${-h + e * 1.5} ${-w * 1.9},${-h - e * 0.3} ${-w * 0.8},${-h} C${-w * 0.4},${-h + 0.15 * e} ${-w * 0.2},${-h + e * 0.45} 0,${-h + e * 0.45} C${w * 0.2},${-h + e * 0.45} ${w * 0.4},${-h + 0.15 * e} ${w * 0.8},${-h} C${w * 1.9},${-h - e * 0.3} ${w * 1.9},${-h + e * 1.5} ${w * 0.55},${-h + e * 1.5} L${w * 0.55},${h - e * 1.5} C${w * 1.9},${h - e * 1.5} ${w * 1.9},${h + e * 0.3} ${w * 0.8},${h} C${w * 0.4},${h - 0.15 * e} ${w * 0.2},${h - e * 0.45} 0,${h - e * 0.45} C${-w * 0.2},${h - e * 0.45} ${-w * 0.4},${h - 0.15 * e} ${-w * 0.8},${h} C${-w * 1.9},${h + e * 0.3} ${-w * 1.9},${h - e * 1.5} ${-w * 0.55},${h - e * 1.5}Z`;
  return `<path d="${d}" fill="none" stroke="${BLU}" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="${CREMA}" stroke="${CREMA}" stroke-width="1"/><path d="M0,${-h + e * 1.6} L0,${h - e * 1.6}" stroke="${ARA}" stroke-width="2.4" stroke-linecap="round"/>` + [-1, 1].map((q) => [-1, 1].map((p) => `<circle cx="${p * w * 0.75}" cy="${q * (h - e * 0.75)}" r="${w * 0.28}" fill="${GIA}"/>`).join("")).join(""); };
// Teschio di zucchero, raggio R circa.
const teschio = (R) => { const k = R / 50; return `<g transform="scale(${k})"><path d="M0,-56 C34,-56 52,-34 50,-6 C49,12 40,18 36,24 C35,40 32,54 26,60 C16,66 -16,66 -26,60 C-32,54 -35,40 -36,24 C-40,18 -49,12 -50,-6 C-52,-34 -34,-56 0,-56Z" fill="${CREMA}" stroke="${BLU}" stroke-width="4.5"/>`
  + [-1, 1].map((q) => g(q * 20, -2, giro(10, (a) => ell(0, -13.5, 4.4, 5, [FUC, ARA][(a / 36) % 2], 0).replace("/>", ` />`).replace("<ellipse", `<g transform="rotate(${a})"><ellipse`) + "</g>") + `<circle r="11.5" fill="#241a2b"/><circle r="4" fill="${TUR}"/>`)).join("")
  + `<path d="M0,12 C5,18 8,26 4,28 C2,29 1,26 0,25 C-1,26 -2,29 -4,28 C-8,26 -5,18 0,12Z" fill="#241a2b"/>`
  + `<path d="M-25,42 C-10,48 10,48 25,42" fill="none" stroke="#241a2b" stroke-width="2.6"/>` + [-20, -13, -6.5, 0, 6.5, 13, 20].map((x) => `<path d="M${x},${38 + 2 * (1 - Math.abs(x) / 20) * 1.6} v11" stroke="#241a2b" stroke-width="2.2" stroke-linecap="round"/>`).join("")
  + g(0, -34, fiore(11)) + [-1, 1].map((q) => g(q * 17, -36, foglia(13, 4.5, VER), q * 78) + g(q * 14, -44, foglia(10, 3.6, TUR), q * 50) + `<circle cx="${q * 37}" cy="14" r="3" fill="${ROS}"/><circle cx="${q * 31}" cy="22" r="2.2" fill="${GIA}"/><circle cx="${q * 38}" cy="-22" r="2.6" fill="${VER}"/>`).join("") + g(0, 57, giro(6, (a) => `<g transform="rotate(${a})">${ell(0, -3, 1.6, 2.6, ROS)}</g>`)) + `</g>`; };
const vertebra = (y, k = 1) => g(0, y, `<path d="M-15,-3 C-19,-8 -13,-9 -9,-6 L9,-6 C13,-9 19,-8 15,-3 C13,0 13,2 15,5 C19,9 12,10 8,7 L-8,7 C-12,10 -19,9 -15,5 C-13,2 -13,0 -15,-3Z" fill="${CREMA}" stroke="${BLU}" stroke-width="2.6"/>` + ell(-4, 0, 3.4, 1.8, VER, 30) + ell(4, 0, 3.4, 1.8, ROS, -30), 0, k);
const telo = (n, body, fmt = "png") => { const im = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-210 0 420 560" preserveAspectRatio="none"><rect x="-210" width="420" height="560" fill="${NERO}"/>${body}</svg>`)); return im; };
const sotto = (z) => 1360 - z; // quota (mm) -> y del disegno

D.esqueleto = async () => {
  const mir = (f) => [-1, 1].map((q) => `<g transform="scale(${q} 1)">${f}</g>`).join("");
  // Davanti: sopra il ritaglio del 2D ripulito dal nero lucido, sotto (il 2D finisce a z 1,047) il seguito.
  const X = 640, Y = 1296, W = 780, H = 748, src = await layer("outfit/outfit_esqueleto.png", X, Y, W, H), px = Buffer.alloc(W * H * 4), nero = hex(NERO);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [r, gg, b, al] = src.at(x, y), mx = Math.max(r, gg, b), sat = mx - Math.min(r, gg, b), i = (y * W + x) * 4, wx = (x + X - 1024) / 2.6, z = 1701 - (y + Y - 476) / 2.405;
    const lim = z > 1262 ? 150 - (z - 1262) * 0.12 : 139, k = step(48, 92, mx + sat * 0.35) * (al > 250 ? 1 : 0) * step(lim + 4, lim - 3, Math.abs(wx)) * step(1046, 1060, z);
    [r, gg, b].forEach((v, j) => (px[i + j] = nero[j] + (Math.min(255, v * 1.03) - nero[j]) * k)); px[i + 3] = 255;
  }
  const foto = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).resize(Math.round((W / 2.6 / 420) * 1024), Math.round((H / 2.405 / 560) * 1024), { fit: "fill" }).png().toBuffer();
  DENSO = 1.15;
  const giu = mir(g(98, sotto(1048), nappe(70, 9)) + g(98, sotto(985), fiore(15)) + g(74, sotto(965), ramo(34, undefined, 1), -40) + g(122, sotto(965), ramo(34, undefined, -1), 40) + g(82, sotto(930), ricciolo(GIA)) + g(112, sotto(930), ricciolo(BLU, 1, -1)) + g(98, sotto(902), fiore(9, ROS, "#a51f28")) + g(98, sotto(862), nappe(80, 10)) + g(160, sotto(1180), ramo(46, undefined, -1)) + g(172, sotto(1100), fiore(9, FUC, "#a11f5c")) + g(165, sotto(1010), ramo(44, undefined, 1)) + g(170, sotto(930), fiore(11)) + g(168, sotto(862), nappe(56, 7)))
    + [1040, 1012, 984, 956, 928].map((z, i) => vertebra(sotto(z), 0.86 - i * 0.03)).join("") + mir(g(33, sotto(1005), ramo(30, undefined, 1), 10) + g(34, sotto(965), fiore(7)) + g(30, sotto(925), ricciolo(TUR, 0.8)));
  const base = await telo("", giu).png().toBuffer();
  const at = (wx) => Math.round(((wx + 210) / 420) * 1024);
  // Il ritaglio copre solo la sua fascia: più in basso restano i disegni.
  const taglio = await sharp(foto).extract({ left: 0, top: 0, width: Math.round((W / 2.6 / 420) * 1024), height: Math.round(((1360 - 1052) / 560) * 1024) }).toBuffer();
  await sharp(base).composite([{ input: taglio, left: at((X - 1024) / 2.6), top: Math.round(((1360 - (1701 - (Y - 476) / 2.405)) / 560) * 1024) }]).flatten({ background: NERO }).jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toFile(out + "stampa_esq_davanti.jpg");
  // Dietro: teschio, fiori, fuochi, nappe.
  DENSO = 1.32;
  const dietro = g(0, sotto(1165), teschio(62)) + g(0, sotto(1262), fiore(18)) + mir(g(30, sotto(1254), fiore(13, ROS, "#a51f28")) + g(54, sotto(1240), fiore(10)) + g(98, sotto(1262), razzo(27)) + g(70, sotto(1232), foglia(18, 5, VER), 70) + g(92, sotto(1130), ramo(62, undefined, -1), 12) + g(74, sotto(1085), fiore(12, FUC, "#a11f5c")) + g(120, sotto(1170), fiore(10)) + g(48, sotto(1065), ricciolo(GIA, 1.2)) + g(110, sotto(1075), ricciolo(BLU, 1.2, -1)) + g(62, sotto(985), fiore(14)) + g(98, sotto(950), ramo(50, undefined, 1), -20) + g(34, sotto(948), ramo(42, undefined, -1), 25) + g(120, sotto(910), fiore(10, ROS, "#a51f28")) + g(80, sotto(905), ricciolo(TUR, 1.1)) + g(168, sotto(1180), ramo(46, undefined, 1)) + g(176, sotto(1095), fiore(9, FUC, "#a11f5c")) + g(170, sotto(1000), ramo(44, undefined, -1)) + g(168, sotto(930), fiore(11)))
    + g(0, sotto(1040), nappe(150, 19)) + g(0, sotto(955), fiore(17)) + g(0, sotto(908), fiore(9, FUC, "#a11f5c")) + g(0, sotto(862), nappe(440, 54));
  await telo("", dietro).png({ palette: true, colours: 200 }).toFile(out + "stampa_esq_dietro.png");
  // Manica: x = giro (-180..180 gradi, 0 = sopra, negativo = davanti), y = distanza dalla spalla (150..575 mm).
  DENSO = 1.45;
  const S = (deg) => (deg / 360) * 340, Q = (v) => v - 150;
  const m = g(S(-72), Q(262), osso(104, 10)) + g(S(-88), Q(438), osso(112, 7.5)) + g(S(-56), Q(438), osso(108, 6.5)) + g(S(0), Q(222), teschio(20)) + g(S(-20), Q(300), fiore(12)) + g(S(-120), Q(350), fiore(10)) + g(S(-72), Q(350), fiore(12, ROS, "#a51f28"))
    + g(S(-125), Q(300), ramo(52, undefined, 1)) + g(S(-20), Q(385), ramo(52, undefined, -1)) + g(S(-125), Q(500), ramo(56, undefined, -1)) + g(S(-20), Q(500), ramo(56, undefined, 1)) + g(S(-112), Q(226), foglia(16, 5, TUR), -60) + g(S(-30), Q(262), foglia(16, 5, ROS), 60)
    + g(S(40), Q(262), razzo(20)) + g(S(95), Q(300), osso(120, 8.5)) + g(S(50), Q(350), ramo(48, undefined, 1)) + g(S(140), Q(350), ramo(48, undefined, -1)) + g(S(95), Q(400), fiore(13)) + g(S(40), Q(440), fiore(11, FUC, "#a11f5c")) + g(S(150), Q(440), fiore(10, ROS, "#a51f28")) + g(S(95), Q(480), ramo(54, undefined, 1)) + g(S(150), Q(250), fiore(9)) + g(S(-160), Q(420), ricciolo(GIA, 1.3)) + g(S(35), Q(500), ricciolo(BLU, 1.2)) + g(S(-165), Q(250), ricciolo(TUR, 1.3)) + g(0, Q(545), nappe(340, 40));
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="-170 0 340 425" preserveAspectRatio="none"><rect x="-170" width="340" height="425" fill="${NERO}"/>${m}</svg>`)).png({ palette: true, colours: 200 }).toFile(out + "stampa_esq_manica.png");
  DENSO = 1.3;
  // Gamba: x = scarto dal centro della gamba (-90..90 mm, positivo = fuori), y = quota 930..80.
  const Z = (z) => 930 - z;
  const l = g(-2, Z(655), osso(235, 13)) + g(0, Z(480), fiore(20)) + g(-8, Z(285), osso(265, 10)) + g(17, Z(285), osso(240, 5.5)) + g(38, Z(560), ramo(70, undefined, -1)) + g(-38, Z(560), ramo(66, undefined, 1)) + g(40, Z(700), ramo(76, undefined, 1)) + g(-36, Z(720), ramo(60, undefined, -1)) + g(44, Z(745), fiore(11, ROS, "#a51f28")) + g(40, Z(585), fiore(9, FUC, "#a11f5c")) + g(46, Z(400), ramo(76, undefined, -1)) + g(-40, Z(380), ramo(66, undefined, 1)) + g(48, Z(300), fiore(9)) + g(-42, Z(270), fiore(8, ROS, "#a51f28")) + g(48, Z(200), ramo(66, undefined, 1)) + g(-40, Z(180), ramo(56, undefined, -1)) + g(0, Z(122), nappe(190, 20));
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="1024" viewBox="-90 0 180 850" preserveAspectRatio="none"><rect x="-90" width="180" height="850" fill="${NERO}"/>${l}</svg>`)).png({ palette: true, colours: 200 }).toFile(out + "stampa_esq_gamba.png");
  DENSO = 1;
  // Fiocco: righe che escono dal nodo (metà sinistra e destra), 84 x 43 mm per lato.
  const st = [[-90, ROS], [-62, ROS], [-50, GIA], [-36, ARA], [-14, GIA], [-4, ARA], [14, GIA], [26, ROS], [42, ARA], [60, ROS], [90, ROS]];
  const ala = st.slice(0, -1).map(([a, c], i) => { const b = st[i + 1][0], t = (d) => Math.tan((Math.min(88, Math.max(-88, d)) * Math.PI) / 180) * 130; return `<path d="M0,${-6 + 12 * (i / 10)} L130,${t(a)} L130,${t(b)} L0,${-6 + 12 * ((i + 1) / 10)}Z" fill="${c}" stroke="${c}" stroke-width=".4"/>`; }).join("");
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="-86 -44 172 88" preserveAspectRatio="none"><rect x="-86" y="-44" width="172" height="88" fill="${ARA}"/>${ala}<g transform="scale(-1 1)">${ala}</g></svg>`)).png({ palette: true }).toFile(out + "stampa_esq_fiocco.png");
};

// Scialle a fiorellini: ripetizione di 90 mm.
D.scialle = async () => {
  let b = "", k = 7;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  const pts = [];
  for (let t = 0; t < 4000 && pts.length < 40; t++) { const q = [rnd() * 90, rnd() * 90]; if (pts.every((p) => Math.hypot(Math.min(Math.abs(p[0] - q[0]), 90 - Math.abs(p[0] - q[0])), Math.min(Math.abs(p[1] - q[1]), 90 - Math.abs(p[1] - q[1]))) > 11.5)) pts.push(q); }
  pts.forEach(([x, y], i) => { const a = rnd() * 360, f = giro(5, (q) => `<circle cx="0" cy="-2.1" r="1.7" fill="${i % 3 ? "#a8413f" : "#c4685c"}" transform="rotate(${q})"/>`) + `<circle r="1.1" fill="#ecd9b4"/>` + g(3.4, 2.2, foglia(5, 1.5, "#5e5a3c"), 120) + g(-3.2, 2.4, foglia(4.6, 1.4, "#6d6545"), -125) + `<circle cx="1" cy="5.4" r=".8" fill="#8d4a40"/>`;
    for (const dx of [-90, 0, 90]) for (const dy of [-90, 0, 90]) b += g(x + dx, y + dy, f, a); });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 90 90"><rect width="90" height="90" fill="#b89a8c"/>${b}</svg>`)).png({ palette: true, colours: 64 }).toFile(out + "stampa_scialle.png");
};

for (const n of want.length ? want : Object.keys(D)) await D[n]();
