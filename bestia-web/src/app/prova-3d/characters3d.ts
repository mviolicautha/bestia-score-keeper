/**
 * Prova dei personaggi 3D: un corpo vestito con scheletro, una testa unica per tutti
 * e accessori rigidi agganciati alla testa. I file escono da `avatar-pipeline/3d`.
 */
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { cardMesh, CARDS, type CardId } from "./proceduralCards";
import { glassesMesh, PROC_GLASSES, type ProcGlassesId } from "./proceduralGlasses";
import { hatMesh, PROC_HATS, type ProcHatId } from "./proceduralHats";

export const BODIES = ["body_base", "body_suit", "body_giubbotto", "body_muscoli", "body_tunica", "body_suora"] as const;
export type BodyId = (typeof BODIES)[number];
/** Skin: stesso modello, texture diversa (da `avatar-pipeline/3d/skin.mjs`). */
export const SKINS = [
  { id: "palermo", label: "Palermo", body: "body_base" },
  { id: "nostalgia", label: "Nostalgia", body: "body_base" },
  { id: "homeless", label: "Homeless", body: "body_base" },
  // Automatiche, dai vestiti 2D (avatar-pipeline/3d/auto-skin.mjs).
  { id: "auto_outfit_ce", label: "Maglia del Che", body: "body_base" },
  { id: "auto_outfit_tshirt", label: "Tutto sotto controllo", body: "body_base" },
  { id: "auto_outfit_tshirt_iqos", label: "Maglietta IQOS", body: "body_base" },
  { id: "auto_outfit_polo_white", label: "Polo", body: "body_base" },
  { id: "auto_outfit_bandit", label: "Ladro", body: "body_base" },
  { id: "auto_outfit_apron_abs", label: "Grembiule addominali", body: "body_base" },
  { id: "auto_outfit_vest", label: "Gilet", body: "body_base" },
  { id: "auto_outfit_milo", label: "Gilet patchwork", body: "body_base" },
  { id: "auto_outfit_tecno_camicia", label: "Camicia e cravatta", body: "body_base" },
  { id: "auto_costume_olianti", label: "Olianti", body: "body_base" },
  { id: "auto_outfit_tecno_outfit", label: "Gessato", body: "body_suit" },
  { id: "auto_outfit_esqueleto", label: "Giacca scheletro", body: "body_suit" },
  { id: "auto_outfit_random", label: "Camicia aperta", body: "body_suit" },
  { id: "auto_costume_gnomo", label: "Folletto", body: "body_suit" },
  { id: "auto_costume_book_of_ra", label: "Esploratore", body: "body_suit" },
  { id: "auto_outfit_bomber", label: "Bomber", body: "body_giubbotto" },
  { id: "auto_outfit_cortona_camucia", label: "Piumino Cortona", body: "body_giubbotto" },
  { id: "auto_outfit_bellagianda", label: "Felpa Bella Gianda", body: "body_giubbotto" },
  { id: "auto_outfit_grandma", label: "Cardigan della nonna", body: "body_giubbotto" },
  { id: "auto_costume_hoodie", label: "Felpa col cappuccio", body: "body_giubbotto" },
  { id: "auto_costume_lupo_lucio", label: "Lupo Lucio", body: "body_giubbotto" },
] as const satisfies readonly { id: string; label: string; body: BodyId }[];
export type SkinId = (typeof SKINS)[number]["id"];

export interface Look {
  body: BodyId;
  /** Solo per il corpo a cui appartiene; null = texture originale. */
  skin: SkinId | null;
  hair: HairId | null;
  hat: HatId | null;
  glasses: GlassesId | null;
  /** Pezzi dipinti sulla testa (barba, sigaretta…). */
  decals?: DecalId[];
  /** Sagome dal 2D: sfondo dietro (back_…) ed extra davanti (extra_…). */
  back?: CardId | null;
  extra?: CardId | null;
  /** Colore dei capelli; null = naturale. */
  hairHex: string | null;
}

/** Animazioni (nomi di Meshy) fatte solo sul corpo base. */
export const CLIPS = [
  { id: "Chair_Sit_Idle_M", label: "Attesa" },
  { id: "Chair_Sit_Idle_F", label: "Attesa 2" },
  { id: "Stand_Wave_and_Sit_Down", label: "Saluta" },
  { id: "Sit_Cheer_with_Left_Hand", label: "Esulta" },
  { id: "Sitting_Clap", label: "Applaude" },
  { id: "Sit_Hands_on_Head_Lean_Back", label: "Mani in testa" },
  { id: "Seated_Fist_Pump", label: "Pugno" },
  { id: "Stand_Cheer_and_Sit_Down", label: "In piedi!" },
  { id: "Sit_Thumbs_Up_Right", label: "Pollice" },
  { id: "Sit_Finger_Wag_No", label: "No no" },
  { id: "Sit_Shout_Hands_on_Mouth", label: "Urla" },
  { id: "Sitting_Answering_Questions", label: "Chiacchiera" },
  { id: "Sit_and_Drink", label: "Beve" },
  { id: "Sit_and_Doze_Off", label: "Si appisola" },
  { id: "Sit_on_Chair_Arms_Crossed", label: "Braccia conserte" },
  { id: "Sit_Dodge", label: "Schiva" },
  { id: "Angry_To_Tantrum_Sit", label: "Scenata" },
] as const;
/** Pose d'attesa: si ripetono, e ogni personaggio torna alla sua. */
export const IDLES: readonly string[] = [CLIPS[0].id, CLIPS[1].id];
export const IDLE = CLIPS[0].id;
/** Si alza e finisce per terra: non va bene seduti al tavolo. */
export const FLOOR: string = "Angry_To_Tantrum_Sit";

