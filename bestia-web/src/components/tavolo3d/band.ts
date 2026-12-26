/**
 * La jazz band sul palco in fondo a sinistra: c'è quando c'è la musica, e suona a tempo gli strumenti che si sentono
 * (contrabbasso, piano elettrico, chitarra, batteria con le spazzole). Strumenti e palco sono costruiti nel codice.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Character3D, type Assets, type ExprId, type Look } from "./characters3d";
import { createStools } from "./stage";

const HAIR = { hair: "hair_very_short", hairHex: "#17110f" } as const;
interface Musician { play: string; at: readonly [number, number, number]; turn: number; look: Look; stool: boolean }
/** Posto sul palco (metri dal centro, altezza della pedana) e verso dove è girato. */
const MUSICIANS: readonly Musician[] = [
  { play: "suona_contrabbasso", at: [-0.9, 0.3, -0.58], turn: 0.1, stool: false, look: { ...HAIR, body: "body_outfit_suit", hat: null, glasses: null, face: ["facial_pizzetto"], skin: "#6b4128" } },
  { play: "suona_batteria", at: [0.42, 0.3, -0.72], turn: -0.05, stool: true, look: { ...HAIR, body: "body_outfit_cameriere", hat: null, glasses: "glasses_sun_black", face: [], skin: "#4f2f1f" } },
  { play: "suona_piano", at: [-0.62, 0.12, 0.3], turn: 0.5, stool: true, look: { ...HAIR, body: "body_outfit_cameriere", hat: "hat_flat_cap", glasses: null, face: [], skin: "#5a3522" } },
  { play: "suona_chitarra", at: [0.62, 0.12, 0.38], turn: -0.12, stool: true, look: { ...HAIR, body: "body_outfit_suit", hat: null, glasses: "glasses_tondi", face: ["facial_beard_short"], skin: "#7a4c30" } },
];
const PLACE = { z: -4.5, turn: 0.32, size: 0.86, margin: 0.12 };
/** Raggio della pedana (metri, prima di `size`). */
const STAGE_R = 1.42;

/** Forma a otto di chitarre e contrabbassi: larghezze a varie altezze, da sotto a sopra. */
function waisted(w: number, h: number, depth: number, waist = 0.62, top = 0.8) {
  const s = new THREE.Shape(), a = w / 2;
  s.moveTo(0, 0);
  s.bezierCurveTo(a * 0.9, 0, a * 1.15, h * 0.2, a * 0.95, h * 0.34);
  s.bezierCurveTo(a * 0.8, h * 0.45, a * waist, h * 0.48, a * waist, h * 0.57);
  s.bezierCurveTo(a * waist, h * 0.66, a * top, h * 0.68, a * top, h * 0.8);
  s.bezierCurveTo(a * top, h * 0.95, a * 0.35, h, 0, h);
  s.bezierCurveTo(-a * 0.35, h, -a * top, h * 0.95, -a * top, h * 0.8);
  s.bezierCurveTo(-a * top, h * 0.68, -a * waist, h * 0.66, -a * waist, h * 0.57);
  s.bezierCurveTo(-a * waist, h * 0.48, -a * 0.8, h * 0.45, -a * 0.95, h * 0.34);
  s.bezierCurveTo(-a * 1.15, h * 0.2, -a * 0.9, 0, 0, 0);
  const bevel = depth * 0.22;
  return new THREE.ExtrudeGeometry(s, { depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -depth / 2 + bevel);
}

type Paint = "legno" | "miele" | "nero" | "crema" | "ottone" | "cromo" | "rosso" | "pelle";
const PAINTS: Record<Paint, THREE.MeshStandardMaterialParameters> = {
  legno: { color: "#6e3214", roughness: 0.32 },
  miele: { color: "#b5651d", roughness: 0.3 },
  nero: { color: "#15131a", roughness: 0.4 },
  crema: { color: "#efe4cc", roughness: 0.6 },
  ottone: { color: "#d9a53a", roughness: 0.3, metalness: 0.8 },
  cromo: { color: "#c9ced6", roughness: 0.25, metalness: 0.8 },
  rosso: { color: "#7d1622", roughness: 0.35 },
  pelle: { color: "#3b2016", roughness: 0.85 },
};

/** Raccoglie i pezzi per colore: alla fine ogni colore è un disegno solo. */
class Kit {
  private readonly parts = new Map<Paint, THREE.BufferGeometry[]>();
  add(paint: Paint, g: THREE.BufferGeometry, place: THREE.Matrix4) {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    flat.deleteAttribute("uv");
    flat.applyMatrix4(place);
    g.dispose();
    this.parts.set(paint, [...(this.parts.get(paint) ?? []), flat]);
  }
  build(own: { dispose: () => void }[]) {
    return [...this.parts].map(([paint, list]) => {
      const g = mergeGeometries(list)!, m = new THREE.MeshStandardMaterial(PAINTS[paint]);
      list.forEach((x) => x.dispose());
      own.push(g, m);
      return new THREE.Mesh(g, m);
    });
  }
}
const spot = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(1, 1, 1));
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const rod = (r: number, h: number, r2 = r, n = 16) => new THREE.CylinderGeometry(r2, r, h, n);
type Put = (paint: Paint, g: THREE.BufferGeometry, at?: THREE.Matrix4) => void;

