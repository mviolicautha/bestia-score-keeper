/**
 * Il tavolo in 3D: panno, lampada che oscilla, polvere nella luce, lucine sullo sfondo.
 *
 * Si muove solo per quello che l'app sa davvero, cioè gli eventi segnati da chi tiene i conti: mano giocata (chi ha
 * vinto, chi è in bestia), mano passata, carte date male. Prese e carte giocate l'app non le conosce, quindi non si
 * inventano: le carte restano coperte e si ridanno, come passaggio, dopo ogni evento.
 * Tutto costruito nel codice: nessun file da scaricare.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { activePlayers, type GameState, type HistoryEntry, type PlayerId, type PotSplit } from "@/engine";
import { PotSign } from "./piatto";

const TOP = 0.75, RIM = 1.24;
const FELT_R = 1.13;
const CARD = { w: 0.105, h: 0.168 };

export type TableAction = "da_carte" | "vince" | "bestia" | "passa";
/** Tutti i soldi in mezzo: la mano in corso e, col piatto diviso, le mani che restano e il piatto dopo. */
export const onTable = (pot: number, split?: PotSplit | null) =>
  pot + (split ? split.nextPotCents + split.hands.slice(split.current + 1).reduce((a, b) => a + b, 0) : 0);
const MAX_POT_COINS = 34;
/** Quante monete si vedono per un piatto: crescono con il piatto, ma sempre più piano. */
export const potCoins = (cents: number, betCents: number) =>
  cents <= 0 ? 0 : Math.min(MAX_POT_COINS, Math.max(3, Math.round(5.3 * Math.sqrt(cents / Math.max(1, betCents)))));
/** Dove siedono i giocatori, nell'ordine del giro: angolo dal fondo del tavolo (0 = di fronte alla camera, positivo a destra) e distanza dal centro. */
export interface Seating { angles: number[]; radius: number; /** Quanto il tavolo è più largo del normale (metri di raggio). */ extra: number }
/**
 * Come nel tavolo 2D il primo sta in fondo e il giro va in senso antiorario. Chi guarda da davanti ha il lato vicino
 * libero, se no vedrebbe delle schiene: in pochi si sta vicini, in nove o dieci il tavolo si allarga, perché i gomiti non
 * si tocchino e chi sta davanti non copra gli altri. Chi guarda dal suo posto (`ring`) ha gli altri tutt'attorno.
 */
export function seating(n: number, ring: boolean): Seating {
  if (ring) return { angles: Array.from({ length: n }, (_, i) => (-2 * Math.PI * i) / n), radius: 1.5, extra: 0 };
  const half = Math.min(n > 9 ? 2.2 : 1.95, (n - 1) * 0.5), first = Math.floor((n - 1) / 2), extra = n > 8 ? 0.19 : 0;
  return { angles: Array.from({ length: n }, (_, i) => (n === 1 ? 0 : half - (2 * half * ((first + i) % n)) / (n - 1))), radius: 1.5 + extra, extra };
}
export const around = (angle: number, r: number, y: number) => new THREE.Vector3(Math.sin(angle) * r, y, -Math.cos(angle) * r);

/** Com'è il tavolo in un momento della serata. */
export interface TableNow { seats: readonly PlayerId[]; dealerId: PlayerId | null; potCents: number; split: PotSplit | null; betCents: number; /** Si guarda dal posto di uno di loro. */ ring: boolean }
export const tableNow = (s: GameState, seatOf: PlayerId | null): TableNow => ({
  seats: activePlayers(s).map((p) => p.id),
  ring: activePlayers(s).some((p) => p.id === seatOf),
  // A partita finita nessuno dà più le carte.
  dealerId: s.status === "ended" ? null : s.dealerId,
  potCents: s.potCents, split: s.split, betCents: s.baseBetCents,
});
/** Gli eventi che si animano; gli altri cambiano solo cartello, posti ed etichette. */
export const isHand = ({ event }: HistoryEntry) => event.type === "hand_played" || event.type === "hand_passed" || event.type === "round_passed" || event.type === "misdeal";

