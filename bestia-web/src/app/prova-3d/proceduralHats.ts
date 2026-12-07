/**
 * Cappelli costruiti nel codice, senza Meshy: forma semplice (cupola o cilindro, visiera, tesa) e colore
 * proiettato dal livello 2D del pezzo, che è già allineato alla testa. Costo: 0 crediti.
 *
 * Unità della testa: alta ±0,476, cima a y = 0,476. In altezza il livello 2D (2048 px) si mappa con
 * y_px = 476 + (0,476 − y) · 813 (vedi avatar-pipeline/3d/README.md); in larghezza ogni parte si scala sulla
 * sua mezza larghezza misurata nel 2D, perché il cappello 3D è più largo per coprire tutta la testa.
 * La texture è il ritaglio `crop` del livello, preparato da `avatar-pipeline/3d/proc-hat.mjs`.
 */
import * as THREE from "three";

export interface HatSpec {
  label: string;
  /** Ritaglio del livello 2D usato come texture: x, y, larghezza, altezza in px su 2048. */
  crop: readonly [number, number, number, number];
  /**
   * Cupola, in unità della testa: semiassi orizzontali, centro z, cima, altezza del bordo davanti e dietro.
   * `square` > 2 la rende un cilindro (2 = cupola tonda, < 2 a punta); `flare` la allarga verso la cima,
   * `bulge` a metà altezza (berretti con il piatto largo).
   */
  crown?: { rx: number; rz: number; z: number; top: number; front: number; back: number; square?: number; flare?: number; bulge?: number };
  /** Nel 2D: da dove a dove si vede la cupola davanti e quanto è larga alla base (mezza larghezza, px). */
  crownTopPx?: number;
  crownBottomPx?: number;
  crownHalfPx?: number;
  /**
   * Visiera davanti: quanto sporge, quanto è larga (gradi per lato); fasce del 2D per sopra e sotto (px). Se nel 2D la
   * visiera si vede di taglio (sotto c'è subito la fronte) si usa una fascia di sola stoffa della cupola, come backPx.
   */
  visor?: { length: number; spread: number; topPx: readonly [number, number]; underPx: readonly [number, number] };
  /** Tesa tutto intorno: quanto sporge e quanto scende al bordo; fascia del 2D e mezza larghezza nel 2D (px). */
  brim?: {
    width: number;
    droop: number;
    px: readonly [number, number];
    halfPx: number;
    /** Tesa larga vista dall'alto nel 2D: il davanti in basso, il dietro in alto, e sotto un'altra fascia. */
    perspective?: { centerPx: number; depthPx: number; underPx: readonly [number, number] };
  };
  /** Tubi morbidi (cono di Babbo Natale, corno, tentacoli): curva per i punti, raggio dalla base alla punta, rettangolo del 2D (px). */
  tubes?: readonly Tube[];
  /** Anello attorno alla testa (bordo di pelliccia): altezza davanti e dietro, semiassi, spessore. */
  ring?: { front: number; back: number; rx: number; rz: number; z: number; thick: number; rect: Rect };
  /** Pezzi tondi (pon pon, nodo, asta ed eliche): sfere, schiacciate o allungate da `scale`, col rettangolo del 2D proiettato di fronte. */
  balls?: readonly { at: readonly [number, number, number]; r: number; rect: Rect; scale?: readonly [number, number, number] }[];
  /** Gusci chiusi attorno alla testa o valve (vedi Shell). */
  shells?: readonly Shell[];
  /** Pezzi piatti (cresta, pinne, molla): rettangolo del 2D ritagliato col suo contorno, al centro `at`, girato di rotY. */
  cards?: readonly { rect: Rect; at: readonly [number, number, number]; rotY?: number }[];
  /** Riquadro della sagoma card_<id>.webp (cards.mjs) da cui si ritagliano i pezzi piatti. */
  cardBox?: readonly [number, number, number, number];
  /** Trasparenza di tutto il cappello (medusa). */
  opacity?: number;
  /** Sopra il piano y = covers + coversSlope · z il cappello copre: capelli e cranio non si disegnano; "all" li toglie. */
  covers: number | "all";
  coversSlope: number;
  /** Fascia del 2D (px) da usare dietro, dove il disegno non mostra nulla: solo stoffa, niente scritte. */
  backPx?: readonly [number, number];
  /** Mezza larghezza (px) della fascia di dietro della cupola, se più stretta della base (gallina). */
  backHalfPx?: number;
  /** Centro (px) della fascia di dietro, se al centro del 2D c'è uno stemma alto quanto la cupola (finanziere). */
  backCenterPx?: number;
}
/** Rettangolo del livello 2D: x0, y0, x1, y1 in px su 2048. */
type Rect = readonly [number, number, number, number];
type Point = readonly [number, number, number];
interface Tube { points: readonly Point[]; radius: readonly [number, number]; rect: Rect }
/**
 * Guscio attorno alla testa (caschi, passamontagna, zucca, valve): superellissoide di centro (0, cy, z),
 * tagliato sotto all'altezza front (davanti) … back (dietro); con `flip` è una scodella aperta in alto, con il bordo lì.
 * Con `fit` segue la forma della testa a quella distanza (passamontagna); `ribs` fa gli spicchi; `skirt` lo allunga
 * sul collo fino a y con quel raggio. Davanti (entro cap gradi) il disegno 2D è proiettato dritto, buco del viso
 * compreso (trasparenza); ai lati sfuma verso la fascia backPx, che copre il dietro. `inner`: colore dell'interno.
 */
