/**
 * La banda della fiera, nella piazza dietro il banco: contrabbasso, organetto, chitarra e tamburo, a tempo con il valzer
 * di musica.ts. I gesti sono quelli della band della Bestia, che durano quattro movimenti: qui si adattano a tre.
 */
import * as THREE from "three";
import { brighten } from "@/components/tavolo3d/band";
import { Character3D, type Assets, type ExprId, type Look } from "@/components/tavolo3d/characters3d";
import { box, Kit, rod, spot } from "@/components/tavolo3d/kit";
import { fairBars } from "../musica";
import type { Owned } from "./tele";

/** A che punto del gesto (da 0 a 4) si è alla battuta `bar`, con la frazione. */
type Tempo = (bar: number) => number;
/** Un gesto ogni due battute: i colpi grossi cadono sul primo movimento. */
const slow: Tempo = (bar) => (bar % 2) * 2;
/** Una pennata per movimento: due ne ha già il gesto (a 1,67 e 2,67), la terza è quella con cui ricomincia. */
const strum: Tempo = (bar) => {
  const b = ((bar % 1) * 3 + 2.5) % 3; // da mezzo movimento dopo il primo
  return (b < 2 ? 1.17 + b : 3.17 + (b - 2) * 2) % 4;
};
const HAIR = { hair: "hair_short", hairHex: "#2a1d14" } as const;
interface Musician { play: string; x: number; /** Il contrabbasso sta per terra, più avanti: in piedi sulla pedana finirebbe dietro ai premi. */ low?: boolean; turn: number; tempo: Tempo; stool: boolean; look: Look }
const BASS: Musician = { play: "suona_contrabbasso", x: -1.84, low: true, turn: 0.22, tempo: slow, stool: false, look: { ...HAIR, body: "body_outfit_vest", hat: null, glasses: null, face: ["facial_beard_short"] } };
const ORGAN: Musician = { play: "suona_piano", x: -0.98, turn: 0.34, tempo: slow, stool: true, look: { ...HAIR, body: "body_outfit_bretelle", hat: "hat_flat_cap", glasses: null, face: ["facial_mustache_big"] } };
const GUITAR: Musician = { play: "suona_chitarra", x: 1.02, turn: -0.16, tempo: strum, stool: true, look: { ...HAIR, body: "body_outfit_bretelle", hat: null, glasses: "glasses_tondi", face: ["facial_pizzetto"] } };
const DRUM: Musician = { play: "suona_batteria", x: 1.92, turn: -0.24, tempo: slow, stool: true, look: { ...HAIR, body: "body_outfit_vest", hat: "hat_flat_cap", glasses: null, face: [] } };
const FACES: (ExprId | null)[] = ["expr_felice", null, "expr_occhi_chiusi", null];
/** Dietro il banco: più lontano la tenda li copre, più vicino li copre il banco. */
const PLACE = { z: -5.7, y: 0.16 };

type Paint = "legno" | "miele" | "nero" | "crema" | "ottone" | "rosso" | "verde" | "corda";
const PAINTS: Record<Paint, THREE.MeshStandardMaterialParameters> = {
  legno: { color: "#7a3a18", roughness: 0.35 }, miele: { color: "#c57a2c", roughness: 0.35 }, nero: { color: "#1b1614", roughness: 0.5 }, crema: { color: "#efe4cc", roughness: 0.6 },
  ottone: { color: "#dcab45", roughness: 0.3, metalness: 0.75 }, rosso: { color: "#a3262b", roughness: 0.45 }, verde: { color: "#1f6b4c", roughness: 0.5 }, corda: { color: "#c9ced6", roughness: 0.3, metalness: 0.7 },
};
type Put = (paint: Paint, g: THREE.BufferGeometry, at?: THREE.Matrix4) => void;

