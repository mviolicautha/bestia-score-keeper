// Stampe dei costumi, disegnate da codice: node disegna.mjs <cartella-uscita>
import { createRequire } from "node:module";
const sharp = createRequire(new URL("../../../../../bestia-web/package.json", import.meta.url))("sharp");
const out = process.argv[2];
const save = (name, w, h, body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)).png().toFile(`${out}/${name}.png`);

// Nastrini della divisa: ogni barra è [x0, x1, y0, y1] nel disegno 118 × 88, con le strisce [colore, larghezza].
const I = [["#1e8f4a", 1], ["#f2efe9", 1], ["#cf2b30", 1]];
const bars = [
  [74, 112, 1, 16, I],
  [37, 74, 18, 33, [["#c92a30", 3], ["#f0ece6", 2], ["#c92a30", 3], ["#f0ece6", 2], ["#c92a30", 3]]],
  [75, 113, 18, 33, [["#1f4fb0", 3], ["#f0ece6", 1.4], ["#c92a30", 1.4], ["#f0ece6", 1.4], ["#1f4fb0", 3]]],
  [0, 38, 36, 51, [["#1e8f4a", 3], ["#c92a30", 2], ["#f0ece6", 2], ["#c92a30", 2], ["#1e8f4a", 3]]],
  [39, 76, 36, 51, [["#1f4fb0", 3], ["#f0ece6", 2], ["#1f4fb0", 2], ["#f0ece6", 2], ["#1f4fb0", 3]]],
  [77, 114, 36, 51, [["#c92a30", 2.2], ["#e2b43a", 5], ["#c92a30", 2.2]]],
  [0, 38, 53, 68, [["#8e2436", 3], ["#e2b43a", 1.5], ["#23489c", 3], ["#e2b43a", 1.5], ["#8e2436", 3]]],
  [39, 77, 53, 68, [["#7fb2dc", 3], ["#f0ece6", 2], ["#39536f", 2], ["#f0ece6", 2], ["#7fb2dc", 3]]],
  [78, 116, 53, 68, [["#1f4fb0", 2], ["#f0c83c", 2], ["#f0ece6", 2.5], ["#f0c83c", 2], ["#1f4fb0", 2]]],
  [1, 40, 71, 87, [["#c92a30", 2], ["#f0ece6", 2], ["#1e8f4a", 2.4], ["#f0ece6", 2], ["#c92a30", 2]]],
  [41, 78, 71, 87, [["#5a3a24", 1]]],
  [79, 117, 71, 87, [["#2348a8", 1]]],
];
const k = 8;
await save("stampa_nastrini", 118 * k, 88 * k, `<rect width="100%" height="100%" fill="#3a3423"/>` + bars.map(([x0, x1, y0, y1, st]) => {
  const tot = st.reduce((a, s) => a + s[1], 0);
  let x = x0 * k;
  return st.map(([c, w]) => { const W = (w / tot) * (x1 - x0) * k; const r = `<rect x="${x}" y="${y0 * k}" width="${W + 1}" height="${(y1 - y0) * k}" fill="${c}"/>`; x += W; return r; }).join("")
    + Array.from({ length: 7 }, (_, i) => `<rect x="${x0 * k}" y="${(y0 + ((i + 0.5) * (y1 - y0)) / 7) * k}" width="${(x1 - x0) * k}" height="2" fill="#000" opacity=".08"/>`).join("");
}).join("")
  + `<g fill="#e9c453" transform="translate(${59.5 * k} ${79 * k})">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="12" ry="22" cy="-22" transform="rotate(${a})"/>`).join("")}</g>`
  + `<ellipse cx="${98 * k}" cy="${79 * k}" rx="95" ry="20" fill="none" stroke="#e9c453" stroke-width="11"/><path d="M${98 * k - 60} ${79 * k}h120" stroke="#e9c453" stroke-width="10"/>`
  + `<rect x="${92 * k}" y="${40 * k}" width="48" height="56" fill="#3b2f1a"/>`);

const serif = `font-family="Times New Roman, Georgia, serif" font-weight="700" text-anchor="middle"`;
await save("stampa_misericordia", 768, 284, `<rect width="768" height="284" fill="#1b2f52"/><rect x="12" y="12" width="744" height="260" rx="10" fill="none" stroke="#33507e" stroke-width="5"/>
<text x="384" y="177" ${serif} font-size="102" fill="#f4e32a">MISERICORDIA</text>`);
await save("stampa_stemma", 768, 768, `<rect width="768" height="768" fill="#dfe6ea"/><path d="M384 70 L716 660 Q730 712 680 716 H88 Q38 712 52 660 Z" fill="#f3e02b" stroke="#2f7f93" stroke-width="20" stroke-linejoin="round"/>
<path d="M360 170h48v90h96v46h-96v270h-48V306h-96v-46h96z" fill="#cf2a24"/>
<g ${serif} fill="#2b6a86"><text x="282" y="565" font-size="165">F</text><text x="498" y="565" font-size="165">M</text><text x="384" y="672" font-size="72">MISERICORDIA</text></g>
<g fill="none" stroke="#2b6a86" stroke-width="9"><circle cx="322" cy="348" r="20"/><circle cx="446" cy="348" r="20"/></g>`);

// Ricamo nero della toga: volute su fondo nero.
const curl = (x, y, s, f) => `<g transform="translate(${x} ${y}) scale(${s * f} ${s})" fill="none" stroke-linecap="round"><path d="M0 60 C-60 40 -70 -40 -10 -50 C36 -56 44 4 6 8 C-18 10 -22 -16 -4 -20" stroke="#4d474b" stroke-width="17"/><path d="M0 60 C-60 40 -70 -40 -10 -50 C36 -56 44 4 6 8 C-18 10 -22 -16 -4 -20" stroke="#6a6266" stroke-width="5"/><path d="M-52 10 q-28 -10 -34 -34 q26 0 34 34z M-30 -40 q-6 -26 12 -42 q14 22 -12 42z M14 60 q34 -4 44 -30 q-32 -4 -44 30z" fill="#554e52"/></g>`;
await save("stampa_ricamo", 256, 1024, `<rect width="256" height="1024" fill="#1d1a1c"/><path d="M14 0V1024M242 0V1024" stroke="#514a4e" stroke-width="9"/>` + Array.from({ length: 6 }, (_, i) => curl(128 + (i % 2 ? 12 : -12), 85 + i * 171, 1.12, i % 2 ? 1 : -1)).join(""));

// Pizzo della cravatta: archetti e fiori traforati.
let lace = `<rect width="1024" height="256" fill="#f6f3f5"/><rect y="6" width="1024" height="12" fill="#cfc8ce"/>`;
for (let i = 0; i < 8; i++) {
  const x = 64 + i * 128;
  lace += `<circle cx="${x}" cy="118" r="50" fill="none" stroke="#b9b0b8" stroke-width="7"/>`;
  for (let a = 0; a < 6; a++) lace += `<ellipse cx="${x}" cy="94" rx="9" ry="17" fill="#b4abb3" transform="rotate(${a * 60} ${x} 118)"/>`;
  for (let a = 0; a < 5; a++) lace += `<circle cx="${x - 48 + a * 24}" cy="${200 + 22 * Math.sin((Math.PI * (a + 0.5)) / 5)}" r="8" fill="#b9b0b8"/>`;
  lace += `<circle cx="${x + 64}" cy="56" r="12" fill="#c3bbc2"/><circle cx="${x + 64}" cy="176" r="10" fill="#c3bbc2"/>`;
}
await save("stampa_pizzo", 1024, 256, lace);