/** Strumenti nello spazio di chi li suona: z in avanti, la sua sinistra è +x. */
const INSTRUMENTS: Record<string, (put: Put) => void> = {
  suona_contrabbasso(put) {
    // Appoggiato alla spalla sinistra: il puntale davanti ai piedi, il manico accanto alla testa.
    const lean = spot(0.02, 0.07, 0.5, -0.21, 0.12, -0.09), on = (m: THREE.Matrix4) => lean.clone().multiply(m);
    put("legno", waisted(0.56, 0.98, 0.17), lean);
    put("nero", rod(0.008, 0.1), on(spot(0, -0.05, 0)));
    put("nero", box(0.05, 0.82, 0.02), on(spot(0, 1.02, 0.108, -0.017)));
    put("legno", box(0.045, 0.62, 0.035), on(spot(0, 1.22, 0.085, 0.02)));
    put("legno", new THREE.TorusGeometry(0.035, 0.018, 8, 16), on(spot(0, 1.6, 0.075, 0, Math.PI / 2)));
    put("legno", box(0.05, 0.12, 0.04), on(spot(0, 1.52, 0.08)));
    for (const y of [1.47, 1.53]) put("ottone", rod(0.008, 0.15, 0.008, 8), on(spot(0, y, 0.075, 0, 0, Math.PI / 2)));
    put("crema", box(0.13, 0.09, 0.012), on(spot(0, 0.42, 0.13)));
    put("nero", box(0.07, 0.24, 0.02), on(spot(0, 0.18, 0.12, -0.08)));
    for (const s of [-1, 1]) put("nero", box(0.012, 0.17, 0.004), on(spot(s * 0.13, 0.45, 0.087, 0, 0, s * 0.12)));
    for (let i = 0; i < 4; i++) put("cromo", rod(0.0022, 1.04, 0.0022, 5), on(spot((i - 1.5) * 0.011, 0.92, 0.131, -0.017)));
  },
  suona_piano(put) {
    put("nero", box(1.0, 0.13, 0.36), spot(0, 0.71, 0.58));
    put("rosso", box(1.02, 0.05, 0.25), spot(0, 0.79, 0.66));
    put("cromo", box(1.02, 0.012, 0.02), spot(0, 0.768, 0.525));
    put("crema", box(0.92, 0.022, 0.13), spot(0, 0.78, 0.455));
    const gaps = [0, 1, 3, 4, 5];
    for (let i = 0; i < 28; i++) if (gaps.includes(i % 7)) put("nero", box(0.016, 0.014, 0.08), spot(-0.46 + (i + 1) * (0.92 / 28), 0.797, 0.478));
    for (const x of [-0.42, 0.42]) for (const z of [0.46, 0.7]) put("cromo", rod(0.014, 0.66), spot(x, 0.33, z, z > 0.6 ? 0.12 : -0.06, 0, x > 0 ? -0.08 : 0.08));
  },
  suona_chitarra(put) {
    // Cassa sulla coscia destra, manico verso la sua sinistra e un po' in su.
    const flat = spot(-0.36, 0.71, 0.225, 0, 0.1, -Math.PI / 2 + 0.32), on = (m: THREE.Matrix4) => flat.clone().multiply(m);
    put("miele", waisted(0.36, 0.48, 0.085), flat);
    put("nero", box(0.045, 0.56, 0.018), on(spot(0, 0.6, 0.055)));
    put("legno", box(0.04, 0.42, 0.028), on(spot(0, 0.66, 0.035)));
    put("nero", box(0.065, 0.14, 0.02), on(spot(0, 0.95, 0.035, -0.15)));
    put("cromo", box(0.075, 0.03, 0.014), on(spot(0, 0.29, 0.05)));
    put("nero", box(0.09, 0.02, 0.014), on(spot(0, 0.17, 0.05)));
    put("ottone", box(0.045, 0.1, 0.008), on(spot(0, 0.07, 0.048)));
    for (const s of [-1, 1]) {
      put("nero", box(0.01, 0.11, 0.004), on(spot(s * 0.095, 0.19, 0.043, 0, 0, s * 0.12)));
      for (const y of [0.91, 0.95, 0.99]) put("ottone", rod(0.006, 0.03, 0.006, 8), on(spot(s * 0.043, y, 0.035, 0, 0, Math.PI / 2)));
    }
    for (let i = 0; i < 6; i++) put("cromo", rod(0.0013, 0.78, 0.0013, 4), on(spot((i - 2.5) * 0.0065, 0.51, 0.068)));
  },
  suona_batteria(put) {
    const drum = (r: number, h: number, m: THREE.Matrix4) => {
      put("rosso", rod(r, h, r, 32), m);
      for (const s of [-1, 1]) {
        put("cromo", new THREE.TorusGeometry(r, 0.009, 6, 32).rotateX(Math.PI / 2), m.clone().multiply(spot(0, (s * h) / 2, 0)));
        put("crema", rod(r * 0.97, 0.006, r * 0.97, 32), m.clone().multiply(spot(0, (s * h) / 2 + s * 0.003, 0)));
      }
    };
    const stand = (x: number, z: number, h: number) => {
      put("cromo", rod(0.009, h, 0.009, 8), spot(x, h / 2, z));
      for (let i = 0; i < 3; i++) put("cromo", rod(0.007, 0.26, 0.007, 6), spot(x + 0.09 * Math.sin(i * 2.1), 0.1, z + 0.09 * Math.cos(i * 2.1), 0, i * 2.1).multiply(spot(0, 0, 0, -0.75)));
    };
    const cymbal = (x: number, y: number, z: number, r: number, rx = 0, rz = 0) =>
      put("ottone", new THREE.LatheGeometry([[0, 0.03], [r * 0.16, 0.024], [r * 0.24, 0.012], [r, 0], [r * 0.24, 0.008], [0, 0.02]].map(([a, b]) => new THREE.Vector2(a, b)), 36), spot(x, y, z, rx, 0, rz));
    drum(0.17, 0.13, spot(0.02, 0.7, 0.43, 0.06)); // rullante
    stand(0.02, 0.43, 0.62);
    drum(0.25, 0.32, spot(0, 0.25, 0.82, Math.PI / 2)); // cassa
    drum(0.13, 0.15, spot(-0.17, 0.72, 0.76, 0.2)); // tom
    drum(0.19, 0.3, spot(-0.5, 0.42, 0.35)); // timpano
    for (const a of [0.5, 2.6, 4.7]) put("cromo", rod(0.008, 0.5, 0.008, 6), spot(-0.5 + 0.2 * Math.cos(a), 0.25, 0.35 + 0.2 * Math.sin(a)));
    stand(0.5, 0.45, 0.88); // charleston
    cymbal(0.5, 0.87, 0.45, 0.165);
    cymbal(0.5, 0.9, 0.45, 0.165, Math.PI);
    stand(-0.62, 0.75, 1.0); // piatto grande
    cymbal(-0.62, 1.0, 0.75, 0.24, 0.12, -0.15);
  },
};