/** La cassa di chitarra e contrabbasso: due tondi e la vita stretta, alta `h`. */
function body(w: number, h: number, depth: number) {
  const s = new THREE.Shape(), a = w / 2;
  s.moveTo(0, 0);
  s.bezierCurveTo(a * 1.35, 0, a * 1.2, h * 0.42, a * 0.64, h * 0.54);
  s.bezierCurveTo(a * 0.6, h * 0.62, a * 1.15, h, 0, h);
  s.bezierCurveTo(-a * 1.15, h, -a * 0.6, h * 0.62, -a * 0.64, h * 0.54);
  s.bezierCurveTo(-a * 1.2, h * 0.42, -a * 1.35, 0, 0, 0);
  return new THREE.ExtrudeGeometry(s, { depth: depth * 0.7, bevelThickness: depth * 0.15, bevelSize: depth * 0.1, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -depth * 0.35);
}

/** Nello spazio di chi suona: z in avanti, la sua sinistra è +x. Le misure seguono dove il gesto mette le mani. */
const INSTRUMENTS: Record<string, (put: Put) => void> = {
  suona_contrabbasso(put) {
    const lean = spot(0.02, 0.07, 0.5, -0.21, 0.12, -0.09), on = (m: THREE.Matrix4) => lean.clone().multiply(m);
    put("legno", body(0.54, 0.98, 0.18), lean);
    put("nero", box(0.05, 0.84, 0.02), on(spot(0, 1.0, 0.108)));
    put("legno", box(0.045, 0.66, 0.035), on(spot(0, 1.26, 0.085)));
    put("legno", new THREE.TorusGeometry(0.035, 0.018, 8, 14), on(spot(0, 1.62, 0.08, 0, Math.PI / 2)));
    put("crema", box(0.13, 0.08, 0.012), on(spot(0, 0.42, 0.12)));
    for (const s of [-1, 1]) put("nero", box(0.013, 0.17, 0.006), on(spot(s * 0.13, 0.44, 0.092, 0, 0, s * 0.12)));
    for (let i = 0; i < 4; i++) put("corda", rod(0.003, 1.04, 0.003, 4), on(spot((i - 1.5) * 0.011, 0.92, 0.128)));
  },
  suona_piano(put) {
    // Organetto: cassa dipinta, tastiera verso chi suona e le canne in fila, più basse in mezzo perché si veda lui.
    put("rosso", box(0.96, 0.66, 0.34), spot(0, 0.41, 0.62));
    put("ottone", box(1.0, 0.03, 0.38), spot(0, 0.755, 0.62));
    put("ottone", box(1.0, 0.04, 0.38), spot(0, 0.08, 0.62));
    put("verde", box(0.8, 0.42, 0.01), spot(0, 0.42, 0.795));
    put("ottone", new THREE.TorusGeometry(0.13, 0.014, 8, 28), spot(0, 0.42, 0.805));
    for (let i = 0; i < 8; i++) put("crema", box(0.02, 0.09, 0.008), spot(Math.cos((i * Math.PI) / 4) * 0.065, 0.42 + Math.sin((i * Math.PI) / 4) * 0.065, 0.803, 0, 0, (i * Math.PI) / 4 - Math.PI / 2));
    put("crema", box(0.86, 0.022, 0.13), spot(0, 0.785, 0.455));
    for (let i = 0; i < 17; i++) if (i % 7 !== 2 && i % 7 !== 6) put("nero", box(0.018, 0.014, 0.08), spot(-0.4 + i * 0.05, 0.8, 0.475));
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 0.062, h = 0.1 + 0.3 * (Math.abs(i - 7) / 7) ** 1.6;
      put("ottone", rod(0.024, h, 0.024, 10), spot(x, 0.77 + h / 2, 0.7));
      put("nero", box(0.022, 0.02, 0.006), spot(x, 0.81, 0.723));
    }
  },
  suona_chitarra(put) {
    const flat = spot(-0.36, 0.71, 0.225, 0, 0.1, -Math.PI / 2 + 0.32), on = (m: THREE.Matrix4) => flat.clone().multiply(m);
    put("miele", body(0.38, 0.48, 0.09), flat);
    put("nero", rod(0.05, 0.004, 0.05, 20), on(spot(0, 0.3, 0.049, Math.PI / 2)));
    put("nero", box(0.045, 0.46, 0.016), on(spot(0, 0.62, 0.05)));
    put("legno", box(0.04, 0.42, 0.028), on(spot(0, 0.66, 0.033)));
    put("legno", box(0.065, 0.14, 0.02), on(spot(0, 0.94, 0.035)));
    put("nero", box(0.12, 0.02, 0.014), on(spot(0, 0.13, 0.05)));
    for (let i = 0; i < 6; i++) put("corda", rod(0.0016, 0.76, 0.0016, 4), on(spot((i - 2.5) * 0.0065, 0.5, 0.062)));
  },
  suona_batteria(put) {
    // Un tamburo da banda a tracolla, sulle ginocchia, e la grancassa davanti.
    const drum = (r: number, h: number, m: THREE.Matrix4) => {
      put("rosso", rod(r, h, r, 28), m);
      for (const s of [-1, 1]) {
        put("ottone", new THREE.TorusGeometry(r, 0.011, 6, 28).rotateX(Math.PI / 2), m.clone().multiply(spot(0, (s * h) / 2, 0)));
        put("crema", rod(r * 0.97, 0.006, r * 0.97, 28), m.clone().multiply(spot(0, (s * h) / 2 + s * 0.003, 0)));
      }
    };
    drum(0.17, 0.15, spot(0.02, 0.7, 0.43, 0.06));
    for (let i = 0; i < 3; i++) put("corda", rod(0.01, 0.62, 0.01, 6), spot(0.02 + 0.13 * Math.sin(i * 2.1), 0.31, 0.43 + 0.13 * Math.cos(i * 2.1)));
    drum(0.27, 0.26, spot(0, 0.27, 0.84, Math.PI / 2));
  },
};

