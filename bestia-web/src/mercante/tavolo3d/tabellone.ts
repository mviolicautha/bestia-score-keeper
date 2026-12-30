/** Ai lati della piazza, due tabelloni di legno con tutte e quaranta le carte: cosa è uscito, cosa resta, chi ha mostrato cosa. */
import * as THREE from "three";
import { box, Kit, rod, spot } from "@/components/tavolo3d/kit";
import type { Box } from "@/components/tavolo3d/etichette";
import { DECK_SIZE, ownerOf, type MercanteState } from "../engine";
import { backArt, drawBack, drawFace, figure } from "./carte";
import { canvasTexture, type Owned } from "./tele";

export interface Cell {
  card: number;
  /** Si vede la figura; altrimenti il dorso con il numero. */
  up: boolean;
  /** Chi ce l'ha, se l'ha mostrata. */
  owner: string | null;
  mark: "uscita" | "ultima" | "premio" | null;
}
/**
 * Come sullo schermo 2D: durante l'asta sono scoperte solo quelle mostrate (le altre non dicono se sono nel mazzo o in
 * mano a qualcuno); finita l'asta sono tutte in gioco e si scoprono, con il nome solo su quelle mostrate.
 */
export function cellsOf(s: MercanteState): Cell[] {
  return Array.from({ length: DECK_SIZE }, (_, i) => {
    const card = i + 1, out = s.called.includes(card), shown = s.shown.includes(card) && !out;
    return {
      card,
      up: s.phase !== "asta" || shown,
      owner: shown && s.phase !== "fine" ? (s.players.find((p) => p.id === ownerOf(s, card))?.name ?? null) : null,
      mark: s.prizes.some((p) => p.card === card) ? "premio" : !out ? null : s.phase === "conta" && s.called.at(-1) === card ? "ultima" : "uscita",
    };
  });
}

const COLS = 4, ROWS = 5, W = 200, H = 320, GAP = 16, SIDE = COLS * ROWS;
const PX = { w: COLS * (W + GAP) + GAP, h: ROWS * (H + GAP) + GAP };
/** Quanto è alto un tabellone, cornice esclusa, e quanto sta lontano dalla camera (metri). */
const TALL = 2.24, WIDE = (TALL * PX.w) / PX.h, FAR = 5.2, FRAME = 0.045;
/** In uno schermo più stretto di così non c'è spazio. */
const MIN_ASPECT = 1.6;

export interface Boards { group: THREE.Group; show: (s: MercanteState) => void; place: (camera: THREE.PerspectiveCamera, far: number) => void; boxes: (project: (p: THREE.Vector3) => { x: number; y: number }) => Box[] }

export function createBoards(own: Owned): Boards {
  const group = new THREE.Group(), family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const images: (HTMLImageElement | null)[] = Array(DECK_SIZE).fill(null);
  let back: HTMLImageElement | null = null;
  /** Quello che c'è disegnato in ogni casella: si ridisegnano solo quelle che cambiano. */
  const drawn: string[] = Array(DECK_SIZE).fill("");
  let last: Cell[] = [];
  const kit = new Kit({ legno: { color: "#6b4426", roughness: 0.75 }, scuro: { color: "#3f2817", roughness: 0.85 } });
  for (const s of [-1, 1]) {
    kit.add("legno", box(FRAME, TALL + FRAME * 2, 0.06), spot(s * (WIDE + FRAME) * 0.5, 0, 0));
    kit.add("legno", box(WIDE + FRAME * 2, FRAME, 0.06), spot(0, s * (TALL + FRAME) * 0.5, 0));
    kit.add("scuro", rod(0.03, 3, 0.03, 10), spot(s * WIDE * 0.36, -1.5, -0.05));
  }
  kit.add("scuro", box(WIDE, TALL, 0.02), spot(0, 0, -0.015));
  const wood = kit.build(own), sheet = new THREE.PlaneGeometry(WIDE, TALL);
  own.push(sheet);
  const sides = [-1, 1].map((side) => {
    const map = canvasTexture(PX.w, PX.h, (g) => { g.fillStyle = "#2a1a10"; g.fillRect(0, 0, PX.w, PX.h); });
    const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false }), board = new THREE.Group();
    mat.color.setScalar(0.9);
    own.push(map, mat);
    board.add(new THREE.Mesh(sheet, mat), ...wood.map((m) => m.clone()));
    group.add(board);
    return { side, board, map };
  });

  const draw = (c: Cell) => {
    const i = c.card - 1, key = JSON.stringify([c, !!(c.up ? images[i] : back)]);
    if (drawn[i] === key) return;
    drawn[i] = key;
    const { map } = sides[Math.floor(i / SIDE)], g = (map.image as HTMLCanvasElement).getContext("2d")!, n = i % SIDE;
    const x = GAP + (n % COLS) * (W + GAP), y = GAP + Math.floor(n / COLS) * (H + GAP), out = c.mark === "uscita" || c.mark === "ultima";
    g.fillStyle = "#2a1a10";
    g.fillRect(x - GAP / 2, y - GAP / 2, W + GAP, H + GAP);
    g.save();
    g.beginPath(); g.roundRect(x, y, W, H, 14); g.clip();
    if (c.up) drawFace(g, x, y, W, H, c.card, images[i]);
    else drawBack(g, x, y, W, H, "rosso", String(c.card), back);
    if (out) { g.fillStyle = "rgba(24,14,9,.74)"; g.fillRect(x, y, W, H); }
    g.restore();
    if (c.mark === "ultima" || c.mark === "premio") {
      g.strokeStyle = c.mark === "premio" ? "#ffd54a" : "#ff5a4a";
      g.lineWidth = 10;
      g.beginPath(); g.roundRect(x, y, W, H, 14); g.stroke();
    }
    if (c.owner) {
      let px = 40;
      do g.font = `900 ${px}px ${family}`; while (g.measureText(c.owner).width > W - 34 && (px -= 2) > 22);
      g.fillStyle = "#ffd54a";
      g.beginPath(); g.roundRect(x + 6, y + H * 0.6, W - 12, 52, 26); g.fill();
      g.fillStyle = "#14100a";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(c.owner, x + W / 2, y + H * 0.6 + 28, W - 30);
    }
    map.needsUpdate = true;
  };
  void backArt("rosso").then((img) => {
    back = img;
    last.forEach(draw);
  }, () => {});
  for (let c = 1; c <= DECK_SIZE; c++)
    void figure(c, true).then((img) => {
      images[c - 1] = img;
      if (last.length) draw(last[c - 1]);
    }, () => {});

  return {
    group,
    show(s) {
      last = cellsOf(s);
      last.forEach(draw);
    },
    /** Contro i bordi dello schermo, sotto la striscia dei premi; `camera` è quella ferma al centro. */
    place(camera, far) {
      group.visible = camera.aspect >= MIN_ASPECT;
      const d = FAR * far, half = d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), k = far;
      for (const { side, board } of sides) {
        board.position.copy(camera.localToWorld(new THREE.Vector3(side * (half * camera.aspect - (WIDE / 2 + FRAME + 0.07) * k), half * -0.12, -d)));
        board.quaternion.copy(camera.quaternion);
        board.scale.setScalar(k);
      }
    },
    boxes(project) {
      if (!group.visible) return [];
      group.updateMatrixWorld(true);
      return sides.map(({ board }) => {
        const a = project(board.localToWorld(new THREE.Vector3(-WIDE / 2 - FRAME, TALL / 2 + FRAME, 0))), b = project(board.localToWorld(new THREE.Vector3(WIDE / 2 + FRAME, -TALL / 2 - FRAME, 0)));
        return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
      });
    },
  };
}
