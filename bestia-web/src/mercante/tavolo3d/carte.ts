/** Le carte in 3D: quelle sul tavolo, piccole e tutte in un foglio solo, e quelle da primo piano, nitide. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { backFile, CARDS, cardFile } from "../cards";
import { DECK_SIZE } from "../engine";
import { CARD } from "./posti";
import { canvasTexture, type Owned } from "./tele";

const PAPER = "#f7ecd2", INK = "#5b2c12";
export type Deck = "rosso" | "blu";
const BACKS: Record<Deck, [string, string]> = { rosso: ["#8e1f1f", "#a93030"], blu: ["#1d3b75", "#2a5096"] };

const images = new Map<string, Promise<HTMLImageElement>>();
const load = (url: string) => {
  let p = images.get(url);
  if (!p) {
    const img = new Image();
    img.src = url;
    images.set(url, (p = img.decode().then(() => img)));
    // Se non arriva si potrà riprovare.
    p.catch(() => images.delete(url));
  }
  return p;
};
/** Il disegno di una carta, scaricato una volta sola: semplificato, o inciso per i primi piani. */
export const figure = (card: number, small: boolean) => load(cardFile(card, !small));
/** Il disegno del dorso; finché non c'è, `drawBack` ne fa uno a righe. */
export const backArt = (deck: Deck) => load(backFile(deck));

const family = () => getComputedStyle(document.body).fontFamily || "sans-serif";

/** Il davanti: la carta già pronta. Finché non arriva ci sono numero e nome, così si legge comunque. */
export function drawFace(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, card: number, img: HTMLImageElement | null) {
  g.save();
  g.translate(x, y);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  const m = w * 0.045, iw = w - 2 * m, ih = h - 2 * m, name = ih * 0.16, ph = ih - name;
  if (img) {
    g.drawImage(img, 0, 0, w, h);
    g.restore();
    return;
  }
  g.strokeStyle = "rgba(122,74,30,.7)";
  g.lineWidth = Math.max(1, w * 0.006);
  g.strokeRect(m, m, iw, ih);
  g.beginPath(); g.moveTo(m, m + ph); g.lineTo(m + iw, m + ph); g.stroke();
  g.textAlign = "center";
  g.textBaseline = "middle";
  // Numero
  g.font = `900 ${w * 0.085}px ${family()}`;
  const tag = g.measureText(String(card)).width + w * 0.07;
  g.fillStyle = "rgba(247,236,210,.92)";
  g.beginPath(); g.roundRect(m + w * 0.035, m + w * 0.035, tag, w * 0.12, w * 0.06); g.fill();
  g.fillStyle = INK;
  g.fillText(String(card), m + w * 0.035 + tag / 2, m + w * 0.098);
  // Nome, su due righe se è lungo
  const words = CARDS[card - 1].name.split(" ");
  let px = w * 0.105, lines: string[] = [];
  for (; ; px *= 0.94) {
    g.font = `900 ${px}px ${family()}`;
    lines = [];
    for (const word of words) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && g.measureText(longer).width <= iw * 0.94) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    if (px < 6 || (lines.length * px * 1.04 <= name * 0.94 && lines.every((l) => g.measureText(l).width <= iw * 0.94))) break;
  }
  lines.forEach((l, i) => g.fillText(l, w / 2, m + ph + name / 2 + (i - (lines.length - 1) / 2) * px * 1.04));
  g.restore();
}

