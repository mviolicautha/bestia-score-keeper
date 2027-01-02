/** I kart: telaio basso, muso, pance laterali, gomme larghe e i semi delle carte sul numero. Stampi in comune, colori per ognuno. */
import * as THREE from "three";
import { Batch, painted, type Own } from "@/sparatutto/scena3d/batch";
import { coatOf } from "../colori";

const { PI } = Math;
const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(1, 1, 1));
/** Dove sta il volante: il centro, e quanto è largo. */
export const WHEEL = { y: 0.66, z: 0.3, r: 0.155 } as const;
export interface Kart3D { group: THREE.Group; /** Si piega e rimbalza: dentro ci sta anche chi guida. */ body: THREE.Group; turn: (steer: number, rolled: number) => void; fire: (k: number, color: THREE.Color) => void; shine: (k: number, time: number) => void }

const SUITS = ["♠", "♥", "♦", "♣"] as const;
export function createGarage(own: Own) {
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));
  const metal = std({ color: "#c4c8cc", metalness: 0.8, roughness: 0.28 }), black = std({ color: "#232126", roughness: 0.6 }), seat = std({ color: "#3a3138", roughness: 0.85 }), rubber = std({ color: "#1f1d20", roughness: 0.9 }), rim = std({ color: "#e9dfc6", metalness: 0.5, roughness: 0.35 });
  const bevel = (pts: readonly (readonly [number, number])[], depth: number, size = 0.035) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelSize: size, bevelThickness: size, bevelSegments: 3 });
  const tube = (pts: readonly (readonly [number, number, number])[], r = 0.025) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 24, r, 8);

  // Le gomme: girano e, davanti, sterzano.
  const tyre = (r: number, w: number) => { const b = new Batch(), turned = at(0, 0, 0, 0, 0, PI / 2); b.add(rubber, new THREE.LatheGeometry([[r * 0.55, -w / 2], [r * 0.9, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.9, w / 2], [r * 0.55, w / 2]].map(([x, y]) => new THREE.Vector2(x, y)), 22), turned); b.add(rim, new THREE.CylinderGeometry(r * 0.56, r * 0.56, w * 0.8, 16), turned); for (let i = 0; i < 5; i++) b.add(black, new THREE.BoxGeometry(w * 0.84, r * 0.2, r * 0.9), at(0, 0, 0, 0, (i * PI) / 5)); return b.build(own); };
  const front = tyre(0.21, 0.2), rear = tyre(0.25, 0.28);
  const wheel = (() => { const b = new Batch(); b.add(black, new THREE.TorusGeometry(WHEEL.r, 0.02, 8, 26)); b.add(metal, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 14).rotateX(PI / 2)); for (const a of [0, 2.1, 4.2]) b.add(metal, new THREE.BoxGeometry(0.028, WHEEL.r, 0.012).translate(0, WHEEL.r / 2, 0), at(0, 0, 0, 0, 0, a + PI)); return b.build(own); })();
  const flame = keep(new THREE.ConeGeometry(0.085, 0.62, 12, 1, true).rotateX(-PI / 2).translate(0, 0, -0.31));

  return (id: number): Kart3D => {
    const color = coatOf(id), paint = std({ color, roughness: 0.28, metalness: 0.15, emissive: color, emissiveIntensity: 0 }), trim = std({ color: new THREE.Color(color).lerp(new THREE.Color("#fff8e6"), 0.78), roughness: 0.35 });
    const plate = std({ roughness: 0.4, map: painted(128, 128, (c) => { c.fillStyle = "#fffaf0"; c.fillRect(0, 0, 128, 128); c.fillStyle = id % 4 === 1 || id % 4 === 2 ? "#d0342c" : "#1f1d24"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "900 96px Georgia, serif"; c.fillText(SUITS[id % 4], 64, 72); }, own) });
    const b = new Batch(), mirror = [-1, 1] as const;
    // Telaio e fondo.
    b.add(black, new THREE.BoxGeometry(0.66, 0.05, 1.5), at(0, 0.13, 0));
    for (const k of mirror) b.add(metal, tube([[k * 0.34, 0.16, -0.72], [k * 0.36, 0.16, 0], [k * 0.3, 0.16, 0.5], [k * 0.22, 0.17, 0.86]]));
    // Muso bombato, con il seme.
    b.add(paint, bevel([[-0.3, 0], [0.3, 0], [0.24, 0.22], [0.12, 0.3], [-0.12, 0.3], [-0.24, 0.22]], 0.34), at(0, 0.2, 0.5, 0, 0.16));
    b.add(trim, bevel([[-0.44, 0], [0.44, 0], [0.4, 0.1], [-0.4, 0.1]], 0.2), at(0, 0.13, 0.78));
    b.add(plate, new THREE.BoxGeometry(0.26, 0.22, 0.02), at(0, 0.385, 0.93, 0, -0.3));
    b.add(metal, tube([[-0.46, 0.2, 0.84], [-0.3, 0.22, 1.05], [0, 0.22, 1.1], [0.3, 0.22, 1.05], [0.46, 0.2, 0.84]], 0.03));
    // Pance laterali.
    for (const k of mirror) { b.add(paint, bevel([[-0.36, 0], [0.34, 0], [0.26, 0.19], [-0.3, 0.23]], 0.17), at(k * 0.47 - 0.085, 0.14, 0, -PI / 2).multiply(at(0, 0, -0.17 + (k < 0 ? 0 : 0)))); b.add(trim, new THREE.BoxGeometry(0.02, 0.07, 0.5), at(k * 0.6 + 0.0, 0.26, 0)); }
    // Sedile a guscio.
    b.add(seat, bevel([[-0.25, 0], [0.25, 0], [0.27, 0.34], [0.2, 0.56], [-0.2, 0.56], [-0.27, 0.34]], 0.06), at(0, 0.22, -0.5, 0, -0.24)); b.add(seat, new THREE.BoxGeometry(0.46, 0.07, 0.44), at(0, 0.19, -0.24)); for (const k of mirror) b.add(seat, new THREE.BoxGeometry(0.06, 0.18, 0.42), at(k * 0.25, 0.27, -0.27));
    // Motore dietro, marmitte e alettone.
    b.add(metal, new THREE.BoxGeometry(0.42, 0.22, 0.24), at(0, 0.3, -0.76)); for (let i = 0; i < 4; i++) b.add(black, new THREE.BoxGeometry(0.44, 0.02, 0.26), at(0, 0.24 + i * 0.045, -0.76)); b.add(paint, new THREE.BoxGeometry(0.3, 0.1, 0.2), at(0, 0.46, -0.76));
    for (const k of mirror) { b.add(metal, new THREE.CylinderGeometry(0.055, 0.045, 0.36, 14, 1).rotateX(PI / 2), at(k * 0.27, 0.34, -0.9, 0, 0.14)); b.add(black, new THREE.CylinderGeometry(0.043, 0.043, 0.02, 14).rotateX(PI / 2), at(k * 0.27, 0.365, -1.08, 0, 0.14)); b.add(black, new THREE.BoxGeometry(0.03, 0.34, 0.09), at(k * 0.36, 0.62, -0.88)); }
    b.add(paint, new THREE.BoxGeometry(1.02, 0.045, 0.27), at(0, 0.8, -0.9, 0, 0.16)); for (const k of mirror) b.add(trim, new THREE.BoxGeometry(0.03, 0.17, 0.31), at(k * 0.51, 0.8, -0.9));
    b.add(metal, new THREE.CylinderGeometry(0.025, 0.025, 1.1, 8).rotateZ(PI / 2), at(0, 0.25, -0.62)); b.add(metal, new THREE.CylinderGeometry(0.02, 0.02, 1, 8).rotateZ(PI / 2), at(0, 0.21, 0.62));
    b.add(black, new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), at(0, 0.48, 0.42, 0, -0.75));
    const group = new THREE.Group(), body = new THREE.Group(), steer = new THREE.Group(), rolls: THREE.Object3D[] = [], fronts: THREE.Group[] = [];
    body.add(b.build(own));
    steer.add(wheel.clone()); steer.position.set(0, WHEEL.y, WHEEL.z); steer.rotation.x = 0.53; body.add(steer);
    for (const [x, z, m, turns] of [[0.53, 0.62, front, 1], [-0.53, 0.62, front, 1], [0.57, -0.62, rear, 0], [-0.57, -0.62, rear, 0]] as const) { const hub = new THREE.Group(), w = m.clone(); hub.position.set(x, turns ? 0.21 : 0.25, z); hub.add(w); group.add(hub); rolls.push(w); if (turns) fronts.push(hub); }
    const hot = keep(new THREE.MeshBasicMaterial({ color: "#ffb13a", transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })), fires = mirror.map((k) => { const m = new THREE.Mesh(flame, hot); m.position.set(k * 0.27, 0.365, -1.08); m.visible = false; body.add(m); return m; });
    group.add(body);
    const rainbow = new THREE.Color();
    return {
      group, body,
      turn(s, rolled) { steer.rotation.z = -s * 0.95; for (const f of fronts) f.rotation.y = -s * 0.42; rolls.forEach((w, i) => { w.rotation.x = rolled / (i < 2 ? 0.21 : 0.25); }); },
      fire(k, c) { hot.color.copy(c); fires.forEach((m) => { m.visible = k > 0.02; m.scale.set(0.7 + k * 0.5, 0.7 + k * 0.5, k * (0.8 + Math.random() * 0.5)); }); },
      shine(k, time) { if (k > 0) paint.emissive.copy(rainbow.setHSL((time * 1.4) % 1, 1, 0.5)); paint.emissiveIntensity = k * 0.9; },
    };
  };
}