interface Shell {
  rx: number; rz: number; z: number; cy: number; ay: number; front: number; back: number;
  square?: number; fit?: number; cap?: number; ribs?: { count: number; depth: number }; skirt?: { to: number; r: number };
  flip?: boolean; inner?: string;
  /** Gradi in cui il fianco passa dal disegno alla fascia backPx (35): meno = meno sbavatura stirata sul fianco. */
  blend?: number;
}

/** Quota della mezza larghezza del 2D usata ai fianchi. */
const EDGE = 0.86;
/** Da quest'angolo (dal davanti) la cupola sfuma verso la fascia di dietro. */
const SIDE_FROM = THREE.MathUtils.degToRad(55);
const BACK_SHRINK = 0.65;
const CAP_COVERS = { covers: 0.2, coversSlope: 0.33 } as const;

export const PROC_HATS = {
  hat_cap_camo: {
    label: "Cappellino",
    crop: [746, 347, 559, 412],
    crown: { rx: 0.37, rz: 0.47, z: -0.03, top: 0.64, front: 0.36, back: 0.06 },
    crownBottomPx: 548,
    crownHalfPx: 263,
    visor: { length: 0.3, spread: 62, topPx: [362, 430], underPx: [362, 430] },
    ...CAP_COVERS,
    backPx: [362, 430],
  },
  hat_d: {
    label: "Cappellino D",
    crop: [756, 385, 537, 375],
    crown: { rx: 0.37, rz: 0.47, z: -0.03, top: 0.59, front: 0.33, back: 0.06 },
    crownBottomPx: 598,
    crownHalfPx: 250,
    visor: { length: 0.3, spread: 62, topPx: [392, 428], underPx: [392, 428] },
    ...CAP_COVERS,
    backPx: [392, 428],
  },
  hat_flat_cap: {
    label: "Coppola",
    crop: [694, 370, 660, 360],
    crown: { rx: 0.41, rz: 0.5, z: -0.04, top: 0.61, front: 0.31, back: 0.05, square: 2.6 },
    crownBottomPx: 618,
    crownHalfPx: 322,
    visor: { length: 0.17, spread: 58, topPx: [450, 520], underPx: [450, 520] },
    covers: 0.19,
    coversSlope: 0.3,
    backPx: [450, 520],
  },
  hat_military_helmet: {
    label: "Elmetto",
    crop: [629, 301, 790, 432],
    crown: { rx: 0.44, rz: 0.52, z: -0.03, top: 0.69, front: 0.19, back: 0.07 },
    crownBottomPx: 712,
    crownHalfPx: 352,
    brim: { width: 0.035, droop: 0.01, px: [712, 730], halfPx: 362 },
    covers: 0.15,
    coversSlope: 0.12,
    backPx: [420, 640],
  },
  hat_straw_hat: {
    label: "Paglia",
    crop: [529, 289, 990, 420],
    crown: { rx: 0.37, rz: 0.43, z: -0.03, top: 0.71, front: 0.37, back: 0.37, square: 2.4 },
    crownBottomPx: 562,
    crownHalfPx: 291,
    // La tesa nel 2D copre la fronte e sotto c'è la faccia: si usa la paglia della cupola (stretta come la cupola).
    brim: { width: 0.25, droop: 0.06, px: [340, 460], halfPx: 240 },
    covers: 0.36,
    coversSlope: 0,
    backPx: [330, 470],
  },
  hat_cappello_gnomo: {
    label: "Cilindro",
    crop: [597, 58, 853, 640],
    crown: { rx: 0.33, rz: 0.38, z: -0.03, top: 0.99, front: 0.3, back: 0.3, square: 10, flare: 0.22 },
    crownBottomPx: 622,
    crownHalfPx: 260,
    brim: { width: 0.2, droop: 0.02, px: [632, 690], halfPx: 426 },
    covers: 0.29,
    coversSlope: 0,
    backPx: [200, 440],
  },
  hat_finanziere: {
    label: "Finanziere",
    crop: [642, 211, 763, 450],
    crown: { rx: 0.34, rz: 0.42, z: -0.03, top: 0.66, front: 0.33, back: 0.25, square: 3, bulge: 0.42 },
    crownBottomPx: 592,
    crownHalfPx: 343,
    visor: { length: 0.2, spread: 60, topPx: [598, 640], underPx: [598, 640] },
    covers: 0.27,
    coversSlope: 0.1,
    // Dietro: stoffa grigia della cupola a sinistra dello stemma (al centro c'è lo stemma, alto quanto la cupola).
    backPx: [330, 470],
    backCenterPx: 830,
    backHalfPx: 90,
  },
  hat_sombrero: {
    label: "Sombrero",
    crop: [303, 68, 1440, 610],
    crown: { rx: 0.3, rz: 0.33, z: -0.03, top: 0.97, front: 0.4, back: 0.4, square: 1.6 },
    crownBottomPx: 270,
    crownHalfPx: 225,
    brim: { width: 0.58, droop: -0.2, px: [300, 560], halfPx: 719, perspective: { centerPx: 430, depthPx: 130, underPx: [575, 670] } },
    covers: 0.39,
    coversSlope: 0,
    backPx: [90, 200],
  },
  hat_helmet_bike: {
    label: "Casco bici",
    crop: [677, 311, 694, 350],
    crown: { rx: 0.43, rz: 0.52, z: -0.03, top: 0.68, front: 0.26, back: 0.08 },
    crownBottomPx: 655,
    crownHalfPx: 346,
    covers: 0.2,
    coversSlope: 0.2,
    // Sotto i fori: dietro guscio blu pieno invece di strisce.
    backPx: [575, 620],
  },
  hat_crazy: {
    label: "Scolapasta",
    crop: [700, 300, 650, 345],
    crown: { rx: 0.4, rz: 0.48, z: -0.03, top: 0.65, front: 0.29, back: 0.18 },
    crownBottomPx: 622,
    crownHalfPx: 307,
    brim: { width: 0.05, droop: 0.01, px: [622, 642], halfPx: 322 },
    covers: 0.24,
    coversSlope: 0.12,
    backPx: [430, 560],
  },
  hat_santa: {
    label: "Babbo Natale",
    crop: [698, 255, 864, 700],
    tubes: [{ points: [[0, 0.3, -0.04], [0.08, 0.95, -0.12], [0.62, 0.02, -0.06]], radius: [0.39, 0.035], rect: [880, 300, 1300, 480] }],
    ring: { front: 0.33, back: 0.24, rx: 0.4, rz: 0.47, z: -0.03, thick: 0.08, rect: [760, 520, 1400, 650] },
    balls: [{ at: [0.62, -0.02, -0.06], r: 0.085, rect: [1460, 700, 1540, 850] }],
    covers: 0.28,
    coversSlope: 0.1,
  },
  hat_funny: {
    label: "Cappellino a elica",
    crop: [753, 248, 542, 459],
    crown: { rx: 0.36, rz: 0.43, z: -0.03, top: 0.6, front: 0.28, back: 0.15 },
    crownTopPx: 385,
    crownBottomPx: 635,
    crownHalfPx: 262,
    balls: [
      { at: [0, 0.61, -0.03], r: 0.045, rect: [990, 365, 1060, 395], scale: [1, 0.5, 1] },
      { at: [0, 0.65, -0.03], r: 0.012, rect: [1016, 330, 1032, 350], scale: [1, 4, 1] },
      { at: [0, 0.69, -0.03], r: 0.33, rect: [1100, 295, 1250, 320], scale: [1, 0.04, 0.16] },
      { at: [0, 0.69, -0.03], r: 0.025, rect: [1005, 290, 1040, 320], scale: [1, 1.2, 1] },
      { at: [0, 0.74, -0.03], r: 0.032, rect: [1005, 252, 1040, 275] },
    ],
    covers: 0.22,
    coversSlope: 0.14,
    backPx: [420, 560],
  },
  hat_bandana_green: {
    label: "Bandana",
    crop: [699, 436, 647, 386],
    crown: { rx: 0.41, rz: 0.48, z: -0.03, top: 0.55, front: 0.2, back: -0.05 },
    crownBottomPx: 698,
    crownHalfPx: 321,
    balls: [
      { at: [0, 0.02, -0.49], r: 0.07, rect: [880, 470, 960, 540] },
      { at: [0.05, -0.1, -0.5], r: 0.09, rect: [880, 470, 960, 540], scale: [0.5, 1, 0.25] },
      { at: [-0.06, -0.08, -0.49], r: 0.08, rect: [880, 470, 960, 540], scale: [0.5, 1, 0.25] },
    ],
    covers: 0.08,
    coversSlope: 0.27,
    backPx: [450, 600],
  },
  hat_helmet_moto: {
    label: "Casco da moto",
    crop: [614, 294, 819, 1019],
    shells: [{ rx: 0.5, rz: 0.55, z: -0.03, cy: 0.05, ay: 0.645, front: -0.32, back: -0.42 }],
    covers: "all",
    coversSlope: 0,
    backPx: [350, 600],
  },
  hat_carbon_helmet: {
    label: "Casco in carbonio",
    crop: [644, 339, 759, 1088],
    shells: [{ rx: 0.48, rz: 0.56, z: -0.03, cy: 0, ay: 0.61, front: -0.62, back: -0.5 }],
    covers: "all",
    coversSlope: 0,
    backPx: [360, 450],
  },
  hat_jiad: {
    label: "Passamontagna",
    crop: [704, 470, 640, 965],
    shells: [{ rx: 0.42, rz: 0.47, z: -0.03, cy: -0.02, ay: 0.53, front: -0.42, back: -0.45, fit: 0.03, skirt: { to: -0.6, r: 0.21 } }],
    covers: "all",
    coversSlope: 0,
    backPx: [520, 640],
  },
  hat_pumpkin: {
    label: "Zucca",
    crop: [430, 165, 1188, 1268],
    shells: [{ rx: 0.73, rz: 0.62, z: -0.03, cy: 0, ay: 0.64, front: -0.6, back: -0.6, square: 2.2, ribs: { count: 10, depth: 0.04 } }],
    tubes: [{ points: [[0, 0.58, -0.03], [-0.02, 0.76, -0.03], [0.12, 0.84, -0.03]], radius: [0.075, 0.045], rect: [950, 200, 1110, 400] }],
    covers: "all",
    coversSlope: 0,
    backPx: [360, 460],
  },
  hat_bauli: {
    label: "Carta del Bauli",
    crop: [657, 269, 731, 897],
    shells: [{ rx: 0.46, rz: 0.52, z: -0.03, cy: 0.02, ay: 0.67, front: -0.36, back: -0.4, square: 2.4, blend: 12 }],
    covers: "all",
    coversSlope: 0,
    // Fianchi e retro: la fascia blu con le stelle sopra la scritta (in cima c'è la piega rosa).
    backPx: [335, 415],
  },
  hat_chicken: {
    label: "Gallina",
    crop: [673, 112, 703, 722],
    crown: { rx: 0.41, rz: 0.48, z: -0.03, top: 0.68, front: 0.26, back: 0.08 },
    crownTopPx: 265,
    crownBottomPx: 560,
    crownHalfPx: 200,
    balls: [
      { at: [-0.02, 0.56, 0.33], r: 0.05, rect: [985, 380, 1030, 430], scale: [1.1, 0.8, 1.2] },
      { at: [-0.36, 0.45, -0.03], r: 0.11, rect: [700, 420, 800, 540], scale: [0.5, 0.9, 1] },
      { at: [0.36, 0.45, -0.03], r: 0.11, rect: [1250, 420, 1350, 540], scale: [0.5, 0.9, 1] },
      { at: [-0.37, 0.17, 0.08], r: 0.05, rect: [750, 680, 800, 750], scale: [0.8, 1.4, 0.8] },
      { at: [0.37, 0.17, 0.08], r: 0.05, rect: [1260, 680, 1320, 750], scale: [0.8, 1.4, 0.8] },
    ],
    cards: [
      { rect: [965, 115, 1085, 300], at: [0, 0.77, -0.02] },
      { rect: [965, 115, 1085, 300], at: [0, 0.77, -0.02], rotY: Math.PI / 2 },
    ],
    cardBox: [673, 112, 703, 722],
    covers: 0.18,
    coversSlope: 0.17,
    backPx: [305, 350],
    backHalfPx: 120,
  },
  hat_clam_closed: {
    label: "Vongola chiusa",
    crop: [306, 197, 1435, 1276],
    shells: [
      { rx: 0.9, rz: 0.72, z: -0.03, cy: 0.2, ay: 0.62, front: 0.22, back: 0.12, cap: 70, inner: "#e8d9c6" },
      { rx: 0.9, rz: 0.72, z: -0.03, cy: -0.1, ay: 0.52, front: -0.2, back: -0.08, cap: 70, flip: true, inner: "#efe2cf" },
    ],
    balls: [{ at: [0, 0, 0.28], r: 0.45, rect: [700, 740, 1350, 880], scale: [1.6, 0.62, 0.95] }],
    covers: "all",
    coversSlope: 0,
    backPx: [230, 450],
  },
  hat_clam_open: {
    label: "Vongola aperta",
    crop: [304, 186, 1439, 1248],
    shells: [
      { rx: 0.9, rz: 0.72, z: -0.03, cy: 0.24, ay: 0.58, front: 0.3, back: 0.12, cap: 70, inner: "#e8d9c6" },
      { rx: 0.9, rz: 0.72, z: -0.03, cy: -0.1, ay: 0.52, front: -0.38, back: -0.08, cap: 70, flip: true, inner: "#efe2cf" },
    ],
    covers: "all",
    coversSlope: 0,
    backPx: [230, 450],
  },
  hat_jellyfish: {
    label: "Medusa",
    crop: [611, 168, 830, 1134],
    crown: { rx: 0.5, rz: 0.56, z: -0.03, top: 0.82, front: 0.24, back: 0.2 },
    crownTopPx: 200,
    crownBottomPx: 690,
    crownHalfPx: 410,
    tubes: [-2.6, -1.95, -1.35, -0.85, 0.85, 1.35, 1.95, 2.6, Math.PI].map((a, i) => tentacle(a, i)),
    opacity: 0.72,
    covers: 0.22,
    coversSlope: 0,
    backPx: [260, 520],
  },
  hat_muratozoo: {
    label: "Muratozoo",
    crop: [555, 54, 788, 1259],
    shells: [{ rx: 0.43, rz: 0.5, z: -0.03, cy: -0.02, ay: 0.64, front: -0.52, back: -0.42, fit: 0.05 }],
    tubes: [{ points: [[0.04, 0.55, -0.06], [-0.08, 0.76, -0.08], [-0.3, 0.83, -0.1], [-0.5, 0.88, -0.1], [-0.56, 0.98, -0.1]], radius: [0.17, 0.03], rect: [880, 360, 1100, 560] }],
    covers: "all",
    coversSlope: 0,
    backPx: [400, 580],
  },
  hat_nido: {
    label: "Nido con anatra",
    crop: [655, 151, 720, 557],
    ring: { front: 0.4, back: 0.44, rx: 0.4, rz: 0.47, z: -0.03, thick: 0.1, rect: [700, 470, 1340, 650] },
    balls: [
      { at: [0, 0.46, -0.03], r: 0.36, rect: [820, 560, 1220, 640], scale: [1.05, 0.25, 1.25] },
      { at: [-0.02, 0.6, -0.05], r: 0.2, rect: [850, 350, 1160, 450], scale: [1.1, 0.65, 0.8] },
      { at: [0.08, 0.77, 0], r: 0.085, rect: [1030, 205, 1150, 290] },
      { at: [0.2, 0.72, 0.02], r: 0.05, rect: [1165, 285, 1215, 315], scale: [1.4, 0.45, 0.7] },
    ],
    covers: 0.3,
    coversSlope: 0,
  },
  hat_shark: {
    label: "Squalo",
    crop: [442, 76, 1164, 1388],
    shells: [{ rx: 0.58, rz: 0.62, z: -0.03, cy: -0.05, ay: 0.74, front: -0.68, back: -0.55, square: 2.3 }],
    balls: [
      { at: [-0.33, 0.6, 0.3], r: 0.08, rect: [712, 285, 795, 370] },
      { at: [0.33, 0.6, 0.3], r: 0.08, rect: [1255, 285, 1338, 370] },
    ],
    cards: [
      { rect: [915, 85, 1135, 330], at: [0, 0.78, -0.12], rotY: Math.PI / 2 },
      { rect: [440, 1120, 615, 1265], at: [-0.6, -0.4, 0.05] },
      { rect: [1440, 1120, 1610, 1265], at: [0.62, -0.4, 0.05] },
    ],
    cardBox: [442, 76, 1164, 1388],
    covers: "all",
    coversSlope: 0,
    backPx: [360, 560],
  },
  hat_strange: {
    label: "Cappellaio matto",
    crop: [599, 59, 858, 778],
    crown: { rx: 0.31, rz: 0.36, z: -0.03, top: 0.94, front: 0.32, back: 0.36, square: 10, flare: 0.04 },
    crownTopPx: 80,
    crownBottomPx: 560,
    crownHalfPx: 205,
    brim: { width: 0.24, droop: 0.03, px: [600, 700], halfPx: 422, perspective: { centerPx: 625, depthPx: 95, underPx: [690, 730] } },
    cards: [
      { rect: [620, 190, 815, 525], at: [-0.38, 0.62, 0.05] },
      { rect: [1200, 90, 1445, 575], at: [0.367, 0.653, 0.15] },
    ],
    cardBox: [599, 59, 858, 778],
    covers: 0.3,
    coversSlope: 0,
    backPx: [180, 520],
  },
} satisfies Record<string, HatSpec>;
export type ProcHatId = keyof typeof PROC_HATS;