const canvasTexture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** I quattro semi italiani, semplificati, dentro un quadrato di lato 2 centrato nell'origine. */
const SUITS = ["denari", "coppe", "spade", "bastoni"] as const;
type Suit = (typeof SUITS)[number];
function drawSuit(g: CanvasRenderingContext2D, suit: Suit, x: number, y: number, s: number, flat?: string) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.lineCap = g.lineJoin = "round";
  const fill = (c: string) => { g.fillStyle = flat ?? c; g.fill(); };
  if (suit === "denari") {
    g.beginPath(); g.arc(0, 0, 0.9, 0, 7); fill("#d99a1c");
    if (!flat) {
      g.beginPath(); g.arc(0, 0, 0.66, 0, 7); fill("#ffd54a");
      for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -0.34, 0.1, 0.26, 0, 0, 7); fill("#c0392b"); }
    }
  } else if (suit === "coppe") {
    g.beginPath(); g.moveTo(-0.75, -0.8); g.lineTo(0.75, -0.8); g.bezierCurveTo(0.75, 0.15, 0.3, 0.25, 0.14, 0.32); g.lineTo(0.14, 0.6); g.lineTo(0.5, 0.88); g.lineTo(-0.5, 0.88); g.lineTo(-0.14, 0.6); g.lineTo(-0.14, 0.32); g.bezierCurveTo(-0.3, 0.25, -0.75, 0.15, -0.75, -0.8); fill("#c0392b");
    if (!flat) { g.beginPath(); g.rect(-0.75, -0.8, 1.5, 0.24); fill("#ffd54a"); }
  } else if (suit === "spade") {
    g.beginPath(); g.moveTo(0, -1); g.lineTo(0.17, -0.75); g.lineTo(0.13, 0.35); g.lineTo(-0.13, 0.35); g.lineTo(-0.17, -0.75); g.closePath(); fill("#2f6fb7");
    g.beginPath(); g.rect(-0.45, 0.35, 0.9, 0.16); fill("#d99a1c");
    g.beginPath(); g.rect(-0.09, 0.5, 0.18, 0.42); fill("#7a3b1d");
  } else {
    g.rotate(0.5);
    g.beginPath(); g.moveTo(-0.28, -0.95); g.quadraticCurveTo(0, -1.1, 0.28, -0.95); g.lineTo(0.13, 0.95); g.lineTo(-0.13, 0.95); g.closePath(); fill("#2f7d3a");
    if (!flat) for (const [a, b] of [[-0.12, -0.5], [0.1, -0.1], [-0.05, 0.3]]) { g.beginPath(); g.arc(a, b, 0.09, 0, 7); fill("#8b5a2b"); }
  }
  g.restore();
}

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Foglio unico: 10 × 4 facce, e nell'undicesima colonna il dorso e il colore del bordo. Così una carta è un disegno solo. */
const SHEET = { cols: 11, rows: 4, w: 205, h: 328 };
const cellUV = (u: number, v: number, col: number, row: number): [number, number] => [(col + u) / SHEET.cols, 1 - (row + 1 - v) / SHEET.rows];

/** Carta distesa: la figura guarda in alto, il bordo basso verso chi la gioca (+z). */
function cardGeometry(col: number, row: number) {
  const shape = roundedRect(CARD.w, CARD.h, 0.011);
  const face = (front: boolean) => {
    const g = new THREE.ShapeGeometry(shape, 4).toNonIndexed();
    const p = g.getAttribute("position"), uv = g.getAttribute("uv");
    for (let i = 0; i < p.count; i++) uv.setXY(i, ...cellUV(p.getX(i) / CARD.w + 0.5, p.getY(i) / CARD.h + 0.5, front ? col : 10, front ? row : 0));
    if (!front) g.rotateY(Math.PI);
    return g.translate(0, 0, front ? 0.0009 : -0.0009);
  };
  const block = new THREE.ExtrudeGeometry(shape, { depth: 0.0018, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.0009);
  // Del blocco serve solo il fianco (secondo gruppo).
  const { start, count } = block.groups[1];
  const side = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]] as const)
    side.setAttribute(name, new THREE.BufferAttribute((block.getAttribute(name).array as Float32Array).slice(start * size, (start + count) * size), size));
  const uv = side.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...cellUV(0.5, 0.5, 10, 1));
  const parts = [face(true), face(false), side];
  const g = mergeGeometries(parts)!;
  [...parts, block].forEach((x) => x.dispose());
  return g.rotateX(-Math.PI / 2);
}

interface Tween { o: THREE.Object3D; hide?: boolean; from: THREE.Vector3; to: THREE.Vector3; q0: THREE.Quaternion; q1: THREE.Quaternion; t: number; dur: number; arc: number }
const flatQuat = (yaw: number, faceUp: boolean) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, faceUp ? 0 : Math.PI, "YXZ"));
/** Disordine sempre uguale (-0.5…0.5) per carte e monete ferme: rimettere a posto un tavolo già a posto non si vede. */
const jitter = (i: number) => ((i * 0.618) % 1) - 0.5;

export class TableScene {
  readonly group = new THREE.Group();
  /** Quello che si allarga quando si è in tanti. */
  private readonly furniture = new THREE.Group();
  private readonly disposables: { dispose: () => void }[] = [];
  /** Carte nel mazzo (l'ultima sta in cima) e carte davanti a ogni giocatore. */
  private deck: THREE.Mesh[] = [];
  private hands: THREE.Mesh[][] = [];
  /** Monete nel piatto, davanti a chi ha appena vinto, e nascoste. */
  private pot: THREE.Mesh[] = [];
  private won: { coin: THREE.Mesh; seat: number }[] = [];
  private readonly purse: THREE.Mesh[] = [];
  private readonly lamp = new THREE.Group();
  /** Fila di lampadine: sta sul fondo di chi guarda. */
  readonly lights = new THREE.Group();
  private readonly spot: THREE.SpotLight;
  private readonly dust: THREE.Points;
  private readonly bulbs: THREE.InstancedMesh;
  private readonly glow: THREE.Mesh;
  private readonly sign: PotSign;
  private tweens: Tween[] = [];
  private plan: { at: number; run: () => void }[] = [];
  private clock = 0;
  private time = 0;
  seating: Seating = seating(0, false);
  /** Come deve essere il tavolo finita la mano che si sta animando. */
  private after: TableNow | null = null;
  /** Va più veloce quando altre mani aspettano. */
  speed = 1;

