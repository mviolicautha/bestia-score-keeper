// Prepara le stampe di vecchie_magliette.py dai disegni 2D (figure senza ombre) e quelle disegnate da zero.
//   node prepara.mjs [nome …]
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const sharp = createRequire("C:/Users/matte/bestia-3d/bestia-web/package.json")("sharp");
const D = dirname(fileURLToPath(import.meta.url)), L = "C:/Users/matte/bestia-dietro/avatar-pipeline/output/layers";
const N = 1024, GREY = [180, 179, 183];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Riquadro del logo: 0,366 m, bordo alto a z 1,3075 (come magliette.py) -> pixel del disegno 2D da 2048.
const BOX = { x0: 1024 - 0.183 * 2600, y0: 476 + (1.701 - 1.3075) * 2405, w: 0.366 * 2600, h: 0.366 * 2405 };

async function raw(p) {
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height, at: (x, y) => { x = clamp(Math.round(x), 0, info.width - 1); y = clamp(Math.round(y), 0, info.height - 1); const i = (y * info.width + x) * 4; return [data[i], data[i + 1], data[i + 2], data[i + 3]]; } };
}
async function save(name, f, size = N, h = size) {
  const b = Buffer.alloc(size * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < size; x++) { const c = f(x, y); for (let k = 0; k < 3; k++) b[(y * size + x) * 3 + k] = clamp(Math.round(c[k]), 0, 255); }
  await sharp(b, { raw: { width: size, height: h, channels: 3 } }).png({ compressionLevel: 9 }).toFile(`${D}/stampa_${name}.png`);
}

// Rumore a griglia, ripetibile ogni `per` celle.
function rng(seed) { return (x, y) => { let n = Math.imul(x + 374761 * seed, 668265263) ^ Math.imul(y + 1274126 * seed, 2246822519); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }; }
function noise(seed, per) {
  const r = rng(seed), m = (v) => ((v % per) + per) % per;
  return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), u = smooth(0, 1, x - X), v = smooth(0, 1, y - Y); const a = r(m(X), m(Y)), b = r(m(X + 1), m(Y)), c = r(m(X), m(Y + 1)), d = r(m(X + 1), m(Y + 1)); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; };
}
const fbm = (seed, per, oct = 5) => { const n = Array.from({ length: oct }, (_, i) => noise(seed + i * 7, per * 2 ** i)); return (u, v) => { let s = 0, a = 0.5; for (let i = 0; i < oct; i++, a /= 2) s += n[i](u * per * 2 ** i, v * per * 2 ** i) * a; return s / (1 - 0.5 ** oct); }; };

/** Ombra della stoffa: polinomio di 3° grado per canale sui pixel di fondo (luminosi, poco saturi). */
function shade(im, box) {
  const pts = [];
  for (let y = 4; y < 2036 - box.y0; y += 9) for (let x = 0; x < box.w; x += 9) { const p = im.at(box.x0 + x, box.y0 + y); if (p[3] > 250 && Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) < 42 && p[0] > 105 && p[2] >= p[1]) pts.push([x / box.w * 2 - 1, y / box.h * 2 - 1, p]); }
  const basis = (u, v) => [1, u, v, u * u, u * v, v * v, u * u * u, u * u * v, u * v * v, v * v * v];
  let keep = pts, co;
  for (let it = 0; it < 6; it++) {
    co = [0, 1, 2].map((k) => {
      const n = 10, A = Array.from({ length: n }, () => Array(n + 1).fill(0));
      for (const [u, v, p] of keep) { const b = basis(u, v); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += b[i] * b[j]; A[i][n] += b[i] * p[k]; } }
      for (let i = 0; i < n; i++) A[i][i] += 1e-3;
      for (let i = 0; i < n; i++) { const d = A[i][i]; for (let j = i; j <= n; j++) A[i][j] /= d; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i]; for (let j = i; j <= n; j++) A[r][j] -= f * A[i][j]; } }
      return A.map((r) => r[n]);
    });
    const f = (u, v, k) => basis(u, v).reduce((s, b, i) => s + b * co[k][i], 0);
    keep = pts.filter(([u, v, p]) => { const e = p[1] - f(u, v, 1); return e > -7 && e < 14; });
    if (it === 5) return (x, y) => { const u = x / box.w * 2 - 1, v = y / box.h * 2 - 1; return [0, 1, 2].map((k) => f(u, v, k)); };
  }
}

