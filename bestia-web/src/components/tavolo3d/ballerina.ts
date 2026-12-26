/**
 * La ballerina di pertica sul palco in fondo a destra, di fronte alla band: un numero acrobatico che gira a tempo di
 * musica. Palo e pedana sono costruiti nel codice; il numero è in danza.ts, il costume in corpo.ts.
 */
import * as THREE from "three";
import { brighten, type BandInput } from "./band";
import { Character3D, type Assets, type Look } from "./characters3d";
import { BARS, createDance, turnAt } from "./danza";

const LOOK: Look = { body: "body_ballerina", hair: "hair_long", hairHex: "#4a1c10", hat: null, glasses: null, face: [] };
/** `reach`: quanto si allarga con le gambe tese mentre gira (metri, prima di `size`): resta nell'inquadratura. */
const PLACE = { z: -4.3, size: 0.86, reach: 1.62 };
/** Raggio della pedana e del palo (metri, prima di `size`). */
const STAGE_R = 0.95, POLE_R = 0.022, FLOOR = 0.14;

/**
 * Il viso dei giocatori diventa il suo: mento più sottile, ciglia lunghe, rossetto, sopracciglia fini. Ciglia e labbra si
 * appoggiano sulla faccia vera, cercata con dei raggi da davanti.
 */
function makeUp(root: THREE.Object3D, own: { dispose: () => void }[]) {
  root.updateMatrixWorld(true);
  const frame = root.getObjectByName("headFrame")!, inverse = frame.matrixWorld.clone().invert(), v = new THREE.Vector3();
  let face!: THREE.Mesh;
  frame.children[0].traverse((o) => { if (o instanceof THREE.Mesh) face = o; });
  const g = (face.geometry as THREE.BufferGeometry).clone(), from = g.getAttribute("position"), pos = new Float32Array(from.count * 3);
  const toHead = inverse.clone().multiply(face.matrixWorld), back = toHead.clone().invert();
  for (let i = 0; i < from.count; i++) {
    v.fromBufferAttribute(from, i).applyMatrix4(toHead);
    v.x *= 1 - 0.16 * THREE.MathUtils.smoothstep(-v.y, 0.08, 0.38);
    v.applyMatrix4(back).toArray(pos, i * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.computeBoundingSphere();
  face.geometry = g;
  own.push(g);

  const ray = new THREE.Raycaster(), ahead = new THREE.Vector3(0, 0, -1).transformDirection(frame.matrixWorld);
  const onFace = (x: number, y: number, out: number) => {
    ray.set(frame.localToWorld(new THREE.Vector3(x, y, 1)), ahead);
    const hit = ray.intersectObject(face)[0];
    return new THREE.Vector3(x, y, (hit ? hit.point.applyMatrix4(inverse).z : 0.3) + out);
  };
  const paint = (color: string, roughness: number) => { const m = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }); own.push(m); return m; };
  const add = (geometry: THREE.BufferGeometry, m: THREE.Material) => { own.push(geometry); frame.add(new THREE.Mesh(geometry, m)); };
  const black = paint("#1c0d0c", 0.8), red = paint("#b3122f", 0.35);
  for (const s of [-1, 1]) {
    // La riga sopra l'occhio finisce in una punta all'insù; tre ciglia fuori.
    const eye = (t: number) => { const a = Math.PI * (1 - t); return onFace(s * (0.119 - 0.098 * Math.cos(Math.PI - a)), -0.012 + 0.066 * Math.sin(a), 0.012); };
    const line = Array.from({ length: 9 }, (_, i) => eye(0.08 + (i / 8) * 0.84));
    line.push(onFace(s * 0.247, 0.03, 0.012));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 30, 0.0095, 6), black);
    for (const t of [0.6, 0.74, 0.87]) {
      const a = eye(t), tip = a.clone().add(new THREE.Vector3(s * (0.012 + 0.05 * (t - 0.5)), 0.036, 0.03));
      const lash = new THREE.ConeGeometry(0.0065, a.distanceTo(tip), 6).translate(0, a.distanceTo(tip) / 2, 0);
      lash.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(a).normalize())).translate(a.x, a.y, a.z);
      add(lash, black);
    }
  }
  // Labbra: due petali attorno alla linea del sorriso.
  const MOUTH = { y: -0.262, w: 0.1, up: 0.02, down: 0.027, smile: 0.026 }, points: number[] = [], index: number[] = [], N = 24, M = 6;
  for (let i = 0; i <= N; i++)
    for (let k = 0; k <= M; k++) {
      const t = (i / N) * 2 - 1, u = (k / M) * 2 - 1, full = Math.sqrt(Math.max(0, 1 - t * t)), bow = 1 - 0.28 * Math.exp(-(t * t) / 0.02);
      const y = MOUTH.y + MOUTH.smile * t * t + (u > 0 ? u * MOUTH.up * bow : u * MOUTH.down) * full;
      onFace(t * MOUTH.w, y, 0.002 + 0.007 * (1 - u * u) * full * Math.min(1, Math.abs(u) * 4)).toArray(points, points.length);
    }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const a = i * (M + 1) + k, b = a + M + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  const lips = new THREE.BufferGeometry();
  lips.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  lips.setIndex(index);
  lips.computeVertexNormals();
  add(lips, red);
  frame.traverse((o) => { if (o.name === "sopracciglia") o.scale.y *= 0.62; });
}

