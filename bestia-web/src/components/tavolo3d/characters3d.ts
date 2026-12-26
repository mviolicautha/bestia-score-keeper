/**
 * Prova dei personaggi 3D: un corpo vestito con scheletro, una testa unica per tutti
 * e accessori rigidi agganciati alla testa. I file escono da `avatar-pipeline/3d`.
 */
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { catalog } from "@/lib/avatar/catalog";
import { BAR_SECONDS } from "@/lib/music";
import { isModel, modelled, type Modelled, type ModelBody, type ModelCostume, type ModelFace, type ModelGlasses, type ModelHair, type ModelHat, type ModelId } from "./modelled";
import { dancerBody } from "./corpo";
import { mergeParts } from "./merge";
import { createPoser, GESTURES, IDLE_POSES, MOTION_FPS, relaxHands, SHAPES, type Motion } from "./poses";
import { PLAYING } from "./suonare";
import { withTimeout } from "./tempo";

/** Il corpo base porta lo scheletro di riferimento delle animazioni; tutti gli altri sono vestiti di modelled.ts. */
export type BodyId = "body_base" | "body_ballerina" | ModelBody;

export interface Look {
  body: BodyId;
  hair: ModelHair | null;
  hat: ModelHat | null;
  glasses: ModelGlasses | null;
  /** Barba, sigaretta, trucco… */
  face?: ModelFace[];
  /** Colore dei capelli; null = naturale. */
  hairHex: string | null;
  /** Colore della pelle; senza, quello dei modelli. */
  skin?: string;
}

/** Costume intero (vestito e copricapo in un pezzo solo, come nel 2D): occupa anche il posto del cappello. */
export const isCostume = (body: BodyId): body is ModelCostume => body.startsWith("body_costume_");

/** Pose d'attesa e gesti di poses.ts. */
export const CLIPS: readonly { id: string; label: string }[] = [...IDLE_POSES, ...GESTURES].map(({ id, label }) => ({ id, label }));
/** Pose d'attesa (poses.ts): si ripetono, e ogni personaggio torna alla sua. */
export const IDLES: readonly string[] = IDLE_POSES.map((p) => p.id);
export const IDLE = IDLES[0];
/** Al tavolo: almeno una mano appoggiata sul piano. */
export const TABLE_IDLES: readonly string[] = IDLES.slice(1);
/** Clip di Meshy da cui si prendono altezza del sedile, bacino e gambe. */
const SEAT_CLIP = "Chair_Sit_Idle_M";

/** Dove sta la testa sul corpo in T-pose (metri) e gli accessori rispetto alla testa. */
const HEAD = { position: [0, 1.54, 0.0], scale: 0.338 } as const;
/** Espressioni del viso: si accendono e spengono sopra la testa. */
/**
 * Le facce sono pezzi sopra la testa: palpebre 3D (dipingerle non basta, gli occhi del modello sono a frammenti e in
 * rilievo), bocca e sopracciglia modellate. Bocca e sopracciglia sono separate: chi ha già qualcosa in bocca muove il resto.
 */
