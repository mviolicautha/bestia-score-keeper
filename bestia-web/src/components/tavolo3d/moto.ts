/**
 * Una Superveloce 800 rossa e argento, costruita nel codice: carene come superfici tese fra curve disegnate sul profilo
 * vero, il resto con tubi e torniti. Metri; il muso guarda +x, y in su, la destra di chi guida è +z.
 */
import * as THREE from "three";
import { box, Kit, rod, spot } from "./kit";

const PAINTS = {
  rosso: { color: "#b90c17", roughness: 0.18, metalness: 0.2, side: THREE.DoubleSide },
  argento: { color: "#a9aeb6", roughness: 0.27, metalness: 0.6, side: THREE.DoubleSide },
  nero: { color: "#17181c", roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide },
  motore: { color: "#2b2d33", roughness: 0.42, metalness: 0.55 },
  acciaio: { color: "#7d828a", roughness: 0.35, metalness: 0.7 },
  gomma: { color: "#121215", roughness: 0.8 },
  oro: { color: "#c99a4a", roughness: 0.3, metalness: 0.7 },
  cromo: { color: "#d3d7dd", roughness: 0.2, metalness: 0.85, side: THREE.DoubleSide },
  sella: { color: "#1d1c20", roughness: 0.75, side: THREE.DoubleSide },
  fanale: { color: "#fffbe8", emissive: "#fff1c4", emissiveIntensity: 1.6 },
  stop: { color: "#ff2a2a", emissive: "#ff1a1a", emissiveIntensity: 1.2 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;
type Paint = keyof typeof PAINTS;
type P3 = readonly [number, number, number];
const V = (p: P3) => new THREE.Vector3(...p);

const WHEEL = { front: { x: 0.69, y: 0.3, r: 0.3, w: 0.06 }, rear: { x: -0.69, y: 0.315, r: 0.315, w: 0.09 } };

/** Superficie liscia che passa per le curve date, una dopo l'altra; le facce guardano verso l'esterno della moto. */
function skin(rails: readonly (readonly P3[])[], nu = 26, nv = 5) {
  const across = rails.length - 1, rows = across * nv, points: number[] = [], index: number[] = [];
  const curves = rails.map((r) => new THREE.CatmullRomCurve3(r.map(V), false, "centripetal"));
  for (let i = 0; i <= nu; i++) {
    const at = curves.map((c) => c.getPoint(i / nu)), line = at.length > 2 ? new THREE.CatmullRomCurve3(at, false, "centripetal") : new THREE.LineCurve3(at[0], at[1]);
    for (let k = 0; k <= rows; k++) line.getPoint(k / rows).toArray(points, points.length);
  }
  for (let i = 0; i < nu; i++) for (let k = 0; k < rows; k++) { const a = i * (rows + 1) + k, b = a + rows + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingBox();
  // "Fuori" è lontano dall'asse della moto; per i pezzi che la attraversano, dal loro centro.
  const c = g.boundingBox!.getCenter(new THREE.Vector3()), p = g.getAttribute("position"), n = g.getAttribute("normal");
  if (Math.abs(c.z) > 0.01) c.z = 0;
  let out = 0;
  for (let i = 0; i < p.count; i++) out += (p.getY(i) - c.y) * n.getY(i) * (c.z ? 1 : 0.3) + (p.getZ(i) - c.z) * n.getZ(i);
  if (out < 0) {
    g.setIndex(index.flatMap((_, i) => (i % 3 ? [] : [index[i], index[i + 2], index[i + 1]])));
    g.computeVertexNormals();
  }
  return g;
}
const other = (rail: readonly P3[]) => rail.map(([x, y, z]): P3 => [x, y, -z]);
/** Tubo che passa per i punti. */
const tube = (r: number, ...points: P3[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(V), false, "centripetal"), Math.max(1, (points.length - 1) * 6), r, 10);
const straight = (r: number, a: P3, b: P3) => new THREE.TubeGeometry(new THREE.LineCurve3(V(a), V(b)), 1, r, 10);
const lathe = (points: (readonly [number, number])[], n = 56) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), n).rotateX(Math.PI / 2);

/** "SUPERVELOCE" sulla carena argento: un foglietto appena sopra la superficie. */
function decal(own: { dispose: () => void }[]) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = "#1c2c78";
  g.font = "italic 900 104px Arial, sans-serif";
  g.fillText("SUPERVELOCE", 512, 68, 980);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const paint = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  own.push(map, paint);
  return paint;
}