/** Dove sta la testa sul corpo in T-pose (metri) e gli accessori rispetto alla testa. */
const HEAD = { position: [0, 1.54, 0.0], scale: 0.338 } as const;
export const HAIRS = {
  hair: { label: "Corti", position: [0, 0.14, -0.07], rotation: [0, 0, 0], scale: [0.92, 0.86, 1.07] },
  hair_long: { label: "Lunghi", position: [0, -0.195, -0.07], rotation: [0, 0, 0], scale: [1.73, 1.77, 2.15], flatNape: true },
} satisfies Record<string, Piece>;
/**
 * `covers`: sopra questa altezza (unità della testa) il cappello copre e i capelli non si disegnano;
 * "all" = niente capelli (cappucci).
 */
export const HATS = {
  hat: { label: "Cowboy", position: [0, 0.36, -0.02], rotation: [-0.08, 0, 0], scale: [1.5, 1.35, 1.5], covers: 0.18 },
  hat_velo: { label: "Velo", position: [0, -0.235, -0.085], rotation: [0, 0, 0], scale: [1.7, 1.594, 1.4], covers: "all", flatNape: true },
  hat_lupo: { label: "Lupo", position: [0, -0.1, -0.05], rotation: [0, 0, 0], scale: [1.85, 1.9, 1.85], covers: "all", flatNape: true },
} satisfies Record<string, Piece & { covers: number | "all" }>;
export const GLASSES = {
  glasses_sun_black: { label: "Da sole", position: [0, 0.01, 0.12], rotation: [0, 0, 0], scale: [0.8, 0.8, 0.6] },
} satisfies Record<string, Piece>;
/** Decalcomanie dai livelli 2D (`avatar-pipeline/3d/decal.mjs`): costano 0 crediti. */
export const DECALS = {
  facial_beard_short: { label: "Barba" },
  facial_mustache_big: { label: "Baffi" },
  mouth_cigarette: { label: "Sigaretta" },
  mouth_albania: { label: "Mascherina" },
} satisfies Record<string, { label: string; hidesHair?: boolean }>;
export type DecalId = keyof typeof DECALS;
/** Espressioni del viso (`avatar-pipeline/3d/expression.mjs`): si accendono e spengono sopra la testa. */
export const EXPRESSIONS = {
  /** Palpebre 3D: dipingerle non basta, gli occhi del modello sono a frammenti e in rilievo. */
  expr_occhi_chiusi: { label: "Occhi chiusi", lids: true },
} satisfies Record<string, { label: string; lids?: boolean }>;
export type ExprId = keyof typeof EXPRESSIONS;
const BLINK: ExprId = "expr_occhi_chiusi";
/** Animazioni che cambiano la faccia, da un certo punto in poi (frazione della durata). */
const CLIP_FACES: Record<string, { face: ExprId; from: number }> = {
  Sit_and_Doze_Off: { face: "expr_occhi_chiusi", from: 0.3 },
};
/** Capelli costruiti nel codice: rasati = guscio della testa sopra l'attaccatura; ricci = riccioli, kippah e boccoli. */
export const PROC_HAIRS = {
  hair_very_short: { label: "Rasati" },
  hair_ricci: { label: "Ricci" },
} satisfies Record<string, { label: string; flatNape?: boolean }>;
export type HairId = keyof typeof HAIRS | keyof typeof PROC_HAIRS;
export const ALL_HAIRS: Record<HairId, { label: string }> = { ...HAIRS, ...PROC_HAIRS };
export type HatId = keyof typeof HATS | ProcHatId;
/** Tutti i cappelli, quelli di Meshy e quelli costruiti nel codice. */
export const ALL_HATS: Record<HatId, { label: string }> = { ...HATS, ...PROC_HATS };
const coversOf = (hat: HatId): number | "all" =>
  hat in PROC_HATS ? PROC_HATS[hat as ProcHatId].covers : HATS[hat as keyof typeof HATS].covers;
