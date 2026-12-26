/**
 * Il corpo della ballerina, costruito nel codice sullo scheletro del corpo base: tuta intera di paillettes con le maniche
 * lunghe, cintura e bordi d'oro, scarpette. Del corpo base restano solo le mani.
 */
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

type Vec = readonly [number, number, number];
/** Un anello: centro e semiassi (di lato, in profondità), in metri sul corpo a T. */
type Ring = readonly [Vec, number, number];
type Weights = (p: THREE.Vector3) => Record<string, number>;
type Color = (p: THREE.Vector3) => string;

const SUIT = "#8c1236", GOLD = "#e3ac3c";
const { smoothstep } = THREE.MathUtils;
const SIDES = 28;

class Mesh {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly bone: number[] = [];
  readonly weight: number[] = [];
  readonly index: number[] = [];
  constructor(private readonly slot: (name: string) => number) {}

  /** Una pelle tesa sugli anelli, chiusa alle estremità. `side`: la direzione del primo semiasse. */
  loft(rings: readonly Ring[], side: THREE.Vector3, steps: number, weights: Weights, color: Color) {
    const line = new THREE.CatmullRomCurve3(rings.map(([c]) => new THREE.Vector3(...c)));
    const size = new THREE.CatmullRomCurve3(rings.map(([, a, b]) => new THREE.Vector3(a, b, 0)));
    const first = this.pos.length / 3, tint = new THREE.Color();
    const put = (p: THREE.Vector3) => {
      this.pos.push(p.x, p.y, p.z);
      tint.set(color(p)).toArray(this.col, this.col.length);
      const w = Object.entries(weights(p)).filter(([, k]) => k > 0.001).slice(0, 4), sum = w.reduce((s, [, k]) => s + k, 0);
      for (let i = 0; i < 4; i++) { this.bone.push(w[i] ? this.slot(w[i][0]) : 0); this.weight.push(w[i] ? w[i][1] / sum : 0); }
    };
    for (let i = 0; i <= steps; i++) {
      const c = line.getPoint(i / steps), s = size.getPoint(i / steps), along = line.getTangent(i / steps);
      const u = side.clone().addScaledVector(along, -side.dot(along)).normalize(), w = along.clone().cross(u);
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2;
        put(c.clone().addScaledVector(u, Math.cos(a) * s.x).addScaledVector(w, Math.sin(a) * s.y));
      }
    }
    for (let i = 0; i < steps; i++)
      for (let k = 0; k < SIDES; k++) {
        const a = first + i * SIDES + k, b = first + i * SIDES + ((k + 1) % SIDES);
        this.index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
      }
    for (const [ring, t] of [[0, 0], [steps, 1]] as const) {
      const at = first + ring * SIDES, mid = this.pos.length / 3;
      put(line.getPoint(t));
      for (let k = 0; k < SIDES; k++) this.index.push(...(t ? [at + k, at + ((k + 1) % SIDES), mid] : [at + ((k + 1) % SIDES), at + k, mid]));
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(this.weight, 4));
    g.setIndex(this.index);
    g.computeVertexNormals();
    return g;
  }
}

