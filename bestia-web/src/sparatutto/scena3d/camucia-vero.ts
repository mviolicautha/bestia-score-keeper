/**
 * I posti di Camucia che si riconoscono, uno per uno come nelle foto: l'edicola di viale Regina Elena, la rotatoria con le agavi, la villa
 * con l'altana, piazza Sergardi, la chiesa di pietra, la stazione e la casina dell'acqua. Dove stanno lo dice mappe/camucia-vero.ts.
 */
import * as THREE from "three";
import { place, type Solid } from "../arena";
import { ground, HOMES, type Home } from "../mappe/camucia";
import * as V from "../mappe/camucia-vero";
import type { What as YardWhat } from "../mappe/chinon";
import { at, Batch, box, dice, lathe, mesh, painted, upward, type Own } from "./batch";
import type { createTools } from "./chinon";
import type { houseKit } from "./chinon-case";
import { Crown } from "./chinon-verde";
import { grain } from "./piazza";

const { PI, sin, cos, min, hypot, atan2, floor } = Math;
type C = CanvasRenderingContext2D;
type Std = (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type Spot = { x: number; z: number; turn: number };
/** Un posto: si costruisce quando ci si avvicina, e oltre `far` metri non si disegna. */
export interface Site { x: number; z: number; far: number; make: (b: Batch, flat: Batch, leaves: Crown) => void }

const letters = (own: Own, std: Std, text: string, paper: string, ink: string, w = 512, h = 96, font = "bold 60px Arial, sans-serif", glow = 0) => std({ map: painted(w, h, (c) => { c.fillStyle = paper; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.textAlign = "center"; c.textBaseline = "middle"; c.font = font; text.split("\n").forEach((t, i, a) => c.fillText(t, w / 2, (h * (i + 0.5)) / a.length + 3, w - 24)); }, own), roughness: 0.5, ...(glow ? { emissive: ink, emissiveIntensity: glow } : {}) });
/** Conci di pietra serena, come nella chiesa. */
function stones(c: C, W: number, H: number, unit: number, seed: number) {
  const d = dice(seed); c.fillStyle = "#847a66"; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H; ) { const h = unit * (0.7 + d() * 0.5); for (let x = -d() * unit; x < W; ) { const w = unit * (1 + d() * 1.6); c.fillStyle = `hsl(${36 + d() * 8} ${13 + d() * 8}% ${51 + d() * 10}%)`; c.fillRect(x + 1, y + 1, w - 1.6, h - 1.6); x += w; } y += h; }
  grain(c, W, H, seed + 1, 160, 0.05, 0.06);
}
/** La facciata di Cristo Re: il rosone, gli archetti sotto agli spioventi, i due portali con la lunetta. Metri per metri. */
function churchFront(c: C, W: number, H: number) {
  const { wide, eave, side, top, peak, nave } = V.CHURCH, k = W / wide, X = (x: number) => (x + wide / 2) * k, Y = (y: number) => H - y * k, n = nave / 2, w = wide / 2;
  stones(c, W, H, k * 0.27, 7);
  const light = "#aa9d83", dark = "rgba(44,36,26,.45)", strip = (x: number, y0: number, y1: number, wide: number) => { c.fillStyle = light; c.fillRect(X(x - wide / 2), Y(y1), wide * k, (y1 - y0) * k); c.fillStyle = dark; c.fillRect(X(x + wide / 2), Y(y1), 0.05 * k, (y1 - y0) * k); };
  for (const x of [-w + 0.35, -n + 0.35, n - 0.35, w - 0.35]) strip(x, 0, Math.abs(x) < n ? top : eave, 0.7);
  for (const y of [4.1, 6.3]) { c.fillStyle = light; c.fillRect(0, Y(y + 0.13), W, 0.26 * k); c.fillStyle = dark; c.fillRect(0, Y(y - 0.13), W, 0.05 * k); }
  // Gli archetti ciechi seguono la pendenza del tetto.
  const row = (x0: number, y0: number, x1: number, y1: number, m: number) => { for (let i = 0; i < m; i++) { const u = (i + 0.5) / m, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - 0.75, r = (Math.abs(x1 - x0) / m) * 0.36; c.fillStyle = "#7d7159"; c.beginPath(); c.arc(X(x), Y(y), r * k, PI, 0); c.rect(X(x - r), Y(y), 2 * r * k, 0.34 * k); c.fill(); c.strokeStyle = light; c.lineWidth = 0.1 * k; c.beginPath(); c.arc(X(x), Y(y), (r + 0.06) * k, PI, 0); c.stroke(); } };
  row(-n + 0.8, top + 0.2, 0, peak - 0.1, 6); row(0, peak - 0.1, n - 0.8, top + 0.2, 6); row(-w + 0.7, eave + 0.1, -n, side, 5); row(n, side, w - 0.7, eave + 0.1, 5);
  const disc = (x: number, y: number, r: number, ink: string) => { c.fillStyle = ink; c.beginPath(); c.arc(X(x), Y(y), r * k, 0, 7); c.fill(); };
  disc(0, 11.9, 1.45, light); disc(0, 11.9, 1.3, "#857a62"); disc(0, 11.9, 1.08, "#bfcac4");
  c.fillStyle = "rgba(96,130,140,.7)"; c.beginPath(); c.ellipse(X(0), Y(11.9), 0.34 * k, 0.8 * k, 0, 0, 7); c.fill(); c.strokeStyle = "#6c6a5e"; c.lineWidth = 0.05 * k; c.beginPath(); c.moveTo(X(-1.08), Y(11.9)); c.lineTo(X(1.08), Y(11.9)); c.moveTo(X(0), Y(10.82)); c.lineTo(X(0), Y(12.98)); c.stroke();
  const door = (x: number, w: number, h: number, big: boolean) => {
    if (big) { c.fillStyle = light; c.beginPath(); c.moveTo(X(x - 1.9), Y(5.4)); c.lineTo(X(x), Y(8.1)); c.lineTo(X(x + 1.9), Y(5.4)); c.fill(); for (const s of [-1.75, 1.75]) strip(x + s, 0, 6.9, 0.42); }
    c.fillStyle = light; c.beginPath(); c.arc(X(x), Y(h + 0.85), (w / 2 + 0.42) * k, PI, 0); c.fill(); c.fillRect(X(x - w / 2 - 0.42), Y(h + 0.85), (w + 0.84) * k, (h + 0.85) * k);
    c.fillStyle = "#d19a6a"; c.beginPath(); c.arc(X(x), Y(h + 0.85), (w / 2 + 0.1) * k, PI, 0); c.fill(); c.fillStyle = "rgba(240,214,176,.6)"; for (const a of [-0.3, 0.05, 0.38]) { c.beginPath(); c.ellipse(X(x + a * w), Y(h + 1.15), 0.14 * k, 0.3 * k, 0, 0, 7); c.fill(); }
    c.fillStyle = "#4e2c17"; c.fillRect(X(x - w / 2), Y(h), w * k, h * k); c.fillStyle = "#63391e"; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) c.fillRect(X(x - w / 2 + 0.1 + (i * (w - 0.1)) / 4), Y(h - 0.12 - (j * (h - 0.1)) / 5), (w / 4 - 0.1) * k, (h / 5 - 0.12) * k); c.fillStyle = "rgba(20,10,4,.6)"; c.fillRect(X(x) - 2, Y(h), 4, h * k);
  };
  door(0, 2.1, 3.7, true); door(6.45, 1.6, 3, false); door(-6.45, 1.6, 3, false);
  c.fillStyle = dark; c.fillRect(0, Y(0.5), W, 0.05 * k);
}
/** La vetrina dell'agenzia A Viaggi: ciottoli di fiume, spallette di mattoni, infissi rossi e l'architrave di cemento. Metri per metri. */
function agencyFront(c: C, W: number, H: number) {
  const { wide, low } = V.AGENCY, k = W / wide, X = (x: number) => (x + wide / 2) * k, Y = (y: number) => H - (y + low) * k, d = dice(57);
  c.fillStyle = "#8f8678"; c.fillRect(0, 0, W, H);
  for (let y = 0; y < H + 8; y += 0.085 * k) for (let x = -d() * 8; x < W; x += 0.115 * k) { c.fillStyle = `hsl(${30 + d() * 14} ${10 + d() * 14}% ${54 + d() * 24}%)`; c.beginPath(); c.ellipse(x + d() * 3, y + d() * 3, (0.045 + d() * 0.02) * k, (0.033 + d() * 0.014) * k, d() * 3, 0, 7); c.fill(); }
  c.fillStyle = "#a5a19a"; c.fillRect(0, 0, W, Y(2.55)); grain(c, W, H, 58, 120, 0.05, 0.06);
  for (const [x, w, n] of V.AGENCY.doors) {
    for (const s of [-1, 1]) for (let y = 0; y < 2.55 + low; y += 0.075) { c.fillStyle = "#b9aa97"; c.fillRect(X(x + s * (w / 2 + 0.12) - 0.12), Y(y - low + 0.075), 0.24 * k, 0.075 * k); c.fillStyle = `hsl(${14 + d() * 6} ${42 + d() * 12}% ${42 + d() * 9}%)`; c.fillRect(X(x + s * (w / 2 + 0.12) - 0.12), Y(y - low + 0.065), 0.24 * k, 0.055 * k); }
    const g = c.createLinearGradient(X(x - w / 2), Y(2.5), X(x + w / 2), Y(0)); g.addColorStop(0, "#31434a"); g.addColorStop(0.45, "#6f8a90"); g.addColorStop(0.55, "#3b5057"); g.addColorStop(1, "#26343a"); c.fillStyle = g; c.fillRect(X(x - w / 2), Y(2.55), w * k, 2.55 * k);
    // I manifesti dei viaggi dietro al vetro.
    for (let i = 0; i < n; i++) { const a = x - w / 2 + (w * (i + 0.5)) / n; c.fillStyle = `hsl(${[195, 42, 165, 205][i % 4]} 55% 62%)`; c.fillRect(X(a - 0.26), Y(1.75), 0.52 * k, 0.72 * k); c.fillStyle = "rgba(255,255,255,.75)"; c.fillRect(X(a - 0.2), Y(1.68), 0.4 * k, 0.1 * k); }
  }
}