function wheel(put: (p: Paint, g: THREE.BufferGeometry, at?: THREE.Matrix4) => void, { x, y, r, w }: (typeof WHEEL)["front"], discs: readonly { z: number; r: number }[]) {
  const at = spot(x, y, 0), rim = r - 0.085;
  // Gomma bombata, cerchio con il canale, cinque razze doppie, mozzo.
  put("gomma", lathe([[rim, -w * 0.8], [rim + 0.03, -w * 0.98], [r - 0.03, -w], [r - 0.01, -w * 0.72], [r, -w * 0.3], [r, w * 0.3], [r - 0.01, w * 0.72], [r - 0.03, w], [rim + 0.03, w * 0.98], [rim, w * 0.8]]), at);
  put("oro", lathe([[rim + 0.008, -w * 0.82], [rim - 0.012, -w * 0.8], [rim - 0.022, -w * 0.5], [rim - 0.026, 0], [rim - 0.022, w * 0.5], [rim - 0.012, w * 0.8], [rim + 0.008, w * 0.82]]), at);
  put("oro", rod(0.045, w * 1.3, 0.045, 24).rotateX(Math.PI / 2), at);
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const a = (i / 5) * Math.PI * 2 + 0.3, b = a + s * 0.17, z = w * 0.25;
      put("oro", new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(Math.cos(a) * 0.03, Math.sin(a) * 0.03, z), new THREE.Vector3(Math.cos(b) * (rim - 0.015), Math.sin(b) * (rim - 0.015), z * 0.4)), 1, 0.012, 8), at);
    }
  for (const { z, r: size } of discs) {
    const hole = new THREE.Path(), ring = new THREE.Shape().absarc(0, 0, size, 0, Math.PI * 2, false);
    hole.absarc(0, 0, size - 0.036, 0, Math.PI * 2, true);
    ring.holes.push(hole);
    put("acciaio", new THREE.ExtrudeGeometry(ring, { depth: 0.005, bevelEnabled: false, curveSegments: 40 }), spot(x, y, z - 0.0025));
    for (let i = 0; i < 8; i++) put("nero", box(0.012, size - 0.07, 0.006), spot(x, y, z).multiply(spot(0, 0, 0, 0, 0, (i / 8) * Math.PI * 2)).multiply(spot(0, size / 2, 0)));
  }
}