  /** `now`: com'è il tavolo adesso. `act`: cosa deve fare l'omino. `onDealer`: il mazzo passa a un altro. */
  constructor(private now: TableNow, private readonly act: (id: PlayerId, action: TableAction) => void, private readonly onDealer: (id: PlayerId | null) => void) {
    const own = <T extends { dispose: () => void }>(x: T) => { this.disposables.push(x); return x; };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const o = new THREE.Mesh(own(g), m);
      o.castShadow = cast;
      o.receiveShadow = true;
      return o;
    };
    const std = (p: THREE.MeshStandardMaterialParameters) => own(new THREE.MeshStandardMaterial(p));

    // ---- Tavolo
    const felt = own(canvasTexture(1024, 1024, (g) => this.drawFelt(g)));
    const feltTop = mesh(new THREE.CircleGeometry(FELT_R, 96).rotateX(-Math.PI / 2), std({ map: felt, roughness: 1, shadowSide: THREE.DoubleSide }));
    feltTop.position.y = TOP;
    const wood = own(canvasTexture(512, 512, (g) => planks(g, "#4b2a18", 5)));
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    const woodMat = std({ map: wood, roughness: 0.45 });
    const leather = std({ color: "#5a1f1a", roughness: 0.5 });
    const brass = std({ color: "#c9952f", roughness: 0.28, metalness: 0.85 });
    // Bordo imbottito di pelle, filo d'ottone, fascia di legno, gamba tornita.
    const pad = mesh(new THREE.LatheGeometry([[1.12, 0.742], [1.125, 0.765], [1.15, 0.78], [1.185, 0.782], [1.22, 0.773], [1.24, 0.75], [1.235, 0.725]].map(([x, y]) => new THREE.Vector2(x, y)), 96), leather);
    const ring = mesh(new THREE.TorusGeometry(1.118, 0.006, 8, 120).rotateX(Math.PI / 2), brass, false);
    ring.position.y = 0.753;
    const apron = mesh(new THREE.LatheGeometry([[1.235, 0.728], [1.245, 0.70], [1.215, 0.64], [1.17, 0.615], [0.3, 0.60]].map(([x, y]) => new THREE.Vector2(x, y)), 96), woodMat);
    const leg = mesh(new THREE.LatheGeometry([[0.13, 0.61], [0.1, 0.55], [0.16, 0.46], [0.19, 0.36], [0.12, 0.24], [0.15, 0.17], [0.38, 0.09], [0.46, 0.04], [0.46, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 48), woodMat);
    const studs = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.0085, 8, 6)), brass, 72);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 72; i++) studs.setMatrixAt(i, m4.setPosition(around((i / 72) * Math.PI * 2, 1.243, 0.738)));
    this.furniture.add(feltTop, pad, ring, apron, leg, own(studs));
    this.group.add(this.furniture);

    // ---- Stanza: assi per terra che sfumano nel buio, tappeto, fila di lampadine.
    const floorTex = own(canvasTexture(1024, 1024, (g) => {
      planks(g, "#33221c", 9);
      const f = g.createRadialGradient(512, 512, 120, 512, 512, 512);
      f.addColorStop(0, "rgba(13,18,32,0)"); f.addColorStop(0.55, "rgba(13,18,32,.55)"); f.addColorStop(1, "rgba(13,18,32,1)");
      g.fillStyle = f; g.fillRect(0, 0, 1024, 1024);
    }));
    const floor = mesh(new THREE.CircleGeometry(5.5, 64).rotateX(-Math.PI / 2), std({ map: floorTex, roughness: 0.8 }), false);
    const rugTex = own(canvasTexture(1024, 1024, drawRug));
    const rug = mesh(new THREE.CircleGeometry(2.35, 72).rotateX(-Math.PI / 2), std({ map: rugTex, roughness: 1, transparent: true }), false);
    rug.position.y = 0.004;
    this.furniture.add(rug);
    this.group.add(floor);

    const line = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => new THREE.Vector3((i - 6) * 0.75, 2.0 - (i % 2 ? 0.26 : 0), -3.1 + Math.abs(i - 6) * 0.13)));
    this.lights.add(mesh(new THREE.TubeGeometry(line, 120, 0.006, 5), std({ color: "#0b0e18", roughness: 1 }), false));
    const N = 26;
    this.bulbs = new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.036, 12, 10)), own(new THREE.MeshBasicMaterial({ toneMapped: false })), N);
    for (let i = 0; i < N; i++) {
      const p = line.getPointAt((i + 0.5) / N);
      this.bulbs.setMatrixAt(i, m4.setPosition(p.x, p.y - 0.05, p.z));
      this.bulbs.setColorAt(i, new THREE.Color("#ffc66b"));
    }
    this.lights.add(own(this.bulbs));
    this.group.add(this.lights);

    // ---- Lampada: paralume smaltato, ottone, lampadina, cono di luce. Oscilla dal soffitto.
    const shade = mesh(new THREE.LatheGeometry([[0.045, -1.52], [0.07, -1.55], [0.12, -1.6], [0.30, -1.72], [0.36, -1.80], [0.365, -1.815]].map(([x, y]) => new THREE.Vector2(x, y)), 48), std({ color: "#17593a", roughness: 0.25, side: THREE.DoubleSide }), false);
    const lip = mesh(new THREE.TorusGeometry(0.365, 0.008, 8, 64).rotateX(Math.PI / 2), brass, false);
    lip.position.y = -1.815;
    const neck = mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.09, 24), brass, false);
    neck.position.y = -1.49;
    const cord = mesh(new THREE.CylinderGeometry(0.006, 0.006, 4, 6), std({ color: "#111", roughness: 1 }), false);
    cord.position.y = 0.5;
    const bulb = mesh(new THREE.SphereGeometry(0.065, 20, 14), own(new THREE.MeshBasicMaterial({ color: "#fff0c4", toneMapped: false })), false);
    bulb.position.y = -1.75;
    this.spot = new THREE.SpotLight("#ffe2ad", 0, 9, 1.02, 0.55, 1.6);
    this.spot.position.y = -1.72;
    this.spot.castShadow = true;
    this.spot.shadow.mapSize.set(1024, 1024);
    this.spot.shadow.camera.near = 0.3;
    this.spot.shadow.camera.far = 5;
    this.spot.shadow.bias = -0.0008;
    this.spot.shadow.normalBias = 0.02;
    this.spot.target.position.y = -3.6;
    this.glow = mesh(new THREE.ConeGeometry(1.35, 1.25, 64, 1, true).translate(0, -0.625, 0), own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 0.12 } },
      vertexShader: "varying float h; varying float e; void main(){ h = uv.y; vec3 n = normalize(normalMatrix*normal); e = abs(n.z); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: "uniform float k; varying float h; varying float e; void main(){ gl_FragColor = vec4(1., .86, .58, k*h*h*e*e); }",
    })), false);
    this.glow.castShadow = this.glow.receiveShadow = false;
    this.glow.position.y = -1.6;
    this.lamp.add(cord, neck, shade, lip, bulb, this.spot, this.spot.target, this.glow);
    this.group.add(this.lamp);

    // ---- Polvere nella luce.
    const pts = new Float32Array(150 * 3);
    for (let i = 0; i < 150; i++) {
      const r = Math.sqrt(Math.random()) * 1.1, a = Math.random() * 7;
      pts.set([Math.cos(a) * r, 0.8 + Math.random() * 1.0, Math.sin(a) * r], i * 3);
    }
    const dustGeo = own(new THREE.BufferGeometry());
    dustGeo.setAttribute("position", new THREE.BufferAttribute(pts, 3));
    const dot = own(canvasTexture(32, 32, (g) => { const f = g.createRadialGradient(16, 16, 0, 16, 16, 16); f.addColorStop(0, "#fff"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.fillRect(0, 0, 32, 32); }));
    this.dust = new THREE.Points(dustGeo, own(new THREE.PointsMaterial({ size: 0.014, map: dot, color: "#ffdf9e", transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })));
    this.group.add(this.dust);

    // ---- Carte.
    const sheet = own(canvasTexture(SHEET.cols * SHEET.w, SHEET.rows * SHEET.h, (g) => {
      drawDeck(g);
      g.save();
      g.translate(10 * SHEET.w, 0);
      drawBack(g);
      g.fillStyle = "#efe6d2";
      g.fillRect(0, SHEET.h, SHEET.w, SHEET.h);
      g.restore();
    }));
    const cardMat = std({ map: sheet, roughness: 0.55 });
    for (let i = 0; i < 40; i++) this.deck.push(mesh(cardGeometry(i % 10, Math.floor(i / 10)), cardMat));
    this.group.add(...this.deck);

    // ---- Monete.
    const disc = new THREE.CylinderGeometry(0.036, 0.036, 0.0075, 28).toNonIndexed(), rim = new THREE.TorusGeometry(0.0345, 0.0035, 6, 28).rotateX(Math.PI / 2).toNonIndexed();
    const coinGeo = own(mergeGeometries([disc, rim])!);
    disc.dispose(); rim.dispose();
    const gold = std({ color: "#f0b429", roughness: 0.3, metalness: 0.75 }), silver = std({ color: "#cfd3da", roughness: 0.3, metalness: 0.75 });
    for (let i = 0; i < MAX_POT_COINS * 2; i++) {
      const c = new THREE.Mesh(coinGeo, i % 4 === 3 ? silver : gold);
      c.castShadow = c.receiveShadow = true;
      c.visible = false;
      this.purse.push(c);
      this.group.add(c);
    }

    this.sign = own(new PotSign(now.potCents, now.split, TOP + 0.06));
    this.group.add(this.sign.mesh);
    this.set(now);
    this.hangLamp(0);
  }

  /** Appende il paralume all'altezza `y`, mai troppo basso: chi guarda dall'alto se lo troverebbe davanti ai volti. */
  hangLamp(y: number) {
    const low = Math.max(2.19, y);
    this.lamp.position.y = low + 1.815;
    // Più è in alto, più luce serve per vedere il tavolo uguale.
    this.spot.intensity = 13.5 * ((low - TOP) / (2.19 - TOP)) ** 1.6;
  }

  /** Tutto al suo posto, subito: posti, carte, monete e cartello (che con `count` ci arriva contando). */
  set(now: TableNow, count = false) {
    this.now = now;
    this.after = null;
    this.tweens = [];
    this.plan = [];
    this.seating = seating(now.seats.length, now.ring);
    const wide = 1 + this.seating.extra / RIM;
    this.furniture.scale.set(wide, 1, wide);
    const dealer = this.seatOf(now.dealerId);
    const lay = (o: THREE.Mesh, at: THREE.Vector3, turn: THREE.Quaternion) => { o.position.copy(at); o.quaternion.copy(turn); return o; };
    this.deck.push(...this.hands.flat());
    // Senza mazziere le carte restano tutte nel mazzo.
    this.hands = now.seats.map((_, seat) => (dealer < 0 ? [] : [0, 1, 2].map((c) => lay(this.deck.pop()!, this.handSpot(seat, c), this.handQuat(seat, c)))));
    this.deck.forEach((c, i) => lay(c, this.deckSpot(dealer, i), this.deckQuat(dealer, i)));
    this.purse.push(...this.pot.splice(0), ...this.won.splice(0).map((w) => w.coin));
    for (const c of this.purse) c.visible = false;
    for (let i = 0; i < this.coins(now); i++) {
      const c = lay(this.purse.pop()!, this.potSpot(i), this.coinQuat(i));
      c.visible = true;
      this.pot.push(c);
    }
    this.sign.show(now.potCents, now.split, count);
  }

  private coins(now: TableNow) {
    return potCoins(onTable(now.potCents, now.split), now.betCents);
  }

  /** Finita la mano il tavolo deve dire quello che dice l'app: se qualcosa non torna, si rimette a posto. */
  private settle(now: TableNow) {
    const wrong = this.pot.length !== this.coins(now) || this.now.dealerId !== now.dealerId || this.hands.some((h) => h.length !== 3) || !this.sign.says(now.potCents, now.split);
    if (wrong) this.set(now);
    this.now = now;
    this.after = null;
  }

  /** Una mano si sta ancora muovendo, o il piatto sta ancora contando. */
  get busy() {
    return this.after !== null || this.sign.counting;
  }

  is(now: TableNow) {
    return JSON.stringify(this.now) === JSON.stringify(now);
  }

  /** Cartello più piccolo per chi guarda da seduto: da lì è molto più vicino, e dietro ci sono i volti. */
  set signSize(k: number) {
    this.sign.size = k;
  }
  /** Quanto è grande il cartello (metri) e quanto è alto da terra il suo bordo basso. */
  get signArea() {
    return { ...this.sign.area, y: this.sign.mesh.position.y };
  }

  get shadows() {
    return this.spot.castShadow;
  }
  set shadows(on: boolean) {
    this.spot.castShadow = on;
  }

  /** Un punto davanti a un giocatore: `r` è la distanza dal centro del tavolo normale. */
  private before(seat: number, turn: number, r: number, y: number) {
    return around(this.seating.angles[seat] + turn, r + this.seating.extra, TOP + y);
  }

  private seatOf(id: PlayerId | null) {
    return id === null ? -1 : this.now.seats.indexOf(id);
  }

  private drawFelt(g: CanvasRenderingContext2D) {
    const f = g.createRadialGradient(512, 512, 40, 512, 512, 512);
    f.addColorStop(0, "#2f8f55"); f.addColorStop(0.7, "#1f6b3f"); f.addColorStop(1, "#134628");
    g.fillStyle = f; g.fillRect(0, 0, 1024, 1024);
    // Trama del panno.
    for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)"; g.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 1); }
    g.strokeStyle = "rgba(255,213,74,.75)";
    for (const [r, w] of [[452, 3], [440, 1.2], [214, 2.2], [206, 1]]) { g.lineWidth = w; g.beginPath(); g.arc(512, 512, r, 0, 7); g.stroke(); }
    // Scritta e semi in tondo, leggibili dalla camera.
    g.fillStyle = "rgba(255,213,74,.85)";
    g.font = "700 64px Georgia, serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    const word = "BESTIA";
    for (let i = 0; i < word.length; i++) {
      const a = (i - (word.length - 1) / 2) * 0.24;
      for (const flip of [0, Math.PI]) { g.save(); g.translate(512, 512); g.rotate(a + flip); g.translate(0, -268); g.fillText(word[i], 0, 0); g.restore(); }
    }
    SUITS.forEach((s, i) => { const a = Math.PI / 4 + (i * Math.PI) / 2; drawSuit(g, s, 512 + Math.cos(a) * 268, 512 + Math.sin(a) * 268, 30, "rgba(255,213,74,.8)"); });
    for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; g.save(); g.translate(512 + Math.cos(a) * 426, 512 + Math.sin(a) * 426); g.rotate(a + Math.PI / 4); g.fillRect(-3.5, -3.5, 7, 7); g.restore(); }
  }

  private potSpot(i: number) {
    // Mucchietto: strati sempre più stretti.
    const layer = i < 14 ? 0 : i < 24 ? 1 : i < 31 ? 2 : 3, k = [0, 14, 24, 31][layer], n = [14, 10, 7, 3][layer];
    const a = ((i - k) / n) * Math.PI * 2 * 1.62 + layer, r = [0.125, 0.09, 0.055, 0.02][layer] * Math.sqrt(0.25 + (0.75 * (i - k + 1)) / n);
    return new THREE.Vector3(Math.cos(a) * r, TOP + 0.006 + layer * 0.0095 + ((i - k) % 3) * 0.003, Math.sin(a) * r);
  }

  private at(t: number, run: () => void) {
    this.plan.push({ at: this.clock + t, run });
  }

  private move(o: THREE.Object3D, to: THREE.Vector3, q1: THREE.Quaternion, dur: number, arc: number, hide = false) {
    this.tweens = this.tweens.filter((t) => t.o !== o);
    this.tweens.push({ o, hide, from: o.position.clone(), to, q0: o.quaternion.clone(), q1, t: 0, dur, arc });
  }

  /** Il mazzo sta alla destra di chi deve dare: è lui che dice chi è il mazziere. Senza mazziere (-1) sta in mezzo. */
  private deckSpot(seat: number, i: number) {
    const y = 0.002 + i * 0.0019;
    return seat < 0 ? new THREE.Vector3(0, TOP + y, 0) : this.before(seat, -0.215, 0.9, y);
  }
  private deckQuat(seat: number, i: number) {
    return flatQuat(Math.PI - (seat < 0 ? 0 : this.seating.angles[seat]) + 0.12 + jitter(i) * 0.05, false);
  }
  private handSpot(seat: number, c: number) {
    return this.before(seat, (c - 1) * 0.055, 0.93 - Math.abs(c - 1) * 0.008, 0.003 + c * 0.0022);
  }
  private handQuat(seat: number, c: number) {
    return flatQuat(Math.PI - this.seating.angles[seat] - (c - 1) * 0.2, false);
  }
  private coinQuat(i: number) {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(jitter(i) * 0.12, i * 2.4, jitter(i + 7) * 0.12));
  }

  /** Tre giri, una carta alla volta, dal giocatore dopo il mazziere. Restituisce quando finisce. */
  private deal(t: number, dealer: number) {
    const { seats } = this.now, n = seats.length;
    this.at(t, () => this.act(seats[dealer], "da_carte"));
    t += 0.25;
    for (let c = 0; c < 3; c++)
      for (let k = 1; k <= n; k++) {
        const seat = (dealer + k) % n;
        this.at(t, () => {
          const card = this.deck.pop();
          if (!card) return;
          this.hands[seat].push(card);
          this.move(card, this.handSpot(seat, c), this.handQuat(seat, c), 0.4, 0.15);
        });
        t += 0.06;
      }
    return t + 0.4;
  }

  /** Tutte le carte tornano nel mazzo, che va dal nuovo mazziere. */
  private collect(t: number, dealer: number) {
    this.at(t, () => {
      this.deck.push(...this.hands.flatMap((h) => h.splice(0)));
      this.deck.sort(() => Math.random() - 0.5);
      this.deck.forEach((c, i) => this.move(c, this.deckSpot(dealer, i), this.deckQuat(dealer, i), 0.5 + i * 0.006, 0.05));
      this.now = { ...this.now, dealerId: this.now.seats[dealer] };
      this.onDealer(this.now.dealerId);
    });
    return t + 0.85;
  }

  /** Un giocatore mette `n` monete nel piatto, che non ne mostra più di `full`. */
  private pay(t: number, seat: number, n: number, full: number) {
    for (let i = 0; i < n; i++)
      this.at(t + i * 0.045, () => {
        const c = this.purse.pop();
        if (!c) return;
        c.visible = true;
        c.position.copy(this.before(seat, 0, 1.05, 0.1));
        // Mucchio già alto quanto deve: questa prende il posto di una che sta sotto.
        const slot = this.pot.length < full ? this.pot.length : 0;
        if (this.pot[slot]) {
          this.pot[slot].visible = false;
          this.purse.unshift(this.pot[slot]);
        }
        this.pot[slot] = c;
        this.move(c, this.potSpot(slot), this.coinQuat(slot), 0.55, 0.26);
      });
    return t + n * 0.045 + 0.55;
  }

  /** Anima una mano segnata nell'app (isHand); `after` è il tavolo come deve essere alla fine. Una alla volta: vedi `busy`. */
  play({ event, outcome: o }: HistoryEntry, after: TableNow) {
    this.after = after;
    const next = this.seatOf(o.dealerAfter);
    if (next < 0) return;
    // Chi aveva appena vinto si mette in tasca le monete.
    this.won.splice(0).forEach(({ coin, seat }) => {
      this.purse.unshift(coin);
      this.move(coin, this.before(seat, 0, 1.16, 0.02), coin.quaternion.clone(), 0.35, 0.05, true);
    });
    const { seats } = this.now;
    const seated = Object.entries(o.net).map(([id, net]) => ({ seat: this.seatOf(id), net })).filter((x) => x.seat >= 0 && x.net !== 0);
    const winners = seated.filter((x) => x.net > 0).sort((a, b) => b.net - a.net), losers = seated.filter((x) => x.net < 0);
    let t = 0.1;

    if (event.type === "misdeal") {
      // Carte sparse sul tavolo, qualcuna scoperta.
      this.at(t, () => this.hands.flat().forEach((c) => this.move(c, around(Math.random() * 6.3, 0.3 + Math.random() * 0.5, TOP + 0.004 + Math.random() * 0.02), flatQuat(Math.random() * 6.3, Math.random() < 0.5), 0.45, 0.2)));
      t += 0.6;
    }
    if (event.type === "hand_passed") {
      const shy = seats.filter((_, i) => i !== next).sort(() => Math.random() - 0.5).slice(0, 2);
      this.at(t, () => shy.forEach((id) => this.act(id, "passa")));
    }
    // Passano tutti: ognuno fa no e mette la sua messa, a partire da chi sta dopo il mazziere.
    const round = event.type === "round_passed" ? seats.map((_, k) => (next + 1 + k) % seats.length) : null;
    round?.forEach((seat, k) => this.at(t + k * 0.12, () => this.act(seats[seat], "passa")));
    if (winners.length) {
      // Il piatto della mano va ai vincitori, a ognuno la sua parte.
      this.at(t, () => {
        const share = Math.round((this.pot.length * o.potBefore) / Math.max(1, onTable(o.potBefore, o.splitBefore)));
        const total = winners.reduce((a, w) => a + w.net, 0), got = winners.map(() => 0);
        this.pot.splice(this.pot.length - share).reverse().forEach((coin, i, all) => {
          // A chi manca di più rispetto a quanto gli spetta.
          let w = 0;
          winners.forEach((x, k) => { if ((x.net / total) * all.length - got[k] > (winners[w].net / total) * all.length - got[w]) w = k; });
          const n = got[w]++, { seat } = winners[w];
          this.won.push({ coin, seat });
          // Davanti alle carte: di lato ci può stare il mazzo del vicino.
          const spot = this.before(seat, ((n % 3) - 1) * 0.075, 0.7 + (Math.floor(n / 3) % 2 ? 0.045 : -0.03), 0.006 + Math.floor(n / 6) * 0.0095);
          this.at(i * 0.02, () => this.move(coin, spot, this.coinQuat(i), 0.55, 0.22));
        });
        winners.forEach((w) => this.act(seats[w.seat], "vince"));
        this.sign.show(0);
      });
      t += 1.7;
    }
    // Chi è in bestia paga; l'ultima parte del piatto nuovo è la messa del nuovo mazziere.
    const full = this.coins(after);
    this.at(t, () => {
      const missing = Math.max(0, full - this.pot.length), ante = losers.length ? Math.min(missing, 3) : missing;
      const each = missing - ante;
      this.at(losers.length ? 0.5 : 0, () => this.sign.show(o.potAfter, o.splitAfter));
      let u = 0;
      losers.forEach((l, i) => {
        this.act(seats[l.seat], "bestia");
        u = Math.max(u, this.pay(0.5, l.seat, Math.floor(each / losers.length) + (i < each % losers.length ? 1 : 0), full));
      });
      u = this.collect(u + (losers.length ? 0.3 : 0), next);
      if (round)
        round.forEach((seat, k) => {
          u = this.pay(u, seat, Math.floor(ante / round.length) + (k < ante % round.length ? 1 : 0), full) - 0.35;
        });
      else u = this.pay(u, next, Math.max(1, ante), full);
      this.deal(u - 0.2, next);
    });
  }

  update(dt: number) {
    this.time += dt;
    dt *= this.speed;
    this.clock += dt;
    this.plan.sort((x, y) => x.at - y.at);
    while (this.plan.length && this.plan[0].at <= this.clock) {
      this.plan.shift()!.run();
      this.plan.sort((x, y) => x.at - y.at);
    }
    for (const w of this.tweens) {
      w.t = Math.min(1, w.t + dt / w.dur);
      const k = w.t < 0.5 ? 2 * w.t * w.t : 1 - (2 - 2 * w.t) ** 2 / 2;
      w.o.position.lerpVectors(w.from, w.to, k);
      w.o.position.y += Math.sin(Math.PI * k) * w.arc;
      w.o.quaternion.slerpQuaternions(w.q0, w.q1, k);
    }
    for (const w of this.tweens) if (w.t >= 1 && w.hide) w.o.visible = false;
    this.tweens = this.tweens.filter((w) => w.t < 1);
    if (this.after && !this.plan.length && !this.tweens.length) this.settle(this.after);
    this.sign.update(dt);
    this.lamp.rotation.set(Math.sin(this.time * 0.9) * 0.014, 0, Math.sin(this.time * 0.67 + 1) * 0.022);
    this.dust.rotation.y = this.time * 0.03;
    this.dust.position.y = Math.sin(this.time * 0.25) * 0.05;
    const c = new THREE.Color();
    for (let i = 0; i < this.bulbs.count; i++) this.bulbs.setColorAt(i, c.set("#ffc66b").multiplyScalar(0.75 + 0.35 * Math.sin(this.time * 1.3 + i * 2.1)));
    this.bulbs.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    this.spot.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}

