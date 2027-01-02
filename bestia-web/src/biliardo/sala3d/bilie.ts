/** Le bilie e la stecca. */
import * as THREE from "three";
import type { BallView } from "../regia";
import { POCKETS, R } from "../table";
import { BALL_COLORS } from "../colori";
import { BED } from "./misure";
import { painted } from "./tavolo";

type Own = { dispose: () => void }[];

/** La bilia srotolata: il numero nel suo tondo bianco, davanti e dietro; le mezze hanno la fascia. */
function skin(n: number, own: Own) {
  return painted(512, 256, (c) => {
    const color = BALL_COLORS[n];
    c.fillStyle = n === 0 || n > 8 ? "#f6efdd" : color;
    c.fillRect(0, 0, 512, 256);
    if (n === 0) {
      // Puntini rossi: si vede l'effetto che le si è dato.
      c.fillStyle = "#c33a2e";
      for (const [x, y] of [[64, 128], [192, 128], [320, 128], [448, 128]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
      for (const y of [0, 256]) c.fillRect(0, y === 0 ? 0 : 248, 512, 8);
      return;
    }
    if (n > 8) { c.fillStyle = color; c.fillRect(0, 66, 512, 124); }
    for (const x of [128, 384]) {
      c.fillStyle = "#f6efdd";
      c.beginPath();
      c.arc(x, 128, 37, 0, 7);
      c.fill();
      c.fillStyle = "#15120f";
      c.font = "bold 50px Arial, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(n), x, 131);
      if (n === 6 || n === 9) c.fillRect(x - 13, 152, 26, 4);
    }
  }, own);
}

/**
 * Quanto sono sfumati i puntini della bianca, se tra un fotogramma e l'altro gira di `turn` radianti. Ce n'è uno ogni quarto
 * di giro: da un ottavo in su l'occhio li abbina a quello sbagliato, e la bianca sembra frenare o girare al contrario mentre
 * corre (come le ruote dei carri nei film). Veloce, quindi, resta una striscia; i puntini tornano quando rallenta.
 */
export function blurOf(turn: number): number {
  const k = Math.min(1, Math.max(0, (turn - 0.35) / 0.35));
  return k * k * (3 - 2 * k);
}
/** Il colore della bianca con i puntini sfumati. */
const SMEAR = "#f0ddcb";

/** Quanto scende una bilia prima di sparire, e quanto si sposta dal centro della buca. */
const DEPTH = 0.2, ROOM = 0.028;

export function createBalls(own: Own) {
  const group = new THREE.Group();
  const sphere = new THREE.SphereGeometry(R, 40, 24), blot = new THREE.PlaneGeometry(R * 3.4, R * 3.4).rotateX(-Math.PI / 2);
  const shade = painted(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,.75)");
    g.addColorStop(0.45, "rgba(0,0,0,.34)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }, own);
  const under = new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  own.push(sphere, blot, under);
  const blur = { value: 0 };
  const list = Array.from({ length: 16 }, (_, n) => {
    const m = new THREE.MeshPhysicalMaterial({ map: skin(n, own), roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.06, envMapIntensity: 1.6 });
    own.push(m);
    if (n === 0) {
      const { r, g, b } = new THREE.Color(SMEAR);
      m.onBeforeCompile = (shader) => {
        shader.uniforms.blur = blur;
        shader.fragmentShader = `uniform float blur;\n${shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\n\tdiffuseColor.rgb = mix(diffuseColor.rgb, vec3(${[r, g, b].map((c) => c.toFixed(4)).join(", ")}), blur);`)}`;
      };
    }
    const ball = new THREE.Mesh(sphere, m), shadow = new THREE.Mesh(blot, under);
    ball.castShadow = true;
    ball.quaternion.setFromEuler(new THREE.Euler(n * 1.7, n * 2.3, n * 0.9));
    ball.visible = shadow.visible = false;
    group.add(ball, shadow);
    return { ball, shadow };
  });
  const axis = new THREE.Vector3(), q = new THREE.Quaternion();
  /** Quanto dura di solito un fotogramma: uno più lungo degli altri non deve far lampeggiare i puntini. */
  let usual = 1 / 60;
  return {
    group,
    /** Dove sono adesso; `dt` serve a farle rotolare. */
    update(balls: ReadonlyMap<number, BallView>, dt: number) {
      usual += (Math.min(dt, 0.1) - usual) * 0.1;
      list.forEach(({ ball, shadow }, n) => {
        const b = balls.get(n);
        const since = b?.drop?.since ?? 0, down = (9.81 / 2) * since * since;
        ball.visible = !!b && down < DEPTH;
        shadow.visible = ball.visible && !b?.drop;
        if (!b || !ball.visible) return;
        ball.position.set(b.x, BED + R, -b.y);
        if (b.drop) {
          // Entra con la velocità che ha, batte sul fondo della buca e cade. Se arriva piano si rovescia oltre il bordo.
          const [px, py] = POCKETS[b.drop.pocket].at, [vx, vy] = b.drop.v, dx = b.x - px, dy = b.y - py, far = Math.hypot(dx, dy) || 1, pull = Math.max(0, 0.35 - Math.hypot(vx, vy)) / far;
          const x = dx + (vx - dx * pull) * since, y = dy + (vy - dy * pull) * since, off = Math.hypot(x, y), stop = Math.min(1, Math.max(far * (1 - since / 0.12), ROOM) / off);
          ball.position.set(px + x * stop, BED + R - down, -(py + y * stop));
        }
        shadow.position.set(b.x, BED + 0.0012, -b.y);
        axis.set(b.wx, b.wz, -b.wy);
        const w = axis.length();
        if (n === 0) blur.value = blurOf(w * usual);
        if (w > 0.01) ball.quaternion.premultiply(q.setFromAxisAngle(axis.divideScalar(w), w * dt)).normalize();
      });
    },
  };
}

export const CUE_LENGTH = 1.45;
const BUTTS = ["#3b1a10", "#14202e", "#4a0f17", "#16301f"];

/** Una stecca: la punta è nell'origine e il resto va verso −z. `reach` la allunga, per le bilie lontane. */
export function createCue(own: Own, seat: number) {
  const group = new THREE.Group();
  const part = (from: number, to: number, r1: number, r2: number, color: string, more: THREE.MeshPhysicalMaterialParameters = {}) => {
    const g = new THREE.CylinderGeometry(r1, r2, to - from, 16).rotateX(Math.PI / 2).translate(0, 0, -(from + to) / 2);
    const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.5, ...more });
    own.push(g, m);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
  };
  part(0, 0.011, 0.0058, 0.0063, "#3d78a8", { roughness: 0.95, clearcoat: 0 });
  part(0.011, 0.035, 0.0063, 0.0065, "#f5f0e4");
  part(0.035, 0.76, 0.0065, 0.0102, "#dcb77c");
  part(0.76, 0.775, 0.0105, 0.0106, "#c9a14a", { metalness: 0.9 });
  part(0.775, 1.02, 0.0106, 0.0124, BUTTS[seat % BUTTS.length]);
  part(1.02, 1.3, 0.0127, 0.0138, "#1a1614", { roughness: 0.8, clearcoat: 0 });
  part(1.3, 1.42, 0.0138, 0.0146, BUTTS[seat % BUTTS.length]);
  const end = part(1.42, CUE_LENGTH, 0.0146, 0.0142, "#0c0b0a", { roughness: 0.9 });
  const extra = part(CUE_LENGTH, CUE_LENGTH + 1, 0.013, 0.013, "#23282d", { roughness: 0.5 });
  extra.visible = false;
  return {
    group, end,
    set reach(meters: number) {
      extra.visible = meters > 0.01;
      extra.scale.z = Math.max(0.01, meters);
      extra.position.z = -CUE_LENGTH * (1 - extra.scale.z);
    },
  };
}
