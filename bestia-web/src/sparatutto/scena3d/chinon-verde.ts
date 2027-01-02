/** Il verde di piazza Château-Chinon: i pini a ombrello, gli alberi lungo le strade, le siepi e l'erba. Le chiome sono tanti cartoncini con le foglie dipinte. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ground, PINES, RING, SCHOOL, TREES } from "../mappe/chinon";
import { at, type Batch, dice, painted, type Own } from "./batch";

const { PI, sin, cos, hypot } = Math;
type Std = (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
type C = CanvasRenderingContext2D;

/** Un ciuffo d'aghi, o un rametto di foglie, su fondo trasparente. */
function needles(c: C) {
  const d = dice(3);
  c.lineCap = "round";
  for (let i = 0; i < 58; i++) {
    const a = d() * 2 * PI, r = d() ** 0.6 * 92, x = 128 + cos(a) * r, y = 136 + sin(a) * r, up = -PI / 2 + (x - 128) * 0.008, k = i / 58;
    for (let j = 0; j < 20; j++) { const w = up + (d() - 0.5) * 2.7, l = 15 + d() * 19; c.strokeStyle = `hsl(${84 + d() * 20} ${20 + d() * 14}% ${15 + k * 12 + d() * 12}%)`; c.lineWidth = 1.5 + d() * 1.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(w) * l, y + sin(w) * l); c.stroke(); }
  }
}
function leaves(c: C, hue: number, light: number, n: number, seed: number) {
  const d = dice(seed);
  for (let i = 0; i < n; i++) {
    const a = d() * 2 * PI, r = d() ** 0.55 * 104, l = 11 + d() * 11;
    c.save(); c.translate(128 + cos(a) * r, 128 + sin(a) * r); c.rotate(d() * 2 * PI);
    c.fillStyle = `hsl(${hue + d() * 20 - 10} ${20 + d() * 14}% ${light + (i / n) * 10 + d() * 12}%)`; c.beginPath(); c.ellipse(0, 0, l, l * 0.46, 0, 0, 7); c.fill();
    c.strokeStyle = "rgba(220,230,160,.22)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-l, 0); c.lineTo(l, 0); c.stroke(); c.restore();
  }
}
function blades(c: C) {
  const d = dice(8);
  for (let i = 0; i < 90; i++) { const x = 20 + d() * 216, l = 60 + d() * 150 * (1 - Math.abs(x - 128) / 190), w = 3 + d() * 4, lean = (d() - 0.5) * 70; c.fillStyle = `hsl(${58 + d() * 26} ${22 + d() * 16}% ${26 + d() * 22}%)`; c.beginPath(); c.moveTo(x - w, 256); c.quadraticCurveTo(x, 256 - l * 0.6, x + lean, 256 - l); c.quadraticCurveTo(x + w, 256 - l * 0.5, x + w, 256); c.fill(); }
}