export const EXPRESSIONS = {
  expr_felice: { label: "Contento", mouth: "mouth_sorrisone", brows: "espr_ciglia_su" },
  expr_triste: { label: "Triste", mouth: "espr_bocca_giu", brows: "espr_ciglia_tristi" },
  expr_rabbia: { label: "Arrabbiato", mouth: "espr_bocca_giu", brows: "espr_ciglia_rabbia" },
  expr_urlo: { label: "Urlo", mouth: "espr_bocca_urlo", brows: "espr_ciglia_su" },
  expr_urlo_rabbia: { label: "Urlo arrabbiato", mouth: "espr_bocca_urlo", brows: "espr_ciglia_rabbia" },
  expr_sorpreso: { label: "Sopracciglia alzate", brows: "espr_ciglia_su" },
  expr_serio: { label: "Serio", brows: "espr_ciglia_rabbia" },
  expr_occhiolino: { label: "Occhiolino", eyes: "destro" },
  expr_occhi_chiusi: { label: "Occhi chiusi", eyes: "tutti" },
} satisfies Record<string, Expression>;
interface Expression { label: string; mouth?: string; brows?: string; eyes?: "destro" | "tutti" }
export type ExprId = keyof typeof EXPRESSIONS;
/** I pezzi delle facce: li usa ogni personaggio. */
const FACE_PARTS = [...new Set(Object.values(EXPRESSIONS as Record<string, Expression>).flatMap((e) => [e.mouth, e.brows]))].filter((id): id is string => !!id);
/** Gesti che cambiano la faccia: da quando a quando (secondi). */
const CLIP_FACES: Record<string, { face: ExprId; from: number; to: number }[]> = {
  Stand_Wave_and_Sit_Down: [{ face: "expr_felice", from: 0.35, to: 2.4 }],
  Sit_Cheer_with_Left_Hand: [{ face: "expr_felice", from: 0.25, to: 2.5 }],
  Sitting_Clap: [{ face: "expr_felice", from: 0.4, to: 2.7 }],
  Seated_Fist_Pump: [{ face: "expr_urlo_rabbia", from: 0.4, to: 1.5 }, { face: "expr_felice", from: 1.5, to: 2.3 }],
  Stand_Cheer_and_Sit_Down: [{ face: "expr_urlo", from: 0.45, to: 2.1 }, { face: "expr_felice", from: 2.1, to: 3.3 }],
  Sit_Hands_on_Head_Lean_Back: [{ face: "expr_urlo", from: 0.4, to: 1.45 }, { face: "expr_triste", from: 1.45, to: 4 }],
  Sit_Shout_Hands_on_Mouth: [{ face: "expr_urlo_rabbia", from: 0.45, to: 2.1 }],
  Sit_Thumbs_Up_Right: [{ face: "expr_occhiolino", from: 0.7, to: 1.5 }],
  Sit_Finger_Wag_No: [{ face: "expr_serio", from: 0.35, to: 2.4 }],
  Sit_on_Chair_Arms_Crossed: [{ face: "expr_rabbia", from: 0.6, to: 4.4 }],
  Sit_Dodge: [{ face: "expr_urlo", from: 0.2, to: 1.6 }],
  Angry_To_Tantrum_Sit: [{ face: "expr_rabbia", from: 0.2, to: 0.7 }, { face: "expr_urlo_rabbia", from: 0.7, to: 2.7 }, { face: "expr_rabbia", from: 2.7, to: 3.4 }],
  Sit_and_Doze_Off: [{ face: "expr_occhi_chiusi", from: 2.6, to: 7.1 }],
};
/** Bocche e trucchi che hanno sopracciglia loro. */
const OWN_BROWS = new Set<string>(["mouth_broncio", "mouth_vampiro"]);
/** Maschera su tutto il viso: sotto si muovono solo gli occhi. */
const FULL_MASK = "glasses_maschera_v";
/** Cosa copre la testa: il cappello, o il costume che ne ha uno suo. */
type Cap = ModelHat | ModelCostume;
const capId = (cap: Cap) => cap.replace(/^body_/, "") as ModelId;
const capSpec = (cap: Cap): Modelled => modelled(capId(cap));
/** Come nel 2D: sotto questi copricapi il viso non si vede, quindi niente barba, bocca e occhiali. */
const HIDES_FACE = new Set(catalog.items.filter((i) => i.hidesFace).map((i) => i.id));

interface Assets {
  /** Scarica i pezzi che servono a questo personaggio (una volta sola). Va aspettato prima di crearlo. */
  ensure: (look: Look) => Promise<void>;
  /** Come `ensure`, ma non fallisce mai: dà l'aspetto senza i pezzi che non si sono scaricati (senza vestito, il corpo base). */
  fit: (look: Look) => Promise<Look>;
  bodies: Record<BodyId, THREE.Group>;
  /** Attesa o gesto adattato al corpo (calcolato la prima volta che serve); un gesto parte e torna all'attesa `idle`. */
  motion: (body: BodyId, id: string, idle: string) => Motion | null;
  /** Testa e capelli, tagliati se il cappello li copre. */
  head: (cap: Cap | null, hair: ModelHair | null) => THREE.Group;
  hair: (id: ModelHair, cap: Cap | null) => THREE.Group | null;
  piece: (id: ModelHat | ModelGlasses | ModelFace) => THREE.Group;
  /** Bocca o sopracciglia di una faccia (FACE_PARTS), se si è scaricata. */
  facePart: (id: string) => THREE.Group | undefined;
  /** Parti di barba e baffi com'è la loro forma con una bocca aperta (OPEN_LIP), nell'ordine in cui si incontrano. */
  beardOver: (id: ModelFace, mouth: string) => THREE.BufferGeometry[];
  /** Libera la scheda grafica quando una scena si chiude: modelli e calcoli restano, pronti per la prossima. */
  release: () => void;
}

/** Schiarita della testa, che è un po' più rosa delle braccia. */
const HEAD_TINT = [1.05, 1.16, 1.12] as const;

let loaded: Promise<Assets> | undefined;
/** Una volta sola per pagina: spegnere e riaccendere il 3D non riscarica e non ricalcola niente. */
export const loadAssets = () => (loaded ??= withTimeout(load()).catch((e) => { loaded = undefined; throw e; }));