const slopeOf = (hat: HatId) => (hat in PROC_HATS ? PROC_HATS[hat as ProcHatId].coversSlope : 0);
export type GlassesId = keyof typeof GLASSES | ProcGlassesId;
/** Tutti gli occhiali, quelli di Meshy e quelli costruiti nel codice. */
export const ALL_GLASSES: Record<GlassesId, { label: string }> = { ...GLASSES, ...PROC_GLASSES };
interface Piece {
  label: string;
  position: readonly number[];
  rotation: readonly number[];
  scale: readonly number[];
  /** Copre la nuca: il cranio si appiattisce per non spuntare da sotto. */
  flatNape?: boolean;
}
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];

interface Assets {
  faces: Map<ExprId, THREE.Texture>;
  decals: Map<DecalId, THREE.Texture>;
  /** Pezzi 3D che accompagnano una decalcomania (elastici della mascherina). */
  decalExtras: Map<DecalId, THREE.Group>;
  skins: Map<SkinId, THREE.Texture>;
  bodies: Record<BodyId, THREE.Group>;
  /** Animazioni adattate al corpo (calcolate la prima volta che servono). */
  clips: (body: BodyId) => THREE.AnimationClip[];
  /** Testa e capelli, tagliati se il cappello li copre. */
  head: (hat: HatId | null, hair: HairId | null) => THREE.Group;
  hair: (id: HairId, hat: HatId | null) => THREE.Group | null;
  piece: (id: HatId | GlassesId) => THREE.Group;
  cards: Map<string, THREE.Texture>;
}

export async function loadAssets(): Promise<Assets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const get = (n: string) => loader.loadAsync(`/prova3d/${n}.glb`);
  const table: Record<string, Piece> = { ...HAIRS, ...HATS, ...GLASSES };
  const [[clips, clips2, clips3, head], pieceFiles, bodyFiles] = await Promise.all([
    Promise.all(["clips", "clips_2", "clips_3", "head"].map(get)),
    Promise.all(keys(table).map(get)),
    Promise.all(BODIES.map(get)),
  ]);
  const bodies = Object.fromEntries(BODIES.map((id, i) => [id, bodyFiles[i].scene])) as Record<BodyId, THREE.Group>;
  const baseClips = [...clips.animations, ...clips2.animations, ...clips3.animations];
  const perBody = new Map<BodyId, THREE.AnimationClip[]>([["body_base", baseClips]]);
  const textures = new THREE.TextureLoader();
  const procHats = new Map<string, THREE.Group>();
  const cards = new Map<string, THREE.Texture>(
    await Promise.all(
      // Sfondi ed extra, e le sagome da cui i cappelli ritagliano i pezzi piatti (creste, pinne).
      [...keys(CARDS), ...keys(PROC_HATS).filter((id) => "cardBox" in PROC_HATS[id])].map(async (id) => {
        const t = await textures.loadAsync(`/prova3d/card_${id}.webp`);
        t.colorSpace = THREE.SRGBColorSpace;
        return [id, t] as const;
      }),
    ),
  );
  const procMaps = new Map<string, THREE.Texture>(
    await Promise.all(
      [...keys(PROC_HATS), ...keys(PROC_GLASSES)].map(async (id) => {
        const t = await textures.loadAsync(`/prova3d/proc_${id}.webp`);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return [id, t] as const;
      }),
    ),
  );
  const decals = new Map(
    await Promise.all(
      keys(DECALS).map(async (id) => {
        const t = await textures.loadAsync(`/prova3d/decal_${id}.webp`);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        return [id, t] as const;
      }),
    ),
  );
  const faces = new Map(
    await Promise.all(
      keys(EXPRESSIONS)
        .filter((id) => !("lids" in EXPRESSIONS[id]))
        .map(async (id) => {
        const t = await textures.loadAsync(`/prova3d/decal_${id}.webp`);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        return [id, t] as const;
      }),
    ),
  );
  const skins = new Map(
    await Promise.all(
      SKINS.map(async ({ id }) => {
        const t = await textures.loadAsync(`/prova3d/skin_${id}.webp`);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return [id, t] as const;
      }),
    ),
  );
  const pieces = new Map(keys(table).map((id, i) => [id, pieceFiles[i].scene]));
  for (const [id, scene] of pieces) place(scene, table[id]);
  (pieces as Map<string, THREE.Group>).set("hair_very_short", buzzCut(head.scene));
  (pieces as Map<string, THREE.Group>).set("hair_ricci", curlyHair(head.scene));
  const decalExtras = new Map<DecalId, THREE.Group>([["mouth_albania", maskLoops(head.scene)]]);
  // Vertici della testa (unità della testa): il passamontagna li segue.
  const headPoints: number[] = [];
  head.scene.updateMatrixWorld(true);
  head.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = (o.geometry as THREE.BufferGeometry).getAttribute("position");
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) headPoints.push(...v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).toArray());
  });
  const cuts = new Map<string, THREE.Group>();
  let flatHead: THREE.Group | undefined;
  const cut = (key: string, src: THREE.Group, y: number, slope = 0) => {
    let g = cuts.get(key);
    if (!g) cuts.set(key, (g = cutAbove(src, y, slope)));
    return g;
  };
  for (const g of [...bodyFiles, ...pieceFiles, head])
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      m.metalness = 0;
      m.roughness = 0.75;
      if (m.map) m.map.anisotropy = 4;
      // Il riquadro dello scheletro a riposo non segue l'animazione: niente scarto fuori campo.
      o.frustumCulled = !(o instanceof THREE.SkinnedMesh);
    });
  // La testa è un po' più rosa delle braccia: si schiarisce verso lo stesso tono.
  head.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setRGB(1.05, 1.16, 1.12);
  });
  const seatY = baseClips.find((c) => c.name === IDLE)!.tracks.find((t) => t.name === "Hips.position")!.values[1];
  for (const c of baseClips) centerOnSeat(c, seatY);
  return {
    cards,
    faces,
    decals,
    decalExtras,
    skins,
    bodies,
    clips: (body) => {
      let list = perBody.get(body);
      if (!list) perBody.set(body, (list = baseClips.map((c) => retarget(c, bodies.body_base, bodies[body]))));
      return list;
    },
    head: (hat, hair) => {
      const covers = hat && coversOf(hat);
      const flat = !!((hat && table[hat]?.flatNape) || (hair && (hat || ({ ...table, ...PROC_HAIRS } as Record<string, { flatNape?: boolean }>)[hair]?.flatNape)));
      const src = flat ? (flatHead ??= flattenNape(head.scene)) : head.scene;
      return typeof covers === "number" ? cut(`head ${hat} ${flat}`, src, covers, slopeOf(hat!)) : src;
    },
    hair: (id, hat) => {
      const covers = hat && coversOf(hat);
      if (covers === "all") return null;
      const src = (pieces as Map<string, THREE.Group>).get(id)!;
      return typeof covers === "number" ? cut(`${id} ${hat}`, src, covers, slopeOf(hat!)) : src;
    },
    piece: (id) => {
      const isHat = id in PROC_HATS, isGlasses = id in PROC_GLASSES;
      if (!isHat && !isGlasses) return pieces.get(id as keyof typeof table)!;
      let g = procHats.get(id);
      if (!g) {
        g = new THREE.Group();
        const map = procMaps.get(id)!;
        g.add(isHat ? hatMesh(PROC_HATS[id as ProcHatId], map, new Float32Array(headPoints), cards.get(id)) : glassesMesh(PROC_GLASSES[id as ProcGlassesId], map));
        procHats.set(id, g);
      }
      return g;
    },
  };
}