/** Le chiome si illuminano come una palla sola: la luce segue la forma dell'albero e non i singoli cartoncini. */
function foliage(m: THREE.MeshStandardMaterial) {
  // La trasparenza dei bordi serve solo a sfumarli: nella tela non ci deve finire, se no si vede la pagina che sta sotto.
  m.setValues({ blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      // Le foglie non luccicano: senza questo i bordi della chioma riflettono il cielo e diventano bianchi.
      .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.specularColor = vec3(0.0); material.specularF90 = 0.0;");
  };
  return m;
}

export class Crown {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly uv: number[] = []; private readonly tint: number[] = [];
  /** Un cartoncino largo `s`, girato a caso; `n` è da che parte guarda la chioma lì, `k` quanta luce ci arriva. */
  card(d: () => number, x: number, y: number, z: number, s: number, n: THREE.Vector3, k: number) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((d() - 0.5) * 2.2, d() * 2 * PI, (d() - 0.5) * 1.4)), p = new THREE.Vector3(), flip = d() < 0.5 ? 1 : 0, w = 0.92 + d() * 0.16;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { p.set((a - 0.5) * s, (b - 0.5) * s, 0).applyMatrix4(m); this.pos.push(x + p.x, y + p.y, z + p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(flip ? 1 - a : a, b); this.tint.push(k * w, k, k * (2 - w) * 0.96); }
  }
  /** Una palla di foglie schiacciata: fuori fitta, dentro al buio. */
  ball(d: () => number, [x, y, z]: readonly [number, number, number], [rx, ry, rz]: readonly [number, number, number], n: number, size: number) {
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const u = d() * 2 - 1, a = d() * 2 * PI, r = 0.55 + 0.45 * d() ** 0.5, q = Math.sqrt(1 - u * u);
      v.set(q * cos(a), u, q * sin(a));
      const k = (0.42 + 0.58 * ((r - 0.55) / 0.45)) * (0.72 + 0.28 * (u + 1) * 0.5 + 0.06);
      this.card(d, x + v.x * rx * r, y + v.y * ry * r, z + v.z * rz * r, size * (0.75 + d() * 0.5), v.clone().set(v.x / rx, v.y / ry + 0.25 / ry, v.z / rz).normalize(), k);
    }
  }
  build(own: Own, m: THREE.Material, cast: boolean) {
    const g = new THREE.BufferGeometry(); own.push(g);
    for (const [name, list, n] of [["position", this.pos, 3], ["normal", this.nor, 3], ["uv", this.uv, 2], ["color", this.tint, 3]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
    const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false;
    return o;
  }
}

/** Un ramo da un punto a un altro, che si assottiglia. */
const limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, n = 9) => {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), n, 1, true), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
};

/** Gli alberi che si vedono attorno ma dove non si arriva: posto, altezza, specie. */
const AROUND = (() => {
  const d = dice(29), out: [number, number, number, "foglie" | "scuro" | "pino" | "cipresso"][] = [];
  const row = (x0: number, z0: number, x1: number, z1: number, n: number, h: number, kind: (typeof out)[number][3]) => { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; out.push([x0 + (x1 - x0) * t + d() - 0.5, z0 + (z1 - z0) * t + d() - 0.5, h * (0.8 + d() * 0.4), kind]); } };
  // Il filare di via Gandhi dall'altra parte, quello lungo via Capitini, la piscina.
  row(-80, 21, -48, 42.5, 6, 5.5, "foglie"); row(-44, 45, -10, 58, 6, 5.5, "foglie"); row(12, 72, 42, 81, 5, 5.5, "foglie"); row(-6, 69, -46, 101, 6, 6, "foglie");
  row(78, 6, 104, 14, 5, 7, "foglie"); row(84, -24, 100, -34, 4, 8, "scuro"); row(80, -52, 92, -88, 5, 9, "foglie"); row(74, -2, 78, -16, 3, 6, "scuro");
  // I grandi alberi scuri dietro alla scuola media, e i giardini delle case a ponente.
  row(-58, -64, -50, -88, 5, 13, "pino"); row(-44, -62, -39, -82, 4, 12, "scuro"); row(-66, -62, -70, -84, 4, 12, "scuro"); row(-73, -14, -78, -34, 4, 5, "foglie"); row(-82, 4, -104, -14, 5, 7, "scuro");
  row(70, -58, 74, -76, 3, 9, "cipresso"); row(-40, -104, 0, -112, 6, 11, "scuro"); row(-2, 88, 8, 84, 2, 6, "scuro"); row(-76, 54, -60, 62, 3, 7, "foglie"); row(-118, 24, -90, 22, 4, 7, "foglie");
  row(56, 92, 40, 130, 5, 8, "foglie"); row(120, 24, 170, 10, 6, 9, "scuro"); row(-150, 20, -130, 60, 5, 8, "scuro"); row(-20, 120, 30, 124, 5, 8, "foglie"); row(-86, -66, -108, -76, 4, 9, "scuro"); row(66, -96, 92, -150, 6, 10, "foglie"); row(-12, -120, 60, -130, 8, 11, "scuro");
  row(140, 40, 230, 110, 9, 9, "foglie"); row(60, 180, 150, 210, 9, 10, "scuro"); row(150, -60, 240, -70, 8, 11, "foglie"); row(100, -170, 190, -200, 9, 12, "scuro");
  return out;
})();