async function load(): Promise<Assets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const get = (n: string) => loader.loadAsync(`/prova3d/${n}.glb`);
  const [clips, head, base] = await Promise.all(["clips", "head", "body_base"].map(get));
  const bodies = { body_base: base.scene } as Record<BodyId, THREE.Group>;
  const motions = new Map<string, Motion>();
  const pieces = new Map<string, THREE.Group>();
  const ready = new Map<string, Promise<void>>([["body_base", Promise.resolve()]]);
  /** Tutto quello che può finire sulla scheda grafica (release). */
  const models = new Set<THREE.Object3D>([head.scene, base.scene]), beardShapes: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.Object3D>(m: T) => { models.add(m); return m; };
  /** Il file diventa disponibile come vestito, pezzo della testa o pezzo del viso, a seconda dell'id. */
  const fetchModel = async (name: string) => {
    // La ballerina è fatta nel codice sul corpo base.
    const scene = name === "body_ballerina" ? dancerBody(base.scene) : (await get(name)).scene;
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = !(o instanceof THREE.SkinnedMesh);
      const m = o.material as THREE.MeshStandardMaterial;
      if (m.map) m.map.anisotropy = 8;
      // Pelle aggiunta sul viso (bocche aperte…): stesso ritocco di colore della testa.
      if (o.name.startsWith("pelle_viso")) m.color.setRGB(...HEAD_TINT);
    });
    track(scene);
    if (name === "body_ballerina") bodies[name] = scene;
    else if (name.startsWith("body_")) {
      relaxHands(scene);
      mergeParts(scene);
      (bodies as Record<string, THREE.Group>)[name] = scene;
    } else {
      // I capelli restano divisi: si tagliano e si tingono.
      if (!name.startsWith("hair_")) mergeParts(scene, (part) => part.startsWith("pelle"));
      pieces.set(name, scene);
    }
  };
  let flatHead: THREE.Group | undefined;
  /** Cose calcolate una volta sola: forma interna dei cappelli, teste e capelli sotto ogni cappello. */
  const memo = <T,>(make: (key: string) => T) => {
    const done = new Map<string, T>();
    return (key: string) => {
      let v = done.get(key);
      if (v === undefined) done.set(key, (v = make(key)));
      return v;
    };
  };
  const inside = memo((cap) => hatInside(cap.startsWith("body_") ? bodies[cap as BodyId] : pieces.get(cap)!, cap.startsWith("body_"), capSpec(cap as Cap).covers === Infinity ? 4 : 0.6));
  const headUnder = memo((key) => {
    const [cap, flat] = key.split(" ") as [Cap, string];
    const { covers, slope } = capSpec(cap);
    const src = flat ? (flatHead ??= flattenNape(head.scene)) : head.scene;
    return track(typeof covers === "number" ? pressUnder(cutAbove(src, covers + HIDDEN, slope), inside(cap), { skinFrom: covers - 0.06, slope }) : src);
  });
  const beards = memo((key) => {
    const [id, mouth] = key.split(" "), out: THREE.BufferGeometry[] = [], src = pieces.get(id)!;
    src.updateMatrixWorld(true);
    src.traverse((o) => { if (o instanceof THREE.Mesh) out.push(lowerTuft(o, o.matrixWorld, OPEN_LIP[mouth])); });
    beardShapes.push(...out);
    return out;
  });
  const skull = memo((cap) => radiusMap(headUnder(`${cap} flat`), Math.max));
  const hairUnder = memo((key) => {
    const [id, cap] = key.split(" ") as [ModelHair, Cap];
    const { covers, slope, rim } = capSpec(cap);
    const src = pieces.get(id)!;
    return track(typeof covers === "number" ? pressUnder(cutAbove(src, covers + HIDDEN, slope), inside(cap), { skull: skull(cap), overSkin: covers === Infinity, rim: rim ?? covers }) : src);
  });
  for (const g of [base, head])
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
    if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.setRGB(...HEAD_TINT);
  });
  const seat = clips.animations.find((c) => c.name === SEAT_CLIP)!;
  centerOnSeat(seat);
  relaxHands(base.scene);
  const poser = createPoser(base.scene, seat);
  const need = (name: string) => {
    let p = ready.get(name);
    // Se il download fallisce si potrà riprovare.
    if (!p) ready.set(name, (p = fetchModel(name).catch((e) => { ready.delete(name); throw e; })));
    return p;
  };
  return {
    ensure: async (look) => {
      const names = [look.body.replace(/^body_/, ""), look.hat, look.hair, look.glasses, ...(look.face ?? [])].filter((id): id is ModelId => !!id && isModel(id));
      await Promise.all([...names.map((id) => (/^(outfit|costume)_/.test(id) ? `body_${id}` : id)), ...FACE_PARTS].map(need));
    },
    fit: async (look) => {
      const got = async <T extends string>(id: T | null) => (id && (await need(id).then(() => true, () => false)) ? id : null);
      const [body, hair, hat, glasses, face] = await Promise.all([
        got(look.body), got(look.hair), got(look.hat), got(look.glasses), Promise.all((look.face ?? []).map(got)), ...FACE_PARTS.map(got),
      ]);
      return { ...look, body: body ?? "body_base", hair, hat, glasses, face: face.filter((id) => id !== null) };
    },
    bodies,
    motion: (body, id, idle) => {
      const own = IDLE_POSES.find((p) => p.id === id), gesture = GESTURES.find((p) => p.id === id), playing = PLAYING.find((p) => p.id === id);
      if (!own && !gesture && !playing) return null;
      const name = own || playing ? id : `${id} ${idle}`, key = `${body} ${name}`;
      let m = motions.get(key);
      if (!m) {
        // Prima sul corpo base, poi su quello vestito.
        const baseKey = `body_base ${name}`;
        let onBase = motions.get(baseKey);
        if (!onBase) motions.set(baseKey, (onBase = playing ? poser.loop(playing, BAR_SECONDS) : own ? poser.idle(own) : poser.gesture(gesture!, IDLE_POSES.find((p) => p.id === idle)!)));
        motions.set(key, (m = body === "body_base" ? onBase : { ...onBase, clip: retarget(onBase.clip, bodies.body_base, bodies[body]) }));
      }
      return m;
    },
    // Capelli e cappello insieme: la nuca si appiattisce per non spuntare da sotto.
    head: (cap, hair) => (cap ? headUnder(`${cap} ${hair ? "flat" : ""}`) : head.scene),
    hair: (id, cap) => {
      if (!cap) return pieces.get(id)!;
      return capSpec(cap).covers === "all" ? null : hairUnder(`${id} ${cap}`);
    },
    piece: (id) => pieces.get(id)!,
    facePart: (id) => pieces.get(id),
    beardOver: (id, mouth) => beards(`${id} ${mouth}`),
    release: () => {
      for (const m of models)
        m.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.geometry.dispose();
          for (const x of Object.values(o.material)) if (x instanceof THREE.Texture) x.dispose();
          o.material.dispose();
        });
      beardShapes.forEach((g) => g.dispose());
    },
  };
}