/** Ogni animazione di Meshy siede in un punto e a un'altezza diversi: il bacino parte sempre dallo stesso posto. */
function centerOnSeat(clip: THREE.AnimationClip, seatY: number) {
  const hips = clip.tracks.find((t) => t.name === "Hips.position");
  if (!hips) return;
  const [x0, y0, z0] = hips.values;
  const dy = clip.name === FLOOR ? 0 : seatY - y0;
  for (let i = 0; i < hips.values.length; i += 3) {
    hips.values[i] -= x0;
    hips.values[i + 1] += dy;
    hips.values[i + 2] -= z0;
  }
}

function place(o: THREE.Object3D, t: Piece) {
  o.position.fromArray(t.position as number[]);
  o.rotation.set(t.rotation[0], t.rotation[1], t.rotation[2]);
  o.scale.fromArray(t.scale as number[]);
}

/** Copia della testa con la parte dietro (sopra il collo) schiacciata in avanti; viso e orecchie non cambiano. */
function flattenNape(src: THREE.Group) {
  const out = src.clone(true);
  out.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  out.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone();
    const from = g.getAttribute("position");
    const pos = new THREE.BufferAttribute(new Float32Array(from.count * 3), 3);
    const inverse = o.matrixWorld.clone().invert();
    for (let i = 0; i < from.count; i++) {
      v.fromBufferAttribute(from, i).applyMatrix4(o.matrixWorld);
      const back = THREE.MathUtils.smoothstep(-v.z, 0, 0.4) * THREE.MathUtils.smoothstep(v.y, -0.35, -0.1);
      v.z *= 1 - 0.4 * back;
      v.y -= 0.06 * back * Math.max(0, v.y);
      v.applyMatrix4(inverse).toArray(pos.array, i * 3);
    }
    g.setAttribute("position", pos);
    o.geometry = g;
  });
  return out;
}

/** Copia del modello senza i triangoli sopra `y` (nello spazio del genitore). */
function cutAbove(src: THREE.Group, y: number, slope = 0) {
  const out = src.clone(true);
  out.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  out.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone();
    const pos = g.getAttribute("position");
    const idx = g.getIndex()!;
    const keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      let sy = 0, sz = 0;
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(o.matrixWorld);
        sy += v.y;
        sz += v.z;
      }
      // Piano inclinato: con slope > 0 il taglio sale verso il davanti (cappellini portati alti sulla fronte).
      if (sy / 3 <= y + (slope * sz) / 3) for (let k = 0; k < 3; k++) keep.push(idx.getX(i + k));
    }
    g.setIndex(keep);
    o.geometry = g;
  });
  return out;
}