/** Chi pota le siepi: squadrate, dentro piene, con le foglie in `crown`. `L` porta dal centro della siepe alla piazza. */
export const trimmer = (crown: Crown, dark: THREE.Material) => (b: Batch, L: (x: number, y: number, z: number) => THREE.Matrix4, w: number, h: number, deep: number, seed: number) => {
  b.add(dark, new THREE.BoxGeometry(w - 0.3, h - 0.15, deep - 0.3), L(0, (h - 0.15) / 2, 0));
  const q = dice(seed * 31 + 7), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0, m = Math.round((w + deep) * 16); i < m; i++) {
    const side = q(), x = (q() - 0.5) * w, z = (q() - 0.5) * deep, y = q() * h, [a, c, e, nx, ny, nz] = side < 0.4 ? [x, h - 0.12, z, 0, 1, 0] : side < 0.6 ? [x, y, deep / 2 - 0.12, 0, 0.35, 1] : side < 0.8 ? [x, y, -deep / 2 + 0.12, 0, 0.35, -1] : [(side < 0.9 ? 1 : -1) * (w / 2 - 0.12), y, z, side < 0.9 ? 1 : -1, 0.35, 0];
    const m4 = L(a, c, e); p.setFromMatrixPosition(m4); n.set(nx, ny, nz).transformDirection(m4);
    crown.card(q, p.x, p.y, p.z, 0.5 + q() * 0.25, n, 0.55 + 0.45 * (c / h));
  }
};