/** Figura a un inchiostro: conta solo quanto è scuro rispetto alla stoffa. */
async function ink(name, src, color, lo, hi, opt = {}) {
  const im = await raw(src), bg = shade(im, BOX), C = hex(color);
  await save(name, (x, y) => {
    const X = x / N * BOX.w, Y = y / N * BOX.h;
    if (BOX.y0 + Y > 2040 || (opt.test && !opt.test(X + BOX.x0, Y + BOX.y0))) return GREY;
    const p = im.at(BOX.x0 + X, BOX.y0 + Y), b = bg(X, Y), r = p[1] / b[1];
    let a = 1 - smooth(lo, hi, r);
    if (opt.fade) a *= opt.fade(X + BOX.x0, Y + BOX.y0);
    return mix(GREY, C, a);
  });
}

/** Figura a colori: ogni pixel diviso per l'ombra della stoffa. */
async function colour(name, src, test) {
  const im = await raw(src), bg = shade(im, BOX);
  await save(name, (x, y) => {
    const X = x / N * BOX.w, Y = y / N * BOX.h;
    if (BOX.y0 + Y > 2040) return GREY;
    const p = im.at(BOX.x0 + X, BOX.y0 + Y), b = bg(X, Y), q = [0, 1, 2].map((k) => p[k] / b[k]);
    const far = Math.max(...q.map((v) => Math.abs(v - 1)), (Math.max(...q) - Math.min(...q)) * 1.4);
    const a = test(X + BOX.x0, Y + BOX.y0) ? smooth(0.045, 0.13, far) : 0;
    return mix(GREY, q.map((v) => v * 200), a);
  });
}

