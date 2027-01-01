/** Il tavolo: panno, sponde, legno intarsiato, buche con il bordo d'ottone e sei gambe tornite. */
import * as THREE from "three";
import { HALF_L, HALF_W, HEAD_X, FOOT, POCKETS, type Point } from "../table";
import { BED, CUSHION, OUT_X, OUT_Z, RAIL_UP } from "./misure";

type Own = { dispose: () => void }[];
/** Buche nel panno e nel legno. */
const HOLE = 0.061, NOTCH = 0.066;

/** Un disegno fatto al momento, da usare come texture. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, own: Own, repeat?: readonly [number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  own.push(t);
  return t;
}
/** Numeri a caso, ma sempre gli stessi: la sala è uguale ogni volta. */
export const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

/** Venature del legno, lungo la larghezza del disegno. */
export function grain(c: CanvasRenderingContext2D, base: string, dark: string, seed: number, lines = 90) {
  const { width: w, height: h } = c.canvas, r = dice(seed);
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = dark;
  for (let i = 0; i < lines; i++) {
    const y = r() * h, sway = (r() - 0.5) * h * 0.06;
    c.globalAlpha = 0.05 + r() * 0.2;
    c.lineWidth = 0.5 + r() * 2;
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(w * 0.33, y + sway, w * 0.66, y - sway, w, y);
    c.stroke();
  }
  c.globalAlpha = 1;
}