export function createMoto(own: { dispose: () => void }[]) {
  const kit = new Kit<Paint>(PAINTS), group = new THREE.Group();
  const put = (p: Paint, g: THREE.BufferGeometry, at?: THREE.Matrix4) => kit.add(p, g, at);
  /** Un pezzo su tutti e due i fianchi, disegnato a destra. */
  const sides = (p: Paint, rails: readonly (readonly P3[])[], nu?: number) => { put(p, skin(rails, nu)); put(p, skin(rails.map(other), nu)); };
  /** Un corpo che attraversa la mezzeria: la prima curva è quella di mezzo, in alto. */
  const body = (p: Paint, rails: readonly (readonly P3[])[], nu?: number) => put(p, skin([...rails.slice(1).reverse().map(other), ...rails], nu));
  const pair = (p: Paint, make: (s: 1 | -1) => THREE.BufferGeometry) => { put(p, make(1)); put(p, make(-1)); };

  wheel(put, WHEEL.front, [{ z: -0.075, r: 0.155 }, { z: 0.075, r: 0.155 }]);
  wheel(put, WHEEL.rear, [{ z: -0.1, r: 0.11 }]);

  // ---- Rosso: serbatoio, codino, cupolino, parafango.
  body("rosso", [
    [[0.385, 0.9, 0], [0.26, 0.95, 0], [0.08, 0.955, 0], [-0.1, 0.89, 0], [-0.235, 0.78, 0]],
    [[0.385, 0.885, 0.1], [0.26, 0.93, 0.135], [0.08, 0.93, 0.138], [-0.1, 0.862, 0.1], [-0.235, 0.77, 0.07]],
    [[0.38, 0.82, 0.145], [0.24, 0.85, 0.195], [0.07, 0.835, 0.192], [-0.09, 0.775, 0.13], [-0.235, 0.735, 0.09]],
    [[0.375, 0.775, 0.13], [0.23, 0.775, 0.148], [0.05, 0.75, 0.14], [-0.1, 0.715, 0.11], [-0.235, 0.7, 0.1]],
    [[0.36, 0.69, 0.15], [0.2, 0.675, 0.17], [0.02, 0.645, 0.165], [-0.12, 0.62, 0.145], [-0.27, 0.61, 0.115]],
  ]);
  body("rosso", [
    [[-0.2, 0.735, 0], [-0.4, 0.75, 0], [-0.52, 0.83, 0], [-0.58, 0.9, 0], [-0.69, 0.9, 0], [-0.82, 0.87, 0]],
    [[-0.2, 0.735, 0.1], [-0.4, 0.765, 0.125], [-0.52, 0.835, 0.12], [-0.58, 0.88, 0.1], [-0.69, 0.88, 0.09], [-0.82, 0.86, 0.055]],
    [[-0.2, 0.66, 0.125], [-0.4, 0.69, 0.13], [-0.52, 0.75, 0.12], [-0.58, 0.785, 0.11], [-0.69, 0.82, 0.09], [-0.82, 0.835, 0.055]],
    [[-0.2, 0.62, 0.08], [-0.4, 0.655, 0.08], [-0.52, 0.72, 0.07], [-0.58, 0.755, 0.065], [-0.69, 0.795, 0.055], [-0.82, 0.822, 0.035]],
    [[-0.2, 0.615, 0], [-0.4, 0.65, 0], [-0.52, 0.715, 0], [-0.58, 0.75, 0], [-0.69, 0.79, 0], [-0.82, 0.82, 0]],
  ]);
  // Cupolino corto e teso: il faro sta dietro il bordo della ruota, il plexiglas sale quasi dritto.
  const nose: P3[][] = [
    [[0.855, 0.925, 0], [0.83, 0.945, 0], [0.8, 0.965, 0]],
    [[0.86, 0.902, 0.058], [0.815, 0.93, 0.103], [0.765, 0.955, 0.14]],
    [[0.866, 0.845, 0.083], [0.81, 0.85, 0.14], [0.735, 0.86, 0.178]],
    [[0.858, 0.787, 0.058], [0.8, 0.755, 0.123], [0.72, 0.73, 0.175]],
    [[0.852, 0.763, 0], [0.8, 0.712, 0], [0.71, 0.68, 0]],
  ];
  body("rosso", nose, 12);
  sides("rosso", [
    [[0.735, 0.86, 0.178], [0.69, 0.785, 0.195], [0.59, 0.748, 0.205], [0.45, 0.75, 0.2], [0.25, 0.768, 0.172], [0.1, 0.755, 0.155]],
    [[0.728, 0.795, 0.18], [0.675, 0.753, 0.2], [0.585, 0.724, 0.213], [0.45, 0.72, 0.21], [0.25, 0.722, 0.186], [0.08, 0.705, 0.166]],
    [[0.72, 0.73, 0.175], [0.665, 0.71, 0.197], [0.58, 0.698, 0.21], [0.45, 0.688, 0.212], [0.25, 0.676, 0.192], [0.05, 0.655, 0.168]],
  ]);
  const rim: P3[] = [[0.765, 0.955, 0.14], [0.7, 1.005, 0.152], [0.63, 1.043, 0.157], [0.55, 1.062, 0.158], [0.47, 1.052, 0.162]];
  sides("rosso", [
    rim,
    [[0.75, 0.912, 0.162], [0.686, 0.965, 0.172], [0.616, 1.01, 0.173], [0.54, 1.037, 0.169], [0.468, 1.043, 0.166]],
    [[0.735, 0.86, 0.178], [0.676, 0.922, 0.184], [0.606, 0.976, 0.182], [0.53, 1.013, 0.176], [0.465, 1.033, 0.169]],
  ]);
  const arc = (r: number, z: number): P3[] => [0.75, 1.0, 1.3, 1.65, 1.95].map((a) => [WHEEL.front.x + Math.cos(a) * r, WHEEL.front.y + Math.sin(a) * r, z * (a < 0.8 ? 0.5 : 1)]);
  body("rosso", [arc(0.324, 0), arc(0.318, 0.042), arc(0.292, 0.07)]);

  // ---- Argento: i fianchi, a punta verso il basso.
  const flank: P3[][] = [
    [[0.708, 0.722, 0.186], [0.6, 0.59, 0.203], [0.46, 0.38, 0.19], [0.345, 0.22, 0.165], [0.315, 0.085, 0.1]],
    [[0.41, 0.688, 0.224], [0.42, 0.58, 0.23], [0.35, 0.41, 0.21], [0.255, 0.23, 0.178], [0.26, 0.078, 0.108]],
    [[0.05, 0.652, 0.178], [0.2, 0.55, 0.205], [0.235, 0.46, 0.198], [0.125, 0.25, 0.165], [0.2, 0.075, 0.1]],
  ];
  sides("argento", flank);
  pair("rosso", (s) => straight(0.007, [0.335, 0.205, s * 0.175], [0.205, 0.215, s * 0.183]));
  pair("rosso", (s) => tube(0.014, [0.42, 0.36, s * 0.165], [0.36, 0.22, s * 0.15], [0.335, 0.1, s * 0.09]));

  // ---- Nero: sella, puntale, abitacolo, parafanghi, telaietto, forcellone.
  body("sella", [
    [[-0.215, 0.79, 0], [-0.32, 0.785, 0], [-0.43, 0.81, 0], [-0.52, 0.875, 0], [-0.58, 0.918, 0]],
    [[-0.215, 0.775, 0.07], [-0.32, 0.778, 0.1], [-0.43, 0.802, 0.105], [-0.52, 0.862, 0.095], [-0.58, 0.905, 0.07]],
    [[-0.205, 0.73, 0.1], [-0.32, 0.738, 0.128], [-0.43, 0.77, 0.13], [-0.52, 0.83, 0.122], [-0.58, 0.878, 0.1]],
  ]);
  body("nero", [
    [[0.3, 0.25, 0], [0.1, 0.25, 0], [-0.2, 0.23, 0], [-0.44, 0.2, 0]],
    [[0.28, 0.24, 0.15], [0.1, 0.25, 0.158], [-0.2, 0.225, 0.135], [-0.44, 0.195, 0.07]],
    [[0.29, 0.1, 0.105], [0.1, 0.11, 0.125], [-0.2, 0.145, 0.105], [-0.44, 0.17, 0.05]],
    [[0.3, 0.075, 0], [0.1, 0.08, 0], [-0.2, 0.11, 0], [-0.44, 0.15, 0]],
  ]);
  put("nero", box(0.28, 0.12, 0.33), spot(0.54, 0.75, 0, 0, 0, 0.05));
  put("nero", box(0.04, 0.1, 0.2), spot(0.62, 0.865, 0, 0, 0, 0.45));
  put("nero", box(0.05, 0.36, 0.3), spot(0.375, 0.42, 0, 0, 0, 0.35));
  pair("nero", (s) => skin([[[0.62, 0.62, s * 0.085], [0.74, 0.585, s * 0.09], [0.8, 0.5, s * 0.09]], [[0.6, 0.46, s * 0.092], [0.68, 0.43, s * 0.094], [0.74, 0.4, s * 0.092]]], 10));
  const hug = (r: number, z: number): P3[] => [0.35, 0.8, 1.3, 1.8].map((a) => [WHEEL.rear.x + Math.cos(a) * r, WHEEL.rear.y + Math.sin(a) * r, z]);
  body("nero", [hug(0.345, 0), hug(0.335, 0.07), hug(0.29, 0.103)]);
  pair("nero", (s) => straight(0.016, [-0.2, 0.62, s * 0.12], [-0.52, 0.5, s * 0.13]));
  pair("nero", (s) => straight(0.014, [-0.34, 0.65, s * 0.11], [-0.5, 0.5, s * 0.13]));
  put("nero", tube(0.02, [-0.52, 0.46, -0.13], [-0.78, 0.56, -0.13], [-1.02, 0.58, -0.05]));
  put("nero", box(0.03, 0.13, 0.18), spot(-1.04, 0.54, 0, 0, 0, -0.4));
  put("stop", box(0.02, 0.018, 0.09), spot(-0.822, 0.845, 0));
  put("stop", box(0.02, 0.025, 0.08), spot(-1.035, 0.625, 0));
  // Forcellone monobraccio a sinistra, con corona e catena: a destra la ruota resta tutta in vista.
  put("nero", skin([[[-0.1, 0.47, -0.13], [-0.4, 0.45, -0.155], [-0.74, 0.36, -0.15]], [[-0.1, 0.4, -0.16], [-0.4, 0.38, -0.185], [-0.74, 0.31, -0.17]], [[-0.1, 0.33, -0.13], [-0.4, 0.31, -0.155], [-0.74, 0.27, -0.15]]]));
  put("cromo", rod(0.1, 0.01, 0.1, 40).rotateX(Math.PI / 2), spot(-0.69, 0.315, -0.19));
  put("motore", rod(0.04, 0.05, 0.035, 24).rotateX(Math.PI / 2), spot(-0.69, 0.315, -0.205));
  for (const d of [-1, 1]) put("motore", straight(0.008, [-0.69, 0.315 + d * 0.1, -0.19], [-0.16, 0.37 + d * 0.035, -0.17]));

  // ---- Motore a tre cilindri, telaio a traliccio, scarico.
  put("motore", box(0.36, 0.22, 0.26), spot(0.0, 0.36, 0));
  put("motore", box(0.2, 0.24, 0.27), spot(0.13, 0.49, 0, 0, 0, -0.3));
  for (const s of [-1, 1]) {
    put("motore", rod(0.092, 0.05, 0.08, 36).rotateX((s * Math.PI) / 2), spot(-0.03, 0.39, s * 0.145));
    put("nero", rod(0.05, 0.02, 0.045, 30).rotateX((s * Math.PI) / 2), spot(-0.03, 0.39, s * 0.175));
    put("motore", rod(0.055, 0.05, 0.048, 28).rotateX((s * Math.PI) / 2), spot(0.11, 0.33, s * 0.14));
    put("nero", box(0.13, 0.27, 0.035), spot(-0.19, 0.5, s * 0.125, 0, 0, -0.25));
  }
  for (const s of [-1, 1] as const) {
    const z = (k: number) => s * k, joints: [P3, P3][] = [
      [[-0.12, 0.605, z(0.16)], [0.25, 0.6, z(0.17)]], [[-0.15, 0.52, z(0.16)], [0.24, 0.5, z(0.18)]], [[-0.12, 0.605, z(0.16)], [0.06, 0.512, z(0.17)]],
      [[0.06, 0.512, z(0.17)], [0.16, 0.602, z(0.17)]], [[0.24, 0.5, z(0.18)], [0.15, 0.395, z(0.165)]], [[0.1, 0.51, z(0.175)], [0.15, 0.395, z(0.165)]],
    ];
    for (const [a, b] of joints) put("oro", straight(0.013, a, b));
    for (const p of [[-0.12, 0.605, z(0.16)], [-0.15, 0.52, z(0.16)], [0.15, 0.395, z(0.165)]] as const) put("oro", rod(0.022, 0.03, 0.022, 20).rotateX(Math.PI / 2), spot(...p));
    // Piastra e pedana.
    put("cromo", skin([[[-0.2, 0.42, z(0.165)], [-0.34, 0.41, z(0.175)]], [[-0.22, 0.33, z(0.17)], [-0.3, 0.3, z(0.18)]]], 4));
    put("cromo", straight(0.01, [-0.3, 0.35, z(0.17)], [-0.32, 0.35, z(0.26)]));
  }
  put("argento", skin([[[-0.16, 0.5, 0.13], [-0.32, 0.5, 0.15], [-0.47, 0.45, 0.15]], [[-0.18, 0.42, 0.19], [-0.34, 0.41, 0.205], [-0.49, 0.37, 0.19]], [[-0.2, 0.31, 0.14], [-0.34, 0.3, 0.155], [-0.47, 0.3, 0.15]]]));
  for (let i = 0; i < 3; i++) put("motore", straight(0.021, [-0.4, 0.435 - i * 0.05, 0.165], [-0.55, 0.45 - i * 0.05, 0.185]));

  // ---- Avantreno e comandi.
  pair("cromo", (s) => straight(0.02, [0.69, 0.3, s * 0.1], [0.6, 0.5, s * 0.1]));
  pair("oro", (s) => straight(0.026, [0.615, 0.47, s * 0.1], [0.475, 0.8, s * 0.1]));
  pair("cromo", () => rod(0.022, 0.24, 0.022, 20).rotateX(Math.PI / 2).translate(0.69, 0.3, 0));
  pair("argento", (s) => box(0.06, 0.11, 0.045).applyMatrix4(spot(0.59, 0.34, s * 0.09, 0, 0, 0.35)));
  put("motore", box(0.09, 0.03, 0.26), spot(0.475, 0.825, 0, 0, 0, 0.35));
  for (const s of [-1, 1] as const) {
    put("motore", straight(0.013, [0.48, 0.85, s * 0.11], [0.43, 0.835, s * 0.23]));
    put("gomma", straight(0.019, [0.435, 0.837, s * 0.22], [0.385, 0.822, s * 0.34]));
    put("motore", tube(0.006, [0.46, 0.84, s * 0.2], [0.5, 0.825, s * 0.27], [0.455, 0.815, s * 0.35]));
    put("nero", tube(0.007, [0.45, 0.85, s * 0.24], [0.48, 0.93, s * 0.29], [0.475, 0.975, s * 0.32]));
    put("nero", new THREE.SphereGeometry(1, 20, 14).scale(0.016, 0.04, 0.068), spot(0.475, 0.995, s * 0.335, 0, s * 0.15));
    put("cromo", new THREE.SphereGeometry(1, 20, 14).scale(0.004, 0.034, 0.06), spot(0.461, 0.995, s * 0.335, 0, s * 0.15));
  }

  // ---- Faro tondo.
  put("cromo", new THREE.TorusGeometry(0.074, 0.012, 10, 40).rotateY(Math.PI / 2), spot(0.866, 0.845, 0));
  put("nero", rod(0.074, 0.012, 0.074, 36).rotateZ(Math.PI / 2), spot(0.856, 0.845, 0));
  put("fanale", new THREE.TorusGeometry(0.058, 0.009, 8, 40).rotateY(Math.PI / 2), spot(0.866, 0.845, 0));
  put("fanale", new THREE.SphereGeometry(0.032, 20, 14).scale(0.4, 1, 1), spot(0.864, 0.845, 0));
  group.add(...kit.build(own));

  // ---- Plexiglas e scritte.
  const glass = new THREE.MeshStandardMaterial({ color: "#9fb4c4", roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
  const top: P3[][] = [
    [[0.8, 0.965, 0], [0.735, 1.022, 0], [0.665, 1.066, 0], [0.585, 1.085, 0]],
    [[0.785, 0.961, 0.08], [0.721, 1.016, 0.092], [0.651, 1.058, 0.096], [0.571, 1.078, 0.097]],
    rim.slice(0, 4),
  ];
  const screen = skin([...top.slice(1).reverse().map(other), ...top]), ink = decal(own);
  own.push(glass, screen);
  group.add(new THREE.Mesh(screen, glass));
  for (const s of [1, -1]) {
    // Da ogni lato si legge da sinistra a destra.
    const quad = new THREE.PlaneGeometry(0.36, 0.045), sign = new THREE.Mesh(quad, ink);
    sign.position.set(0.41, 0.645, s * 0.234);
    sign.rotation.set(0, s > 0 ? 0 : Math.PI, s * 0.06);
    own.push(quad);
    group.add(sign);
  }
  return group;
}