export type Dancer = Awaited<ReturnType<typeof createDancer>>;
export async function createDancer(assets: Assets, environment: THREE.Texture | null, { bars }: BandInput) {
  const look = await assets.fit(LOOK);
  const own: { dispose: () => void }[] = [], group = new THREE.Group(), spin = new THREE.Group();
  group.position.z = PLACE.z;
  group.scale.setScalar(PLACE.size);
  const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.y = y;
    own.push(g);
    group.add(mesh);
  };
  const [wood, brass, chrome] = ([{ color: "#3b2016", roughness: 0.85 }, { color: "#d9a53a", roughness: 0.3, metalness: 0.8 }, { color: "#dfe4ea", roughness: 0.16, metalness: 0.9 }] as const).map((p) => new THREE.MeshStandardMaterial(p));
  own.push(wood, brass, chrome);
  add(new THREE.CylinderGeometry(STAGE_R - 0.02, STAGE_R, FLOOR, 64), wood, FLOOR / 2);
  add(new THREE.TorusGeometry(STAGE_R - 0.015, 0.012, 6, 80).rotateX(Math.PI / 2), brass, FLOOR);
  add(new THREE.CylinderGeometry(POLE_R, POLE_R, 4.4, 24), chrome, FLOOR + 2.2);
  add(new THREE.CylinderGeometry(0.06, 0.075, 0.03, 32), brass, FLOOR + 0.015);

  const char = new Character3D(assets, look);
  makeUp(char.root, own);
  // Sopracciglia ad arco, sempre: sotto ci sono quelle dipinte dei giocatori.
  char.expression = "expr_sorpreso";
  const pose = createDance(char.root, POLE_R);
  spin.position.y = FLOOR;
  spin.add(char.root);
  group.add(spin);
  brighten(group, environment, own);
  const hands: THREE.SkinnedMesh[] = [];
  char.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh && o.morphTargetInfluences) hands.push(o); });
  let free = 0;
  const dancer = {
    group,
    /** Tutto a destra dell'inquadratura, come la band a sinistra. */
    place(y: number, z: number, wide: number) {
      group.position.x = Math.hypot(y - 0.9, z - PLACE.z) * wide - PLACE.size * PLACE.reach;
    },
    update(dt: number) {
      const bar = (bars() ?? (free += dt / 3.5)) % BARS;
      // Le palpebre vengono dal personaggio, le ossa dal numero.
      char.update(dt);
      const { fistL, fistR } = pose(bar);
      for (const h of hands) [fistL, fistL, -0.35 * fistL, fistR, fistR, -0.35 * fistR].forEach((k, i) => { h.morphTargetInfluences![i] = k; });
      spin.rotation.y = turnAt(bar);
    },
    dispose() {
      group.removeFromParent();
      char.dispose();
      own.forEach((x) => x.dispose());
    },
  };
  return dancer;
}