const JOBS = {
  ce: async () => {
    const f = fbm(5, 14, 5);
    // In fondo il disegno finisce col foglio: si chiude a pennellate, più corte ai lati.
    await ink("ce", `${L}/outfit/outfit_ce.png`, "#17171a", 0.42, 0.62, {
      test: (x, y) => x > 770 && x < 1290 && y > 1490,
      fade: (x, y) => { const e = 2030 - 46 * f(x / 500, 0.3) - Math.abs(x - 1040) * 0.10; return 1 - smooth(e - 3, e + 3, y); },
    });
  },
  tshirt: () => colour("tshirt", `${L}/outfit/outfit_tshirt.png`, (x, y) => x > 790 && x < 1282 && y > 1512 && y < 2032),
  iqos: () => ink("iqos", `${L}/outfit/outfit_tshirt_iqos.png`, "#4a464e", 0.52, 0.86, { test: (x, y) => x > 750 && x < 1300 && y > 1640 && y < 1820 }),
  olianti: () => ink("olianti", `${L}/costume/costume_olianti.png`, "#45434b", 0.52, 0.86, { test: (x, y) => x > 768 && x < 1300 && y > 1470 }),
  bandit: () => save("bandit", (x, y) => { const z = 0.835 + (1 - (y + 0.5) / N) * 0.56, t = (((z - 1.2560) / 0.0615) % 1 + 1) % 1; return t < 0.52 ? hex("#2f2a33") : hex("#e6dfdc"); }, 64, N),
  homeless: async () => {
    // Stoffa lisa: base grigia, aloni bruni, spruzzi scuri, fibra.
    const a = fbm(3, 5), b = fbm(11, 9), c = fbm(23, 60, 3), d = fbm(31, 3), e = fbm(41, 26, 4);
    await save("homeless", (x, y) => {
      const u = x / N, v = y / N;
      let q = mix(hex("#a39d9f"), hex("#8d878a"), smooth(0.35, 0.65, d(u, v)));
      const s = smooth(0.52, 0.70, a(u, v)) * smooth(0.30, 0.62, b(u, v));
      q = mix(q, hex("#6f675b"), s * 0.72);
      q = mix(q, hex("#5a5349"), smooth(0.56, 0.78, b(u + 0.31, v + 0.17)) * 0.6);
      q = mix(q, hex("#4d463f"), smooth(0.70, 0.80, e(u, v)) * smooth(0.45, 0.62, a(u + 0.2, v)) * 0.6);
      const w = ((x & 3) < 2) !== ((y & 3) < 2) ? 1.035 : 0.965;
      return q.map((k) => k * w * (0.93 + 0.14 * c(u, v)));
    });
  },
  tweed: async () => {
    // Spina di pesce: 32 pixel = una lisca.
    const r = rng(9), f = fbm(4, 8, 4), S = 512;
    await save("tweed", (x, y) => {
      const k = Math.floor(x / 16) % 2, t = (y + (k ? x : -x) % 16 + 64) % 8, col = t < 4 ? hex("#55504f") : hex("#322f32");
      const g = 0.86 + 0.30 * r(x >> 1, y >> 1), m = 0.93 + 0.14 * f(x / S, y / S), fleck = r((x >> 1) + 999, y >> 1);
      return (fleck > 0.985 ? hex("#8b8682") : col).map((v) => v * g * m);
    }, S);
  },
  cravatta: async () => {
    // u = largo 7 cm, v = lungo 28 cm: righe sottili a 45° in alternanza verde, rossa, azzurra. La fascia destra (nodo) pende al contrario.
    const W = 256, H = 1024, navy = hex("#27315a"), C = ["#2f8a4d", "#e0402f", "#4f8fc4"].map(hex);
    await save("cravatta", (x, y) => {
      const nodo = y < 200, s = (nodo ? -x : x) * 0.98, p = 104, t = ((-s + y + (nodo ? 330 : 40)) % p + p) % p, i = ((Math.floor((-s + y + (nodo ? 330 : 40)) / p) % 3) + 3) % 3;
      const e = Math.abs(t - 40), w = [6, 8, 6][i];
      const base = navy.map((v) => v * (((x + y) >> 1) % 3 ? 1 : 0.94));
      return mix(base, C[i], 1 - smooth(w - 1.4, w + 1.4, e));
    }, W, H);
  },
  // Metà bassa rosa, metà alta nera.
  palermo: () => save("palermo", (x, y) => hex(y < 32 ? "#26242a" : "#e288b8"), 64),
  stemma: async () => {
    const im = await raw(`${L}/outfit/outfit_palermo.png`), F = { x: 1174, y: 1556, w: 165, h: 212 };
    const o = await sharp(`${L}/outfit/outfit_palermo.png`).extract({ left: F.x, top: F.y, width: F.w, height: F.h }).resize(400, 512, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer();
    await save("stemma", (x, y) => { const i = (Math.min(511, Math.round(y + x * 0.055)) * 400 + x) * 3; return [o[i] * 1.12, o[i + 1] * 1.12, o[i + 2] * 1.1]; }, 400, 512);
  },
  addominali: async () => {
    // Pettorina 1:1 dal disegno (x 0,40 m, z 1,28 -> 0,88); oltre il bordo blu si allunga l'ultimo pixel, sotto è azzurro.
    const im = await raw(`${L}/outfit/outfit_apron_abs.png`), f = fbm(8, 6, 4), blu = hex("#4aa3dc");
    const T = [[1400, 200], [1516, 202], [1645, 239], [1756, 263], [2041, 297], [3000, 400]];
    const half = (Y) => { for (let i = 1; i < T.length; i++) if (Y <= T[i][0]) return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * (Y - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return 400; };
    await save("addominali", (x, y) => {
      const z = 1.28 - y / N * 0.40, Y = Math.max(1524, 476 + (1.701 - z) * 2405), w = half(Y);
      const X = 1024 + clamp((x / N - 0.5) * 0.40 * 2600, -w, w - 2);
      const c = blu.map((v) => v * (0.97 + 0.06 * f(x / N, y / N)));
      return Y > 2036 ? c : im.at(X, Y).slice(0, 3).map((v) => clamp(v * 1.03, 0, 255));
    });
  },
};
const want = process.argv.slice(2);
for (const [k, f] of Object.entries(JOBS)) if (!want.length || want.includes(k)) { await f(); console.log(k); }
