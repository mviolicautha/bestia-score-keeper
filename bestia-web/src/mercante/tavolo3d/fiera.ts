/** La piazza: una fiera di paese di sera, con la bancarella del mercante in fondo e il tavolo in mezzo. */
import * as THREE from "three";
import { box, Kit, rod, spot } from "@/components/tavolo3d/kit";
import { glowTexture } from "./festa";
import { canvasTexture, dice, type Owned } from "./tele";

export const TOP = 0.75, RIM = 1.24;
const FELT_R = 1.13;
/** La luce sul tavolo, e il colore delle lampade delle bancarelle. */
const KEY = 30, LAMP = "#ffb964";

const PAINTS = {
  legno: { color: "#6b4426", roughness: 0.8 }, scuro: { color: "#3f2817", roughness: 0.85 }, ottone: { color: "#c9952f", roughness: 0.3, metalness: 0.8 },
  bianco: { color: "#efe3c8", roughness: 0.85 }, limone: { color: "#e8c02c", roughness: 0.6 }, arancio: { color: "#d9701f", roughness: 0.6 }, verde: { color: "#4f7d2e", roughness: 0.75 }, rosso: { color: "#a42a22", roughness: 0.6 },
  ferro: { color: "#23262e", roughness: 0.6 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;

/** Dove sta in piedi un premio di `n` (con o senza il tonto): centro della carta, dal primo a sinistra all'ultimo. */
export const prizeSpot = (i: number, n: number) => new THREE.Vector3((i - (n - 1) / 2) * 0.62, 2.2, -3.1);
/** Dove siede il mercante, dietro il banco. */
export const MERCHANT = { z: -3.72, y: 0.34 };

/** Luci accese come ogni sera, basse mentre si aspetta di scoprire un premio, o di tutti i colori. */
export type Mood = "sera" | "attesa" | "festa";
const COLORED = ["#ffc66b", "#ff6250", "#59d98c", "#68a9ff", "#ff8fd8"].map((c) => new THREE.Color(c));

export interface Fair {
  group: THREE.Group;
  /** Il tavolo si allarga di questi metri quando si è in tanti. */
  widen: (extra: number) => void;
  update: (dt: number) => void;
  mood: Mood;
  /** Chi ha chiesto meno movimento: le luci cambiano colore, ma non corrono. */
  still: boolean;
  /** Un lampo corre lungo le lucine: un'offerta, una vendita. */
  wave: () => void;
  /** Il bagliore di un fuoco d'artificio sulla piazza. */
  flash: (color: THREE.Color) => void;
  shadows: boolean;
}

/** `prizes`: quanti premi si appendono alla bancarella. */
export function createFair(scene: THREE.Scene, own: Owned, prizes: number): Fair {
  const group = new THREE.Group(), table = new THREE.Group(), m4 = new THREE.Matrix4();
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (p: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(p));
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const o = new THREE.Mesh(keep(g), m);
    o.castShadow = cast;
    o.receiveShadow = true;
    return o;
  };
  const add = <T extends THREE.Object3D>(o: T, to: THREE.Object3D = group) => { to.add(o); return o; };

  // ---- Notte: cielo, luna, paese in cima al colle.
  scene.background = keep(canvasTexture(1024, 576, drawSky));
  scene.fog = new THREE.Fog("#131a33", 9, 24);
  const hills = keep(canvasTexture(2048, 512, drawTown));
  const town = add(mesh(new THREE.PlaneGeometry(26, 6.5), keep(new THREE.MeshBasicMaterial({ map: hills, transparent: true, fog: false, toneMapped: false }))));
  town.position.set(0, 0.75, -12);
  town.receiveShadow = false;

  // ---- Piazza di sassi.
  const stones = keep(canvasTexture(1024, 1024, drawStones));
  stones.wrapS = stones.wrapT = THREE.RepeatWrapping;
  stones.repeat.set(7, 7);
  add(mesh(new THREE.CircleGeometry(15, 48).rotateX(-Math.PI / 2), std({ map: stones, roughness: 0.9 })));

  // ---- Tavolo tondo con la tovaglia.
  const cloth = keep(canvasTexture(1024, 1024, drawCloth));
  const top = add(mesh(new THREE.CircleGeometry(FELT_R, 96).rotateX(-Math.PI / 2), std({ map: cloth, roughness: 1, shadowSide: THREE.DoubleSide }), true), table);
  top.position.y = TOP;
  const red = std({ color: "#6b1720", roughness: 0.9, side: THREE.DoubleSide });
  add(mesh(drape(), red, true), table);
  const trim = add(mesh(new THREE.TorusGeometry(FELT_R + 0.002, 0.008, 8, 120).rotateX(Math.PI / 2), std({ color: "#c9952f", roughness: 0.35, metalness: 0.75 })), table);
  trim.position.y = TOP + 0.003;
  group.add(table);

  // ---- Bancarella del mercante, e due più piccole ai lati.
  const main = add(stall(own, { width: 3.9, stripes: ["#b3262b", "#f3e6c8"], sign: "MERCANTE IN FIERA" }));
  main.position.z = -3.5;
  const props = new Kit(PAINTS);
  props.add("scuro", box(3.5, 0.05, 0.05), spot(0, 2.52, 0.4));
  for (let i = 0; i < prizes; i++) for (const s of [-1, 1]) props.add("ottone", rod(0.006, 0.1, 0.006, 6), spot(prizeSpot(i, prizes).x + s * 0.12, 2.48, 0.4));
  add(new THREE.Group().add(...props.build(own)), main);
  for (const s of [-1, 1]) {
    const side = add(stall(own, { width: 2.3, stripes: s < 0 ? ["#1f5c4a", "#efe3c8"] : ["#234a86", "#efe3c8"], fruit: true }));
    side.position.set(s * 4.3, 0, -3.9);
    side.rotation.y = -s * 0.5;
  }

  // ---- Lucine e bandierine da un palo all'altro.
  const ropes = [[[-5.2, 3.1, -1.6], [-1.9, 3.05, -2.9]], [[-1.9, 3.05, -2.9], [1.9, 3.05, -2.9]], [[1.9, 3.05, -2.9], [5.2, 3.1, -1.6]], [[-5.2, 3.3, -5.2], [0, 3.5, -4.8]], [[0, 3.5, -4.8], [5.2, 3.3, -5.2]]]
    .map(([a, b]) => {
      const p = new THREE.Vector3(...(a as [number, number, number])), q = new THREE.Vector3(...(b as [number, number, number]));
      return new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => p.clone().lerp(q, i / 8).setY(p.y + (q.y - p.y) * (i / 8) - 0.34 * Math.sin((Math.PI * i) / 8))));
    });
  const cord = std({ color: "#0b0e18", roughness: 1 });
  for (const r of ropes) add(mesh(new THREE.TubeGeometry(r, 40, 0.007, 4), cord));
  const PER = 11, HUNG = ropes.length * PER, around = signBulbs();
  const bulbs = keep(new THREE.InstancedMesh(keep(new THREE.SphereGeometry(0.042, 10, 8)), keep(new THREE.MeshBasicMaterial({ toneMapped: false, fog: false })), HUNG + around.length));
  const flags = keep(new THREE.InstancedMesh(keep(flag()), std({ roughness: 0.9, side: THREE.DoubleSide }), 3 * PER));
  const colors = ["#c8342f", "#e9b52e", "#2f7d4f", "#2c62ad", "#efe3c8"].map((c) => new THREE.Color(c)), white = new THREE.Color();
  ropes.forEach((r, k) => {
    for (let i = 0; i < PER; i++) {
      const p = r.getPointAt((i + 0.5) / PER), n = k * PER + i;
      bulbs.setMatrixAt(n, m4.setPosition(p.x, p.y - 0.05, p.z));
      bulbs.setColorAt(n, white);
      if (k > 2) continue;
      const f = r.getPointAt(Math.min(0.99, (i + 1) / PER)), t = r.getTangentAt((i + 0.5) / PER);
      flags.setMatrixAt(n, new THREE.Matrix4().makeRotationY(-Math.atan2(t.z, t.x)).setPosition(f.x, f.y, f.z));
      flags.setColorAt(n, colors[(i + k * 2) % colors.length]);
    }
  });
  around.forEach((p, i) => {
    bulbs.setMatrixAt(HUNG + i, new THREE.Matrix4().makeScale(0.5, 0.5, 0.5).setPosition(p));
    bulbs.setColorAt(HUNG + i, white);
  });
  // Attorno a ogni lampadina il suo alone.
  const halos = keep(new THREE.BufferGeometry()), at = new Float32Array(HUNG * 3), haloColors = new THREE.BufferAttribute(new Float32Array(HUNG * 3), 3);
  for (let i = 0; i < HUNG; i++) {
    bulbs.getMatrixAt(i, m4);
    at.set([m4.elements[12], m4.elements[13], m4.elements[14]], i * 3);
  }
  m4.identity();
  halos.setAttribute("position", new THREE.BufferAttribute(at, 3));
  halos.setAttribute("color", haloColors);
  const glow = new THREE.Points(halos, keep(new THREE.PointsMaterial({ map: keep(glowTexture()), size: 0.42, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })));
  group.add(bulbs, flags, glow);

  // ---- Luci: una sul tavolo, che fa le ombre, e una calda per bancarella.
  const key = new THREE.SpotLight("#ffe3b4", KEY, 12, 0.62, 0.65, 1.6);
  key.position.set(0.5, 4.3, 1.5);
  key.target.position.set(0, 0.6, -0.1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 8;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  own.push(key);
  group.add(key, key.target);
  const lamps = [[0, 2.35, -2.55, 7], [-4, 2, -3.2, 5], [4, 2, -3.2, 5]].map(([x, y, z, power]) => {
    const l = new THREE.PointLight(LAMP, power, 6, 1.7);
    l.position.set(x, y, z);
    group.add(l);
    return { l, power };
  });
  scene.add(group);

  let time = 0, mood: Mood = "sera";
  /** Quanto sono accese le luci (scende nell'attesa), quanto è passato dall'ultima onda, quanto resta del bagliore. */
  let power = 1, since = 9, spark = 0;
  const hue = new THREE.Color(LAMP), c = new THREE.Color();
  return {
    group,
    still: false,
    widen(extra) {
      const k = 1 + extra / RIM;
      table.scale.set(k, 1, k);
    },
    get mood() { return mood; },
    set mood(to) { mood = to; },
    wave() { since = 0; },
    flash(color) {
      hue.copy(color);
      spark = 1;
    },
    update(dt) {
      time += dt;
      since += dt;
      spark = Math.max(0, spark - dt * 1.6);
      power = THREE.MathUtils.damp(power, mood === "attesa" ? 0.38 : 1, 4, dt);
      const feast = mood === "festa", quick = mood !== "sera" && !this.still;
      for (let i = 0; i < bulbs.count; i++) {
        const sign = i >= HUNG, k = sign ? i - HUNG : i;
        // Attorno all'insegna le luci si rincorrono, più in fretta quando si festeggia e quando si aspetta.
        const chase = sign ? ((k - Math.floor(time * (this.still ? 0 : quick ? 6 : 3))) % 3 + 3) % 3 === 0 ? 1.15 : 0.35 : 0.8 + 0.3 * Math.sin(time * (feast && quick ? 4 : 1.2) + i * 2.1);
        const passing = sign ? 0 : Math.max(0, 1 - Math.abs(since * 3.2 - (Math.abs(at[i * 3]) / 5.2) * 2.4) * 2.2);
        c.copy(COLORED[feast ? (k + Math.floor(time * (quick ? 2 : 0.4))) % COLORED.length : 0]).multiplyScalar((sign ? chase : chase * power) + passing * 1.2);
        bulbs.setColorAt(i, c);
        if (!sign) haloColors.setXYZ(i, c.r * 0.45, c.g * 0.45, c.b * 0.45);
      }
      bulbs.instanceColor!.needsUpdate = haloColors.needsUpdate = true;
      key.intensity = KEY * (0.35 + 0.65 * power);
      for (const { l, power: full } of lamps) {
        l.color.set(LAMP).lerp(hue, spark * 0.85);
        l.intensity = full * power * (1 + spark * 0.9);
      }
    },
    get shadows() { return key.castShadow; },
    set shadows(on) { key.castShadow = on; },
  };
}