/**
 * Adatta a un altro corpo un'animazione fatta sul corpo base: stessi nomi delle ossa, ma
 * orientamenti a riposo un po' diversi. Ogni osso compie nel mondo la stessa rotazione.
 */
export function retarget(clip: THREE.AnimationClip, from: THREE.Object3D, to: THREE.Object3D): THREE.AnimationClip {
  from.updateMatrixWorld(true);
  to.updateMatrixWorld(true);
  const diff = (name: string) => {
    const a = from.getObjectByName(name), b = to.getObjectByName(name);
    if (!a || !b) return new THREE.Quaternion();
    return a.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(b.getWorldQuaternion(new THREE.Quaternion()));
  };
  const tracks = clip.tracks.map((t) => {
    const name = t.name.slice(0, t.name.lastIndexOf("."));
    const out = t.clone();
    if (t.name.endsWith(".quaternion")) {
      const parent = from.getObjectByName(name)?.parent;
      const pre = diff(parent?.name ?? "").invert();
      const post = diff(name);
      const q = new THREE.Quaternion();
      for (let i = 0; i < out.values.length; i += 4) {
        q.fromArray(t.values, i).premultiply(pre).multiply(post).normalize().toArray(out.values, i);
      }
    } else if (t.name.endsWith(".position")) {
      const k = to.getObjectByName(name)!.position.y / from.getObjectByName(name)!.position.y;
      for (let i = 0; i < out.values.length; i++) out.values[i] = t.values[i] * k;
    }
    return out;
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), axisLocal = new THREE.Vector3();
/** Ruota un osso attorno a un asse del personaggio, non del suo. */
function turn(root: THREE.Object3D, bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (!angle) return;
  bone.parent!.updateWorldMatrix(true, false);
  axisLocal.copy(axis).applyQuaternion(root.getWorldQuaternion(q)).applyQuaternion(bone.parent!.getWorldQuaternion(pq).invert());
  bone.quaternion.premultiply(q.setFromAxisAngle(axisLocal.normalize(), angle));
}

/** Occhi sulla testa (unità della testa) e un punto di pelle della fronte nella sua texture. */
const EYES = [
  { x: -0.118, y: -0.012 },
  { x: 0.12, y: -0.006 },
];
const FOREHEAD_UV = [0.538, 0.3386] as const;

/** Palpebre chiuse: due calotte con la pelle della fronte e la riga delle ciglia. */
function lids(head: THREE.Object3D, owned: THREE.Material[]) {
  const group = new THREE.Group();
  let skin: THREE.Material | undefined;
  head.traverse((o) => {
    if (!skin && o instanceof THREE.Mesh) skin = o.material as THREE.Material;
  });
  const lash = new THREE.MeshStandardMaterial({ color: "#2b1513", roughness: 0.9 });
  owned.push(lash);
  for (const e of EYES) {
    const cap = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI);
    const uv = cap.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, FOREHEAD_UV[0], FOREHEAD_UV[1]);
    const lid = new THREE.Mesh(cap, skin);
    lid.scale.set(0.105, 0.078, 0.062);
    lid.position.set(e.x, e.y, 0.258);
    // Riga delle ciglia: punti sulla superficie della calotta, un filo più fuori, a sorriso verso il basso.
    const onLid = (t: number) => {
      const px = (t - 0.5) * 2 * 0.93, py = -0.38 * Math.sin(Math.PI * t);
      const pz = Math.sqrt(Math.max(0, 1 - px * px - py * py));
      return new THREE.Vector3(e.x + px * 0.105, e.y + py * 0.078, 0.258 + pz * 0.062 + 0.004);
    };
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => onLid(i / 8)));
    group.add(lid, new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.0075, 6), lash));
  }
  return group;
}

/** Rasati: la parte della testa sopra l'attaccatura (alta sulla fronte, bassa sulla nuca), un filo più grande. */
function buzzCut(head: THREE.Group) {
  const out = head.clone(true);
  out.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  // Distanza (con segno) dall'attaccatura: alta sulla fronte, bassa sulla nuca, e niente oltre le tempie.
  const inside = (p: THREE.Vector3) => {
    const theta = Math.atan2(p.x, p.z + 0.02);
    return Math.min(p.y - (0.34 + (-0.22 - 0.34) * (1 - Math.cos(theta)) / 2), 0.34 - Math.abs(p.x));
  };
  out.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = (o.geometry as THREE.BufferGeometry).clone();
    const pos = g.getAttribute("position"), idx = g.getIndex()!;
    // La distanza va nella v della texture: col taglio alphaTest il bordo passa dentro i triangoli, liscio.
    const uv = new Float32Array(pos.count * 2);
    const d = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      d[i] = inside(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      uv.set([0.5, Math.min(1, Math.max(0, 0.5 + d[i] * 10))], i * 2);
    }
    const keep: number[] = [];
    for (let i = 0; i < idx.count; i += 3)
      if (Math.max(d[idx.getX(i)], d[idx.getX(i + 1)], d[idx.getX(i + 2)]) > 0) for (let k = 0; k < 3; k++) keep.push(idx.getX(i + k));
    g.setIndex(keep);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    o.geometry = g;
    o.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(123 / 255, 75 / 255, 63 / 255).convertSRGBToLinear(),
      roughness: 0.95,
      alphaMap: HAIRLINE,
      alphaTest: 0.5,
    });
  });
  const group = new THREE.Group();
  group.add(out);
  group.scale.setScalar(1.015);
  return group;
}