/** Tentacolo della medusa: scende ondeggiando dal bordo della campana, all'angolo a attorno alla testa. */
function tentacle(a: number, i: number): Tube {
  const r = 0.44, w = i % 2 ? 1 : -1;
  const at = (y: number, k: number): Point => [Math.sin(a) * r * (1 + 0.06 * k), y, -0.03 + Math.cos(a) * r * 1.1 + 0.04 * k * w];
  return { points: [at(0.24, 0), at(0.05, 1), at(-0.12, -1), at(-0.3, 1), at(-0.47, 0)], radius: [0.024, 0.008], rect: [640, 820, 740, 1200] };
}

type Vertex = [x: number, y: number, z: number, u: number, v: number];

function grid(cols: number, rows: number, at: (i: number, j: number) => Vertex) {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const [x, y, z, tu, tv] = at(i, j);
      pos.push(x, y, z);
      uv.push(tu, tv);
    }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Distanza della testa dal punto c in ogni direzione (θ attorno, e elevazione), un po' sfumata:
 * serve al passamontagna per stare aderente. `points` sono i vertici della testa, in unità della testa.
 */
function headRadius(points: Float32Array, c: THREE.Vector3) {
  const T = 48, E = 36, r = new Float32Array(T * E);
  const bin = (theta: number, elev: number) => {
    const i = Math.round(((theta + Math.PI) / (Math.PI * 2)) * T) % T;
    const j = Math.min(E - 1, Math.max(0, Math.round(((elev + Math.PI / 2) / Math.PI) * (E - 1))));
    return j * T + i;
  };
  for (let k = 0; k < points.length; k += 3) {
    const x = points[k] - c.x, y = points[k + 1] - c.y, z = points[k + 2] - c.z;
    const d = Math.hypot(x, y, z);
    const b = bin(Math.atan2(x, z), Math.asin(y / d));
    r[b] = Math.max(r[b], d);
  }
  // Direzioni senza punti: prendono il valore della riga sopra (sotto il collo) o sotto (in cima).
  for (let j = E - 2; j >= 0; j--) for (let i = 0; i < T; i++) if (!r[j * T + i]) r[j * T + i] = r[(j + 1) * T + i];
  for (let j = 1; j < E; j++) for (let i = 0; i < T; i++) if (!r[j * T + i]) r[j * T + i] = r[(j - 1) * T + i];
  for (let pass = 0; pass < 4; pass++) {
    const src = r.slice();
    for (let j = 0; j < E; j++)
      for (let i = 0; i < T; i++) {
        let sum = 0, n = 0;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const jj = j + dj;
            if (jj < 0 || jj >= E) continue;
            sum += src[jj * T + ((i + di + T) % T)];
            n++;
          }
        // Mai dentro la testa: il massimo tra il valore e la media.
        r[j * T + i] = Math.max(src[j * T + i], sum / n);
      }
  }
  return (theta: number, elev: number) => r[bin(theta, elev)];
}