/** La clip di Meshy siede in un punto suo: il bacino parte dal centro dello sgabello. */
function centerOnSeat(clip: THREE.AnimationClip) {
  const hips = clip.tracks.find((t) => t.name === "Hips.position");
  if (!hips) return;
  const [x0, , z0] = hips.values;
  for (let i = 0; i < hips.values.length; i += 3) {
    hips.values[i] -= x0;
    hips.values[i + 2] -= z0;
  }
}

/** Bocche aperte: fin dove scende il labbro di sotto al centro (unità della testa). */
const OPEN_LIP: Record<string, number> = { mouth_sorrisone: -0.345, espr_bocca_urlo: -0.402 };
/** Il ciuffo sotto il labbro (barba, pizzetto) scende con la bocca aperta, se no le resta davanti. */
function lowerTuft(mesh: THREE.Mesh, toHead: THREE.Matrix4, lip: number) {
  const g = (mesh.geometry as THREE.BufferGeometry).clone(), from = mesh.geometry.getAttribute("position");
  const pos = new Float32Array(from.count * 3), back = toHead.clone().invert(), v = new THREE.Vector3();
  let moved = false;
  for (let i = 0; i < from.count; i++) {
    v.fromBufferAttribute(from, i).applyMatrix4(toHead);
    if (v.z > 0 && Math.abs(v.x) < 0.07 && v.y < -0.27 && v.y > lip) {
      v.y = lip;
      moved = true;
    }
    v.applyMatrix4(back).toArray(pos, i * 3);
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return moved ? g : mesh.geometry;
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

/** Quanto più su di `covers` si taglia davvero: l'orlo del taglio resta nascosto dentro il cappello. */
const HIDDEN = 0.12;
/** Raggio per direzione, visto da un punto dentro la testa: AZ spicchi per EL fasce dal basso in alto. */
const AZ = 96, EL = 48, EL_FROM = -Math.PI / 3, EL_STEP = (Math.PI / 2 - EL_FROM) / EL;
const CENTER = new THREE.Vector3(0, 0.1, -0.05);
const cellOf = (d: THREE.Vector3, r: number) => {
  const az = Math.floor(((Math.atan2(d.x, d.z) / Math.PI + 1) / 2) * AZ) % AZ;
  const el = Math.floor((Math.asin(THREE.MathUtils.clamp(d.y / r, -1, 1)) - EL_FROM) / EL_STEP);
  return el < 0 ? -1 : Math.min(el, EL - 1) * AZ + az;
};

/** Per ogni direzione il raggio più vicino (Math.min) o più lontano (Math.max) del modello; 0 = niente. */
function radiusMap(src: THREE.Object3D, pick: (a: number, b: number) => number, onBody = false) {
  const map = new Float32Array(AZ * EL);
  src.updateMatrixWorld(true);
  const [a, b, c, p] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  src.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const idx = (o.geometry as THREE.BufferGeometry).getIndex();
    if (!idx) return;
    const read = (i: number, to: THREE.Vector3) => {
      o.getVertexPosition(idx.getX(i), to).applyMatrix4(o.matrixWorld);
      // I costumi sono in metri, sul corpo in T-pose.
      if (onBody) to.sub(p.fromArray(HEAD.position as unknown as number[])).divideScalar(HEAD.scale);
      return to.sub(CENTER);
    };
    for (let i = 0; i < idx.count; i += 3) {
      read(i, a); read(i + 1, b); read(i + 2, c);
      if (onBody && Math.min(a.y, b.y, c.y) < -0.3) continue;
      // Punti fitti quanto basta per non saltare una cella.
      const n = Math.min(24, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.03));
      for (let u = 0; u <= n; u++)
        for (let w = 0; w <= n - u; w++) {
          p.copy(a).multiplyScalar(n - u - w).addScaledVector(b, u).addScaledVector(c, w).divideScalar(n);
          const r = p.length(), k = cellOf(p, r);
          if (k >= 0 && r > 0.05) map[k] = map[k] ? pick(map[k], r) : r;
        }
    }
  });
  return map;
}