type Crowns = { pine: Crown; oak: Crown; lime: Crown };
export const crownsOf = (): Crowns => ({ pine: new Crown(), oak: new Crown(), lime: new Crown() });
/** Come sono fatti gli alberi: le foglie, la corteccia, e come crescono da terra (`y`). I tronchi vanno in `b`, le chiome in `set`. */
export function createPlants(own: Own, std: Std) {
  const leafy = (draw: (c: C) => void, cut = 0.42) => foliage(std({ map: painted(256, 256, draw, own), alphaTest: cut, alphaToCoverage: true, side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }));
  const pine = leafy(needles), oak = leafy((c) => leaves(c, 92, 16, 210, 5)), lime = leafy((c) => leaves(c, 80, 27, 170, 6));
  const bark = std({ map: painted(128, 256, (c) => { const d = dice(61); c.fillStyle = "#6f5142"; c.fillRect(0, 0, 128, 256); for (let i = 0; i < 210; i++) { const x = d() * 128, y = d() * 256, h = 16 + d() * 34; c.fillStyle = `hsl(${16 + d() * 14} ${18 + d() * 18}% ${26 + d() * 26}%)`; c.beginPath(); c.roundRect(x, y, 7 + d() * 11, h, 4); c.fill(); c.fillStyle = "rgba(28,18,14,.55)"; c.fillRect(x - 1.5, y, 2.2, h); } }, own, [2, 3]) }), pale = std({ map: painted(64, 128, (c) => { const d = dice(62); c.fillStyle = "#8d8272"; c.fillRect(0, 0, 64, 128); for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${d() < 0.5 ? "60,50,42" : "176,166,148"},${0.1 + d() * 0.3})`; c.fillRect(d() * 64, d() * 128, 1 + d() * 4, 6 + d() * 26); } }, own) });
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const umbrella = (b: Batch, x: number, y: number, z: number, h: number, seed: number, set: Crowns, n: number) => {
    const d = dice(seed * 71 + 5), lean = [(d() - 0.5) * 0.9, (d() - 0.5) * 0.9], foot = v(x, y - 0.3, z), knee = v(x + lean[0] * 0.3, y + h * 0.27, z + lean[1] * 0.3), fork = v(x + lean[0], y + h * 0.52, z + lean[1]);
    b.add(bark, limb(foot, knee, 0.4, 0.3, 12)); b.add(bark, limb(knee, fork, 0.3, 0.23, 12)); b.add(bark, new THREE.CylinderGeometry(0.34, 0.62, 0.5, 12, 1, true), at(x, y + 0.1, z));
    const top = v(fork.x, y + h * 0.77, fork.z), R = h * 0.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * PI + d() * 0.6, r = R * (0.45 + d() * 0.35), tip = v(top.x + cos(a) * r, top.y + h * (0.02 + d() * 0.06), top.z + sin(a) * r), from = fork.clone().lerp(knee, d() * 0.18);
      b.add(bark, limb(from, tip, 0.13, 0.045, 7));
      // Ogni ramo regge la sua nuvola d'aghi: insieme fanno l'ombrello, piatto sotto e tondo sopra.
      set.pine.ball(d, [tip.x, tip.y + h * 0.03, tip.z], [R * 0.5, h * 0.1, R * 0.5], n, h * 0.15);
    }
    set.pine.ball(d, [top.x, top.y + h * 0.09, top.z], [R * 0.72, h * 0.13, R * 0.72], n * 2, h * 0.16);
  };
  const tree = (b: Batch, x: number, y: number, z: number, h: number, green: boolean, seed: number, set: Crowns, n: number) => {
    const d = dice(seed * 53 + 9), crown = green ? set.oak : set.lime, fork = v(x + (d() - 0.5) * 0.3, y + h * (green ? 0.3 : 0.38), z + (d() - 0.5) * 0.3), R = h * (green ? 0.27 : 0.24), r = h * (green ? 0.026 : 0.019);
    b.add(green ? bark : pale, limb(v(x, y - 0.2, z), fork, r * 1.25, r, 9));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI + d(), tip = v(fork.x + cos(a) * R * 0.6, y + h * (0.55 + d() * 0.22), fork.z + sin(a) * R * 0.6); b.add(green ? bark : pale, limb(fork, tip, r * 0.6, r * 0.18, 5)); crown.ball(d, [tip.x, tip.y, tip.z], [R * 0.62, h * 0.17, R * 0.62], n, h * 0.12); }
    crown.ball(d, [fork.x, y + h * 0.68, fork.z], [R * 0.95, h * 0.3, R * 0.95], n * 3, h * 0.135);
  };
  return { mats: { pine, oak, lime }, umbrella, tree };
}
export type Plants = ReturnType<typeof createPlants>;

/** Il verde della piazza. `alone`: anche quello che le sta attorno; se no intorno c'è il paese, che ha i suoi alberi. */
export function createGreen(own: Own, std: Std, zone: (x: number, z: number) => Batch, plants = createPlants(own, std), alone = true) {
  const group = new THREE.Group(), { mats } = plants, { oak, lime } = mats, crowns = crownsOf(), far = crownsOf();
  const umbrella = (x: number, z: number, h: number, seed: number, set: Crowns, n: number) => plants.umbrella(zone(x, z), x, ground(x, z), z, h, seed, set, n), tree = (x: number, z: number, h: number, green: boolean, seed: number, set: Crowns, n: number) => plants.tree(zone(x, z), x, ground(x, z), z, h, green, seed, set, n);
  PINES.forEach(([x, z, h], i) => umbrella(x, z, h, i + 1, crowns, 44));
  TREES.forEach(([x, z, h, green], i) => tree(x, z, h, !!green, i + 1, crowns, 26));
  if (alone) AROUND.forEach(([x, z, h, kind], i) => {
    const close = hypot(x, z) < 110, n = close ? 12 : 5, d = dice(i * 17 + 3);
    if (kind === "pino") umbrella(x, z, h, i + 20, far, 16);
    else if (kind === "cipresso") far.oak.ball(d, [x, ground(x, z) + h * 0.52, z], [h * 0.1, h * 0.5, h * 0.1], 90, h * 0.11);
    else if (close) tree(x, z, h, kind === "scuro", i + 40, far, n);
    else (kind === "scuro" ? far.oak : far.lime).ball(d, [x, ground(x, z) + h * 0.52, z], [h * 0.36, h * 0.46, h * 0.36], 34, h * 0.34);
  });
  for (const k of ["pine", "oak", "lime"] as const) { group.add(crowns[k].build(own, mats[k], true)); if (alone) group.add(far[k].build(own, mats[k], false)); }

  // --- Ciuffi d'erba lungo i bordi e nei giardini ---
  const g = mergeGeometries([0, PI / 3, (2 * PI) / 3].map((a) => new THREE.PlaneGeometry(0.7, 0.34).translate(0, 0.15, 0).rotateY(a)))!, up = g.attributes.normal;
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
  own.push(g);
  const turf = foliage(std({ map: painted(256, 256, blades, own), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide })), spots: [number, number, number][] = [], d = dice(77);
  const scatter = (n: number, x0: number, z0: number, x1: number, z1: number, ok: (x: number, z: number) => boolean = () => true) => { for (let i = 0; i < n; i++) { const x = x0 + d() * (x1 - x0), z = z0 + d() * (z1 - z0); if (ok(x, z)) spots.push([x, z, 0.55 + d() * 0.75]); } };
  // Dove c'è prato: il giardino dei pini, l'aiuola di mezzogiorno, il giardino della scuola.
  scatter(620, -66, -14, -33, 26, (x, z) => hypot(x + 52, z - 9.5) > 4 && Math.abs(x + 52) > 1.6 && z > -14 + (x + 62) * 0.05);
  RING.slice(7, 24).forEach(({ at: p }, i, list) => { const q = list[(i + 1) % list.length]?.at; if (q && hypot(q[0] - p[0], q[1] - p[1]) < 22 && i) for (let k = 0; k < 30; k++) { const t = d(), o = (d() - 0.4) * 2.4; spots.push([p[0] + (q[0] - p[0]) * t + o * 0.4, p[1] + (q[1] - p[1]) * t - o, 0.6 + d() * 0.8]); } });
  const [sx, sz] = SCHOOL.blocks[0];
  scatter(420, 6, -46, 70, -12, (x, z) => { const a = (x - sx) * cos(SCHOOL.turn) - (z - sz) * sin(SCHOOL.turn), b = (x - sx) * sin(SCHOOL.turn) + (z - sz) * cos(SCHOOL.turn); return b > 7 && b < 17.5 && !(a > 5.5 && a < 10) && !(a > 49.5 && a < 54); });
  const lawn = new THREE.InstancedMesh(g, turf, spots.length);
  spots.forEach(([x, z, s], i) => lawn.setMatrixAt(i, at(x, ground(x, z) - 0.02, z, i * 1.7, 0, 0, s)));
  lawn.receiveShadow = true;
  own.push(lawn);
  group.add(lawn);

  const hedges = new Crown(), shrubs = { oak: new Crown(), lime: new Crown() }, dark = std({ color: "#1f2a17" });
  return {
    group,
    hedge: trimmer(hedges, dark),
    /** Un cespuglio basso. */
    bush(x: number, y: number, z: number, s: number, seed: number) { (seed % 2 ? shrubs.oak : shrubs.lime).ball(dice(seed * 13 + 3), [x, y + s * 0.7, z], [s, s * 0.8, s], 12, s * 1.1); },
    /** Da chiamare alla fine, quando le siepi ci sono tutte. */
    close() { group.add(hedges.build(own, oak, true), shrubs.oak.build(own, oak, false), shrubs.lime.build(own, lime, false)); },
  };
}