export function hatMesh(spec: HatSpec, map: THREE.Texture, head?: Float32Array, cardMap?: THREE.Texture): THREE.Group {
  const [cx, cy, cw, ch] = spec.crop;
  const { rx = 0.4, rz = 0.47, z: cz = -0.03, top = 0.6, front = 0.3, back = 0.2, square = 2, flare = 0, bulge = 0 } = spec.crown ?? {};
  const crownTopPx = spec.crownTopPx ?? cy;
  const crownBottomPx = spec.crownBottomPx ?? cy;
  const crownHalfPx = spec.crownHalfPx ?? cw / 2;
  const backPx = spec.backPx ?? [cy, cy + ch];
  // In larghezza: posizione normalizzata (−1…1 sul raggio della parte) → mezza larghezza misurata nel 2D.
  // Ai bordi del ritaglio i pixel sono più chiari (contorno del disegno): i fianchi pescano un po' più dentro.
  const u = (n: number, halfPx: number) => (1024 + n * halfPx * EDGE - cx) / cw;
  const v = (px: number) => (px - cy) / ch;
  const lerp = (band: readonly [number, number], t: number) => band[0] + t * (band[1] - band[0]);
  const baseAt = (theta: number) => front + (back - front) * (1 - Math.cos(theta)) / 2;
  const material = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, metalness: 0 });
  const group = new THREE.Group();

  // Cupola: θ attorno alla testa (0 = davanti), φ dal bordo alla cima; profilo a superellisse.
  const dome = (fromTheta: number, isBack: boolean) =>
    grid(24, 14, (i, j) => {
      const theta = fromTheta + (i / 24) * Math.PI;
      const phi = (j / 14) * (Math.PI / 2);
      const radial = Math.cos(phi) ** (2 / square);
      const rise = Math.sin(phi) ** (2 / square);
      const widen = 1 + flare * rise + bulge * Math.sin(Math.PI * Math.min(1, rise / 0.75));
      const base = baseAt(theta);
      const x = rx * widen * radial * Math.sin(theta);
      const z = cz + rz * widen * radial * Math.cos(theta);
      const y = base + (top - base) * rise;
      // Davanti: la cupola del 2D va da crownTopPx (di solito la cima del ritaglio) a crownBottomPx. Dietro: fascia di sola stoffa.
      // Ai fianchi (oltre SIDE_FROM) il davanti sfuma verso la fascia di dietro, che sul fianco combacia: niente colonna
      // del bordo stirata né giuntura tra le due metà.
      const t = 1 - rise;
      // La fascia di dietro sta più in alto della base, dove la cupola del 2D è più stretta: senza backHalfPx si stringe.
      const backUV = [u(x / rx, spec.backHalfPx ?? crownHalfPx * BACK_SHRINK) + ((spec.backCenterPx ?? 1024) - 1024) / cw, v(lerp(backPx, t))];
      if (isBack) return [x, y, z, backUV[0], backUV[1]];
      const s = Math.min(1, Math.max(0, (Math.abs(theta) - SIDE_FROM) / (Math.PI / 2 - SIDE_FROM)));
      const w = s * s * (3 - 2 * s);
      const fu = u(x / rx, crownHalfPx), fv = v(crownTopPx + t * (crownBottomPx - crownTopPx));
      return [x, y, z, fu + (backUV[0] - fu) * w, fv + (backUV[1] - fv) * w];
    });
  if (spec.crown) group.add(new THREE.Mesh(dome(-Math.PI / 2, false), material), new THREE.Mesh(dome(Math.PI / 2, true), material));

  // Visiera: due facce vicine, sopra la stoffa e sotto il colore che il 2D mostra da sotto.
  if (spec.visor) {
    const { length, spread, topPx, underPx } = spec.visor;
    const sheet = (lift: number, band: readonly [number, number]) =>
      grid(24, 4, (i, j) => {
        const theta = THREE.MathUtils.degToRad(-spread + (i / 24) * spread * 2);
        const t = j / 4;
        const reach = t * length * Math.cos(theta * 0.9);
        const x = (rx + reach * 0.3) * Math.sin(theta);
        const z = cz + (rz + reach) * Math.cos(theta);
        return [x, baseAt(theta) + lift - 0.06 * t ** 1.5, z, u(x / rx, crownHalfPx), v(lerp(band, t))];
      });
    group.add(new THREE.Mesh(sheet(0.012, topPx), material), new THREE.Mesh(sheet(0, underPx), material));
  }

  // Tesa: anello attorno alla base, che scende un po' verso il bordo.
  if (spec.brim) {
    const { width, droop, px, halfPx, perspective } = spec.brim;
    const sheet = (lift: number, under: boolean) =>
      grid(48, 6, (i, j) => {
        const theta = -Math.PI + (i / 48) * Math.PI * 2;
        const t = j / 6;
        const x = (rx + width * t) * Math.sin(theta);
        const z = cz + (rz + width * t) * Math.cos(theta);
        const reach = (rx + width * t) / (rx + width);
        // In prospettiva il 2D mostra il davanti più in basso e il dietro più in alto.
        const tv = !perspective ? lerp(px, t) : under ? lerp(perspective.underPx, t) : perspective.centerPx + Math.cos(theta) * reach * perspective.depthPx;
        return [x, baseAt(theta) + lift - droop * t * t, z, u(x / (rx + width), halfPx), v(tv)];
      });
    group.add(new THREE.Mesh(sheet(0, false), material));
    if (perspective) group.add(new THREE.Mesh(sheet(-0.012, true), material));
  }
  for (const shell of spec.shells ?? []) group.add(...shellMeshes(shell, spec, map, head));
  const inRect = (g: THREE.BufferGeometry, [x0, y0, x1, y1]: Rect) => {
    const a = g.getAttribute("uv");
    for (let i = 0; i < a.count; i++) a.setXY(i, (x0 + a.getX(i) * (x1 - x0) - cx) / cw, (y0 + (1 - a.getY(i)) * (y1 - y0) - cy) / ch);
    return g;
  };
  for (const { points, radius, rect } of spec.tubes ?? []) {
    const p = points.map((q) => new THREE.Vector3(...q));
    const curve = p.length === 3 ? new THREE.QuadraticBezierCurve3(p[0], p[1], p[2]) : new THREE.CatmullRomCurve3(p);
    const rows = 28, cols = 24;
    const frames = curve.computeFrenetFrames(rows, false);
    group.add(
      new THREE.Mesh(
        inRect(
          grid(cols, rows, (i, j) => {
            const t = j / rows;
            const c = curve.getPointAt(t);
            const r = radius[0] + (radius[1] - radius[0]) * t ** 0.8;
            const a = (i / cols) * Math.PI * 2;
            const n = frames.normals[j].clone().multiplyScalar(Math.cos(a) * r).add(frames.binormals[j].clone().multiplyScalar(Math.sin(a) * r));
            return [c.x + n.x, c.y + n.y, c.z + n.z, i / cols, 1 - t];
          }),
          rect,
        ),
        material,
      ),
    );
  }
  if (spec.ring) {
    const { front: yf, back: yb, rx: ex, rz: ez, z, thick, rect } = spec.ring;
    group.add(
      new THREE.Mesh(
        inRect(
          grid(48, 12, (i, j) => {
            const theta = -Math.PI + (i / 48) * Math.PI * 2;
            const a = (j / 12) * Math.PI * 2;
            const out = Math.cos(a) * thick;
            const y = yf + (yb - yf) * (1 - Math.cos(theta)) / 2 + Math.sin(a) * thick;
            return [(ex + out) * Math.sin(theta), y, z + (ez + out) * Math.cos(theta), (Math.sin(theta) + 1) / 2, j / 12];
          }),
          rect,
        ),
        material,
      ),
    );
  }
  for (const b of spec.balls ?? []) {
    // Il rettangolo del 2D si proietta di fronte sulla sfera (occhi, becchi), non avvolto attorno.
    const sphere = new THREE.SphereGeometry(b.r, 20, 12);
    const pos = sphere.getAttribute("position"), uv = sphere.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) / b.r + 1) / 2, (pos.getY(i) / b.r + 1) / 2);
    const ball = new THREE.Mesh(inRect(sphere, b.rect), material);
    ball.position.set(...b.at);
    if (b.scale) ball.scale.set(...b.scale);
    group.add(ball);
  }
  if (spec.cards && spec.cardBox && cardMap) {
    const [bx, by, bw, bh] = spec.cardBox;
    const cardMat = new THREE.MeshStandardMaterial({ map: cardMap, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.8 });
    for (const { rect: [x0, y0, x1, y1], at, rotY = 0 } of spec.cards) {
      const plane = new THREE.PlaneGeometry((x1 - x0) / 813, (y1 - y0) / 813);
      const uv = plane.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 - bx + uv.getX(i) * (x1 - x0)) / bw, 1 - (y0 - by + (1 - uv.getY(i)) * (y1 - y0)) / bh);
      const card = new THREE.Mesh(plane, cardMat);
      card.position.set(...at);
      card.rotation.y = rotY;
      group.add(card);
    }
  }
  if (spec.opacity !== undefined)
    group.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      Object.assign(o.material as THREE.MeshStandardMaterial, { transparent: true, opacity: spec.opacity, depthWrite: false });
    });
  return group;
}