/** Una spazzola nel pugno: manico nero e ventaglio di fili. */
function brush(hand: THREE.Object3D, side: 1 | -1, own: { dispose: () => void }[]) {
  const kit = new Kit(), group = new THREE.Group();
  kit.add("nero", rod(0.008, 0.16, 0.008, 8), spot(0, 0, 0.03, Math.PI / 2));
  kit.add("cromo", new THREE.CylinderGeometry(0.028, 0.006, 0.13, 12, 1, true), spot(0, 0, 0.17, Math.PI / 2));
  group.add(...kit.build(own));
  // La mano nasce a T, con le dita verso l'esterno: il pugno sta poco oltre il polso.
  const at = hand.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(side * 0.1, -0.035, 0.012));
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, side * 0.35, 0));
  hand.matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1))).decompose(group.position, group.quaternion, group.scale);
  hand.add(group);
}

/** Pedana a due gradini, con il bordo d'ottone, e il fascio di luce che la illumina. */
function platform(own: { dispose: () => void }[]) {
  const kit = new Kit();
  kit.add("pelle", rod(STAGE_R, 0.12, STAGE_R - 0.02, 64), spot(0, 0.06, 0));
  kit.add("ottone", new THREE.TorusGeometry(1.405, 0.012, 6, 80).rotateX(Math.PI / 2), spot(0, 0.12, 0));
  kit.add("pelle", new THREE.CylinderGeometry(1.36, 1.38, 0.18, 64, 1, false, Math.PI / 2, Math.PI), spot(0, 0.21, -0.12));
  kit.add("pelle", box(2.74, 0.18, 0.02), spot(0, 0.21, -0.12));
  kit.add("ottone", box(2.74, 0.014, 0.014), spot(0, 0.3, -0.105));
  return kit.build(own);
}