/** Soglia per l'attaccatura dei rasati: trasparente nella metà bassa della v, pieno in quella alta. */
const HAIRLINE = (() => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255]), 1, 4);
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
})();

/**
 * Elastici della mascherina (la mascherina è una decalcomania: di lato sfumerebbe nella pelle). Per lato un cordino
 * dall'angolo alto della mascherina, attorno all'orecchio, all'angolo basso; segue la guancia a 1 cm dalla pelle.
 */
function maskLoops(head: THREE.Group) {
  const pts: THREE.Vector3[] = [];
  head.updateMatrixWorld(true);
  head.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = (o.geometry as THREE.BufferGeometry).getAttribute("position");
    for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  // Il punto della pelle davanti più vicino a (x, y) (la faccia 3D è più corta del 2D: mento a −0,48), staccato di `lift`.
  const front = pts.filter((p) => p.z > -0.05);
  const skin = (x: number, y: number, lift: number) => {
    const best = front.reduce((a, p) => ((p.x - x) ** 2 + (p.y - y) ** 2 < (a.x - x) ** 2 + (a.y - y) ** 2 ? p : a));
    return best.clone().add(new THREE.Vector3(Math.sign(x) * lift, 0, lift));
  };
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(170 / 255, 28 / 255, 34 / 255).convertSRGBToLinear(), roughness: 0.7 });
  for (const s of [-1, 1]) {
    // Orecchio: il punto più in fuori a metà altezza (sta indietro, z ≈ −0,15).
    const ear = pts.filter((p) => Math.abs(p.y) < 0.1).reduce((a, p) => (s * p.x > s * a.x ? p : a));
    const path = [
      skin(s * 0.3, -0.08, 0.008),
      skin(s * 0.37, -0.02, 0.01),
      new THREE.Vector3(ear.x - s * 0.02, ear.y + 0.06, ear.z + 0.05),
      new THREE.Vector3(ear.x + s * 0.01, ear.y + 0.05, ear.z - 0.03),
      new THREE.Vector3(ear.x, ear.y - 0.06, ear.z - 0.05),
      new THREE.Vector3(ear.x - s * 0.03, ear.y - 0.12, ear.z + 0.03),
      skin(s * 0.3, -0.22, 0.01),
      skin(s * 0.22, -0.33, 0.008),
    ];
    group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 80, 0.007, 6), mat));
  }
  return group;
}

/** Generatore pseudo-casuale con seme: i riccioli escono sempre uguali. */
function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

/**
 * Ricci del 2D: calotta corta coperta di riccioli (anelli orientati a caso), kippah blu in cima e due boccoli a
 * spirale davanti alle orecchie. Kippah con `keepColor`: il colore dei capelli non la tocca.
 */