/** Fin dove possono arrivare i capelli: dentro il cappello la fodera, sotto l'orlo si riallargano poco a poco (`puff`: quanto in fretta). */
function hatInside(hat: THREE.Object3D, onBody: boolean, puff: number) {
  const raw = radiusMap(hat, Math.min, onBody);
  const wall = new Float32Array(AZ * EL).fill(Infinity);
  const at = (e: number, z: number) => e * AZ + ((z + AZ) % AZ);
  // Una cella in più tutt'attorno, per i triangoli che attraversano l'orlo.
  for (let e = 0; e < EL; e++) {
    // Verso la cima gli spicchi si stringono: se ne guardano di più, fino a tutto il giro.
    const side = Math.min(AZ / 2, Math.ceil(1 / Math.cos(EL_FROM + (e + 0.5) * EL_STEP)));
    for (let z = 0; z < AZ; z++)
      for (let de = -1; de <= 1; de++)
        for (let dz = -side; dz <= side; dz++) {
          const r = raw[at(THREE.MathUtils.clamp(e + de, 0, EL - 1), z + dz)];
          if (r) wall[at(e, z)] = Math.min(wall[at(e, z)], r);
        }
  }
  const soft = wall.slice();
  for (let e = EL - 2; e >= 0; e--)
    for (let z = 0; z < AZ; z++) {
      const above = Math.min(soft[at(e + 1, z - 1)], soft[at(e + 1, z)], soft[at(e + 1, z + 1)]);
      // Tesa e lacci stanno più in fuori: lì conta ancora l'orlo.
      if (soft[at(e, z)] > above * 1.2) soft[at(e, z)] = Math.min(soft[at(e, z)], above * (1 + puff * EL_STEP));
    }
  return { wall, soft };
}

/**
 * I punti che uscirebbero dal cappello tornano dentro. I capelli restano sopra la pelle: sotto un cerchietto o una conchiglia
 * sempre (`overSkin`), sotto un cappello che calza stretto solo dove si vedono. Ben sotto il bordo (`rim`) cadono liberi:
 * se no quelli lunghi si accorcerebbero.
 */
function pressUnder(src: THREE.Group, hat: ReturnType<typeof hatInside>, o: { skull?: Float32Array; overSkin?: boolean; rim?: number; skinFrom?: number; slope?: number }) {
  src.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  src.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    const g = m.geometry as THREE.BufferGeometry;
    const from = g.getAttribute("position");
    const pos = new THREE.BufferAttribute(new Float32Array(from.count * 3), 3);
    const inverse = m.matrixWorld.clone().invert();
    for (let i = 0; i < from.count; i++) {
      v.fromBufferAttribute(from, i).applyMatrix4(m.matrixWorld);
      const free = o.skinFrom !== undefined && v.y < o.skinFrom + (o.slope ?? 0) * v.z;
      const press = o.rim === undefined || o.rim === Infinity ? 1 : THREE.MathUtils.smoothstep(v.y, o.rim - 0.5, o.rim - 0.2);
      v.sub(CENTER);
      const r = v.length(), k = cellOf(v, r);
      if (!free && k >= 0) {
        const max = o.skull ? Math.max(hat.soft[k] - 0.012, Math.min(o.skull[k] + 0.012, o.overSkin ? Infinity : hat.wall[k] - 0.012)) : hat.wall[k] - 0.035;
        if (r > max) v.multiplyScalar(1 + (max / r - 1) * press);
      }
      v.add(CENTER).applyMatrix4(inverse).toArray(pos.array, i * 3);
    }
    g.setAttribute("position", pos);
  });
  return src;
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

/** Passaggio tra attesa e gesto. */
const BLEND_SECONDS = 0.35;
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

/** Palpebre chiuse, una per occhio (destro, sinistro): due calotte con la pelle della fronte e la riga delle ciglia. */
function lids(head: THREE.Object3D, owned: Owned) {
  let skin: THREE.Material | undefined;
  head.traverse((o) => {
    if (!skin && o instanceof THREE.Mesh) skin = o.material as THREE.Material;
  });
  const lash = new THREE.MeshStandardMaterial({ color: "#2b1513", roughness: 0.9 });
  owned.push(lash);
  return EYES.map((e) => {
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
    const line = new THREE.TubeGeometry(curve, 24, 0.0075, 6);
    owned.push(cap, line);
    const group = new THREE.Group();
    group.add(lid, new THREE.Mesh(line, lash));
    return group;
  });
}

