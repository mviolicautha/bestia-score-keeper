/** Le cose che girano per la pista: casse, macchie d'olio, bocce e cinghiali. */
import * as THREE from "three";
import { Batch, dice, painted, type Own } from "@/sparatutto/scena3d/batch";

const { PI, sin } = Math;
const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "YXZ")), new THREE.Vector3(sx, sy, sz));

export function createThings(own: Own) {
  const std = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
  const ball = (r = 1) => new THREE.SphereGeometry(r, 20, 14);

  // La cassa: il dorso di una carta da briscola su ogni faccia, con il punto di domanda, in una cornice di legno.
  const card = std({ roughness: 0.35, emissive: "#ffffff", emissiveIntensity: 0.55, map: painted(256, 256, (c) => {
    c.fillStyle = "#c8382c"; c.fillRect(0, 0, 256, 256);
    c.strokeStyle = "rgba(255,226,150,.5)"; c.lineWidth = 5;
    for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 256, 256); c.moveTo(i * 32 + 256, 0); c.lineTo(i * 32, 256); c.stroke(); }
    c.fillStyle = "#ffd257"; c.beginPath(); c.arc(128, 128, 84, 0, 7); c.fill(); c.strokeStyle = "#fff6dd"; c.lineWidth = 8; c.stroke();
    c.fillStyle = "#7c1d16"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "900 140px Georgia, serif"; c.fillText("?", 128, 138);
  }, own) });
  card.emissiveMap = card.map;
  const wood = std({ color: "#e2b25e", roughness: 0.45, metalness: 0.25 }), frame = new Batch();
  frame.add(card, new THREE.BoxGeometry(0.98, 0.98, 0.98));
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const g of [new THREE.BoxGeometry(1.14, 0.12, 0.12).translate(0, a * 0.5, b * 0.5), new THREE.BoxGeometry(0.12, 1.14, 0.12).translate(a * 0.5, 0, b * 0.5), new THREE.BoxGeometry(0.12, 0.12, 1.14).translate(a * 0.5, b * 0.5, 0)]) frame.add(wood, g);
  const crate = frame.build(own);

  // L'olio: una pozza verde oro che luccica, e la bottiglia rovesciata accanto.
  const pool = new Batch(), d = dice(6), oil = std({ color: "#8f9a1c", roughness: 0.06, metalness: 0.35, emissive: "#5d6a0a", emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const shape = new THREE.Shape(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * PI * 2, r = 0.92 + 0.3 * sin(a * 3 + 1) * d() + 0.14 * sin(a * 7); return new THREE.Vector2(Math.cos(a) * r, sin(a) * r); }));
  pool.add(oil, new THREE.ShapeGeometry(shape).rotateX(-PI / 2).translate(0, 0.035, 0));
  const glass = std({ color: "#33501c", roughness: 0.15, metalness: 0.2 }), label = std({ color: "#f3e6c0" });
  pool.add(glass, new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.11, 0.3], [0.04, 0.42], [0.04, 0.54], [0, 0.54]].map(([x, y]) => new THREE.Vector2(x, y)), 14), at(0.5, 0.12, 0.35, 0.8, PI / 2)); pool.add(label, new THREE.CylinderGeometry(0.113, 0.113, 0.16, 14, 1, true), at(0.61, 0.12, 0.46, 0.8, PI / 2));
  const slick = pool.build(own, { cast: false });

  // La boccia: lucida, con la riga incisa.
  const b = new Batch(), bowl = std({ color: "#b3231d", roughness: 0.18, metalness: 0.15 }), line = std({ color: "#f5e3b8" });
  b.add(bowl, ball(0.46)); for (const r of [0, 0.6, -0.6]) b.add(line, new THREE.TorusGeometry(0.463 * Math.cos(r), 0.012, 6, 40).rotateX(PI / 2).translate(0, 0.463 * sin(r), 0));
  const bocce = b.build(own);

  // Il cinghiale: tutto muso e setole.
  const hide = std({ color: "#5b4030", roughness: 0.95 }), dark = std({ color: "#33241c", roughness: 0.95 }), nose = std({ color: "#c08a7c", roughness: 0.6 }), tusk = std({ color: "#fff3d6", roughness: 0.4 }), eye = std({ color: "#151013", roughness: 0.15 }), white = std({ color: "#fff8ec" });
  const hog = new Batch();
  hog.add(hide, ball(), at(0, 0.56, -0.08, 0, 0.08, 0, 0.36, 0.38, 0.6)); hog.add(hide, ball(), at(0, 0.66, 0.34, 0, 0.2, 0, 0.29, 0.31, 0.36)); hog.add(hide, new THREE.CylinderGeometry(0.12, 0.2, 0.38, 14), at(0, 0.56, 0.72, 0, PI / 2 - 0.12)); hog.add(nose, new THREE.CylinderGeometry(0.125, 0.125, 0.05, 16), at(0, 0.54, 0.92, 0, PI / 2 - 0.12));
  for (let i = 0; i < 11; i++) hog.add(dark, new THREE.ConeGeometry(0.05, 0.24 - Math.abs(i - 6) * 0.012, 5), at(0, 0.93 - Math.abs(i - 6) * 0.018, 0.34 - i * 0.085, 0, -0.55));
  for (const k of [-1, 1]) {
    hog.add(dark, new THREE.ConeGeometry(0.085, 0.2, 8), at(k * 0.19, 0.95, 0.3, 0, -0.1, -k * 0.35)); hog.add(tusk, new THREE.ConeGeometry(0.032, 0.17, 8), at(k * 0.14, 0.58, 0.8, 0, -0.2, -k * 0.45)); hog.add(dark, new THREE.SphereGeometry(0.02, 8, 6), at(k * 0.045, 0.55, 0.945));
    hog.add(white, ball(0.052), at(k * 0.155, 0.76, 0.57)); hog.add(eye, ball(0.034), at(k * 0.165, 0.765, 0.606)); hog.add(dark, new THREE.BoxGeometry(0.14, 0.03, 0.04), at(k * 0.145, 0.825, 0.6, 0, 0, k * 0.45));
  }
  hog.add(dark, new THREE.TorusGeometry(0.07, 0.016, 6, 14, 5), at(0, 0.68, -0.72, PI / 2));
  const trunk = hog.build(own), leg = (() => { const l = new Batch(); l.add(dark, new THREE.CylinderGeometry(0.075, 0.05, 0.34, 10).translate(0, -0.17, 0)); l.add(eye, new THREE.BoxGeometry(0.1, 0.06, 0.13).translate(0, -0.34, 0.02)); return l.build(own); })();
  const boar = () => {
    const g = new THREE.Group(), legs = [[0.17, 0.3], [-0.17, 0.3], [0.17, -0.36], [-0.17, -0.36]].map(([x, z]) => { const l = new THREE.Group(); l.add(...leg.clone().children); l.position.set(x, 0.37, z); return l; });
    g.add(trunk.clone(), ...legs);
    return { group: g, run(t: number) { legs.forEach((l, i) => { l.rotation.x = sin(t * 19 + (i % 3 ? PI : 0)) * 0.9; }); g.position.y += Math.abs(sin(t * 19)) * 0.12; g.rotation.x = sin(t * 19) * 0.07; } };
  };
  return { crate: () => crate.clone(), slick: () => slick.clone(), boccia: () => bocce.clone(), boar };
}