/** Rischiara chi sta sui palchi in fondo, dove la lampada del tavolo non arriva; niente ombre, che lì non si notano. */
export function brighten(group: THREE.Object3D, environment: THREE.Texture | null, own: { dispose: () => void }[]) {
  const lit = new Map<THREE.Material, THREE.Material>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = false;
    const from = o.material as THREE.MeshStandardMaterial;
    if (!from.isMeshStandardMaterial) return;
    let to = lit.get(from) as THREE.MeshStandardMaterial | undefined;
    if (!to) {
      to = from.clone();
      // clone() non copia i ritocchi agli shader (parti fuse, capelli, pelle).
      to.onBeforeCompile = from.onBeforeCompile;
      to.customProgramCacheKey = from.customProgramCacheKey;
      to.envMap = environment;
      to.envMapIntensity = 0.8;
      lit.set(from, to);
      own.push(to);
    }
    o.material = to;
  });
}

export interface BandInput { /** Battute suonate dall'inizio, con la frazione; null = la musica non va ancora. */ bars: () => number | null }

export type Band = Awaited<ReturnType<typeof createBand>>;
/** Prepara la band; `environment` la rischiara, che la lampada del tavolo fin lì non arriva. */
export async function createBand(assets: Assets, environment: THREE.Texture | null, { bars }: BandInput) {
  const looks = await Promise.all(MUSICIANS.map((m) => assets.fit(m.look)));
  const own: { dispose: () => void }[] = [], group = new THREE.Group(), stools = createStools();
  group.position.z = PLACE.z;
  group.rotation.y = PLACE.turn;
  group.scale.setScalar(PLACE.size);
  const kit = new Kit();
  const players = MUSICIANS.map((m, i) => {
    const seat = new THREE.Group(), char = new Character3D(assets, looks[i], m.play);
    seat.position.set(...m.at);
    seat.rotation.y = m.turn;
    if (m.stool) seat.add(stools.make());
    if (m.play === "suona_batteria") for (const [name, side] of [["LeftHand", 1], ["RightHand", -1]] as const) brush(char.rest(name), side, own);
    seat.add(char.root);
    group.add(seat);
    seat.updateMatrix();
    INSTRUMENTS[m.play]((paint, g, at = new THREE.Matrix4()) => kit.add(paint, g, seat.matrix.clone().multiply(at)));
    return char;
  });
  group.add(...kit.build(own), ...platform(own));
  brighten(group, environment, own);
  const faces: (ExprId | null)[] = ["expr_occhi_chiusi", null, "expr_felice", null];
  let free = 0;
  return {
    group,
    /** Tutto a sinistra dell'inquadratura, qualunque proporzione abbia: `y` e `z` della camera che guarda da davanti. */
    place(y: number, z: number, wide: number) {
      group.position.x = PLACE.size * STAGE_R + PLACE.margin - Math.hypot(y - 0.9, z - PLACE.z) * wide;
    },
    update(dt: number) {
      // Senza orologio della musica (audio non ancora partito) si tiene il tempo da soli.
      const at = bars() ?? (free += dt / 3.5), beat = at - Math.floor(at);
      players.forEach((p, i) => {
        p.expression = faces[(Math.floor(at / 2) + i) % faces.length];
        // `update` va avanti di `dt`: si parte da un attimo prima, così il gesto cade esatto e respiro e palpebre si muovono.
        p.seek((beat * p.length - dt + p.length) % p.length);
        p.update(dt);
      });
    },
    dispose() {
      group.removeFromParent();
      players.forEach((p) => p.dispose());
      stools.dispose();
      own.forEach((x) => x.dispose());
    },
  };
}
