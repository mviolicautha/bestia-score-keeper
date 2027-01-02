/** Le armi da tenere in mano e quello che si raccoglie. L'origine è l'impugnatura, la canna va verso +z. */
import * as THREE from "three";
import { box, Kit, rod, spot } from "@/components/tavolo3d/kit";
import type { WeaponId } from "../armi";
import { isGun, type Goods, type Gun } from "../roba";
import { at, painted, type Own } from "./batch";

const PAINTS = {
  steel: { color: "#3c434e", metalness: 0.75, roughness: 0.35 },
  dark: { color: "#1b1e24", metalness: 0.4, roughness: 0.5 },
  wood: { color: "#7d4421", roughness: 0.55 },
  brass: { color: "#d9a53c", metalness: 0.85, roughness: 0.3 },
  red: { color: "#b8322a", roughness: 0.5 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;
type Paint = keyof typeof PAINTS;
const { PI } = Math;
/** Un tubo lungo la canna, da `z` in avanti. */
const pipe = (k: Kit<Paint>, paint: Paint, r: number, long: number, x: number, y: number, z: number, r2 = r, n = 18) => k.add(paint, rod(r, long, r2, n), spot(x, y, z + long / 2, PI / 2));

const BUILD: Record<WeaponId, (k: Kit<Paint>) => void> = {
  pistola(k) {
    k.add("dark", box(0.034, 0.12, 0.05), spot(0, -0.045, -0.012, 0.22));
    k.add("steel", box(0.036, 0.042, 0.215), spot(0, 0.045, 0.07));
    k.add("dark", box(0.03, 0.022, 0.18), spot(0, 0.014, 0.075));
    pipe(k, "brass", 0.011, 0.02, 0, 0.048, 0.172);
    k.add("dark", box(0.006, 0.012, 0.012), spot(0, 0.071, 0.165));
    k.add("dark", new THREE.TorusGeometry(0.02, 0.004, 6, 14), spot(0, -0.006, 0.045, 0, PI / 2));
  },
  doppietta(k) {
    for (const x of [-0.019, 0.019]) pipe(k, "steel", 0.0185, 0.58, x, 0.045, 0.06, 0.0165);
    k.add("steel", box(0.06, 0.07, 0.13), spot(0, 0.025, 0.02));
    k.add("wood", box(0.056, 0.042, 0.22), spot(0, 0.012, 0.24, 0.03));
    k.add("wood", box(0.042, 0.075, 0.12), spot(0, -0.03, -0.075, 0.55));
    k.add("wood", box(0.046, 0.105, 0.2), spot(0, -0.062, -0.21, 0.12));
    k.add("brass", box(0.064, 0.014, 0.05), spot(0, 0.058, 0.02));
    k.add("brass", new THREE.SphereGeometry(0.006, 8, 6), spot(0, 0.068, 0.62));
  },
  mitra(k) {
    k.add("steel", box(0.05, 0.066, 0.3), spot(0, 0.035, 0.06));
    pipe(k, "steel", 0.015, 0.3, 0, 0.042, 0.2);
    for (let i = 0; i < 7; i++) pipe(k, "dark", 0.0215, 0.01, 0, 0.042, 0.235 + i * 0.026);
    pipe(k, "dark", 0.023, 0.055, 0, 0.042, 0.47);
    k.add("dark", rod(0.088, 0.062, 0.088, 28), spot(0, -0.05, 0.13, PI / 2));
    k.add("brass", rod(0.03, 0.066, 0.03, 18), spot(0, -0.05, 0.13, PI / 2));
    k.add("wood", box(0.036, 0.11, 0.045), spot(0, -0.045, -0.02, 0.25));
    k.add("wood", box(0.034, 0.1, 0.04), spot(0, -0.03, 0.29, -0.12));
    k.add("wood", box(0.042, 0.09, 0.22), spot(0, -0.02, -0.2, 0.16));
  },
  bombarda(k) {
    pipe(k, "red", 0.066, 0.44, 0, 0.055, -0.06, 0.06, 26);
    pipe(k, "brass", 0.078, 0.05, 0, 0.055, 0.35, 0.084, 26);
    pipe(k, "brass", 0.071, 0.025, 0, 0.055, 0.1, 0.071, 26);
    pipe(k, "dark", 0.058, 0.01, 0, 0.055, 0.394, 0.058, 26);
    pipe(k, "dark", 0.07, 0.06, 0, 0.055, -0.1, 0.066, 26);
    k.add("dark", box(0.036, 0.12, 0.05), spot(0, -0.05, -0.01, 0.22));
    k.add("dark", box(0.034, 0.09, 0.042), spot(0, -0.045, 0.24, -0.1));
    k.add("wood", box(0.05, 0.1, 0.2), spot(0, -0.02, -0.22, 0.14));
  },
};
/** Dove esce il colpo, e dove la sinistra tiene l'arma (nello spazio dell'arma). */
export const HOLD: Record<WeaponId, { muzzle: number; fore: readonly [number, number, number]; long: boolean }> = {
  pistola: { muzzle: 0.21, fore: [0.02, -0.045, 0.01], long: false },
  doppietta: { muzzle: 0.66, fore: [0, -0.012, 0.27], long: true },
  mitra: { muzzle: 0.54, fore: [0, -0.05, 0.29], long: true },
  bombarda: { muzzle: 0.42, fore: [0, -0.05, 0.24], long: true },
};

/** Il resto che si trova in giro per il paese: da mangiare, i colpi e il giubbotto. Tutto grande più o meno una spanna. */
function groceries(own: Own): Record<Exclude<Goods, Gun | "panino">, THREE.Group> {
  const std = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.7, ...o }); own.push(m); return m; };
  const group = (...parts: (readonly [THREE.Material, THREE.BufferGeometry, THREE.Matrix4?])[]) => { const g = new THREE.Group(); for (const [m, geo, p] of parts) { if (p) geo.applyMatrix4(p); own.push(geo); g.add(new THREE.Mesh(geo, m)); } return g; };
  const lathe = (pts: readonly (readonly [number, number])[], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n), ball = (r: number, n = 20) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));
  const crust = std({ color: "#c98a45" }), sauce = std({ color: "#c33a22", roughness: 0.45 }), cheese = std({ color: "#f7ecd0", roughness: 0.4 }), basil = std({ color: "#3f8a34" }), white = std({ color: "#f4f1ea", roughness: 0.35 }), coffee = std({ color: "#3a1f12", roughness: 0.2 }), foam = std({ color: "#b67a45", roughness: 0.5 });
  const wafer = std({ map: painted(64, 64, (c) => { c.fillStyle = "#d59a51"; c.fillRect(0, 0, 64, 64); c.strokeStyle = "#a86e31"; c.lineWidth = 3; for (let i = -64; i < 128; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); } }, own, [3, 2]) });
  const olive = std({ color: "#4f5a34" }), brass = std({ color: "#d9a53c", metalness: 0.85, roughness: 0.3 }), blue = std({ color: "#26374f" }), dark = std({ color: "#171b22" }), tape = std({ color: "#c9ced3" });
  // Una pizza intera, un po' inclinata per farsi vedere.
  const bits = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.05 + (i % 4) * 0.045; return [a, r] as const; }), tilt = at(0, 0, 0, 0, 0.95);
  const on = (m: THREE.Matrix4) => tilt.clone().multiply(m);
  const box4 = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  // La pettorina del giubbotto: un quadrato con lo scollo e i giromanica.
  const vest = new THREE.Shape(([[-0.17, -0.24], [0.17, -0.24], [0.19, 0.02], [0.13, 0.1], [0.14, 0.24], [0.07, 0.24], [0.04, 0.14], [-0.04, 0.14], [-0.07, 0.24], [-0.14, 0.24], [-0.13, 0.1], [-0.19, 0.02]] as const).map(([x, y]) => new THREE.Vector2(x, y))), half = () => new THREE.ExtrudeGeometry(vest, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 2 });
  return {
    pizza: group(
      [crust, lathe([[0, -0.012], [0.235, -0.012], [0.255, 0.006], [0.25, 0.03], [0.225, 0.034], [0.21, 0.014], [0, 0.012]], 40), tilt], [sauce, lathe([[0, 0.018], [0.205, 0.018], [0.214, 0.01]], 36), tilt],
      ...bits.map(([a, r], i) => [i % 3 === 2 ? basil : cheese, ball(1, 12).scale(i % 3 === 2 ? 0.03 : 0.036, 0.008, i % 3 === 2 ? 0.016 : 0.03), on(at(Math.cos(a) * r, 0.021, Math.sin(a) * r, a))] as const),
    ),
    gelato: group([wafer, lathe([[0, -0.24], [0.012, -0.235], [0.078, 0.02], [0.07, 0.02], [0, -0.2]])], [std({ color: "#f7d9df", roughness: 0.5 }), ball(0.082), at(-0.02, 0.055, 0)], [std({ color: "#6a3f28", roughness: 0.5 }), ball(0.076), at(0.03, 0.145, 0.01)], [std({ color: "#bfe0a6", roughness: 0.5 }), ball(0.07), at(-0.012, 0.225, -0.005)], [wafer, new THREE.CylinderGeometry(0.011, 0.011, 0.16, 10), at(0.06, 0.24, 0, 0, 0, -0.5)]),
    caffe: group([white, lathe([[0, -0.1], [0.15, -0.092], [0.165, -0.078], [0.15, -0.082], [0, -0.088]])], [white, lathe([[0, -0.086], [0.05, -0.085], [0.06, -0.06], [0.09, 0.045], [0.083, 0.045], [0.055, -0.05], [0, -0.06]])], [foam, new THREE.CircleGeometry(0.08, 24).rotateX(-PI / 2), at(0, 0.028, 0)], [coffee, new THREE.CircleGeometry(0.05, 20).rotateX(-PI / 2), at(0.01, 0.0285, 0)], [white, new THREE.TorusGeometry(0.032, 0.009, 8, 18), at(0.098, -0.005, 0)], [tape, box4(0.012, 0.005, 0.15), at(-0.11, -0.072, 0, 0.4)]),
    colpi: group([olive, box4(0.3, 0.17, 0.19)], [olive, box4(0.315, 0.035, 0.205), at(0, 0.095, 0)], [dark, box4(0.1, 0.02, 0.03), at(0, 0.125, 0)], [tape, box4(0.2, 0.05, 0.002), at(0, 0, 0.097)], [tape, box4(0.2, 0.05, 0.002), at(0, 0, -0.097)], ...[-0.075, -0.025, 0.025, 0.075].map((x) => [brass, new THREE.CapsuleGeometry(0.014, 0.05, 4, 10), at(x, 0.15, 0.04)] as const)),
    giubbotto: group([blue, half(), at(0, 0, 0.05)], [blue, half(), at(0, 0, -0.1)], ...[-1, 1].flatMap((k) => [[blue, box4(0.07, 0.03, 0.17), at(k * 0.105, 0.24, -0.005)], [blue, box4(0.03, 0.16, 0.13), at(k * 0.18, -0.13, -0.005)]] as const), [dark, box4(0.12, 0.1, 0.03), at(-0.085, -0.13, 0.115)], [dark, box4(0.12, 0.1, 0.03), at(0.085, -0.13, 0.115)], [tape, box4(0.24, 0.035, 0.004), at(0, 0.03, 0.107)], [tape, box4(0.24, 0.035, 0.004), at(0, 0.03, -0.117)]),
  };
}
/** Un panino alto una spanna. */
function sandwich(own: Own) {
  const g = new THREE.Group();
  const lathe = (pts: [number, number][], color: string, roughness = 0.8, wave = 0) => {
    const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 36), m = new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide });
    if (wave) {
      const p = geo.getAttribute("position");
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 9) * wave * Math.hypot(p.getX(i), p.getZ(i)));
      geo.computeVertexNormals();
    }
    own.push(geo, m);
    g.add(new THREE.Mesh(geo, m));
  };
  lathe([[0, -0.1], [0.14, -0.1], [0.17, -0.07], [0.165, -0.03], [0, -0.03]], "#d08a3c");
  lathe([[0, -0.02], [0.18, -0.02], [0.195, -0.01], [0, -0.005]], "#6fc04a", 0.6, 0.08);
  lathe([[0, 0], [0.17, 0], [0.175, 0.02], [0, 0.02]], "#e8736a", 0.5);
  lathe([[0, 0.022], [0.165, 0.022], [0.165, 0.035], [0, 0.035]], "#ffd25a", 0.5);
  lathe([[0.168, 0.036], [0.172, 0.06], [0.145, 0.11], [0.08, 0.145], [0, 0.155]], "#d98f3f");
  return g;
}

export function createArms(own: Own) {
  const models = Object.fromEntries(Object.entries(BUILD).map(([id, build]) => {
    const kit = new Kit<Paint>(PAINTS), g = new THREE.Group();
    build(kit);
    g.add(...kit.build(own));
    g.traverse((o) => { o.castShadow = true; });
    return [id, g];
  })) as Record<WeaponId, THREE.Group>;
  let other: Record<Exclude<Goods, Gun>, THREE.Group> | undefined;
  return {
    gun: (id: WeaponId) => models[id].clone(true),
    /** Quello che gira sopra il suo posto: più grande del vero, per vederlo da lontano. */
    goods(what: Goods) {
      const g = new THREE.Group(), m = isGun(what) ? models[what].clone(true) : ((other ??= { panino: sandwich(own), ...groceries(own) })[what].clone(true));
      m.scale.setScalar(isGun(what) ? 1.7 : 1.5);
      m.traverse((o) => { o.castShadow = true; });
      if (isGun(what)) m.position.set(0, 0, -0.25);
      g.add(m);
      return g;
    },
  };
}
export type Arms = ReturnType<typeof createArms>;