export function drawBack(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, deck: Deck, mark: string, img: HTMLImageElement | null = null) {
  const [a, b] = BACKS[deck], m = w * 0.05;
  g.save();
  g.translate(x, y);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  if (img) g.drawImage(img, 0, 0, w, h);
  else {
    g.beginPath(); g.rect(m, m, w - 2 * m, h - 2 * m); g.clip();
    g.fillStyle = a;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = b;
    g.lineWidth = w * 0.06;
    for (let i = -h; i < w + h; i += w * 0.17) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
    g.fillStyle = a;
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.23, 0, 7); g.fill();
    g.strokeStyle = PAPER;
    g.lineWidth = w * 0.018;
    g.stroke();
  }
  g.fillStyle = img ? a : PAPER;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${w * (img ? 0.22 : 0.27)}px ${family()}`;
  g.fillText(mark, w / 2, h / 2 + w * 0.015);
  g.restore();
}

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}
type UV = (u: number, v: number) => [number, number];
const THICK = 0.0011;
/** Una faccia della carta distesa: la figura guarda in alto, il suo bordo basso è verso +z. */
function plate(uvOf: UV, front: boolean) {
  const g = new THREE.ShapeGeometry(roundedRect(CARD.w, CARD.h, 0.009), 5).toNonIndexed();
  const p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) uv.setXY(i, ...uvOf(p.getX(i) / CARD.w + 0.5, p.getY(i) / CARD.h + 0.5));
  if (!front) g.rotateY(Math.PI);
  return g.translate(0, 0, front ? THICK : -THICK).rotateX(-Math.PI / 2);
}
/** Il bordo di carta: un nastro tutt'attorno. `uvOf` dice dove prendere il colore. */
function edge(uvOf: UV) {
  const pts = roundedRect(CARD.w, CARD.h, 0.009).getPoints(5), at: number[] = [], uv: number[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    for (const [p, z] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]] as const) {
      at.push(p.x, p.y, z * THICK);
      uv.push(...uvOf(0.5, 0.5));
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g.rotateX(-Math.PI / 2);
}
const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts, false)!;
  parts.forEach((x) => x.dispose());
  return g;
};

/** Le quaranta carte del tavolo: un foglio solo con facce, dorsi e colore del bordo, così ognuna è un disegno solo. */
const SHEET = { cols: 7, rows: 6, w: 288, h: 461 };
const cell = (n: number): UV => (u, v) => [((n % SHEET.cols) + u) / SHEET.cols, 1 - (Math.floor(n / SHEET.cols) + 1 - v) / SHEET.rows];
export function createCards(own: Owned) {
  const at = (n: number) => [(n % SHEET.cols) * SHEET.w, Math.floor(n / SHEET.cols) * SHEET.h, SHEET.w, SHEET.h] as const;
  const sheet = canvasTexture(SHEET.cols * SHEET.w, SHEET.rows * SHEET.h, (g) => {
    for (let c = 1; c <= DECK_SIZE; c++) drawFace(g, ...at(c - 1), c, null);
    drawBack(g, ...at(DECK_SIZE), "rosso", "M");
    g.fillStyle = "#e6d8b8";
    g.fillRect(...at(DECK_SIZE + 1));
  });
  const mat = new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.6 }), bright = new THREE.MeshBasicMaterial({ map: sheet, toneMapped: false });
  own.push(sheet, mat, bright);
  const meshes = Array.from({ length: DECK_SIZE }, (_, i) => {
    const g = merge([plate(cell(i), true), plate(cell(DECK_SIZE), false), edge(cell(DECK_SIZE + 1))]);
    own.push(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  });
  const g = (sheet.image as HTMLCanvasElement).getContext("2d")!;
  return {
    /** Dalla carta 1. */
    meshes,
    /** Sul tavolo prendono la luce della piazza, in mano si leggono sempre. */
    mat, bright,
    /** Le figure ci sono (o ci si accontenta dei nomi). */
    ready: Promise.allSettled([
      ...meshes.map(async (_, i) => drawFace(g, ...at(i), i + 1, await figure(i + 1, true))),
      backArt("rosso").then((img) => drawBack(g, ...at(DECK_SIZE), "rosso", "M", img)),
    ]).then(() => { sheet.needsUpdate = true; }),
  };
}

/** Il bordo acceso attorno a una carta, da appendere alla sua mesh. */
export function createRims(own: Owned) {
  const g = new THREE.ShapeGeometry(roundedRect(CARD.w + 0.014, CARD.h + 0.014, 0.015), 5).rotateX(-Math.PI / 2);
  own.push(g);
  return (color: string) => {
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false });
    own.push(m);
    return () => new THREE.Mesh(g, m);
  };
}

const BIG = { w: 720, h: 1152 };
/** Una carta da primo piano: stessa misura delle altre, ma con la figura grande. Non risente della luce: si legge sempre. */
export class BigCard {
  readonly mesh: THREE.Mesh;
  private readonly front: THREE.CanvasTexture;
  private readonly mats: [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial];
  private readonly back: THREE.CanvasTexture;
  /** La carta che ha davanti; null finché non si sa. */
  card: number | null = null;

  constructor(own: Owned, private deck: Deck = "blu", private mark = "M") {
    const full: UV = (u, v) => [u, v], paper: UV = () => [0.01, 0.01];
    const geo = mergeGeometries([plate(full, true), merge([plate(full, false), edge(paper)])], true)!;
    this.front = canvasTexture(BIG.w, BIG.h, (g) => { g.fillStyle = PAPER; g.fillRect(0, 0, BIG.w, BIG.h); });
    this.back = canvasTexture(BIG.w, BIG.h, () => {});
    this.mats = [this.front, this.back].map((map) => new THREE.MeshBasicMaterial({ map, toneMapped: false })) as typeof this.mats;
    this.mesh = new THREE.Mesh(geo, this.mats);
    own.push(geo, this.front, this.back, ...this.mats);
    this.paintBack();
  }
  /** Mette la figura: subito quella piccola, e quella grande appena arriva. */
  show(card: number) {
    if (this.card === card) return;
    this.card = card;
    const put = (img: HTMLImageElement | null) => {
      if (this.card !== card) return;
      drawFace(this.front.image.getContext("2d"), 0, 0, BIG.w, BIG.h, card, img);
      this.front.needsUpdate = true;
    };
    let sharp = false;
    put(null);
    void figure(card, true).then((img) => { if (!sharp) put(img); }, () => {});
    void figure(card, false).then((img) => { sharp = true; put(img); }, () => {});
  }
  turnBack(deck: Deck, mark: string) {
    if (this.deck + this.mark === deck + mark) return;
    this.deck = deck;
    this.mark = mark;
    this.paintBack();
  }
  private paintBack() {
    const { deck, mark } = this;
    const put = (img: HTMLImageElement | null) => {
      if (this.deck + this.mark !== deck + mark) return;
      drawBack(this.back.image.getContext("2d"), 0, 0, BIG.w, BIG.h, deck, mark, img);
      this.back.needsUpdate = true;
    };
    put(null);
    void backArt(deck).then(put, () => {});
  }
  /** Da 0 (nel buio) a 1. */
  set light(k: number) {
    for (const m of this.mats) m.color.setScalar(k);
  }
}