function curlyHair(head: THREE.Group) {
  const pts: THREE.Vector3[] = [];
  head.updateMatrixWorld(true);
  head.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = (o.geometry as THREE.BufferGeometry).getAttribute("position");
    for (let i = 0; i < pos.count; i++) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
  });
  const top = Math.max(...pts.map((p) => p.y));
  const centre = new THREE.Vector3(0, top - 0.3, pts.reduce((z, p) => z + p.z, 0) / pts.length);
  // Attaccatura: alta sulla fronte, bassa sulla nuca (come i rasati, un po' più giù ai lati).
  const line = (p: THREE.Vector3) => 0.36 + (-0.2 - 0.36) * (1 - Math.cos(Math.atan2(p.x, p.z - centre.z + 0.02))) / 2;
  const scalp = pts.filter((p) => p.y > line(p) && Math.abs(p.x) < 0.36);
  const rand = seeded(7);
  const ring = new THREE.TorusGeometry(0.03, 0.013, 6, 12);
  const curls: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Kippah: calotta sferica sul guscio, inclinata indietro; sotto di lei niente riccioli.
  const kippahAxis = new THREE.Vector3(0, Math.cos(0.25), -Math.sin(0.25));
  const ringAt = (p: THREE.Vector3, k: number) => {
    const out = p.clone().sub(centre).normalize();
    if (out.angleTo(kippahAxis) < 0.62) return;
    const at = p.clone().addScaledVector(out, 0.012 + rand() * 0.012);
    q.setFromEuler(e.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI));
    curls.push(ring.clone().applyMatrix4(m.compose(at, q, new THREE.Vector3(k, k, k))));
  };
  for (let n = 0; n < 520; n++) ringAt(scalp[Math.floor(rand() * scalp.length)], 0.8 + rand() * 0.6);
  // Una fila in più lungo l'attaccatura: il bordo del guscio non si vede.
  const edge = scalp.filter((p) => p.y < line(p) + 0.05);
  for (let n = 0; n < 220; n++) ringAt(edge[Math.floor(rand() * edge.length)], 0.7 + rand() * 0.4);
  // Sotto i riccioli, un guscio scuro (la testa stessa, un po' gonfiata): niente pelle tra un anello e l'altro.
  const shells: THREE.BufferGeometry[] = [];
  head.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const src = o.geometry as THREE.BufferGeometry;
    const pos = src.getAttribute("position"), idx = src.getIndex()!;
    const world = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).sub(centre).multiplyScalar(1.035).add(centre);
      world.set([v.x, v.y, v.z], i * 3);
    }
    const keep: number[] = [];
    const c = new THREE.Vector3();
    for (let i = 0; i < idx.count; i += 3) {
      c.set(0, 0, 0);
      for (let k = 0; k < 3; k++) c.add(v.fromArray(world, idx.getX(i + k) * 3));
      c.multiplyScalar(1 / 3);
      if (c.y > line(c) + 0.02 && Math.abs(c.x) < 0.35) for (let k = 0; k < 3; k++) keep.push(idx.getX(i + k));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(world, 3));
    g.setIndex(keep);
    g.computeVertexNormals();
    shells.push(g);
  });
  // Boccoli: spirali dalle tempie fin sotto il mento, davanti alle orecchie.
  for (const side of [-1, 1]) {
    const ear = pts.filter((p) => p.y > -0.1 && p.y < 0).reduce((a, p) => (side * p.x > side * a.x ? p : a));
    const x0 = ear.x - side * 0.03, z0 = ear.z + 0.07;
    const path: THREE.Vector3[] = [];
    for (let t = 0; t <= 1; t += 1 / 160) {
      const a = t * Math.PI * 2 * 5;
      const r = 0.012 + 0.026 * Math.min(1, t * 4);
      path.push(new THREE.Vector3(x0 + Math.cos(a) * r * side, 0.05 - t * 0.5, z0 + Math.sin(a) * r));
    }
    curls.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 320, 0.021, 8));
  }
  const hairMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(78 / 255, 52 / 255, 44 / 255).convertSRGBToLinear(), roughness: 0.8 });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(curls)!, hairMat));
  for (const g of shells) group.add(new THREE.Mesh(g, hairMat));
  const kippah = new THREE.Mesh(
    new THREE.SphereGeometry(0.345, 40, 12, 0, Math.PI * 2, 0, 0.75),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(30 / 255, 38 / 255, 72 / 255).convertSRGBToLinear(), roughness: 0.9 }),
  );
  kippah.position.copy(centre);
  kippah.rotation.x = -0.25;
  kippah.userData.keepColor = true;
  group.add(kippah);
  return group;
}

/** Colora i capelli mantenendo luci e ombre della texture. */
function tint(src: THREE.Material, hex: string) {
  const m = (src as THREE.MeshStandardMaterial).clone();
  // Senza disegno (capelli rasati): basta il colore.
  if (!m.map) {
    m.color.set(hex);
    return m;
  }
  const color = { value: new THREE.Color(hex) };
  m.onBeforeCompile = (s) => {
    s.uniforms.hairTint = color;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 hairTint;")
      .replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = hairTint * clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 5.5, 0.15, 1.8);");
  };
  return m;
}

export class Character3D {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly owned: THREE.Material[] = [];
  private current?: THREE.AnimationAction;
  private readonly neck: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private time = Math.random() * 10;
  private yaw = 0;
  /** Dove guarda (angolo rispetto al davanti, radianti); null = segue solo la clip. */
  gaze: number | null = null;
  /** Espressione scelta; le animazioni possono cambiarla per un po' (es. occhi chiusi quando si appisola). */
  expression: ExprId | null = null;
  private readonly faces = new Map<ExprId, THREE.Object3D>();
  private blinkIn = 1 + Math.random() * 4;
  private blinking = 0;