/** Le lampadine attorno all'insegna, in giro: stanno appena davanti alla mantovana (vedi `stall`). */
function signBulbs() {
  const W = 1.33, H = 0.135, at = new THREE.Vector3(-0.01, 2.64, -2.71), across = 26, up = 2, out: THREE.Vector3[] = [];
  for (let i = 0; i <= across; i++) out.push(new THREE.Vector3(-W + (2 * W * i) / across, H, 0));
  for (let i = 1; i <= up; i++) out.push(new THREE.Vector3(W, H - (2 * H * i) / (up + 1), 0));
  for (let i = across; i >= 0; i--) out.push(new THREE.Vector3(-W + (2 * W * i) / across, -H, 0));
  for (let i = up; i >= 1; i--) out.push(new THREE.Vector3(-W, H - (2 * H * i) / (up + 1), 0));
  return out.map((p) => p.add(at));
}

/** La tovaglia che scende dal bordo, a pieghe. */
function drape() {
  const N = 180, rows = [[1.128, 0.751], [1.15, 0.74], [1.17, 0.68], [1.18, 0.5], [1.19, 0.3], [1.2, 0.16]], at: number[] = [], index: number[] = [];
  rows.forEach(([r, y], j) => {
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, fold = 0.032 * (j / (rows.length - 1)) ** 0.7 * (j < 2 ? 0 : 1);
      const k = r + fold * Math.sin(a * 26) + fold * 0.4 * Math.sin(a * 11 + 1);
      at.push(Math.sin(a) * k, y, Math.cos(a) * k);
      if (j && i < N) {
        const p = j * (N + 1) + i, q = p - N - 1;
        index.push(q, p, p + 1, q, p + 1, q + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function flag() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.1, 0, 0, 0, -0.24, 0, 0.1, 0, 0], 3));
  g.computeVertexNormals();
  return g;
}

/** Banco di legno, quattro pali e tenda a strisce con la mantovana smerlata. */
function stall(own: Owned, o: { width: number; stripes: [string, string]; sign?: string; fruit?: boolean }) {
  const kit = new Kit(PAINTS), g = new THREE.Group(), w = o.width, x = w / 2 - 0.06;
  kit.add("legno", box(w, 0.06, 0.7), spot(0, 1.0, 0.25));
  kit.add("scuro", box(w - 0.1, 0.97, 0.05), spot(0, 0.5, 0.5));
  for (let i = 0; i < Math.round(w * 3); i++) kit.add("legno", box(w / Math.round(w * 3) - 0.025, 0.9, 0.03), spot(-w / 2 + 0.05 + (i + 0.5) * ((w - 0.1) / Math.round(w * 3)), 0.5, 0.535));
  for (const s of [-1, 1]) {
    kit.add("scuro", rod(0.035, 2.75, 0.035, 10), spot(s * x, 1.37, 0.55));
    kit.add("scuro", rod(0.035, 3.1, 0.035, 10), spot(s * x, 1.55, -0.65));
  }
  if (o.fruit) {
    // Cassette in mostra, piene di roba di stagione.
    const kinds = ["limone", "arancio", "verde", "rosso"] as const, r = dice(Math.round(w * 97) + o.stripes[0].length);
    kinds.slice(0, 3).forEach((k, i) => {
      const at = spot((i - 1) * 0.68, 1.12, 0.28, 0.28);
      kit.add("legno", box(0.58, 0.14, 0.42), at);
      for (let n = 0; n < 16; n++) kit.add(k, new THREE.SphereGeometry(0.058, 10, 8), at.clone().multiply(spot(((n % 5) - 2) * 0.108 + r() * 0.02, 0.085 + r() * 0.03, (Math.floor(n / 5) - 1.2) * 0.115)));
    });
  }
  g.add(...kit.build(own));
  const [a, b] = o.stripes, N = Math.round(w / 0.32);
  const stripes = canvasTexture(1024, 256, (c) => {
    for (let i = 0; i < N; i++) { c.fillStyle = i % 2 ? b : a; c.fillRect((i * 1024) / N, 0, 1024 / N + 1, 256); }
  });
  const edging = canvasTexture(2048, 160, (c) => {
    const s = 2048 / N;
    for (let i = 0; i < N; i++) {
      c.fillStyle = i % 2 ? b : a;
      c.beginPath(); c.moveTo(i * s, 0); c.lineTo((i + 1) * s, 0); c.lineTo((i + 1) * s, 100); c.arc((i + 0.5) * s, 100, s / 2, 0, Math.PI); c.closePath(); c.fill();
    }
    if (!o.sign) return;
    c.fillStyle = "#1c120c";
    c.beginPath(); c.roundRect(390, 8, 1268, 124, 34); c.fill();
    c.strokeStyle = "#e0ad3c"; c.lineWidth = 6; c.stroke();
    c.fillStyle = "#ffd77a";
    c.font = "700 88px Georgia, serif";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.letterSpacing = "10px";
    c.fillText(o.sign, 1029, 74);
  });
  const cloth = (map: THREE.Texture, p: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide, ...p });
  const roofMat = cloth(stripes), edgeMat = cloth(edging, { alphaTest: 0.5, emissive: "#ffffff", emissiveMap: edging, emissiveIntensity: 0.18 });
  const roofGeo = new THREE.PlaneGeometry(w + 0.3, 1.52), edgeGeo = new THREE.PlaneGeometry(w + 0.3, 0.3);
  const roof = new THREE.Mesh(roofGeo, roofMat), front = new THREE.Mesh(edgeGeo, edgeMat);
  roof.position.set(0, 2.94, 0.03);
  roof.rotation.x = -Math.PI / 2 + 0.26;
  front.position.set(0, 2.62, 0.77);
  own.push(stripes, edging, roofMat, edgeMat, roofGeo, edgeGeo);
  g.add(roof, front);
  return g;
}