export function createSites(own: Own, std: Std, { kit, tools }: { kit: ReturnType<typeof houseKit>; tools: ReturnType<typeof createTools> }): Site[] {
  const { iron, zinc, white, wood, light, concrete } = tools, home = (x: number, z: number) => HOMES.reduce((a, b) => (hypot(b.x - x, b.z - z) < hypot(a.x - x, a.z - z) ? b : a));
  const green = std({ color: "#1f3a2b", roughness: 0.45, metalness: 0.2 }), cream = std({ color: "#e9e1cc", side: THREE.DoubleSide, roughness: 0.85 }), corten = std({ map: painted(256, 128, (c) => { c.fillStyle = "#7a452b"; c.fillRect(0, 0, 256, 128); grain(c, 256, 128, 71, 200, 0.16, 0.12); }, own), metalness: 0.25, roughness: 0.75 }), soil = std({ color: "#7d6a52" }), black = std({ color: "#1f2122", metalness: 0.3, roughness: 0.5 });
  const agave = std({ color: "#7f9a86", roughness: 0.6, side: THREE.DoubleSide }), cactus = std({ color: "#5d7d4c", roughness: 0.7 }), rock = std({ color: "#b9ad98" }), glass = std({ color: "#9db2ba", roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.42 }), travertine = std({ color: "#ece6da", roughness: 0.6 }), pebble = std({ color: "#a3928a" }), stone = std({ color: "#b3a78f" });
  const masonry = std({ map: painted(512, 512, (c) => stones(c, 512, 512, 34, 21), own, [0.25, 0.25]) }), seated = (o: Spot, y = ground(o.x, o.z)) => (a: number, h: number, b: number, ry = 0, rx = 0, rz = 0) => at(o.x, y, o.z, o.turn).multiply(at(a, h, b, ry, rx, rz));
  const put = (b: Batch, what: YardWhat, o: Spot, w: number, d: number, h: number, look = 0) => tools.put(b, { what, look, shape: "box", x: o.x, z: o.z, turn: o.turn, hx: w / 2, hz: d / 2, base: ground(o.x, o.z), y0: 0, y1: h } as Solid<YardWhat>);

  // --- Le piante grasse: agavi a raggiera, cactus a colonna, sassi ---
  const spiky = (b: Batch, x: number, y: number, z: number, size: number, seed: number) => { const d = dice(seed); for (let i = 0; i < 20; i++) b.add(agave, new THREE.ConeGeometry(0.085 * size, size * (0.8 + d() * 0.4), 4).scale(1, 1, 0.35).translate(0, size * 0.45, 0), at(x, y, z, i * 2.4, 0.25 + (i / 20) * 1.05)); };
  const column = (b: Batch, x: number, y: number, z: number, h: number, seed: number) => { const d = dice(seed); for (const [a, c, k] of [[0, 0, 1], [0.24, 0.1, 0.72], [-0.16, 0.2, 0.55]] as const) { b.add(cactus, new THREE.CylinderGeometry(0.11, 0.13, h * k, 9), at(x + a, y + (h * k) / 2, z + c, d() * 3)); b.add(cactus, new THREE.SphereGeometry(0.11, 9, 6), at(x + a, y + h * k, z + c)); } };
  const garden = (b: Batch, leaves: Crown, spots: readonly (readonly [number, number])[], y: number, seed: number) => { const d = dice(seed); spots.forEach(([x, z], i) => { const k = i % 5; if (k === 0 || k === 3) spiky(b, x, y, z, 0.7 + d() * 0.5, seed + i); else if (k === 1) column(b, x, y, z, 1.1 + d() * 0.9, seed + i); else if (k === 2) { for (let n = 0; n < 3; n++) b.add(rock, new THREE.DodecahedronGeometry(0.2 + d() * 0.2, 0), at(x + d() * 0.6 - 0.3, y + 0.1, z + d() * 0.6 - 0.3, d() * 3, d() * 3)); } else leaves.ball(dice(seed + i * 3 + 1), [x, y + 0.25, z], [0.42, 0.3, 0.42], 22, 0.3); }); };
  /** Il cartello tondo, blu con la freccia bianca. */
  const arrow = std({ map: painted(128, 128, (c) => { c.fillStyle = "#1d5fb4"; c.fillRect(0, 0, 128, 128); c.translate(64, 64); c.rotate(PI / 4); c.fillStyle = "#fff"; c.fillRect(-7, -38, 14, 46); c.beginPath(); c.moveTo(-26, 4); c.lineTo(26, 4); c.lineTo(0, 40); c.fill(); }, own), roughness: 0.4 }), blue = std({ color: "#15489c", roughness: 0.4 });

  // --- L'edicola Ghezzi: chiosco verde scuro, cornice svasata, tende color panna a smerli ---
  const papers = std({ map: painted(1024, 384, (c) => { const d = dice(37); c.fillStyle = "#39443f"; c.fillRect(0, 0, 1024, 384); for (let y = 0; y < 5; y++) for (let x = 0; x < 20; x++) { const X = x * 51 + 4, Y = y * 74 + 8, h = d() * 360; c.fillStyle = `hsl(${h} ${40 + d() * 45}% ${40 + d() * 35}%)`; c.fillRect(X, Y, 43, 62); c.fillStyle = d() < 0.5 ? "#fff" : "#f4d43a"; c.fillRect(X + 4, Y + 4, 35, 9); c.fillStyle = `hsl(${h + 130} 35% ${40 + d() * 30}%)`; c.beginPath(); c.arc(X + 21, Y + 38, 11, 0, 7); c.fill(); } const g = c.createLinearGradient(0, 0, 1024, 384); g.addColorStop(0, "rgba(220,235,240,.34)"); g.addColorStop(0.4, "rgba(220,235,240,.08)"); g.addColorStop(0.6, "rgba(220,235,240,.28)"); g.addColorStop(1, "rgba(220,235,240,.1)"); c.fillStyle = g; c.fillRect(0, 0, 1024, 384); }, own), roughness: 0.25 }), press = letters(own, std, "EDICOLA GHEZZI", "#1f3a2b", "#efe6c8", 1024, 96, "bold 64px Georgia, serif");
  const info = std({ map: painted(300, 560, (c) => { c.fillStyle = "#f4f2ee"; c.fillRect(0, 0, 300, 560); c.fillStyle = "#cf1f35"; c.fillRect(12, 12, 276, 536); c.fillStyle = "#fff"; c.beginPath(); c.roundRect(98, 130, 104, 118, 10); c.fill(); c.fillStyle = "#23405c"; c.textAlign = "center"; c.font = "italic bold 92px Georgia, serif"; c.fillText("i", 152, 222); c.fillStyle = "#fff"; c.font = "bold 32px Arial, sans-serif"; c.fillText("Informazioni", 150, 318); c.fillText("Turistiche", 150, 354); c.font = "18px Arial, sans-serif"; c.fillText("Tourist Information Point", 150, 410, 250); c.font = "bold 24px Arial, sans-serif"; c.fillText("CORTONA", 150, 500); }, own), roughness: 0.5 });
  const kiosk = (b: Batch, flat: Batch) => {
    const { wide: w, deep: d, high: h } = V.KIOSK, L = seated(V.KIOSK, home(V.KIOSK.x, V.KIOSK.z).base + 0.1);
    b.add(green, box(w - 0.3, 0.5, d - 0.3), L(0, 0.2, 0)); b.add(green, box(w - 0.35, h - 0.3, d - 0.35), L(0, h / 2 + 0.05, 0));
    for (const [long, out, ry] of [[d, w / 2, PI / 2], [d, w / 2, -PI / 2], [w, d / 2, 0], [w, d / 2, PI]] as const) {
      const F = (a: number, y: number, c: number, rx = 0) => L(0, 0, 0, ry).multiply(at(a, y, c + out, 0, rx)), n = long > 5 ? 4 : 2;
      for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(long / n - 0.24, 1.75), u = g.attributes.uv; for (let k = 0; k < 4; k++) u.setX(k, (i + u.getX(k)) / 4); flat.add(papers, g, F(((i + 0.5) / n - 0.5) * (long - 0.2), 1.42, -0.16)); }
      for (let i = 0; i <= n; i++) b.add(green, new THREE.CylinderGeometry(0.06, 0.07, h, 10), F((i / n - 0.5) * (long - 0.2), h / 2, -0.1));
      // La cornice si allarga verso l'alto.
      const s = new THREE.Shape(([[-0.3, 0], [0.05, 0], [0.12, 0.16], [0.34, 0.34], [0.42, 0.5], [0.42, 0.6], [-0.3, 0.6]] as const).map(([x, y]) => new THREE.Vector2(x, y)));
      b.add(green, new THREE.ExtrudeGeometry(s, { depth: long + 0.5, bevelEnabled: false }).translate(0, 0, -(long + 0.5) / 2).rotateY(-PI / 2), F(0, h - 0.05, 0));
      // La tenda, con il bordo a smerli.
      const run = 1.15, drop = 0.5; b.add(cream, new THREE.PlaneGeometry(long + 0.3, hypot(run, drop)), F(0, h - 0.1 - drop / 2, run / 2, atan2(drop, run) - PI / 2));
      for (let a = -long / 2; a < long / 2; a += 0.3) flat.add(cream, new THREE.CircleGeometry(0.15, 8, PI, PI), F(a + 0.15, h - 0.1 - drop, run));
      if (long < 5 || ry > 0) flat.add(press, new THREE.PlaneGeometry(min(3.4, long - 0.6), 0.3), F(0, h + 0.3, 0.44));
    }
    b.add(iron, box(w + 0.3, 0.06, d + 0.3), L(0, h + 0.5, 0));
    const T = L(w / 2 + 1, 0, -d / 2 - 0.7, 2.7); b.add(white, box(1.04, 1.94, 0.05), T.clone().multiply(at(0, 1.25, 0))); for (const k of [0, PI]) flat.add(info, new THREE.PlaneGeometry(1, 1.9), T.clone().multiply(at(0, 1.25, 0, k)).multiply(at(0, 0, 0.03))); b.add(green, new THREE.CylinderGeometry(0.1, 0.12, 0.4, 10), T.clone().multiply(at(0, 0.18, 0)));
    for (const k of [-1, 1]) { const M = L(w / 2 + 0.5, 0, 1.2 * k + 1); b.add(iron, box(0.4, 1.5, 0.5), M.clone().multiply(at(0, 0.75, 0))); flat.add(papers, new THREE.PlaneGeometry(0.46, 1.3), M.clone().multiply(at(0.21, 0.8, 0, PI / 2))); }
  };

  // --- L'agenzia A Viaggi, al 91 del viale: la vetrina di ciottoli con le due macine di pietra ---
  const agencyWall = std({ map: painted(1024, 512, (c) => agencyFront(c, 1024, 512), own), roughness: 0.8 }), red = std({ color: "#a3202a", roughness: 0.45 }), agencySign = letters(own, std, "Agenzia A Viaggi", "#f2f1ec", "#1f6b4f", 640, 128, "italic bold 66px Georgia, serif");
  const agency = (b: Batch, flat: Batch) => {
    const { at: [hx, hz], side, wide, low, shift, doors } = V.AGENCY, h = home(hx, hz), L0 = seated(V.onSide([...h.at[side], ...h.at[(side + 1) % h.at.length]]), h.zero ?? h.base), L = (a: number, y: number, c: number, rx = 0) => L0(a + shift, y, c, 0, rx), high = wide / 2;
    b.add(stone, box(wide, high, 0.2), L(0, high / 2 - low, 0.1)); flat.add(agencyWall, new THREE.PlaneGeometry(wide, high), L(0, high / 2 - low, 0.206));
    for (const [x, w, n] of doors) { for (let i = 0; i <= n; i++) b.add(red, box(0.08, 2.5, 0.07), L(x - w / 2 + 0.04 + ((w - 0.08) * i) / n, 1.25, 0.235)); for (const y of [0.1, 2.02, 2.5]) b.add(red, box(w, y < 1 ? 0.2 : 0.09, 0.07), L(x, y, 0.235)); }
    for (const x of V.AGENCY.mills) { b.add(pebble, new THREE.CylinderGeometry(0.52, 0.52, 0.16, 28), L(x, 0.45, 0.29, PI / 2)); b.add(black, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14), L(x, 0.45, 0.375, PI / 2)); }
    b.add(red, box(3, 0.6, 0.06), L(doors[0][0], 2.95, 0.24)); flat.add(agencySign, new THREE.PlaneGeometry(2.9, 0.5), L(doors[0][0], 2.95, 0.276));
  };

  // --- Viale Regina Elena: panchine, fioriere, la targa della via ---
  const street = letters(own, std, "VIALE\nREGINA ELENA", "#f1efe8", "#25282c", 512, 200, "bold 62px Georgia, serif");
  const avenue = (b: Batch, flat: Batch, leaves: Crown) => {
    for (const o of V.BENCHES) put(b, "panchina", o, 1.8, 0.6, 0.85);
    V.POTS.forEach(([x, z], i) => { const y = ground(x, z); b.add(pebble, lathe([[0.46, 0], [0.62, 0.1], [0.74, 0.34], [0.72, 0.54], [0.66, 0.62], [0.56, 0.6], [0.54, 0.46]], 22), at(x, y, z)); b.add(soil, new THREE.CircleGeometry(0.55, 16).rotateX(-PI / 2), at(x, y + 0.48, z)); if (i % 4 !== 1) leaves.ball(dice(i * 5 + 3), [x, y + 0.72, z], [0.46, 0.3, 0.46], 26, 0.32); });
    for (const o of [{ ...V.along(305, -7.6) }, { ...V.along(4, 5.6) }]) { const L = seated({ ...o, turn: o.turn + PI / 2 }); b.add(zinc, new THREE.CylinderGeometry(0.03, 0.03, 2.9, 8), L(0, 1.45, 0)); for (const k of [0, PI]) flat.add(street, new THREE.PlaneGeometry(0.9, 0.35), L(0, 2.7, 0, k).multiply(at(0, 0, 0.035))); }
    // I balconi di ferro al primo piano di Intesa Sanpaolo e della casa bianca accanto.
    for (const [hx, hz, a, wide] of [[-608.5, -1, 0, 5], [-626.2, 0.4, 5.6, 2]] as const) { const h = home(hx, hz), s = h.at.map(([x, z], i) => V.onSide([x, z, ...h.at[(i + 1) % h.at.length]])).filter((q) => q.long > 5).reduce((p, q) => (Math.abs(V.offAvenue(q.x, q.z)) < Math.abs(V.offAvenue(p.x, p.z)) ? q : p)); balcony(b, seated(s, h.zero ?? h.base), a, h.first ?? 3.5, wide); }
    agency(b, flat);
    // Il muro di pietra del giardino, con la ringhiera.
    V.STONE_WALL.slice(1).forEach(([x, z], i) => { const s = V.onSide([...V.STONE_WALL[i], x, z]), y = min(ground(...V.STONE_WALL[i]), ground(x, z)), L = seated(s, y); b.add(masonry, box(s.long + 0.3, 1.8, 0.42), L(0, 0.55, 0)); b.add(stone, box(s.long + 0.4, 0.1, 0.5), L(0, 1.48, 0)); for (const h of [1.75, 2.15]) b.add(iron, box(s.long, 0.03, 0.03), L(0, h, 0)); for (let a = -s.long / 2 + 0.1; a < s.long / 2; a += 0.14) b.add(iron, box(0.018, 0.7, 0.018), L(a, 1.85, 0)); });
  };
  const ring = (b: Batch, flat: Batch, leaves: Crown) => {
    const { x, z, r } = V.ISLAND, y = ground(x, z), d = dice(91), M = at(x, y, z);
    b.add(corten, new THREE.CylinderGeometry(r, r, 0.9, 40, 1, true), M.clone().multiply(at(0, 0.28, 0))); b.add(corten, new THREE.TorusGeometry(r - 0.02, 0.045, 6, 44).rotateX(PI / 2), M.clone().multiply(at(0, 0.73, 0))); b.add(soil, new THREE.CircleGeometry(r - 0.03, 32).rotateX(-PI / 2), M.clone().multiply(at(0, 0.6, 0)));
    garden(b, leaves, Array.from({ length: 24 }, (_, i) => { const a = i * 2.4, q = (r - 0.5) * (i / 24) ** 0.5; return [x + cos(a) * q, z + sin(a) * q] as const; }), y + 0.6, floor(d() * 90) + 7); spiky(b, x, y + 0.6, z, 1.5, 5);
    for (const a of [0.5, 2.6, 4.5]) { const p = { x: x + sin(a) * (r + 0.55), z: z + cos(a) * (r + 0.55), turn: a }, L = seated(p); b.add(zinc, new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8), L(0, 0.65, 0)); b.add(blue, new THREE.CylinderGeometry(0.31, 0.31, 0.03, 24).rotateX(PI / 2), L(0, 1.25, 0.02)); flat.add(arrow, new THREE.CircleGeometry(0.29, 24), L(0, 1.25, 0.045)); }
    // La villa gialla: l'altana in cima, i marcapiani e il balcone di pietra.
    const v = home(-589.8, -36.3), top = v.base + v.high, T = at(v.x + 0.1, top + 0.6, v.z + 0.05, 0.56), ochre = std({ color: "#e6bf6c" }), hole = std({ color: "#4a3c2e" });
    b.add(ochre, box(2.7, 3.4, 2.7), T.clone().multiply(at(0, 1.7, 0))); for (let k = 0; k < 4; k++) { const S = T.clone().multiply(at(0, 0, 0, (k * PI) / 2)); for (const a of [-0.55, 0.55]) { b.add(hole, box(0.6, 1.15, 0.05), S.clone().multiply(at(a, 2.45, 1.345))); b.add(hole, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14).rotateX(PI / 2), S.clone().multiply(at(a, 3.02, 1.345))); } b.add(stone, box(2.9, 0.1, 0.12), S.clone().multiply(at(0, 1.75, 1.36))); }
    b.add(kit.tiles, new THREE.ConeGeometry(2.45, 0.95, 4, 1).rotateY(PI / 4), T.clone().multiply(at(0, 3.85, 0))); b.add(kit.under, box(3.3, 0.06, 3.3), T.clone().multiply(at(0, 3.4, 0)));
    bands(b, v, [0.34, 0.67]);
    const s = V.onSide([-592.2, -28.8, -581.9, -35]), S = seated({ ...s, turn: atan2(0.515, 0.857) }, v.base); balcony(b, S, 3, v.high / 3, 2.6);
  };
  /** I marcapiani di pietra, a certe altezze. */
  const bands = (b: Batch, h: Home, at01: readonly number[]) => h.at.forEach(([x, z], i) => { if (h.sides[i] === "x" || h.sides[i] === "m") return; const [a, c] = h.at[(i + 1) % h.at.length], s = V.onSide([x, z, a, c]); for (const k of at01) b.add(stone, box(s.long + 0.1, 0.16, 0.16), at(s.x, h.base + h.high * k, s.z, s.turn).multiply(at(0, 0, 0.03))); });
  const balcony = (b: Batch, L: ReturnType<typeof seated>, a: number, y: number, wide: number) => { b.add(stone, box(wide, 0.14, 1), L(a, y, 0.5)); for (const k of [-0.8, 0.8]) b.add(stone, box(0.16, 0.4, 0.7), L(a + k, y - 0.24, 0.35)); b.add(iron, box(wide, 0.05, 0.05), L(a, y + 1, 0.96)); for (const k of [-1, 1]) b.add(iron, box(0.05, 0.05, 0.96), L(a + (k * wide) / 2, y + 1, 0.5)); for (let x = -wide / 2; x <= wide / 2 + 0.01; x += wide / 20) b.add(iron, box(0.02, 0.95, 0.02), L(a + x, y + 0.52, 0.96)); };

  // --- Piazza Sergardi ---
  const plaza = (b: Batch, flat: Batch, leaves: Crown) => {
    const y = ground(-573, 40);
    V.BED.forEach(([x, z], i) => { const [a, c] = V.BED[(i + 1) % V.BED.length], s = V.onSide([x, z, a, c]); b.add(masonry, box(s.long + 0.24, 0.5, 0.3), at(s.x, y + 0.14, s.z, s.turn)); });
    { const pos: number[] = []; for (const t of THREE.ShapeUtils.triangulateShape(V.BED.map(([x, z]) => new THREE.Vector2(x, z)), [])) for (const i of t) pos.push(V.BED[i][0], y + 0.3, V.BED[i][1]); flat.add(soil, upward(mesh(pos, Array(Math.round((pos.length / 3) * 2)).fill(0) as number[]))); }
    const d = dice(17), spots: [number, number][] = []; while (spots.length < 26) { const x = -577 + d() * 8.2, z = 37 + d() * 6; if (V.inBed(x, z) && spots.every(([a, c]) => hypot(a - x, c - z) > 0.62)) spots.push([x, z]); if (d() < 0.002) break; }
    garden(b, leaves, spots, y + 0.3, 23); spiky(b, -573.6, y + 0.3, 39.4, 1.5, 9); column(b, -575.4, y + 0.3, 40.8, 2.3, 4);
    for (const [x, z, turn] of V.BLOCKS) { const L = seated({ x, z, turn }); b.add(travertine, box(2.5, 0.42, 0.9), L(0, 0.27, 0)); b.add(concrete, box(2.3, 0.1, 0.7), L(0, 0.05, 0)); }
    // Le pergole: pilastri e travi d'acciaio corten, con il rampicante.
    V.PERGOLAS.forEach((p, n) => { const L = seated(p); for (const a of [-2.3, 2.3]) { for (const c of [-1.1, 1.1]) b.add(corten, box(0.3, 2.9, 0.16), L(a, 1.45, c)); b.add(corten, box(0.34, 0.5, 2.4), L(a, 2.75, 0)); } for (const c of [-1.1, 0, 1.1]) b.add(corten, box(4.9, 0.08, 0.08), L(0, 2.85, c)); put(b, "panchina", { ...p }, 1.8, 0.6, 0.85); for (const [a, h] of [[-2.3, 0.9], [-2.2, 2], [-2, 2.8], [2.3, 0.8], [2.3, 1.8]] as const) { const m = L(a, h, 1.1).elements; leaves.ball(dice(n * 31 + floor(h * 10) + 3), [m[12], m[13], m[14]], [0.5, 0.62, 0.5], 34, 0.34); } });
    for (const [x, z, turn] of V.SWANS) {
      const L = seated({ x, z, turn }); b.add(black, new THREE.CylinderGeometry(0.05, 0.085, 5.6, 10), L(0, 2.8, 0)); b.add(black, new THREE.CylinderGeometry(0.15, 0.17, 0.5, 12), L(0, 0.25, 0));
      b.add(black, new THREE.TorusGeometry(0.55, 0.032, 6, 14, PI / 2).rotateY(-PI / 2), L(0, 5.35, 0.55).multiply(at(0, 0, 0, PI))); b.add(black, box(0.05, 0.05, 0.9), L(0, 5.92, 0.95)); b.add(black, lathe([[0.05, 0.42], [0.1, 0.3], [0.16, 0.16], [0.36, 0.02], [0.37, -0.03]], 18), L(0, 5.5, 1.38)); flat.add(light, new THREE.SphereGeometry(0.15, 12, 8), L(0, 5.5, 1.38));
    }
    { const L = seated(V.BOOTH), red = std({ color: "#b3231f", roughness: 0.4 }); for (const a of [-0.42, 0.42]) for (const c of [-0.42, 0.42]) b.add(red, box(0.08, 2.25, 0.08), L(a, 1.12, c)); b.add(red, box(1, 0.2, 1), L(0, 2.28, 0)); b.add(red, box(0.92, 0.12, 0.92), L(0, 0.06, 0)); for (const [a, c, ry] of [[0, -0.42, 0], [-0.42, 0, PI / 2], [0.42, 0, PI / 2]] as const) flat.add(glass, box(0.78, 2, 0.02), L(a, 1.15, c, ry)); b.add(iron, box(0.34, 0.6, 0.2), L(0, 1.3, -0.3)); }
    V.TABLES.forEach(([x, z], i) => {
      const L = seated({ x, z, turn: i * 0.7 }); b.add(black, new THREE.CylinderGeometry(0.4, 0.4, 0.03, 18), L(0, 0.73, 0)); b.add(black, new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), L(0, 0.36, 0)); b.add(black, new THREE.CylinderGeometry(0.24, 0.26, 0.03, 14), L(0, 0.03, 0));
      for (let k = 0; k < 3; k++) { const M = (a: number, h: number, c: number) => L(0, 0, 0, (k * 2 * PI) / 3).multiply(at(a, h, c + 0.78)); b.add(black, box(0.42, 0.03, 0.42), M(0, 0.45, 0)); b.add(black, box(0.42, 0.42, 0.03), M(0, 0.72, 0.21)); for (const a of [-0.18, 0.18]) for (const c of [-0.18, 0.18]) b.add(black, box(0.025, 0.45, 0.025), M(a, 0.22, c)); }
      if (i % 2) return; b.add(wood, new THREE.CylinderGeometry(0.035, 0.035, 2.7, 8), L(0, 1.35, 0)); b.add(cream, new THREE.ConeGeometry(2, 0.6, 4, 1, true).rotateY(PI / 4), L(0, 2.65, 0, 0.3)); b.add(cream, new THREE.CylinderGeometry(2, 2, 0.16, 4, 1, true).rotateY(PI / 4), L(0, 2.28, 0, 0.3));
    });
    // I paletti lungo viale Gramsci.
    for (let k = 0; k <= 16; k++) { const u = k / 16, x = -556.2 + 13 * u, z = 14.4 + 22.6 * u; b.add(black, new THREE.CylinderGeometry(0.05, 0.06, 1, 8), at(x, ground(x, z) + 0.5, z)); b.add(black, new THREE.SphereGeometry(0.07, 8, 6), at(x, ground(x, z) + 1.03, z)); }
    // L'ExtraBar e la gioielleria: il balcone sul fianco di viale Gramsci.
    const e = home(-576.4, 8.7), s = V.onSide([-564.2, 7.8, -569.3, -1.3]); balcony(b, seated({ ...s, turn: atan2(0.872, -0.489) }, e.base), 0, 4.2, 2.4); bands(b, e, [0.3]);
  };

  // --- Cristo Re ---
  const facade = std({ map: painted(1024, 1024, (c) => { c.translate(0, 0); churchFront(c, 1024, 1024); }, own) });
  const church = (b: Batch) => {
    const Q = V.CHURCH, h = home(-504.5, -28.4), y = h.base + 0.1, L = seated(Q, y), n = Q.nave / 2, w = Q.wide / 2, pts = [[-w, 0], [w, 0], [w, Q.eave], [n, Q.side], [n, Q.top], [0, Q.peak], [-n, Q.top], [-n, Q.side], [-w, Q.eave]] as const;
    const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([a, c]) => new THREE.Vector2(a, c)))), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / Q.wide + 0.5, p.getY(i) / Q.wide);
    b.add(facade, g, L(0, 0, 0.02)); b.add(masonry, box(Q.wide, 1.6, 0.4), L(0, -0.75, -0.18));
    const wall = (a: number, y0: number, y1: number, back: number, ry: number) => { const q = new THREE.PlaneGeometry(back, y1 - y0), t = q.attributes.uv; for (let i = 0; i < 4; i++) t.setXY(i, t.getX(i) * back, t.getY(i) * (y1 - y0)); b.add(masonry, q, L(a, (y0 + y1) / 2, -back / 2, ry)); };
    const D = Q.deep; wall(w, -1.5, Q.eave, D, PI / 2); wall(-w, -1.5, Q.eave, D, -PI / 2); wall(n, Q.side - 0.4, Q.top, D, PI / 2); wall(-n, Q.side - 0.4, Q.top, D, -PI / 2);
    { const q = g.clone(), t = q.attributes.uv, k = q.attributes.position; for (let i = 0; i < k.count; i++) t.setXY(i, k.getX(i), k.getY(i)); b.add(masonry, q, L(0, 0, -D, PI)); b.add(masonry, box(Q.wide, 1.6, 0.4), L(0, -0.75, -D + 0.18)); }
    const old = std({ map: kit.tiles.map, color: "#cfe2dc", side: THREE.DoubleSide }), slope = (x0: number, y0: number, x1: number, y1: number) => { const run = hypot(x1 - x0, y1 - y0), o = 0.35; b.add(old, upward(mesh([x0, y0, o, x0, y0, -D - o, x1, y1, -D - o, x0, y0, o, x1, y1, -D - o, x1, y1, o], [0, 0, D, 0, D, run, 0, 0, D, run, 0, run])), L(0, 0, 0)); };
    for (const k of [-1, 1]) { slope(k * (w + 0.5), Q.eave - 0.1, k * n, Q.side + 0.15); slope(k * (n + 0.5), Q.top - 0.15, 0, Q.peak + 0.16); for (const [a0, y0, a1, y1] of [[w + 0.4, Q.eave, n, Q.side + 0.05], [n + 0.45, Q.top - 0.1, 0, Q.peak + 0.05]] as const) b.add(stone, box(hypot(a1 - a0, y1 - y0), 0.26, 0.5), L((k * (a0 + a1)) / 2, (y0 + y1) / 2 - 0.05, 0.1, 0, 0, k * atan2(y0 - y1, a0 - a1))); for (let j = 0; j < 5; j++) { b.add(glass, box(0.05, 1.5, 0.8), L(k * n, Q.side + 1.5, -3 - j * 4.6)); b.add(iron, box(0.06, 2, 0.9), L(k * w, 6, -3 - j * 4.6)); } }
    b.add(masonry, new THREE.CylinderGeometry(4, 4, Q.eave + 1.5, 20, 1, false, 0, PI).rotateY(PI / 2), L(0, (Q.eave - 1.5) / 2, -D)); b.add(old, new THREE.ConeGeometry(4.4, 1.9, 20, 1, false, 0, PI).rotateY(PI / 2), L(0, Q.eave + 0.95, -D));
    b.add(iron, box(0.09, 1.7, 0.09), L(0, Q.peak + 1, 0)); b.add(iron, box(0.85, 0.09, 0.09), L(0, Q.peak + 1.35, 0)); b.add(stone, box(0.3, 0.3, 0.3), L(0, Q.peak + 0.25, 0));
    for (const k of [0, 1, 2]) b.add(stone, box(Q.wide + 1 - k * 0.3, 0.16, 1.4 - k * 0.4), L(0, 0.02 + k * 0.14 - 0.2, 0.7 - k * 0.2));
    // La statua sul portale, sulla sua mensola.
    b.add(stone, box(0.7, 0.2, 0.5), L(0, 8.35, 0.25)); b.add(stone, lathe([[0.24, 0], [0.28, 0.5], [0.24, 1], [0.13, 1.28], [0.06, 1.34]], 12), L(0, 8.45, 0.3)); b.add(stone, new THREE.SphereGeometry(0.13, 10, 8), L(0, 9.9, 0.3));
    // Il campanile: la canna con gli archetti, la cella aperta con le campane, e in cima il ballatoio con la balaustra.
    const t = V.TOWER, K = seated(t, home(t.x, t.z).base + 0.1), W = t.wide, bronze = std({ color: "#4f4636", metalness: 0.5, roughness: 0.5 }), dim = std({ color: "#2f2922" });
    { const q = box(W, 18.5, W), u = q.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * W, u.getY(i) * 18.5); b.add(masonry, q, K(0, 7.75, 0)); }
    for (let f = 0; f < 4; f++) {
      const F = (a: number, y: number, c: number) => K(0, 0, 0, (f * PI) / 2).multiply(at(a, y, c + W / 2)), s = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, 4.6], [-W / 2, 4.6]].map(([a, c]) => new THREE.Vector2(a, c)));
      for (const a of [-0.82, 0.82]) { const o = new THREE.Path(); o.moveTo(a - 0.66, 0.9); o.lineTo(a + 0.66, 0.9); o.lineTo(a + 0.66, 3.2); o.absarc(a, 3.2, 0.66, 0, PI, false); o.lineTo(a - 0.66, 0.9); s.holes.push(o); for (let j = -2; j <= 2; j++) b.add(stone, new THREE.CylinderGeometry(0.06, 0.07, 0.75, 6), F(a + j * 0.25, 17.5, -0.2)); }
      b.add(stone, new THREE.ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: false, curveSegments: 8 }), F(0, 17, -0.45)); b.add(stone, box(W + 0.5, 0.28, 0.4), F(0, 17, 0.05)); b.add(stone, box(W + 0.24, 0.2, 0.2), F(0, 10.4, 0.05));
      for (const a of [-W / 2 + 0.35, W / 2 - 0.35]) b.add(stone, box(0.7, 27, 0.09), F(a, 3.5, 0.02));
      for (let j = 0; j < 4; j++) b.add(dim, new THREE.CircleGeometry(0.26, 12, 0, PI), F(-1.05 + j * 0.7, 15.8, 0.02));
      b.add(stone, new THREE.CircleGeometry(0.78, 16, 0, PI), F(0, 13.5, 0.03)); b.add(stone, box(1.56, 1.9, 0.06), F(0, 12.6, 0)); b.add(dim, new THREE.CircleGeometry(0.52, 16, 0, PI), F(0, 13.5, 0.05)); b.add(dim, box(1.04, 1.8, 0.06), F(0, 12.6, 0.02));
      for (let j = 0; j < 9; j++) b.add(stone, box(0.16, 0.6, 0.42), F((j / 8 - 0.5) * (W - 0.1), 22, 0.16)); b.add(stone, box(W + 1, 0.3, 0.6), F(0, 22.45, 0.2));
      for (let j = 0; j < 12; j++) b.add(stone, box(0.13, 0.75, 0.13), F((j / 11 - 0.5) * (W + 0.6), 23, 0.36)); b.add(stone, box(W + 1, 0.18, 0.26), F(0, 23.45, 0.36));
    }
    b.add(stone, box(W, 0.5, W), K(0, 21.6, 0)); b.add(concrete, box(W + 0.6, 0.1, W + 0.6), K(0, 22.6, 0)); b.add(iron, box(0.06, 3.2, 0.06), K(0, 24.2, 0)); b.add(iron, box(0.6, 0.06, 0.06), K(0, 25.2, 0)); b.add(wood, box(W - 0.8, 0.2, 0.2), K(0, 20, 0));
    for (const a of [-0.82, 0.82]) b.add(bronze, lathe([[0.08, 1], [0.22, 0.95], [0.3, 0.6], [0.36, 0.3], [0.52, 0.04], [0.5, 0]], 18), K(a, 18.8, 0));
  };

  // --- La stazione ---
  const name = std({ map: painted(1024, 384, (c) => { c.clearRect(0, 0, 1024, 384); c.fillStyle = "#8f3a24"; c.font = "900 128px Georgia, serif"; c.textBaseline = "middle"; for (const [t, x, y] of [["CAMUCIA", 20, 100], ["CORTONA", 230, 280]] as const) { let a = x; for (const ch of t) { c.fillText(ch, a, y); a += c.measureText(ch).width + 14; } } }, own), transparent: true, roughness: 0.6 }), sign = (t: string) => std({ map: painted(512, 96, (c) => { c.fillStyle = "#123f8c"; c.fillRect(0, 0, 512, 96); c.fillStyle = "#fff"; c.font = "bold 58px Arial, sans-serif"; c.textBaseline = "middle"; c.fillText(t, 26, 50, 470); }, own), roughness: 0.4 });
  const station = (b: Batch, flat: Batch, leaves: Crown) => {
    const h = home(-953.7, 23.2), both = sign("Camucia-Cortona"), one = sign("Camucia"), E = V.onSide(V.STATION.end), T = V.onSide(V.STATION.track), Y = V.onSide(V.STATION.yard), N = seated(E, h.base), P = seated(T, h.base), G = seated(Y, h.base), grey = std({ color: "#9c978d" }), slab = std({ color: "#d9d4c6" }), seat = std({ color: "#2c6b4c" }), line = std({ color: "#e6c21e" }), brown = std({ color: "#5d3527" });
    // La testata come nella foto: sopra più scura, due finestre, la porta in mezzo e il nome a lettere rosse in alto a destra.
    const upper = std({ color: "#e6dcbf" }), lower = std({ color: "#ebe7da" }), roller = std({ color: "#a06a3c" }), dark = std({ color: "#3f4a50", roughness: 0.25 });
    b.add(lower, box(E.long - 0.02, 4.5, 0.05), N(0, 2.1, 0.01)); b.add(upper, box(E.long - 0.02, h.high - 4.4, 0.05), N(0, (h.high + 4.3) / 2, 0.01)); b.add(iron, box(1.25, 2.7, 0.08), N(0.3, 1.65, 0.01)); b.add(dark, box(1.05, 2.5, 0.1), N(0.3, 1.6, 0.01));
    for (const [a, k] of [[-2.4, 0.5], [0.3, 0.85]] as const) { b.add(white, box(1.02, 1.5, 0.07), N(a, 5.75, 0.01)); b.add(dark, box(0.9, 1.4, 0.09), N(a, 5.75, 0.01)); b.add(roller, box(0.96, 1.45 * k, 0.12), N(a, 6.5 - 0.725 * k, 0.01)); b.add(grey, box(1.3, 0.08, 0.24), N(a, 4.98, 0.06)); }
    for (const a of [-E.long / 2 + 0.5, E.long / 2 - 0.5]) b.add(iron, new THREE.CylinderGeometry(0.05, 0.05, h.high - 1, 8), N(a, h.high / 2 + 0.3, 0.1));
    flat.add(name, new THREE.PlaneGeometry(4.3, 1.6), N(3, 7.15, 0.06));
    // Il casotto di cemento e la fontanella verde sul prato lì davanti.
    b.add(grey, new THREE.CylinderGeometry(1.3, 1.35, 3, 20), N(-3.2, 1.3, 6)); b.add(grey, new THREE.SphereGeometry(1.3, 20, 8, 0, 7, 0, PI / 2).scale(1, 0.28, 1), N(-3.2, 2.8, 6)); b.add(green, box(0.34, 1.05, 0.34), N(1.6, 0.5, 8)); b.add(green, new THREE.SphereGeometry(0.17, 12, 8), N(1.6, 1.15, 8));
    for (const s of [N, G]) b.add(grey, box(s === N ? E.long + 0.06 : Y.long + 0.06, 0.9, 0.08), s(0, 0.35, 0.02));
    flat.add(both, new THREE.PlaneGeometry(4.2, 0.78), G(0, 4.35, 0.06)); flat.add(both, new THREE.PlaneGeometry(4.2, 0.78), P(-6, 2.95, 0.06)); flat.add(both, new THREE.PlaneGeometry(4.2, 0.78), P(8, 2.95, 0.06));
    // La pensilina sul primo binario: una soletta di cemento, chiara, su dieci pilastri.
    b.add(slab, box(T.long + 1.6, 0.34, 4.5), P(0, 3.75, 2.2)); for (let i = 0; i < 10; i++) { b.add(slab, box(0.34, 3.7, 0.7), P((i / 9 - 0.5) * (T.long - 1), 1.75, 3.7)); b.add(white, box((T.long + 1.4) / 10 - 0.14, 0.05, 4.2), P((i / 9 - 0.5) * (T.long - 1.4), 3.94, 2.2)); }
    for (const a of [-T.long / 2 - 0.85, T.long / 2 + 0.85]) for (const k of [0, PI]) flat.add(both, new THREE.PlaneGeometry(3.2, 0.6), P(a, 3.15, 2.2, PI / 2 + k).multiply(at(0, 0, 0.03)));
    for (const a of [-9, 0, 9]) { b.add(seat, box(1.6, 0.06, 0.4), P(a, 0.5, 0.5)); b.add(seat, box(1.6, 0.4, 0.05), P(a, 0.8, 0.28)); for (const k of [-0.6, 0.6]) b.add(slab, box(0.1, 0.5, 0.45), P(a + k, 0.25, 0.48)); }
    b.add(iron, new THREE.CylinderGeometry(0.34, 0.34, 0.14, 20).rotateX(PI / 2), P(2, 3.1, 0.5)); flat.add(white, new THREE.CircleGeometry(0.3, 20), P(2, 3.1, 0.58)); flat.add(iron, box(0.03, 0.22, 0.01), P(2, 3.18, 0.59)); flat.add(iron, box(0.16, 0.03, 0.01), P(2.07, 3.1, 0.59));
    flat.add(line, box(T.long + 26, 0.02, 0.22), P(0, 0.34, 5.1));
    // Dall'altra parte dei binari: la sala d'aspetto di mattoni, la pensilina a traliccio, i cipressetti e le panchine verdi.
    const w = V.WAITING, L = seated(w, home(w.x, w.z).base + 0.1), row = (name: "muro" | "finestra") => kit.cell(10, name), face = (a0: number, c0: number, a1: number, c1: number, y0: number, y1: number, [u0, v0, u1, v1]: readonly [number, number, number, number]) => b.add(kit.face, mesh([a0, y0, c0, a1, y0, c1, a1, y1, c1, a0, y0, c0, a1, y1, c1, a0, y1, c0], [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1]), L(0, 0, 0));
    { const X = w.wide / 2, Z = w.deep / 2, n = 5; for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const c0 = k * (Z - (i * 2 * Z) / n), c1 = k * (Z - ((i + 1) * 2 * Z) / n); face(k * X, c0, k * X, c1, -0.4, 0.95, row("muro")); b.add(iron, box(0.08, 0.1, Math.abs(c1 - c0)), L(k * X, 1, (c0 + c1) / 2)); flat.add(glass, box(0.04, 1.5, Math.abs(c1 - c0) - 0.4), L(k * X, 1.75, (c0 + c1) / 2)); b.add(slab, box(0.3, 2.2, 0.36), L(k * X, 1.7, c1)); } for (const k of [-1, 1]) face(-k * X, k * Z, k * X, k * Z, -0.4, 2.7, row("muro")); b.add(brown, box(w.wide + 1.5, 0.3, w.deep + 1.5), L(0, 2.85, 0)); }
    { const A = place(w, 0, -w.deep / 2 - 5.2), M = seated({ x: A[0], z: A[1], turn: w.turn }), dull = std({ color: "#c9c4b0", side: THREE.DoubleSide, transparent: true, opacity: 0.86 }); for (const a of [-1.5, 1.5]) for (const c of [-3, 3]) b.add(black, box(0.12, 3.3, 0.12), M(a, 1.65, c)); for (const a of [-1.5, 0, 1.5]) { for (const y of [3.3, 3.95]) b.add(iron, box(0.05, 0.05, 8), M(a, y, 0)); for (let i = 0; i < 8; i++) b.add(iron, box(0.035, 0.035, 1.2), M(a, 3.62, -3.5 + i, 0, (i % 2 ? 1 : -1) * 0.58)); } for (let i = 0; i < 4; i++) flat.add(dull, new THREE.CylinderGeometry(1.16, 1.16, 4.2, 12, 1, true, -PI / 3, (2 * PI) / 3).rotateZ(PI / 2).rotateX(-PI / 2), M(0, 3.45, -3 + i * 2)); }
    for (let i = 0; i < 9; i++) { const [x, z] = place(w, -3.6, -w.deep / 2 - 3 - i * 3.2), tall = 1.5 + (i % 3) * 0.35; leaves.ball(dice(i * 7 + 2), [x, ground(x, z) + tall * 0.8, z], [1.1, tall, 1.1], 80, 0.5); }
    for (const c of [13.5, 20, 27]) { const [x, z] = place(w, 0, -w.deep / 2 - c), M = seated({ x, z, turn: w.turn + PI / 2 }); b.add(seat, box(1.7, 0.06, 0.4), M(0, 0.45, 0)); b.add(seat, box(1.7, 0.42, 0.05), M(0, 0.75, -0.2)); for (const k of [-0.65, 0.65]) b.add(slab, box(0.12, 0.45, 0.5), M(k, 0.22, 0)); }
    { const [x, z] = place(w, 0.6, -w.deep / 2 - 17), M = seated({ x, z, turn: w.turn + PI / 2 }); for (const k of [-1.1, 1.1]) b.add(zinc, box(0.12, 2.6, 0.12), M(k, 1.3, 0)); b.add(blue, box(2.7, 0.56, 0.08), M(0, 2.6, 0)); for (const k of [0, PI]) flat.add(one, new THREE.PlaneGeometry(2.6, 0.5), M(0, 2.6, 0, k).multiply(at(0, 0, 0.045))); }
    // Il piazzale: l'aiuola tonda e la pensilina del bus.
    { const { x, z, r } = V.ROUND, y = ground(x, z); b.add(stone, new THREE.CylinderGeometry(r, r, 0.44, 32, 1, true), at(x, y + 0.16, z)); b.add(stone, new THREE.RingGeometry(r - 0.28, r, 32).rotateX(-PI / 2), at(x, y + 0.38, z)); flat.add(soil, new THREE.CircleGeometry(r - 0.25, 24).rotateX(-PI / 2), at(x, y + 0.33, z)); for (let i = 0; i < 7; i++) leaves.ball(dice(i + 41), [x + cos(i * 0.9) * 1.8, y + 0.6, z + sin(i * 0.9) * 1.8], [0.6, 0.4, 0.6], 24, 0.34); }
    { const M = seated(V.SHELTER); for (const a of [-1.75, 0, 1.75]) b.add(iron, box(0.08, 2.4, 0.08), M(a, 1.2, 0)); flat.add(glass, box(3.4, 1.9, 0.02), M(0, 1.25, 0)); b.add(blue, box(3.9, 0.12, 1.7), M(0, 2.45, 0.7)); b.add(wood, box(2.2, 0.06, 0.36), M(0, 0.48, 0.35)); for (const k of [-0.9, 0.9]) b.add(iron, box(0.05, 0.46, 0.3), M(k, 0.23, 0.35)); }
  };

  // --- La casina dell'acqua: nella foto dall'alto si vede solo il tetto azzurro; il resto è come quelle dell'acquedotto ---
  const tap = std({ map: painted(512, 512, (c) => { c.fillStyle = "#e9f1f5"; c.fillRect(0, 0, 512, 512); const g = c.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, "#1d6fb0"); g.addColorStop(1, "#3fa3d6"); c.fillStyle = g; c.fillRect(0, 0, 512, 150); c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "bold 54px Arial, sans-serif"; c.fillText("CASA DELL'ACQUA", 256, 70, 480); c.font = "28px Arial, sans-serif"; c.fillText("naturale · frizzante", 256, 118); for (const x of [150, 362]) { c.fillStyle = "#aab8c0"; c.fillRect(x - 62, 200, 124, 200); c.fillStyle = "#3f4a52"; c.fillRect(x - 48, 214, 96, 172); c.fillStyle = "#cfd8dc"; c.fillRect(x - 7, 222, 14, 40); c.fillStyle = "#3fa3d6"; c.beginPath(); c.arc(x + 76, 250, 10, 0, 7); c.fill(); } }, own), roughness: 0.45 });
  const water = (b: Batch, flat: Batch) => { const { wide: w, deep: d } = V.WATER, L = seated(V.WATER), azure = std({ color: "#6fa9cc", roughness: 0.5 }), wall = std({ color: "#e4ebee" }); b.add(wall, box(w, 2.5, d), L(0, 1.25, 0)); b.add(concrete, box(w + 1.6, 0.16, d + 2), L(0, 0.02, 0.4)); flat.add(tap, new THREE.PlaneGeometry(w - 0.1, 2.3), L(0, 1.32, d / 2 + 0.01)); b.add(azure, box(w + 1.5, 0.12, d + 2), L(0, 2.68, 0.45, 0, 0.1)); for (const a of [-w / 2 - 0.5, w / 2 + 0.5]) b.add(zinc, new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), L(a, 1.25, d / 2 + 1)); b.add(zinc, box(w - 0.4, 0.05, 0.4), L(0, 0.78, d / 2 + 0.2)); };

  // --- Il Menchetti: tenda e tavolini davanti al pezzo basso ---
  const bakery = (b: Batch) => {
    const h = home(-777, 238), L = seated({ x: -781.6, z: 240.5, turn: -1.1 }, h.base); for (let i = 0; i < 3; i++) { const M = (a: number, y: number, c: number, rx = 0) => at(-783.4 + i * 3.4, ground(-781 + i * 3.4, 246 + i * 1.2), 244.6 + i * 1.5, -0.34).multiply(at(a, y, c, 0, rx)); b.add(cream, new THREE.PlaneGeometry(3.2, 3.1), M(0, 2.75, 0, -PI / 2 + 0.12)); for (const c of [-1.55, 1.55]) b.add(cream, box(3.2, 0.3, 0.03), M(0, 2.6 - c * 0.12, c)); for (const a of [-1.5, 1.5]) for (const c of [-1.4, 1.4]) b.add(wood, box(0.09, 2.7, 0.09), M(a, 1.35, c)); b.add(black, new THREE.CylinderGeometry(0.4, 0.4, 0.03, 16), M(0, 0.73, 0)); b.add(black, new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), M(0, 0.36, 0)); for (const a of [-0.8, 0.8]) { b.add(wood, box(0.42, 0.04, 0.42), M(a, 0.45, 0)); b.add(wood, box(0.04, 0.45, 0.42), M(a * 1.25, 0.7, 0)); } }
    b.add(cream, new THREE.PlaneGeometry(4, 1.5), L(0, 3, 0.7, 0, -PI / 2 + 0.35));
  };

  return [
    { x: V.KIOSK.x, z: V.KIOSK.z, far: 260, make: kiosk }, { x: -760, z: 2, far: 360, make: avenue }, { x: V.ISLAND.x, z: V.ISLAND.z, far: 420, make: ring }, { x: V.SQUARE.x, z: V.SQUARE.z, far: 260, make: plaza }, { x: -507, z: -30, far: 900, make: church },
    { x: -955, z: 30, far: 320, make: station }, { x: V.WATER.x, z: V.WATER.z, far: 220, make: water }, { x: -777, z: 240, far: 220, make: bakery },
  ];
}
/** Un lampione nero con due globi, come quelli del viale. */
export function globes(b: Batch, flat: Batch, { iron, light }: Pick<ReturnType<typeof createTools>, "iron" | "light">) {
  b.add(iron, new THREE.CylinderGeometry(0.045, 0.075, 3.6, 10), at(0, 1.8, 0)); b.add(iron, lathe([[0.16, 0], [0.16, 0.12], [0.1, 0.3], [0.08, 0.7]], 14), at()); b.add(iron, box(1, 0.05, 0.05), at(0, 3.45, 0)); b.add(iron, new THREE.SphereGeometry(0.07, 10, 8), at(0, 3.65, 0));
  for (const x of [-0.5, 0.5]) { b.add(iron, new THREE.CylinderGeometry(0.06, 0.09, 0.14, 10), at(x, 3.53, 0)); flat.add(light, new THREE.SphereGeometry(0.2, 16, 12), at(x, 3.76, 0)); b.add(iron, new THREE.SphereGeometry(0.212, 16, 6, 0, 7, 0, 1.1), at(x, 3.77, 0)); }
}
