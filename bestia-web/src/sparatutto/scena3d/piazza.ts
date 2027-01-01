/** La piazza del paese al tramonto. Ripari e muri stanno dove li mette arena.ts; qui si vestono. */
import * as THREE from "three";
import { ALLEY, ALLEY_LONG, HALF, SOLIDS, type Solid } from "../arena";
import { Batch, dice, painted, type Own } from "./batch";

const { PI, sin, cos } = Math;
type C = CanvasRenderingContext2D;
const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const lathe = (pts: readonly (readonly [number, number])[], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

/** Macchie e grana, perché niente sia di un colore solo. */
function grain(c: C, w: number, h: number, seed: number, n: number, dark = 0.07, light = 0.05) {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() < 0.55 ? `rgba(40,20,10,${r() * dark})` : `rgba(255,240,215,${r() * light})`;
    const s = 2 + r() * r() * 46;
    c.beginPath();
    c.ellipse(r() * w, r() * h, s, s * (0.4 + r() * 0.6), r() * 3, 0, 7);
    c.fill();
  }
}
/** Pietre a corsi irregolari. */
function stones(c: C, w: number, h: number, seed: number, base: readonly [number, number, number], row: number) {
  const r = dice(seed);
  c.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] - 15}%)`;
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h - 1; y += row)
    for (let x = -r() * row; x < w; ) {
      const long = row * (1.1 + r() * 1.6);
      c.fillStyle = `hsl(${base[0] + r() * 8 - 4} ${base[1] + r() * 8 - 4}% ${base[2] + r() * 11 - 5}%)`;
      c.beginPath();
      c.roundRect(x + 1.5, y + 1.5, long - 3, row - 3, 4);
      c.fill();
      x += long;
    }
  grain(c, w, h, seed + 1, 260);
}

interface House { wall: string; shutter: string; seed: number; stone?: boolean; shop?: string }
const HOUSES: House[] = [
  { wall: "#d9a066", shutter: "#3f6b4b", seed: 3, shop: "#8d2f2b" }, { wall: "#c9785a", shutter: "#4b5a6b", seed: 11 }, { wall: "#e2c48d", shutter: "#7a4a2b", seed: 23, shop: "#2f5d50" },
  { wall: "#b98f6a", shutter: "#3b5a3f", seed: 31, stone: true }, { wall: "#d68b6f", shutter: "#35516b", seed: 47, shop: "#3a4a7a" }, { wall: "#e6b877", shutter: "#6b3b2b", seed: 59 },
];
/** Una facciata: portone o bottega sotto, finestre con le persiane sopra, qualcuna accesa. */
function facade(c: C, { wall, shutter, seed, stone, shop }: House, glow: boolean) {
  const W = 512, H = 640, r = dice(seed);
  if (glow) { c.fillStyle = "#000"; c.fillRect(0, 0, W, H); }
  else if (stone) stones(c, W, H, seed, [30, 24, 56], 26);
  else {
    c.fillStyle = wall;
    c.fillRect(0, 0, W, H);
    grain(c, W, H, seed, 420, 0.09, 0.08);
    c.fillStyle = "rgba(70,45,30,.35)";
    c.fillRect(0, H - 62, W, 62);
    // Intonaco caduto: sotto si vedono i mattoni.
    for (let i = 0; i < 3; i++) {
      const x = r() * W, y = H * (0.3 + r() * 0.6);
      c.save();
      c.beginPath();
      c.ellipse(x, y, 26 + r() * 34, 14 + r() * 24, r(), 0, 7);
      c.clip();
      for (let yy = y - 50; yy < y + 50; yy += 10) for (let xx = x - 70; xx < x + 70; xx += 24) { c.fillStyle = r() < 0.5 ? "#a65c3e" : "#b56b4a"; c.fillRect(xx + ((yy / 10) % 2) * 12, yy, 22, 8); }
      c.restore();
    }
  }
  const lit = "#ffcf7a";
  for (const y of [70, 262])
    for (const x of [76, 226, 376]) {
      const on = r() < 0.42;
      if (glow) { if (on) { c.fillStyle = lit; c.fillRect(x, y, 60, 104); c.fillStyle = "#000"; c.fillRect(x + 27, y, 5, 104); c.fillRect(x, y + 46, 60, 5); } continue; }
      c.fillStyle = "#e9dcc0";
      c.fillRect(x - 8, y - 9, 76, 122);
      c.fillStyle = on ? lit : "#2b3544";
      c.fillRect(x, y, 60, 104);
      c.fillStyle = "#f3ead6";
      c.fillRect(x + 27, y, 5, 104);
      c.fillRect(x, y + 46, 60, 5);
      for (const sx of [x - 37, x + 66]) {
        c.fillStyle = shutter;
        c.fillRect(sx, y - 4, 31, 112);
        c.fillStyle = "rgba(0,0,0,.25)";
        for (let k = 0; k < 12; k++) c.fillRect(sx + 3, y + 2 + k * 9, 25, 3);
      }
      c.fillStyle = "#cbb998";
      c.fillRect(x - 12, y + 113, 84, 9);
      if (r() < 0.6) for (let k = 0; k < 16; k++) { c.fillStyle = ["#4f8a3c", "#3f7a34", "#e0474c", "#f2b6c6"][Math.floor(r() * 4)]; c.beginPath(); c.arc(x - 6 + r() * 72, y + 108 - r() * 14, 5 + r() * 3, 0, 7); c.fill(); }
    }
  if (shop) {
    if (glow) { c.fillStyle = "#e9b564"; c.fillRect(60, 490, 230, 100); return; }
    c.fillStyle = "#4a3220"; c.fillRect(48, 478, 254, 162);
    c.fillStyle = "#ffdd9a"; c.fillRect(60, 490, 230, 100);
    for (let i = 0; i < 20; i++) { c.fillStyle = ["#b6472f", "#7c9a3c", "#c98a2e", "#8a5a33"][i % 4]; c.beginPath(); c.arc(74 + (i % 10) * 22, 583 - Math.floor(i / 10) * 40, 9, 0, 7); c.fill(); }
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? "#f4ead2" : shop; c.fillRect(44 + i * 29.2, 440, 29.4, 44); c.beginPath(); c.arc(58.6 + i * 29.2, 484, 14.6, 0, PI); c.fill(); }
  }
  if (glow) return;
  const px = shop ? 360 : 200;
  c.fillStyle = "#cdbb9a";
  c.beginPath(); c.moveTo(px - 14, H); c.lineTo(px - 14, 496); c.arc(px + 46, 496, 60, PI, 0); c.lineTo(px + 106, H); c.fill();
  c.fillStyle = "#5b3419";
  c.beginPath(); c.moveTo(px, H); c.lineTo(px, 498); c.arc(px + 46, 498, 46, PI, 0); c.lineTo(px + 92, H); c.fill();
  c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(px + 44, 454, 4, H - 454);
  c.fillStyle = "#d9a53c"; c.beginPath(); c.arc(px + 36, 566, 5, 0, 7); c.fill();
}

export function createSquare(own: Own) {
  const group = new THREE.Group(), b = new Batch(), flat = new Batch();
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial({ roughness: 0.9, ...o }));
  const r = dice(77);

  // --- Terra: sanpietrini, con un cerchio più chiaro attorno alla fontana ---
  const cobbles = painted(1024, 1024, (c) => {
    const d = dice(5);
    c.fillStyle = "#6d6056";
    c.fillRect(0, 0, 1024, 1024);
    for (let j = 0; j < 32; j++) for (let i = -1; i < 32; i++) {
      c.fillStyle = `hsl(${24 + d() * 14} ${9 + d() * 9}% ${45 + d() * 16}%)`;
      c.beginPath();
      c.roundRect(i * 32 + (j % 2) * 16 + 2, j * 32 + 2, 28 - d() * 2, 28 - d() * 2, 7);
      c.fill();
    }
    grain(c, 1024, 1024, 9, 300, 0.1, 0.05);
  }, own, [13, 13]);
  const size = (HALF + ALLEY_LONG) * 2, ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(size, size).rotateX(-PI / 2)), std({ map: cobbles, roughness: 0.95 }));
  ground.receiveShadow = true;
  group.add(ground);
  const ringTex = painted(1024, 1024, (c) => {
    const d = dice(8);
    c.translate(512, 512);
    for (let k = 0; k < 9; k++) {
      const r0 = 250 + k * 28, n = Math.round((r0 * 6.28) / 36);
      for (let i = 0; i < n; i++) {
        c.fillStyle = `hsl(${k % 4 === 3 ? 12 : 34} ${k % 4 === 3 ? 34 : 20}% ${(k % 4 === 3 ? 44 : 62) + d() * 10}%)`;
        c.beginPath();
        c.arc(0, 0, r0 + 25, ((i + 0.05) / n) * 2 * PI, ((i + 0.95) / n) * 2 * PI);
        c.arc(0, 0, r0, ((i + 0.95) / n) * 2 * PI, ((i + 0.05) / n) * 2 * PI, true);
        c.fill();
      }
    }
  }, own);
  const ring = new THREE.Mesh(keep(new THREE.PlaneGeometry(10.4, 10.4).rotateX(-PI / 2)), std({ map: ringTex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
  ring.position.y = 0.004;
  ring.receiveShadow = true;
  group.add(ring);

  // --- Case ---
  const plaster = HOUSES.map((h) => std({ color: h.stone ? "#a08a72" : h.wall }));
  const fronts = HOUSES.map((h) => std({ map: painted(512, 640, (c) => facade(c, h, false), own), emissive: "#ffffff", emissiveMap: painted(256, 320, (c) => { c.scale(0.5, 0.5); facade(c, h, true); }, own), emissiveIntensity: 0.9 }));
  const tiles = std({ map: painted(256, 256, (c) => {
    const d = dice(14);
    c.fillStyle = "#7e3c26"; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `hsl(${13 + d() * 9} 52% ${36 + d() * 14}%)`; c.beginPath(); c.roundRect(x * 32 + 2, y * 32 - 4, 28, 34, [0, 0, 14, 14]); c.fill(); }
  }, own, [3, 2]) });
  const stone = std({ map: painted(512, 512, (c) => stones(c, 512, 512, 21, [34, 16, 62], 32), own) });
  const iron = std({ color: "#23211f", metalness: 0.5, roughness: 0.5 });
  const glowing = keep(new THREE.MeshBasicMaterial({ color: "#ffdf9a" }));
  const span = HALF + ALLEY_LONG - ALLEY, wide = span / 3;
  let n = 0;
  for (let side = 0; side < 4; side++) {
    const turn = (side * PI) / 2, place = (m: THREE.Matrix4) => at(0, 0, 0, turn).multiply(m);
    for (const half of [-1, 1])
      for (let k = 0; k < 3; k++) {
        // L'ultima finisce nell'angolo, dietro a quella del lato accanto.
        const h = (n * 5 + side) % HOUSES.length, high = 7.6 + ((n * 7) % 5) * 0.55, x = half * (ALLEY + wide * (k + 0.5)), deep = ALLEY_LONG;
        n++;
        const front = -(HALF + 0.001 * k);
        b.add(plaster[h], box(wide, high, deep), place(at(x, high / 2, -(HALF + deep / 2 + 0.02))));
        flat.add(fronts[h], new THREE.PlaneGeometry(wide, high), place(at(x, high / 2, front)));
        // Tetto a falda verso la piazza, con la gronda.
        b.add(tiles, box(wide + 0.3, 0.14, deep * 0.72), place(at(x, high + 0.5, -(HALF + 1.05), 0, 0.42)));
        b.add(tiles, box(wide + 0.3, 0.14, deep * 0.72), place(at(x, high + 0.5, -(HALF + 3.3), 0, -0.42)));
        b.add(stone, box(wide, 0.2, 0.22), place(at(x, high - 0.05, -(HALF - 0.06))));
        if (k < 2) {
          // Lampione a muro.
          const lx = half * (ALLEY + wide * (k + 1)) * 0.995;
          b.add(iron, box(0.05, 0.05, 0.6), place(at(lx, 3.5, -(HALF - 0.3))));
          b.add(iron, lathe([[0, 0.24], [0.16, 0.1], [0.16, 0.08], [0, 0.08]], 6), place(at(lx, 3.3, -(HALF - 0.58))));
          flat.add(glowing, lathe([[0, -0.16], [0.08, -0.14], [0.12, 0.08], [0, 0.08]], 6), place(at(lx, 3.3, -(HALF - 0.58))));
        }
      }
    // In fondo al vicolo: muro e portone chiuso, e sopra un arco tra le case.
    b.add(stone, box(ALLEY * 2, 7.5, 1), place(at(0, 3.75, -(HALF + ALLEY_LONG + 0.5))));
    b.add(stone, box(ALLEY * 2, 1.3, 0.8), place(at(0, 6.1, -(HALF + 0.9))));
    b.add(tiles, box(ALLEY * 2 + 0.1, 0.12, 1.1), place(at(0, 6.8, -(HALF + 0.9), 0, 0.12)));
  }
  const gate = std({ map: painted(256, 320, (c) => {
    c.fillStyle = "#b8a68a"; c.beginPath(); c.moveTo(0, 320); c.lineTo(0, 128); c.arc(128, 128, 128, PI, 0); c.lineTo(256, 320); c.fill();
    c.save(); c.beginPath(); c.moveTo(22, 320); c.lineTo(22, 128); c.arc(128, 128, 106, PI, 0); c.lineTo(234, 320); c.clip();
    for (let i = 0; i < 9; i++) { c.fillStyle = i % 2 ? "#5d351b" : "#6b4023"; c.fillRect(22 + i * 24, 0, 24, 320); }
    c.fillStyle = "#1d1a18"; c.fillRect(126, 0, 4, 320);
    for (const y of [110, 190, 270]) { c.fillRect(22, y, 212, 7); for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(34 + i * 24, y + 3, 5, 0, 7); c.fill(); } }
    c.restore();
  }, own), transparent: true });
  for (let i = 0; i < 4; i++) flat.add(gate, new THREE.PlaneGeometry(2.9, 3.6), at(0, 0, 0, (i * PI) / 2).multiply(at(0, 1.8, -(HALF + ALLEY_LONG - 0.01))));

  // --- Ripari ---
  const planks = std({ map: painted(256, 256, (c) => {
    const d = dice(33);
    for (let i = 0; i < 5; i++) { c.fillStyle = `hsl(28 46% ${37 + d() * 10}%)`; c.fillRect(0, i * 51.2, 256, 50); c.fillStyle = "rgba(30,14,5,.55)"; c.fillRect(0, i * 51.2 + 49, 256, 3); for (let k = 0; k < 14; k++) { c.fillStyle = `rgba(50,24,8,${d() * 0.3})`; c.fillRect(d() * 200, i * 51.2 + d() * 46, 30 + d() * 120, 1.5); } }
    c.strokeStyle = "#4b2b14"; c.lineWidth = 26; c.strokeRect(10, 10, 236, 236);
    c.fillStyle = "#2c2622"; for (const x of [12, 244]) for (const y of [12, 244]) { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); }
  }, own) });
  const wood = std({ color: "#6b4023" }), bark = std({ color: "#5a4332" }), straw = std({ roughness: 1, map: painted(256, 256, (c) => {
    const d = dice(41);
    c.fillStyle = "#c79c42"; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { c.strokeStyle = `hsl(${40 + d() * 10} ${50 + d() * 20}% ${36 + d() * 36}%)`; c.lineWidth = 1 + d() * 1.5; const x = d() * 256, y = d() * 256, a = (d() - 0.5) * 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * 26, y + sin(a) * 26); c.stroke(); }
  }, own) }), soil = std({ color: "#4a3424" });
  const leaves = [std({ color: "#4d7a35" }), std({ color: "#6a9440" })], gold = std({ color: "#e0ab3d", metalness: 0.8, roughness: 0.28 });
  const fruit = ["#d8402f", "#f0a830", "#7fb03a", "#8a3b6b", "#f2d15a"].map((color) => std({ color, roughness: 0.5 }));
  const stripes = ["#b8352c", "#2f6b4f", "#31568f", "#c98a2e"].map((color) => std({ side: THREE.DoubleSide, map: painted(256, 32, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#f6ecd4" : color; c.fillRect(i * 32, 0, 32, 32); } }, own) }));
  let stall = 0;
  const wear: Record<Solid["what"], (s: Solid, w: number, d: number) => void> = {
    muro() {},
    fontana(s) {
      if (s.shape !== "round") return;
      b.add(stone, lathe([[0, 0], [s.r, 0], [s.r + 0.02, 0.1], [s.r - 0.08, 0.16], [s.r - 0.08, 0.46], [s.r, 0.52], [s.r, s.y1], [s.r - 0.36, s.y1], [s.r - 0.36, 0.2]], 10));
    },
    colonna() {
      b.add(stone, lathe([[0.62, 0], [0.62, 0.5], [0.36, 0.62], [0.3, 1.5], [0.46, 1.66], [1.02, 1.82], [1.06, 1.94], [0.9, 1.94], [0.28, 1.84], [0.24, 2.3], [0.34, 2.36], [0.34, 2.44], [0, 2.44]], 24));
      // In cima, l'asso di coppe.
      b.add(gold, lathe([[0, 0], [0.26, 0], [0.26, 0.05], [0.07, 0.13], [0.05, 0.3], [0.13, 0.38], [0.3, 0.52], [0.36, 0.78], [0.33, 0.78], [0.26, 0.55], [0, 0.46]], 28), at(0, 2.44, 0));
      for (const k of [-1, 1]) b.add(gold, new THREE.TorusGeometry(0.13, 0.028, 8, 20, PI * 1.25), at(k * 0.37, 3.06, 0, 0, 0, k > 0 ? -PI * 0.62 : PI * 0.38));
    },
    banco(s, w, d) {
      const cloth = stripes[stall % 4];
      b.add(wood, box(w, 0.08, d), at(s.x, s.y1 - 0.04, s.z));
      b.add(cloth, box(w - 0.06, s.y1 - 0.1, d - 0.06), at(s.x, (s.y1 - 0.1) / 2, s.z));
      const along = w > d, long = along ? w : d;
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * long * 0.31, [x, z] = along ? [s.x + o, s.z] : [s.x, s.z + o], paint = fruit[(stall * 2 + k) % fruit.length];
        b.add(planks, box(0.78, 0.16, 0.78), at(x, s.y1 + 0.08, z));
        for (let i = 0; i < 22; i++) b.add(paint, new THREE.SphereGeometry(0.075, 8, 6), at(x + (r() - 0.5) * 0.62, s.y1 + 0.17 + r() * 0.09, z + (r() - 0.5) * 0.62));
      }
    },
    tenda(s, w, d) {
      const along = w > d, cloth = stripes[stall++ % 4], long = along ? w : d, wide = along ? d : w, turn = along ? 0 : PI / 2;
      for (const k of [-1, 1]) b.add(cloth, new THREE.PlaneGeometry(long, wide / 2 / cos(0.5)), at(s.x, 0, s.z, turn).multiply(at(0, 2.46, (k * wide) / 4, 0, -PI / 2 + k * 0.5)));
      for (const k of [-1, 1]) b.add(cloth, new THREE.PlaneGeometry(long, 0.22), at(s.x, 0, s.z, turn).multiply(at(0, 2.12, (k * wide) / 2)));
      for (const a of [-1, 1]) for (const k of [-1, 1]) b.add(wood, box(0.07, 2.25, 0.07), at(s.x + a * (w / 2 - 0.3), 1.12, s.z + k * (d / 2 - 0.4)));
    },
    cassa(s, w, d) { b.add(planks, box(w, s.y1 - s.y0, d), at(s.x, (s.y0 + s.y1) / 2, s.z)); },
    botte(s) {
      if (s.shape !== "round") return;
      b.add(wood, lathe([[0, 0], [0.34, 0], [0.42, 0.35], [0.42, 0.7], [0.34, 1.05], [0.3, 1.05], [0.3, 1], [0, 1]], 20), at(s.x, 0, s.z));
      for (const y of [0.2, 0.52, 0.85]) b.add(iron, new THREE.TorusGeometry(y === 0.52 ? 0.425 : 0.395, 0.016, 6, 24), at(s.x, y, s.z, 0, PI / 2));
    },
    pozzo(s) {
      if (s.shape !== "round") return;
      b.add(stone, lathe([[s.r, 0], [s.r, s.y1 - 0.14], [s.r + 0.08, s.y1 - 0.14], [s.r + 0.08, s.y1], [s.r - 0.22, s.y1], [s.r - 0.22, 0.2], [0, 0.2]], 20), at(s.x, 0, s.z));
      for (const k of [-1, 1]) b.add(iron, box(0.07, 1.7, 0.07), at(s.x + k * 0.9, s.y1 + 0.8, s.z));
      b.add(iron, box(1.9, 0.07, 0.07), at(s.x, 2.55, s.z));
      b.add(iron, new THREE.TorusGeometry(0.15, 0.03, 8, 20), at(s.x, 2.36, s.z));
      b.add(wood, lathe([[0, 0], [0.13, 0], [0.16, 0.26], [0.13, 0.26], [0, 0.05]], 14), at(s.x, s.y1, s.z + 0.88));
    },
    carro(s, w, d) {
      b.add(planks, box(w, 0.14, d), at(s.x, 0.62, s.z));
      for (const k of [-1, 1]) {
        b.add(planks, box(0.07, 0.42, d), at(s.x + k * (w / 2 - 0.04), 0.88, s.z));
        b.add(wood, new THREE.TorusGeometry(0.5, 0.05, 8, 26), at(s.x + k * (w / 2 + 0.02), 0.52, s.z, PI / 2));
        for (let i = 0; i < 4; i++) b.add(wood, box(0.05, 0.95, 0.05), at(s.x + k * (w / 2 + 0.02), 0.52, s.z, 0, (i * PI) / 4));
      }
      for (let i = 0; i < 16; i++) b.add(straw, new THREE.IcosahedronGeometry(0.34, 1), at(s.x + (r() - 0.5) * (w - 0.6), 0.9 + r() * 0.22, s.z + (r() - 0.5) * (d - 0.6), r() * 3, r(), 0, 1, 0.7, 1));
      for (const k of [-1, 1]) b.add(wood, box(0.06, 0.06, 1.5), at(s.x + k * 0.4, 0.45, s.z + d / 2 + 0.6, 0, 0.28));
    },
    fieno(s, w, d) {
      b.add(straw, box(w, s.y1, d), at(s.x, s.y1 / 2, s.z));
      for (const k of [-0.28, 0.28]) b.add(wood, w > d ? box(0.04, s.y1 + 0.02, d + 0.02) : box(w + 0.02, s.y1 + 0.02, 0.04), at(s.x + (w > d ? k * w : 0), s.y1 / 2, s.z + (w > d ? 0 : k * d)));
    },
    aiuola(s) {
      if (s.shape !== "round") return;
      b.add(stone, lathe([[s.r, 0], [s.r, s.y1 - 0.08], [s.r + 0.05, s.y1 - 0.08], [s.r + 0.05, s.y1], [s.r - 0.2, s.y1], [s.r - 0.2, 0.3]], 20), at(s.x, 0, s.z));
      b.add(soil, new THREE.CircleGeometry(s.r - 0.18, 20).rotateX(-PI / 2), at(s.x, s.y1 - 0.06, s.z));
      for (let i = 0; i < 16; i++) { const a = r() * 7, q = 0.45 + r() * 0.42; b.add(fruit[i % 5], new THREE.IcosahedronGeometry(0.06, 0), at(s.x + cos(a) * q, s.y1 + 0.03, s.z + sin(a) * q)); }
    },
    tronco(s) {
      b.add(bark, new THREE.CylinderGeometry(0.16, 0.3, 3.3, 10), at(s.x, 1.65, s.z));
      for (let i = 0; i < 9; i++) { const a = (i / 8) * 6.28, q = i === 8 ? 0 : 1.05; b.add(leaves[i % 2], new THREE.IcosahedronGeometry(1, 2), at(s.x + cos(a) * q, 3.95 + (i === 8 ? 0.95 : sin(i * 2.4) * 0.35), s.z + sin(a) * q, r() * 3, r(), 0, 0.95 + r() * 0.3)); }
    },
  };
  for (const s of SOLIDS) wear[s.what](s, s.shape === "box" ? s.hx * 2 : s.r * 2, s.shape === "box" ? s.hz * 2 : s.r * 2);

  // --- Fili di lampadine e bandierine da un lato all'altro ---
  const flags = TEAMS_INK.map((color) => std({ color, side: THREE.DoubleSide }));
  for (const [x0, z0, x1, z1, flagged] of [[-19.9, -9, 19.9, -4, 0], [-19.9, 9, 19.9, 5, 0], [-8, -19.9, -5, 19.9, 1], [9, -19.9, 6, 19.9, 1]] as const) {
    const steps = 34, sag = (t: number) => 6.1 - 1.5 * (1 - (2 * t - 1) ** 2), pts = Array.from({ length: steps + 1 }, (_, i) => new THREE.Vector3(x0 + ((x1 - x0) * i) / steps, sag(i / steps), z0 + ((z1 - z0) * i) / steps));
    flat.add(iron, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, 0.012, 4));
    const turn = Math.atan2(-(z1 - z0), x1 - x0);
    pts.slice(1, -1).forEach((p, i) => {
      if (flagged) flat.add(flags[i % 2], new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.24, 0), new THREE.Vector2(0.24, 0), new THREE.Vector2(0, -0.48)])), at(p.x, p.y, p.z, turn));
      else flat.add(glowing, new THREE.SphereGeometry(0.06, 8, 6), at(p.x, p.y - 0.08, p.z));
    });
  }
  group.add(b.build(own), flat.build(own, { cast: false }));

  // --- Acqua ---
  const wet = painted(256, 256, (c) => {
    const d = dice(66);
    c.fillStyle = "#3f8fa3"; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) { c.strokeStyle = `rgba(215,245,250,${0.08 + d() * 0.22})`; c.lineWidth = 1 + d() * 2; c.beginPath(); c.arc(d() * 256, d() * 256, 6 + d() * 26, d() * 6, d() * 6 + 1.6); c.stroke(); }
  }, own, [2, 2]);
  const water = std({ map: wet, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.92 });
  const pool = new THREE.Mesh(keep(new THREE.CircleGeometry(2.2, 28).rotateX(-PI / 2)), water), top = new THREE.Mesh(keep(new THREE.CircleGeometry(0.95, 24).rotateX(-PI / 2)), water);
  pool.position.y = 0.45;
  top.position.y = 1.9;
  const jet = keep(new THREE.MeshBasicMaterial({ color: "#d5f3f7", transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
  const falls = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.06, 1.22, 1.45, 40, 1, true)), jet);
  falls.position.y = 1.18;
  const veil = painted(256, 64, (c) => { const d = dice(4); for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.15 + d() * 0.6})`; c.fillRect(d() * 256, d() * 64, 1 + d() * 2.5, 8 + d() * 40); } }, own, [3, 1]);
  jet.map = veil;
  group.add(pool, top, falls);

  // --- Cielo, colline e luce ---
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(120, 32, 20)), keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, map: painted(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512), d = dice(2);
    for (const [k, color] of [[0, "#2b3f78"], [0.24, "#5b6bab"], [0.37, "#c98aa0"], [0.45, "#ffb27a"], [0.5, "#ffd9a0"], [1, "#ffd9a0"]] as const) g.addColorStop(k, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 46; i++) {
      const x = d() * 1024, y = 120 + d() * 100, w = 40 + d() * 120;
      const k = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      k.addColorStop(0, `rgba(255,${190 + d() * 40},${170 + d() * 40},.32)`);
      k.addColorStop(1, "rgba(255,200,180,0)");
      for (const o of [0, 1024, -1024]) { c.save(); c.translate(x + o, y); c.scale(w, 7 + d() * 9); c.fillStyle = k; c.fillRect(-1, -1, 2, 2); c.restore(); }
    }
  }, own) })));
  group.add(sky);
  const sun = new THREE.DirectionalLight("#ffc98f", 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const cam = sun.shadow.camera;
  Object.assign(cam, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });
  group.add(sun, sun.target);
  const from = new THREE.Vector3(18, 25, 13);

  return {
    group, sun,
    /** L'acqua scorre, e le ombre si disegnano attorno a chi gioca. */
    update(dt: number, me: THREE.Vector3) {
      wet.offset.x += dt * 0.03;
      wet.offset.y += dt * 0.02;
      veil.offset.y += dt * 1.1;
      // A passi, se no il bordo delle ombre trema.
      const x = Math.round(me.x), z = Math.round(me.z);
      sun.target.position.set(x, 0, z);
      sun.position.copy(sun.target.position).add(from);
    },
  };
}
const TEAMS_INK = ["#3f86dd", "#d9463f"] as const;