function drawSky(g: CanvasRenderingContext2D) {
  const { width: W, height: H } = g.canvas, r = dice(77);
  const f = g.createLinearGradient(0, 0, 0, H);
  f.addColorStop(0, "#0a1030"); f.addColorStop(0.3, "#1a2450"); f.addColorStop(0.5, "#33335f"); f.addColorStop(1, "#131a33");
  g.fillStyle = f; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,250,230,${0.25 + r() * 0.7})`; g.beginPath(); g.arc(r() * W, r() * H * 0.4, 0.4 + r() * 0.9, 0, 7); g.fill(); }
}

/** Il colle con il paese: case, campanile, finestre accese. */
function drawTown(g: CanvasRenderingContext2D) {
  const { width: W, height: H } = g.canvas, r = dice(4242);
  const hill = (x: number) => H * (0.62 - 0.3 * Math.exp(-(((x - W * 0.62) / 420) ** 2)) - 0.1 * Math.exp(-(((x - W * 0.18) / 260) ** 2)));
  g.fillStyle = "#151c3a";
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) g.lineTo(x, hill(x));
  g.lineTo(W, H); g.fill();
  const house = (x: number, w: number, h: number, shade: string) => {
    const y = hill(x + w / 2) + 14;
    g.fillStyle = shade;
    g.fillRect(x, y - h, w, h + 40);
    g.beginPath(); g.moveTo(x - 4, y - h); g.lineTo(x + w / 2, y - h - w * 0.28); g.lineTo(x + w + 4, y - h); g.fill();
    for (let u = x + 7; u < x + w - 8; u += 15) for (let v = y - h + 9; v < y - 6; v += 20) if (r() < 0.42) { g.fillStyle = r() < 0.8 ? "#ffcf78" : "#ffe9b8"; g.fillRect(u, v, 6, 9); }
  };
  for (let x = W * 0.36; x < W * 0.88; x += 30 + r() * 22) house(x, 38 + r() * 34, 26 + r() * 46, ["#1d2547", "#232b50", "#1a2140"][Math.floor(r() * 3)]);
  for (let x = W * 0.08; x < W * 0.27; x += 40 + r() * 40) house(x, 34 + r() * 26, 20 + r() * 26, "#1b2344");
  // Campanile
  const cx = W * 0.62, cy = hill(cx);
  g.fillStyle = "#262f57"; g.fillRect(cx - 18, cy - 128, 36, 150);
  g.beginPath(); g.moveTo(cx - 24, cy - 128); g.lineTo(cx, cy - 176); g.lineTo(cx + 24, cy - 128); g.fill();
  g.fillStyle = "#ffcf78"; g.beginPath(); g.roundRect(cx - 8, cy - 116, 16, 26, 8); g.fill();
}

function drawStones(g: CanvasRenderingContext2D) {
  const { width: W, height: H } = g.canvas, r = dice(99), n = 16, s = W / n;
  g.fillStyle = "#1f1d22"; g.fillRect(0, 0, W, H);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i * s + (j % 2 ? s / 2 : 0), k = 48 + r() * 26;
      g.fillStyle = `rgb(${k + 8},${k + 3},${k})`;
      for (const shift of [0, -W]) { g.beginPath(); g.roundRect(x + shift + 3, j * s + 3, s - 6 - r() * 3, s - 6 - r() * 3, 15); g.fill(); }
    }
}

/** Tovaglia rossa: greca d'oro, rosone e scritta in tondo. */
function drawCloth(g: CanvasRenderingContext2D) {
  const C = 512, r = dice(7), f = g.createRadialGradient(C, C, 40, C, C, C), gold = "rgba(236,190,92,.9)";
  f.addColorStop(0, "#8f232c"); f.addColorStop(0.7, "#7a1a24"); f.addColorStop(1, "#5d121b");
  g.fillStyle = f; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 24000; i++) { g.fillStyle = r() < 0.5 ? "rgba(255,255,255,.03)" : "rgba(0,0,0,.05)"; g.fillRect(r() * 1024, r() * 1024, 2, 1); }
  const turn = (a: number, d: number, draw: () => void) => { g.save(); g.translate(C, C); g.rotate(a); g.translate(0, -d); draw(); g.restore(); };
  g.strokeStyle = g.fillStyle = gold;
  for (const [d, w] of [[496, 5], [484, 2], [258, 2], [250, 1.2]]) { g.lineWidth = w; g.beginPath(); g.arc(C, C, d, 0, 7); g.stroke(); }
  for (let i = 0; i < 40; i++) turn((i / 40) * Math.PI * 2, 470, () => { g.beginPath(); g.moveTo(-15, 7); g.quadraticCurveTo(0, -16, 15, 7); g.quadraticCurveTo(0, 0, -15, 7); g.fill(); });
  for (let i = 0; i < 16; i++) turn((i / 16) * Math.PI * 2, 225, () => { g.beginPath(); g.ellipse(0, 0, 7, 21, 0, 0, 7); g.lineWidth = 2; g.stroke(); });
}