/** Assi di legno con venature. */
function planks(g: CanvasRenderingContext2D, color: string, count: number) {
  const { width: W, height: H } = g.canvas, c = new THREE.Color(color), h = H / count;
  for (let i = 0; i < count; i++) {
    const k = 0.85 + ((i * 37) % 10) / 33;
    g.fillStyle = `#${c.clone().multiplyScalar(k).getHexString()}`;
    g.fillRect(0, i * h, W, h);
    for (let n = 0; n < 26; n++) {
      const y = i * h + Math.random() * h;
      g.strokeStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.14})`;
      g.lineWidth = 0.6 + Math.random() * 1.4;
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + 5, W * 0.6, y - 5, W, y); g.stroke();
    }
    g.fillStyle = "rgba(0,0,0,.45)";
    g.fillRect(0, i * h, W, 2);
    g.fillRect(((i * 0.37) % 1) * W, i * h, 2, h);
  }
}

function drawRug(g: CanvasRenderingContext2D) {
  const ring = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(512, 512, r, 0, 7); g.fill(); };
  for (const [r, c] of [[508, "#1f0b10"], [492, "#7d5a22"], [482, "#3b1218"], [430, "#7d5a22"], [424, "#1c1226"], [330, "#3b1218"]] as const) ring(r, c);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    g.save(); g.translate(512 + Math.cos(a) * 456, 512 + Math.sin(a) * 456); g.rotate(a);
    g.fillStyle = i % 2 ? "#93732f" : "#5a1c22"; g.beginPath(); g.moveTo(-18, 0); g.lineTo(0, -12); g.lineTo(18, 0); g.lineTo(0, 12); g.fill(); g.restore();
  }
}

/** 40 carte italiane: semi disposti come sulle carte vere, figure con un simbolo grande e la lettera. */
function drawDeck(g: CanvasRenderingContext2D) {
  const spots: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]], 2: [[0.5, 0.28], [0.5, 0.72]], 3: [[0.5, 0.2], [0.5, 0.5], [0.5, 0.8]], 4: [[0.3, 0.26], [0.7, 0.26], [0.3, 0.74], [0.7, 0.74]],
    5: [[0.3, 0.24], [0.7, 0.24], [0.5, 0.5], [0.3, 0.76], [0.7, 0.76]], 6: [[0.3, 0.22], [0.7, 0.22], [0.3, 0.5], [0.7, 0.5], [0.3, 0.78], [0.7, 0.78]],
    7: [[0.3, 0.2], [0.7, 0.2], [0.5, 0.36], [0.3, 0.53], [0.7, 0.53], [0.3, 0.8], [0.7, 0.8]],
  };
  SUITS.forEach((suit, row) => {
    for (let n = 1; n <= 10; n++) {
      const x = (n - 1) * SHEET.w, y = row * SHEET.h;
      g.fillStyle = "#faf4e4"; g.fillRect(x, y, SHEET.w, SHEET.h);
      g.strokeStyle = "#c8b98f"; g.lineWidth = 3; g.strokeRect(x + 11, y + 11, SHEET.w - 22, SHEET.h - 22);
      if (n <= 7) for (const [u, v] of spots[n]) drawSuit(g, suit, x + u * SHEET.w, y + v * SHEET.h, n === 1 ? 72 : n < 4 ? 40 : 31);
      else {
        g.fillStyle = ["#2f6fb7", "#b3392b", "#7a4a9c"][n - 8]; g.beginPath(); g.roundRect(x + 32, y + 48, SHEET.w - 64, SHEET.h - 96, 22); g.fill();
        drawSuit(g, suit, x + SHEET.w / 2, y + SHEET.h * 0.38, 46);
        g.fillStyle = "#ffd54a"; g.font = "700 76px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(["F", "C", "R"][n - 8], x + SHEET.w / 2, y + SHEET.h * 0.68);
      }
    }
  });
}

function drawBack(g: CanvasRenderingContext2D) {
  const { w: W, h: H } = SHEET;
  g.fillStyle = "#faf4e4"; g.fillRect(0, 0, W, H);
  g.fillStyle = "#1a2c55"; g.fillRect(12, 12, W - 24, H - 24);
  g.save(); g.beginPath(); g.rect(12, 12, W - 24, H - 24); g.clip();
  g.strokeStyle = "rgba(255,213,74,.5)"; g.lineWidth = 2;
  for (let i = -H; i < W + H; i += 20) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.moveTo(i, 0); g.lineTo(i - H, H); g.stroke(); }
  g.restore();
  g.fillStyle = "#1a2c55"; g.beginPath(); g.arc(W / 2, H / 2, 46, 0, 7); g.fill();
  g.strokeStyle = "#ffd54a"; g.lineWidth = 4; g.stroke();
  g.fillStyle = "#ffd54a"; g.font = "700 58px Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("B", W / 2, H / 2 + 3);
}