const rounded = (x: number, y: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

/** Dove l'incavo di ogni buca taglia il bordo interno del legno: da che angolo a che angolo gira. */
function notchArc(at: Point, corner: boolean): [number, number] {
  const [x, y] = at, ex = HALF_L + CUSHION - Math.abs(x), ey = HALF_W + CUSHION - Math.abs(y);
  // Angoli nel primo quadrante, poi specchiati.
  const from = corner ? -Math.acos(ex / NOTCH) : Math.asin(ey / NOTCH), to = corner ? Math.PI - Math.asin(ey / NOTCH) : Math.PI - Math.asin(ey / NOTCH);
  const [sx, sy] = [x < -0.01 ? -1 : 1, Math.sign(y)];
  const mirror = (a: number) => Math.atan2(sy * Math.sin(a), sx * Math.cos(a));
  const [a, b] = sx * sy > 0 ? [mirror(from), mirror(to)] : [mirror(to), mirror(from)];
  return [a, b < a ? b + Math.PI * 2 : b];
}

export function createTable(own: Own) {
  const group = new THREE.Group();
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const add = (g: THREE.BufferGeometry, m: THREE.Material, { cast = true } = {}) => {
    const mesh = new THREE.Mesh(keep(g), m);
    mesh.receiveShadow = true;
    mesh.castShadow = cast;
    group.add(mesh);
    return mesh;
  };
  const weave = painted(256, 256, (c) => {
    c.fillStyle = "#0f5f3f";
    c.fillRect(0, 0, 256, 256);
    const r = dice(11);
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = r() < 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)";
      c.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1);
    }
  }, own, [5, 5]);
  const felt = keep(new THREE.MeshStandardMaterial({ map: weave, roughness: 0.96 }));
  const feltRail = keep(new THREE.MeshStandardMaterial({ color: "#0c4a31", roughness: 0.95, side: THREE.DoubleSide }));
  const wood = keep(new THREE.MeshPhysicalMaterial({ map: painted(1024, 256, (c) => grain(c, "#5a2c17", "#1c0a04", 5, 160), own, [1.2, 1.2]), roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.25 }));
  const brass = keep(new THREE.MeshStandardMaterial({ color: "#c9a14a", metalness: 0.95, roughness: 0.28 }));
  const black = keep(new THREE.MeshStandardMaterial({ color: "#090807", roughness: 1, side: THREE.BackSide }));
  const pearl = keep(new THREE.MeshStandardMaterial({ color: "#f4ecd8", roughness: 0.25 }));
  const chalk = keep(new THREE.MeshBasicMaterial({ color: "#dff2e6", transparent: true, opacity: 0.16, depthWrite: false }));

  // Panno, con i buchi.
  const cloth = new THREE.Shape([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => new THREE.Vector2(x * (OUT_X - 0.02), y * (OUT_Z - 0.02))));
  for (const p of POCKETS) cloth.holes.push(new THREE.Path().absarc(p.at[0], p.at[1], HOLE, 0, Math.PI * 2, true) as THREE.Path);
  add(new THREE.ShapeGeometry(cloth, 24).rotateX(-Math.PI / 2).translate(0, BED, 0), felt, { cast: false });
  // Linea di testa e punto d'appoggio del triangolo.
  const line = add(new THREE.PlaneGeometry(0.004, HALF_W * 2 - 0.01).rotateX(-Math.PI / 2).translate(HEAD_X, BED + 0.0006, 0), chalk, { cast: false });
  const spot = add(new THREE.CircleGeometry(0.008, 20).rotateX(-Math.PI / 2).translate(FOOT[0], BED + 0.0006, 0), chalk, { cast: false });
  line.receiveShadow = spot.receiveShadow = false;

  // Sponde: il naso sporge sopra, sotto rientrano.
  const cut = 0.0905, side = 0.069;
  const prism = (a: Point, b: Point, back: (p: Point, k: number) => Point) => {
    const nose = [0.037, 0], top = [RAIL_UP - 0.002, 1];
    const ring = (p: Point, k: number) => [...[0.004, nose[0], top[0]].map((h, i) => { const [x, y] = back(p, i === 0 ? 0.22 : i === 1 ? 0 : k); return [x, BED + h, -y]; })];
    const [pa, pb] = [ring(a, top[1]), ring(b, top[1])];
    const quads = [[pa[0], pb[0], pb[1], pa[1]], [pa[1], pb[1], pb[2], pa[2]]], tris = [[pa[0], pa[1], pa[2]], [pb[0], pb[2], pb[1]]];
    // I fianchi verso le buche arrivano fino al panno.
    const floorA = [pa[2][0], BED, pa[2][2]], floorB = [pb[2][0], BED, pb[2][2]];
    tris.push([pa[0], pa[2], floorA], [pb[0], floorB, pb[2]]);
    const v = [...quads.flatMap(([p, q, r, s]) => [p, q, r, p, r, s]), ...tris.flat()].flat();
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    add(g, feltRail);
  };
  const DEPTH = CUSHION + 0.004;
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const a: Point = [sx * side, sy * HALF_W], b: Point = [sx * (HALF_L - cut), sy * HALF_W];
      prism(a, b, ([x, y], k) => [x + (x === a[0] ? -sx * 0.0125 : sx * DEPTH * 1.28) * k, y + sy * DEPTH * k]);
    }
  }
  for (const sx of [-1, 1]) {
    const e = HALF_W - cut;
    prism([sx * HALF_L, -e], [sx * HALF_L, e], ([x, y], k) => [x + sx * DEPTH * k, y + Math.sign(y) * DEPTH * 1.28 * k]);
  }

  // Legno: bordo con gli incavi delle buche, e la cassa sotto.
  const frame = rounded(OUT_X, OUT_Z, 0.09), inner = new THREE.Path();
  // In senso antiorario: angolo in basso a destra, in alto a destra, mezzo in alto, in alto a sinistra, in basso a sinistra, mezzo in basso.
  const order = [POCKETS[1], POCKETS[2], POCKETS[5], POCKETS[3], POCKETS[0], POCKETS[4]];
  order.forEach((p, i) => {
    const [a, b] = notchArc(p.at, p.corner);
    const start: Point = [p.at[0] + Math.cos(a) * NOTCH, p.at[1] + Math.sin(a) * NOTCH];
    if (i === 0) inner.moveTo(...start);
    else inner.lineTo(...start);
    inner.absarc(p.at[0], p.at[1], NOTCH, a, b, false);
  });
  inner.closePath();
  frame.holes.push(inner);
  const rim = new THREE.ExtrudeGeometry(frame, { depth: 0.06, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 20 });
  add(rim.rotateX(-Math.PI / 2).translate(0, BED + RAIL_UP - 0.066, 0), wood);
  const chest = rounded(OUT_X - 0.035, OUT_Z - 0.035, 0.07);
  for (const p of POCKETS) chest.holes.push(new THREE.Path().absarc(p.at[0], p.at[1], NOTCH, 0, Math.PI * 2, true) as THREE.Path);
  const body = new THREE.ExtrudeGeometry(chest, { depth: 0.17, bevelEnabled: false, curveSegments: 12 });
  add(body.rotateX(-Math.PI / 2).translate(0, BED - 0.19, 0), wood);
  const band = new THREE.ExtrudeGeometry(rounded(OUT_X - 0.028, OUT_Z - 0.028, 0.075), { depth: 0.012, bevelEnabled: false, curveSegments: 12 });
  add(band.rotateX(-Math.PI / 2).translate(0, BED - 0.175, 0), brass);

  // Buche.
  const floor = keep(new THREE.MeshBasicMaterial({ color: "#040303" }));
  for (const p of POCKETS) {
    const [a, b] = notchArc(p.at, p.corner), [x, y] = p.at;
    add(new THREE.CylinderGeometry(NOTCH - 0.001, NOTCH - 0.008, 0.15, 28, 1, true).translate(x, BED + RAIL_UP - 0.077, -y), black, { cast: false });
    add(new THREE.CircleGeometry(NOTCH, 24).rotateX(-Math.PI / 2).translate(x, BED - 0.1, -y), floor, { cast: false });
    add(new THREE.TorusGeometry(NOTCH + 0.001, 0.0045, 8, 40, b - a).rotateZ(a).rotateX(-Math.PI / 2).translate(x, BED + RAIL_UP + 0.001, -y), brass);
  }

  // Mire di madreperla sul legno.
  const dots: THREE.Vector3[] = [], m = CUSHION + 0.062;
  for (const sy of [-1, 1]) for (const k of [1, 2, 3, 5, 6, 7]) dots.push(new THREE.Vector3(-HALF_L + (k * HALF_L) / 4, 0, sy * (HALF_W + m)));
  for (const sx of [-1, 1]) for (const k of [1, 2, 3]) dots.push(new THREE.Vector3(sx * (HALF_L + m), 0, -HALF_W + (k * HALF_W) / 2));
  const dot = keep(new THREE.CylinderGeometry(0.0075, 0.0075, 0.002, 4)), mires = new THREE.InstancedMesh(dot, pearl, dots.length);
  dots.forEach((d, i) => mires.setMatrixAt(i, new THREE.Matrix4().setPosition(d.x, BED + RAIL_UP + 0.0005, d.z)));
  mires.receiveShadow = true;
  group.add(mires);

  // Gambe.
  const leg = keep(new THREE.LatheGeometry([[0, 0], [0.055, 0], [0.058, 0.03], [0.04, 0.05], [0.034, 0.09], [0.05, 0.16], [0.066, 0.3], [0.06, 0.4], [0.042, 0.46], [0.058, 0.5], [0.075, 0.53], [0.08, 0.62]].map(([x, y]) => new THREE.Vector2(x, y)), 24));
  for (const x of [-OUT_X + 0.17, 0, OUT_X - 0.17]) for (const z of [-OUT_Z + 0.15, OUT_Z - 0.15]) {
    const l = new THREE.Mesh(leg, wood);
    l.position.set(x, 0, z);
    l.castShadow = l.receiveShadow = true;
    group.add(l);
  }
  return group;
}