  constructor(a: Assets, look: Look, private idle: string = IDLE) {
    this.root = cloneSkinned(a.bodies[look.body]);
    const skin = look.skin && a.skins.get(look.skin);
    if (skin)
      this.root.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh)) return;
        const m = (o.material as THREE.MeshStandardMaterial).clone();
        m.map = skin;
        o.material = m;
        this.owned.push(m);
      });
    this.root.updateMatrixWorld(true);
    this.neck = this.root.getObjectByName("neck")!;
    this.spine = this.root.getObjectByName("Spine01")!;
    const bone = this.root.getObjectByName("Head")!;
    const frame = new THREE.Group();
    frame.name = "headFrame";
    const at = new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(HEAD.position as unknown as number[]),
      new THREE.Quaternion(),
      new THREE.Vector3().setScalar(HEAD.scale),
    );
    bone.matrixWorld.clone().invert().multiply(at).decompose(frame.position, frame.quaternion, frame.scale);
    bone.add(frame);
    const head = a.head(look.hat, look.hair).clone(true);
    frame.add(head);
    // Copia della testa con sopra solo un disegno trasparente (barba, espressione…).
    const overlay = (map: THREE.Texture, order: number) => {
      const layer = head.clone(true);
      layer.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - order, polygonOffsetUnits: -2 - order, roughness: 0.75 });
        o.material = m;
        o.renderOrder = order;
        this.owned.push(m);
      });
      frame.add(layer);
      return layer;
    };
    // Prima le espressioni (sotto), poi barba e sigaretta (sopra).
    for (const id of keys(EXPRESSIONS)) {
      const map = a.faces.get(id);
      const layer = "lids" in EXPRESSIONS[id] ? lids(head, this.owned) : map && overlay(map, 1);
      if (!layer) continue;
      if (!layer.parent) frame.add(layer);
      layer.visible = false;
      this.faces.set(id, layer);
    }
    const decals = look.decals ?? [];
    for (const id of decals) {
      const map = a.decals.get(id);
      if (map) overlay(map, 2);
    }
    const bald = decals.some((id) => "hidesHair" in DECALS[id] && DECALS[id].hidesHair);
    const hair = !bald && look.hair && a.hair(look.hair, look.hat)?.clone(true);
    if (hair) {
      if (look.hairHex)
        hair.traverse((o) => {
          if (o instanceof THREE.Mesh && !o.userData.keepColor) {
            o.material = tint(o.material as THREE.Material, look.hairHex!);
            this.owned.push(o.material as THREE.Material);
          }
        });
      frame.add(hair);
    }
    for (const id of [look.hat, look.glasses]) if (id) frame.add(a.piece(id).clone(true));
    for (const id of decals) {
      const extra = a.decalExtras.get(id);
      if (extra) frame.add(extra.clone(true));
    }
    // Sagome agganciate al petto: si muovono con il busto.
    const chest = this.root.getObjectByName("Spine")!;
    for (const id of [look.back, look.extra]) {
      if (!id) continue;
      const card = cardMesh(CARDS[id], a.cards.get(id)!);
      this.owned.push(card.material as THREE.Material);
      card.updateMatrix();
      chest.matrixWorld.clone().invert().multiply(card.matrix).decompose(card.position, card.quaternion, card.scale);
      chest.add(card);
    }

    this.mixer = new THREE.AnimationMixer(this.root);
    for (const c of a.clips(look.body)) this.actions.set(c.name, this.mixer.clipAction(c));
    this.mixer.addEventListener("finished", () => this.play(this.idle));
    this.play(this.idle);
  }

  /** L'attesa si ripete; le altre si fanno una volta e poi si torna seduti. */
  play(id: string, offset = 0) {
    const next = this.actions.get(id);
    const loops = IDLES.includes(id);
    if (loops) this.idle = id;
    if (!next || (next === this.current && loops)) return;
    next.reset();
    next.time = offset % next.getClip().duration;
    if (!loops) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    }
    if (this.current && this.current !== next) next.crossFadeFrom(this.current, 0.35, false);
    next.play();
    this.current = next;
  }

  get playing() {
    return this.current?.getClip().name;
  }

  seek(t: number) {
    if (this.current) this.current.time = t;
  }

  update(dt: number) {
    this.mixer.update(dt);
    // Sopra l'animazione, senza crediti: respiro leggero e testa che si gira verso chi guarda.
    this.time += dt;
    this.yaw += ((this.gaze ?? 0) - this.yaw) * Math.min(1, dt * 3);
    turn(this.root, this.spine, AXIS_X, Math.sin(this.time * 1.7) * 0.012);
    turn(this.root, this.neck, AXIS_Y, this.gaze === null && Math.abs(this.yaw) < 0.01 ? 0 : this.yaw);
    // Faccia: quella dell'animazione se c'è, se no quella scelta; ogni tanto un battito di ciglia.
    const clip = this.current && CLIP_FACES[this.current.getClip().name];
    const face = clip && this.current!.time >= clip.from * this.current!.getClip().duration ? clip.face : this.expression;
    if ((this.blinkIn -= dt) <= 0) {
      this.blinkIn = 2.5 + Math.random() * 4;
      this.blinking = 0.14;
    }
    this.blinking = Math.max(0, this.blinking - dt);
    for (const [id, layer] of this.faces) layer.visible = id === face || (id === BLINK && this.blinking > 0);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.owned.forEach((m) => m.dispose());
  }
}
export type { Assets };