/** Colora i capelli mantenendo luci e ombre. */
function tint(src: THREE.Material, hex: string, geometry: THREE.BufferGeometry) {
  const m = (src as THREE.MeshStandardMaterial).clone();
  // Ciocche chiare e scure sono nei vertici: si tiene il chiaroscuro rispetto alla media.
  const painted = geometry.getAttribute("color");
  let sum = 0;
  for (let i = 0; i < painted.count; i++) sum += 0.3 * painted.getX(i) + 0.59 * painted.getY(i) + 0.11 * painted.getZ(i);
  const uniforms = { hairTint: { value: new THREE.Color(hex) }, hairMean: { value: Math.max(0.005, sum / painted.count) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 hairTint;\nuniform float hairMean;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = hairTint * clamp(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / hairMean, 0.15, 1.9);");
  };
  m.customProgramCacheKey = () => "capelli-modellati";
  return m;
}

/** Pelle dei modelli (lineare), da cui si passa a quella scelta. */
const MODEL_SKIN = [0.74, 0.41, 0.29] as const;
/** Cambia il colore della pelle, dipinta nella texture o (attorno alle bocche aperte) nei vertici: bianco degli occhi e altre parti senza colore restano come sono. */
function reskin(src: THREE.MeshStandardMaterial, hex: string) {
  const m = src.clone(), to = new THREE.Color(hex);
  const uniforms = { skinShift: { value: new THREE.Vector3(to.r / MODEL_SKIN[0], to.g / MODEL_SKIN[1], to.b / MODEL_SKIN[2]) } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 skinShift;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float skinHi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), skinLo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        diffuseColor.rgb *= mix(vec3(1.), skinShift, smoothstep(0.22, 0.42, (skinHi - skinLo) / max(skinHi, 0.001)));`);
  };
  m.customProgramCacheKey = () => "pelle-scelta";
  return m;
}

/** Bicchiere che compare in mano quando beve: sta nel pugno destro, in piedi lungo il pollice. */
function tumbler(hand: THREE.Object3D, owned: Owned) {
  const glass = new THREE.MeshStandardMaterial({ color: "#dfeef2", roughness: 0.08, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide });
  const drink = new THREE.MeshStandardMaterial({ color: "#c9731c", roughness: 0.25 });
  const cup = new THREE.LatheGeometry([[0, -0.065], [0.028, -0.065], [0.03, -0.06], [0.038, 0.08], [0.036, 0.08], [0.0285, -0.052]].map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const fill = new THREE.CylinderGeometry(0.0335, 0.028, 0.1, 28).translate(0, -0.002, 0);
  owned.push(glass, drink, cup, fill);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(fill, drink), new THREE.Mesh(cup, glass));
  const at = hand.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.105, -0.038, 0.012));
  const world = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(AXIS_X, Math.PI / 2), new THREE.Vector3(1, 1, 1));
  hand.matrixWorld.clone().invert().multiply(world).decompose(group.position, group.quaternion, group.scale);
  hand.add(group);
  group.visible = false;
  return { group, size: group.scale.clone() };
}

/** Cose fatte apposta per un personaggio, da buttare con lui. */
type Owned = { dispose: () => void }[];

export class Character3D {
  readonly root: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly owned: Owned = [];
  /**
   * Ossa mosse: `raw` è quello che dà l'animazione, `shown` la posa mostrata (senza respiro e sguardo), `from` quella da
   * cui si sfuma. Il mixer riscrive un osso solo se il suo valore cambia, quindi prima di ogni passo si rimette `raw`.
   */
  private readonly pose: { bone: THREE.Object3D; raw: THREE.Quaternion; shown: THREE.Quaternion; from: THREE.Quaternion }[];
  private readonly hips: { bone: THREE.Object3D; raw: THREE.Vector3; shown: THREE.Vector3; from: THREE.Vector3 };
  /** Mani e bicchiere (SHAPES), come sopra. */
  private readonly shapes = { shown: SHAPES.map(() => 0), from: SHAPES.map(() => 0) };
  private readonly hands: THREE.SkinnedMesh[] = [];
  private readonly glass: { group: THREE.Group; size: THREE.Vector3 };
  /** Passaggio tra un'animazione e l'altra, da 0 a 1. */
  private blend = 1;
  private current?: THREE.AnimationAction;
  private motion?: Motion;
  private readonly neck: THREE.Object3D;
  private readonly head: THREE.Object3D;
  /** Quanto spunta sopra il centro del viso quello che porta in testa (metri). */
  readonly tall: number;
  private readonly spine: THREE.Object3D;
  private time = Math.random() * 10;
  private yaw = 0;
  /** Dove guarda (angolo rispetto al davanti, radianti); null = segue solo la clip. */
  gaze: number | null = null;
  /** Espressione scelta; le animazioni possono cambiarla per un po' (es. occhi chiusi quando si appisola). */
  expression: ExprId | null = null;
  private readonly lids: THREE.Object3D[];
  private readonly beard: { mesh: THREE.Mesh; still: THREE.BufferGeometry; open: Record<string, THREE.BufferGeometry> }[] = [];
  private readonly faceParts = new Map<string, THREE.Object3D>();
  /** Faccia che si vede adesso. */
  private face: ExprId | null = null;
  private blinkIn = 1 + Math.random() * 4;
  private blinking = 0;

  constructor(private readonly assets: Assets, private readonly look: Look, private idle: string = IDLE) {
    const a = assets;
    this.root = cloneSkinned(a.bodies[look.body]);
    // La copia ha uno scheletro per parte, tutti uguali: ne basta uno.
    let skeleton: THREE.Skeleton | undefined;
    this.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton = skeleton ??= o.skeleton; });
    this.root.updateMatrixWorld(true);
    this.neck = this.root.getObjectByName("neck")!;
    this.spine = this.root.getObjectByName("Spine01")!;
    const bones: THREE.Object3D[] = [];
    this.root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones.push(o);
      if (o instanceof THREE.SkinnedMesh && o.morphTargetInfluences) this.hands.push(o);
    });
    this.pose = bones.map((bone) => ({ bone, raw: bone.quaternion.clone(), shown: bone.quaternion.clone(), from: bone.quaternion.clone() }));
    const pelvis = this.root.getObjectByName("Hips")!;
    this.hips = { bone: pelvis, raw: pelvis.position.clone(), shown: pelvis.position.clone(), from: pelvis.position.clone() };
    this.glass = tumbler(this.root.getObjectByName("RightHand")!, this.owned);
    const bone = (this.head = this.root.getObjectByName("Head")!);
    const frame = new THREE.Group();
    frame.name = "headFrame";
    const at = new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(HEAD.position as unknown as number[]),
      new THREE.Quaternion(),
      new THREE.Vector3().setScalar(HEAD.scale),
    );
    bone.matrixWorld.clone().invert().multiply(at).decompose(frame.position, frame.quaternion, frame.scale);
    bone.add(frame);
    const hat = isCostume(look.body) ? null : look.hat;
    const cap = isCostume(look.body) ? look.body : hat;
    const head = a.head(cap, look.hair).clone(true);
    frame.add(head);
    this.lids = lids(head, this.owned);
    frame.add(...this.lids);
    const hair = look.hair && a.hair(look.hair, cap)?.clone(true);
    if (hair) {
      if (look.hairHex)
        hair.traverse((o) => {
          // La kippah dei ricci tiene il suo blu.
          if (!(o instanceof THREE.Mesh) || o.name.startsWith("kippah")) return;
          o.material = tint(o.material as THREE.Material, look.hairHex!, o.geometry);
          this.owned.push(o.material as THREE.Material);
        });
      frame.add(hair);
    }
    const hidden = !!cap && HIDES_FACE.has(capId(cap));
    const glasses = hidden || (cap && capSpec(cap).glasses) ? null : look.glasses;
    for (const id of [hat, glasses, ...(hidden ? [] : look.face ?? [])]) {
      if (!id) continue;
      const piece = a.piece(id).clone(true);
      frame.add(piece);
      if (!id.startsWith("facial_")) continue;
      const open = Object.keys(OPEN_LIP).map((mouth) => [mouth, a.beardOver(id as ModelFace, mouth)] as const);
      let i = 0;
      piece.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const at = i++;
        this.beard.push({ mesh: o, still: o.geometry, open: Object.fromEntries(open.map(([mouth, g]) => [mouth, g[at]])) });
      });
    }
    // Le facce dei gesti: niente bocca a chi ne ha già una sua o ci tiene qualcosa.
    const worn = look.face ?? [];
    const busy = worn.some((id) => id.startsWith("mouth_")), ownBrows = worn.some((id) => OWN_BROWS.has(id));
    for (const id of FACE_PARTS) {
      if (hidden || glasses === FULL_MASK || (/ciglia/.test(id) ? ownBrows : busy)) continue;
      const part = a.facePart(id)?.clone(true);
      if (!part) continue;
      frame.add(part);
      this.faceParts.set(id, part);
    }

    if (look.skin) {
      const done = new Map<THREE.Material, THREE.Material>();
      this.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
        // Testa, palpebre e corpo hanno la texture della pelle e niente colore nei vertici; gli altri pezzi di pelle lo dicono nel nome.
        if (!o.name.startsWith("pelle") && (!o.material.map || o.material.vertexColors)) return;
        let m = done.get(o.material);
        if (!m) {
          done.set(o.material, (m = reskin(o.material, look.skin!)));
          this.owned.push(m);
        }
        o.material = m;
      });
    }

    // Il cappuccio di un costume fa parte del vestito: si misura quello.
    this.tall = new THREE.Box3().setFromObject(isCostume(look.body) ? this.root : frame).max.y - HEAD.position[1];

    this.mixer = new THREE.AnimationMixer(this.root);
    // Finito il gesto si torna all'attesa.
    this.mixer.addEventListener("finished", (e) => { if (e.action === this.current) this.play(this.idle); });
    this.play(this.idle);
  }

  /** Per guardare dai suoi occhi: testa, cappello e cappuccio si riducono a un punto; restano busto, braccia e mani. */
  set headless(on: boolean) {
    this.head.scale.setScalar(on ? 0.001 : 1);
  }

  /** Quanto è alta la testa adesso (metri): sale quando si alza o esulta. */
  get headY() {
    return this.head.matrixWorld.elements[13];
  }

  /** Un osso, con il corpo ancora a T se non è mai passato un `update`: per metterci in mano qualcosa. */
  rest(name: string) {
    this.root.updateMatrixWorld(true);
    return this.root.getObjectByName(name)!;
  }

  /** Calcola un gesto prima che serva: la prima volta costa qualche fotogramma. */
  prepare(id: string) {
    this.assets.motion(this.look.body, id, this.idle);
  }

  /** L'attesa si ripete; i gesti si fanno una volta e poi si torna seduti come prima. */
  play(id: string, offset = 0) {
    const loops = IDLES.includes(id) || PLAYING.some((p) => p.id === id);
    const next = this.assets.motion(this.look.body, id, this.idle);
    if (loops) this.idle = id;
    if (!next || (next === this.motion && (loops || this.current!.time < next.clip.duration * 0.8))) return;
    // Si sfuma dalla posa che si vede adesso, qualunque sia: così anche un gesto interrotto non fa scatti.
    for (const p of this.pose) p.from.copy(p.shown);
    this.hips.from.copy(this.hips.shown);
    this.shapes.shown.forEach((x, i) => { this.shapes.from[i] = x; });
    this.blend = this.current ? 0 : 1;
    this.current?.stop();
    const action = this.mixer.clipAction(next.clip);
    action.reset();
    action.time = offset % next.clip.duration;
    action.setLoop(loops ? THREE.LoopRepeat : THREE.LoopOnce, loops ? Infinity : 1);
    action.clampWhenFinished = !loops;
    action.play();
    // Cambiare clip rimette le ossa a T: fino al prossimo passo si continua a vedere la posa di adesso.
    for (const p of this.pose) {
      p.raw.copy(p.bone.quaternion);
      p.bone.quaternion.copy(p.shown);
    }
    this.hips.raw.copy(this.hips.bone.position);
    this.hips.bone.position.copy(this.hips.shown);
    this.current = action;
    this.motion = next;
  }

  /** Durata dell'animazione in corso (secondi). */
  get length() {
    return this.current?.getClip().duration ?? 0;
  }

  get playing() {
    return this.current?.getClip().name;
  }

  seek(t: number) {
    if (this.current) this.current.time = t;
  }

  update(dt: number) {
    const { hips } = this;
    for (const p of this.pose) p.bone.quaternion.copy(p.raw);
    hips.bone.position.copy(hips.raw);
    this.mixer.update(dt);
    this.blend = Math.min(1, this.blend + dt / BLEND_SECONDS);
    const k = THREE.MathUtils.smoothstep(this.blend, 0, 1);
    for (const p of this.pose) {
      p.raw.copy(p.bone.quaternion);
      p.shown.slerpQuaternions(p.from, p.raw, k);
      p.bone.quaternion.copy(p.shown);
    }
    hips.raw.copy(hips.bone.position);
    hips.bone.position.copy(hips.shown.lerpVectors(hips.from, hips.raw, k));
    this.shapeHands(k);
    // Sopra l'animazione: respiro leggero e testa che si gira verso chi guarda.
    this.time += dt;
    this.yaw += ((this.gaze ?? 0) - this.yaw) * Math.min(1, dt * 3);
    turn(this.root, this.spine, AXIS_X, Math.sin(this.time * 1.7) * 0.012);
    turn(this.root, this.neck, AXIS_Y, this.gaze === null && Math.abs(this.yaw) < 0.01 ? 0 : this.yaw);
    // Faccia: quella dell'animazione se c'è, se no quella scelta; ogni tanto un battito di ciglia.
    const now = this.current?.time ?? 0;
    const id = CLIP_FACES[this.playing ?? ""]?.find((f) => now >= f.from && now < f.to)?.face ?? this.expression;
    if (id !== this.face) {
      // La faccia cambia dietro un battito di ciglia.
      this.face = id;
      this.blinking = 0.1;
    }
    const face: Expression | null = id && EXPRESSIONS[id];
    if ((this.blinkIn -= dt) <= 0) {
      this.blinkIn = 2.5 + Math.random() * 4;
      this.blinking = 0.14;
    }
    this.blinking = Math.max(0, this.blinking - dt);
    const shut = this.blinking > 0 || face?.eyes === "tutti";
    this.lids.forEach((lid, i) => { lid.visible = shut || (i === 0 && face?.eyes === "destro"); });
    for (const [part, layer] of this.faceParts) layer.visible = part === face?.mouth || part === face?.brows;
    const mouth = face?.mouth && this.faceParts.has(face.mouth) ? face.mouth : "";
    for (const b of this.beard) b.mesh.geometry = b.open[mouth] ?? b.still;
  }

  /** Pugno, indice, pollice e bicchiere al punto in cui è il gesto. */
  private shapeHands(k: number) {
    const { shown, from } = this.shapes, data = this.motion?.shapes, n = SHAPES.length;
    const at = data ? Math.min(this.current!.time * MOTION_FPS, data.length / n - 1) : 0, f = Math.floor(at);
    for (let i = 0; i < n; i++) {
      const a = data ? data[f * n + i] : 0, b = data ? data[Math.min(f * n + n, data.length - n) + i] : 0;
      shown[i] = THREE.MathUtils.lerp(from[i], THREE.MathUtils.lerp(a, b, at - f), k);
    }
    for (const mesh of this.hands) for (let i = 0; i < n - 1; i++) mesh.morphTargetInfluences![i] = shown[i];
    const { group, size } = this.glass, full = shown[n - 1];
    group.visible = full > 0.02;
    group.scale.copy(size).multiplyScalar(Math.max(0.02, full));
  }

  dispose() {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
    this.owned.forEach((m) => m.dispose());
    this.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); });
  }
}
export type { Assets };