/** Il guscio: due metà, davanti col disegno 2D proiettato (e il buco del viso), dietro con la fascia di sola stoffa. */
function shellMeshes(shell: Shell, spec: HatSpec, map: THREE.Texture, head?: Float32Array): THREE.Mesh[] {
  const { rx, rz, z: cz, cy, ay, square = 2, fit, ribs, skirt, cap: capDeg = 50, flip = false, inner: innerColor, blend = 35 } = shell;
  // Scodella: si costruisce come un guscio normale col bordo specchiato, poi si ribalta in altezza.
  const front = flip ? 2 * cy - shell.front : shell.front, back = flip ? 2 * cy - shell.back : shell.back;
  const yTop = flip ? Math.max(shell.front, shell.back) : cy + ay;
  const yBottom = flip ? cy - ay : Math.min(front, back, skirt?.to ?? 0);
  const [cx, cy0, cw, ch] = spec.crop;
  const backPx = spec.backPx ?? [cy0, cy0 + ch];
  const center = new THREE.Vector3(0, cy, cz);
  const fitted = fit !== undefined && head ? headRadius(head, center) : null;
  const p = 2 / square;
  const signPow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  // Punto del guscio in una direzione: il più lontano tra superellissoide e testa + fit.
  const at = (theta: number, elev: number) => {
    const s = Math.sin(elev), c = Math.cos(elev);
    const rib = ribs ? 1 - ribs.depth * (0.5 - 0.5 * Math.cos(theta * ribs.count)) * c : 1;
    const e = new THREE.Vector3(rx * rib * c ** p * Math.sin(theta), ay * signPow(s, p), rz * rib * c ** p * Math.cos(theta));
    if (fitted) {
      const d = fitted(theta, elev) + fit!;
      const f = new THREE.Vector3(c * Math.sin(theta), s, c * Math.cos(theta)).multiplyScalar(d);
      if (f.length() > e.length()) e.copy(f);
    }
    return e.add(center);
  };
  const bottomAt = (theta: number) => front + (back - front) * (1 - Math.cos(theta)) / 2;
  // Per ogni colonna: l'elevazione dove il guscio scende fino al bordo di sotto.
  const startElev = (theta: number) => {
    const floor = bottomAt(theta);
    let prev = Math.PI / 2;
    for (let k = 1; k <= 90; k++) {
      const elev = Math.PI / 2 - (k / 90) * Math.PI;
      if (at(theta, elev).y < floor) {
        const y0 = at(theta, prev).y, y1 = at(theta, elev).y;
        return prev + ((elev - prev) * (y0 - floor)) / (y0 - y1);
      }
      prev = elev;
    }
    return -Math.PI / 2;
  };
  const u = (x: number) => (1024 + x * 813 - cx) / cw;
  const v = (y: number) => (476 + (0.476 - y) * 813 - cy0) / ch;
  const cap = THREE.MathUtils.degToRad(capDeg);
  const part = (from: number, to: number, isBack: boolean) => {
    const cols = Math.ceil(((to - from) / Math.PI) * 32), rows = 28, skirtRows = skirt ? 6 : 0;
    return grid(cols, rows + skirtRows, (i, j) => {
      const theta = from + (i / cols) * (to - from);
      let q: THREE.Vector3;
      if (j < skirtRows) {
        // Sul collo: dal bordo del guscio giù fino a skirt.to, verso un cerchio di raggio skirt.r.
        const edge = at(theta, startElev(theta));
        const t = 1 - j / skirtRows;
        const ring = new THREE.Vector3(skirt!.r * Math.sin(theta), skirt!.to, cz + skirt!.r * Math.cos(theta));
        q = edge.lerp(ring, t);
      } else {
        const e0 = startElev(theta);
        const t = (j - skirtRows) / rows;
        q = at(theta, e0 + (Math.PI / 2 - e0) * (1 - (1 - t) ** 1.3));
      }
      if (flip) q.y = 2 * cy - q.y;
      if (!isBack) return [q.x, q.y, q.z, u(q.x), v(q.y)];
      // Ai lati e dietro: l'altezza passa (in `blend` gradi) dalla riga vera alla fascia backPx, schiacciata lì dentro.
      const tt = Math.min(1, Math.max(0, (yTop - q.y) / (yTop - yBottom)));
      const off = Math.min(Math.abs(theta - cap), Math.abs(Math.PI * 2 - cap - theta));
      const w = THREE.MathUtils.smoothstep(off, 0, THREE.MathUtils.degToRad(blend));
      const band = (backPx[0] + tt * (backPx[1] - backPx[0]) - cy0) / ch;
      // In larghezza si stringe verso il centro: le righe della fascia sono più strette del fianco.
      return [q.x, q.y, q.z, u(q.x * (1 - 0.65 * w)), v(q.y) + (band - v(q.y)) * w];
    });
  };
  const frontGeo = part(-cap, cap, false), backGeo = part(cap, Math.PI * 2 - cap, true);
  // Quale lato delle facce guarda fuori: lo dice la normale di un vertice a metà, rispetto al centro.
  const mid = Math.floor(frontGeo.getAttribute("position").count / 2);
  const n = new THREE.Vector3().fromBufferAttribute(frontGeo.getAttribute("normal"), mid);
  const out = new THREE.Vector3().fromBufferAttribute(frontGeo.getAttribute("position"), mid).sub(center);
  const outer = n.dot(out) > 0 ? THREE.FrontSide : THREE.BackSide, inner = outer === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide;
  const mat = (side: THREE.Side, alphaTest: number, shade = 1) =>
    side === inner && innerColor
      ? new THREE.MeshStandardMaterial({ side, roughness: 0.5, color: innerColor })
      : new THREE.MeshStandardMaterial({ map, side, roughness: 0.6, alphaTest, color: new THREE.Color(shade, shade, shade) });
  // Dentro (si vede dal buco del viso) lo stesso disegno, in ombra.
  return [
    new THREE.Mesh(frontGeo, mat(outer, 0.5)),
    new THREE.Mesh(frontGeo, mat(inner, 0.5, 0.35)),
    new THREE.Mesh(backGeo, mat(outer, 0)),
    new THREE.Mesh(backGeo, mat(inner, 0, 0.35)),
  ];
}