/** Una bacchetta nel pugno. */
function stick(hand: THREE.Object3D, side: 1 | -1, own: Owned) {
  const kit = new Kit(PAINTS), group = new THREE.Group();
  kit.add("miele", rod(0.009, 0.3, 0.007, 8), spot(0, 0, 0.1, Math.PI / 2));
  kit.add("miele", new THREE.SphereGeometry(0.014, 8, 6), spot(0, 0, 0.25));
  group.add(...kit.build(own));
  // La mano nasce a T, con le dita verso l'esterno: il pugno sta poco oltre il polso.
  const at = hand.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(side * 0.1, -0.035, 0.012));
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, side * 0.35, 0));
  hand.matrixWorld.clone().invert().multiply(new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1))).decompose(group.position, group.quaternion, group.scale);
  hand.add(group);
}

export type Band = Awaited<ReturnType<typeof createBand>>;
/** `few`: sul telefono bastano organetto e chitarra. */
export async function createBand(assets: Assets, environment: THREE.Texture | null, makeStool: () => THREE.Object3D, few: boolean) {
  const musicians = few ? [ORGAN, GUITAR] : [BASS, ORGAN, GUITAR, DRUM];
  const looks = await Promise.all(musicians.map((m) => assets.fit(m.look)));
  const own: Owned = [], group = new THREE.Group(), kit = new Kit(PAINTS);
  group.position.set(0, PLACE.y, PLACE.z);
  const players = musicians.map((m, i) => {
    const seat = new THREE.Group(), char = new Character3D(assets, looks[i], m.play);
    seat.position.set(m.x, m.low ? -PLACE.y : 0, m.low ? 0.5 : 0);
    seat.rotation.y = m.turn;
    if (m.stool) seat.add(makeStool());
    if (m === DRUM) for (const [name, side] of [["LeftHand", 1], ["RightHand", -1]] as const) stick(char.rest(name), side, own);
    seat.add(char.root);
    group.add(seat);
    seat.updateMatrix();
    INSTRUMENTS[m.play]((paint, g, at = new THREE.Matrix4()) => kit.add(paint, g, seat.matrix.clone().multiply(at)));
    return char;
  });
  // Due pedane basse, una per lato del mercante.
  for (const [x, w] of [[-1, 1.1], few ? [1, 1.1] : [1.45, 2.1]]) {
    kit.add("legno", box(w, PLACE.y, 1.7), spot(x, -PLACE.y / 2, 0.25));
    kit.add("ottone", box(w, 0.016, 0.02), spot(x, -0.01, 1.1));
  }
  group.add(...kit.build(own));
  brighten(group, environment, own);
  let free = 0;
  return {
    group,
    update(dt: number) {
      // Con la musica spenta si suona lo stesso, per conto proprio.
      const bar = fairBars() ?? (free += dt / 1.3);
      players.forEach((p, i) => {
        p.expression = FACES[(Math.floor(bar / 8) + i) % FACES.length];
        // `update` va avanti di `dt`: si parte da un attimo prima, così il gesto cade esatto.
        p.seek(((musicians[i].tempo(bar) / 4) * p.length - dt + p.length) % p.length);
        p.update(dt);
      });
    },
    dispose() {
      group.removeFromParent();
      players.forEach((p) => p.dispose());
      own.forEach((x) => x.dispose());
    },
  };
}