/** Raso con le paillettes: ogni quadratino guarda un po' da un'altra parte e luccica mentre gira. */
function sequins() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.45 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRest;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 sequin = floor(vRest * 105.);
        vec3 toss = fract(sin(vec3(dot(sequin, vec3(12.9, 78.2, 37.7)), dot(sequin, vec3(39.3, 11.1, 83.1)), dot(sequin, vec3(73.1, 52.2, 9.1)))) * 43758.5) - .5;
        normal = normalize(normal + toss * .55);`);
  };
  m.customProgramCacheKey = () => "paillettes";
  return m;
}

/** Copia del corpo base con la tuta al posto dei vestiti. */
export function dancerBody(base: THREE.Object3D): THREE.Group {
  const root = cloneSkinned(base) as THREE.Group;
  root.updateMatrixWorld(true);
  let hands!: THREE.SkinnedMesh;
  root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) hands = o; });
  const { skeleton } = hands, slot = (name: string) => Math.max(0, skeleton.bones.findIndex((b) => b.name === name));
  /** Dallo spazio in cui è salvato lo scheletro ai metri del corpo a T. */
  const toMetres = skeleton.bones[0].matrixWorld.clone().multiply(skeleton.boneInverses[0]);

  // Del corpo base restano i triangoli delle mani.
  const old = hands.geometry as THREE.BufferGeometry, idx = old.getIndex()!, v = new THREE.Vector3(), keep: number[] = [], place = toMetres.clone().multiply(hands.bindMatrix);
  const far = (i: number) => Math.abs(v.fromBufferAttribute(old.getAttribute("position"), i).applyMatrix4(place).x) > 0.572;
  for (let i = 0; i < idx.count; i += 3) {
    const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)];
    if (t.every(far)) keep.push(...t);
  }
  hands.geometry = old.clone().setIndex(keep);

  const mesh = new Mesh(slot), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const torso = (p: THREE.Vector3): Record<string, number> => {
    const hip = smoothstep(p.y, 0.8, 0.93), a = smoothstep(p.y, 0.97, 1.09), b = smoothstep(p.y, 1.09, 1.2), c = smoothstep(p.y, 1.2, 1.29);
    const arm = 0.55 * smoothstep(Math.abs(p.x), 0.07, 0.15) * c, s = p.x > 0 ? "Left" : "Right";
    const n = smoothstep(p.y, 1.33, 1.4);
    if (n > 0) return { Spine: 1 - n, neck: n };
    if (hip < 1) return { Hips: 0.35 + 0.65 * hip, [`${s}UpLeg`]: 0.65 * (1 - hip) };
    return { Hips: 1 - a, Spine02: a * (1 - b), Spine01: b * (1 - c), ...(arm > 0.01 ? { [`${s}Shoulder`]: arm, Spine: c - arm } : { Spine: c }) };
  };
  mesh.loft([
    [[0, 0.80, -0.03], 0.03, 0.04], [[0, 0.835, -0.034], 0.092, 0.075], [[0, 0.9, -0.036], 0.12, 0.086], [[0, 0.96, -0.032], 0.108, 0.076],
    [[0, 1.05, -0.028], 0.08, 0.062], [[0, 1.12, -0.024], 0.092, 0.07], [[0, 1.19, -0.018], 0.108, 0.082], [[0, 1.26, -0.026], 0.118, 0.07],
    [[0, 1.315, -0.034], 0.1, 0.052], [[0, 1.345, -0.036], 0.05, 0.043], [[0, 1.385, -0.034], 0.04, 0.04],
  ], X, 72, torso, (p) => (p.y > 1.366 || Math.abs(p.y - 1.035) < 0.014 ? GOLD : SUIT));

  for (const s of [1, -1] as const) {
    const n = s === 1 ? "Left" : "Right", at = (name: string) => skeleton.bones[slot(n + name)].getWorldPosition(new THREE.Vector3());
    const hip = at("UpLeg"), knee = at("Leg"), ankle = at("Foot"), shoulder = at("Arm"), elbow = at("ForeArm"), wrist = at("Hand");
    const leg: Weights = (p) => {
      const top = smoothstep(p.y, hip.y - 0.05, hip.y + 0.07), k = smoothstep(p.y, knee.y - 0.05, knee.y + 0.05), f = smoothstep(p.y, ankle.y - 0.02, ankle.y + 0.035);
      return { Hips: 0.7 * top, [`${n}UpLeg`]: k * (1 - 0.7 * top), [`${n}Leg`]: (1 - k) * f, [`${n}Foot`]: 1 - f };
    };
    mesh.loft([
      [[hip.x * 1.08, 0.9, -0.036], 0.05, 0.068], [[hip.x * 1.12, 0.84, -0.036], 0.066, 0.078], [[hip.x * 1.15, 0.75, -0.034], 0.063, 0.071],
      [[(hip.x + knee.x) / 2, 0.62, -0.028], 0.052, 0.058], [[knee.x, knee.y + 0.02, -0.022], 0.041, 0.045], [[knee.x, 0.4, -0.036], 0.041, 0.047],
      [[(knee.x + ankle.x) / 2, 0.29, -0.05], 0.036, 0.04], [[ankle.x, 0.17, -0.07], 0.024, 0.027], [[ankle.x, 0.1, -0.078], 0.025, 0.028],
    ], X, 60, leg, (p) => (p.y < 0.128 ? GOLD : SUIT));
    // Scarpetta: dal tallone alla punta.
    mesh.loft([
      [[ankle.x, 0.052, -0.118], 0.014, 0.014], [[ankle.x, 0.054, -0.096], 0.027, 0.032], [[ankle.x + s * 0.005, 0.054, -0.05], 0.03, 0.036],
      [[ankle.x + s * 0.013, 0.038, 0.005], 0.034, 0.026], [[ankle.x + s * 0.02, 0.026, 0.055], 0.028, 0.017], [[ankle.x + s * 0.024, 0.022, 0.088], 0.012, 0.01],
    ], X, 22, (p) => ({ [`${n}Foot`]: 1 - smoothstep(p.z, -0.02, 0.03), [`${n}ToeBase`]: smoothstep(p.z, -0.02, 0.03) }), () => GOLD);
    const y = (shoulder.y + elbow.y) / 2;
    mesh.loft([
      [[s * 0.075, shoulder.y - 0.012, -0.036], 0.04, 0.042], [[s * 0.13, shoulder.y - 0.01, -0.038], 0.044, 0.045], [[s * 0.18, shoulder.y - 0.008, -0.039], 0.037, 0.039],
      [[s * 0.27, y - 0.002, -0.038], 0.03, 0.032], [[elbow.x, elbow.y, -0.037], 0.025, 0.027], [[elbow.x + s * 0.07, elbow.y, -0.037], 0.026, 0.027], [[wrist.x - s * 0.01, wrist.y, -0.034], 0.019, 0.022], [[wrist.x + s * 0.012, wrist.y, -0.034], 0.02, 0.024],
    ], Z, 48, (p) => {
      const x = Math.abs(p.x), a = smoothstep(x, 0.09, 0.17), e = smoothstep(x, Math.abs(elbow.x) - 0.035, Math.abs(elbow.x) + 0.035), h = smoothstep(x, Math.abs(wrist.x) - 0.015, Math.abs(wrist.x) + 0.015);
      return { [`${n}Shoulder`]: 1 - a, [`${n}Arm`]: a * (1 - e), [`${n}ForeArm`]: e * (1 - h), [`${n}Hand`]: h };
    }, (p) => (Math.abs(p.x) > Math.abs(wrist.x) - 0.022 ? GOLD : SUIT));
  }
  const suit = new THREE.SkinnedMesh(mesh.build(), sequins());
  suit.name = "tuta";
  suit.frustumCulled = false;
  // Uno scheletro solo per mani e tuta, come vuole Character3D.
  suit.bind(skeleton, toMetres.invert());
  hands.parent!.add(suit);
  return root;
}
