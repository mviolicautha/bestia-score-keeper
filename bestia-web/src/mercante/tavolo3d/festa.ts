/** Fuochi d'artificio sopra il paese e coriandoli: per il primo premio, e una manciata per gli altri. */
import * as THREE from "three";
import { canvasTexture, type Owned } from "./tele";

/** Un alone tondo che sfuma: per i fuochi e per le lampadine. */
export const glowTexture = () =>
  canvasTexture(64, 64, (g) => {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, "rgba(255,255,255,1)"); f.addColorStop(0.25, "rgba(255,255,255,.55)"); f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  });

const SPARKS = 110, BURSTS = 5, CONFETTI = 220;
const COLORS = ["#ffd15c", "#ff6b57", "#6fe0a2", "#7db8ff", "#ff9be0", "#fff2d0"].map((c) => new THREE.Color(c));
const PAPER = ["#e5383b", "#f7b92e", "#2f9e5f", "#2f6fd0", "#f4ead2", "#e0569b"].map((c) => new THREE.Color(c));
const GRAVITY = 0.9;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Burst { /** Secondi dallo scoppio; prima è negativo, e il razzo sale. */ t: number; at: THREE.Vector3; color: THREE.Color; other: THREE.Color; size: number }
interface Bit { p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3; r: THREE.Euler; alive: boolean }

/** `heights`: tra che altezze scoppiano i fuochi, dove da qui si vede il cielo; `power`: quanto sono grandi e luminosi (da lontano di più); `near`: qualcuno scoppia anche sopra il tavolo. `bang`: è scoppiato un fuoco, per il rumore e il lampo. */
export function createFeast(own: Owned, camera: THREE.PerspectiveCamera, { heights, power, near }: { heights: readonly [number, number]; power: number; near: boolean }, bang: (color: THREE.Color) => void) {
  const group = new THREE.Group();

  // ---- Fuochi: tutti in un disegno solo
  const n = SPARKS * BURSTS, at = new Float32Array(n * 3), tint = new Float32Array(n * 3), dirs = new Float32Array(n * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  const glow = glowTexture(), light = new THREE.PointsMaterial({ map: glow, size: 0.27 * power, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const sparks = new THREE.Points(geometry, light);
  sparks.frustumCulled = false;
  sparks.visible = false;
  // Sopra al velo che scurisce la piazza durante i primi piani.
  sparks.renderOrder = 6;
  const bursts: (Burst | null)[] = Array(BURSTS).fill(null);
  const launch = () => {
    const k = bursts.indexOf(null);
    if (k < 0) return;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)], other = Math.random() < 0.4 ? COLORS[Math.floor(Math.random() * COLORS.length)] : color;
    // In fondo, sopra i tetti: nello spazio di cielo che si vede sotto le tende e ai lati.
    const close = near && Math.random() < 0.6;
    const spot = close ? new THREE.Vector3(rand(-2.6, 2.6), rand(1.9, 2.6), rand(-2.3, -1.7)) : new THREE.Vector3(rand(-4.6, 4.6), rand(...heights), -10.6);
    bursts[k] = { t: -0.75, at: spot, color, other, size: close ? rand(0.8, 1.2) : rand(1.5, 2.3) };
    for (let i = 0; i < SPARKS; i++) {
      const u = rand(-1, 1), a = rand(0, Math.PI * 2), r = Math.sqrt(1 - u * u), force = rand(0.82, 1.05);
      dirs.set([Math.cos(a) * r * force, u * force, Math.sin(a) * r * 0.3 * force], (k * SPARKS + i) * 3);
    }
  };
  const fly = (dt: number) => {
    sparks.visible = bursts.some(Boolean);
    if (!sparks.visible) return;
    bursts.forEach((b, k) => {
      if (!b) return;
      const before = b.t;
      b.t += dt;
      if (before < 0 && b.t >= 0) bang(b.color);
      if (b.t > 2) bursts[k] = null;
      for (let i = 0; i < SPARKS; i++) {
        const j = (k * SPARKS + i) * 3;
        let bright = 0, x = b.at.x, y = b.at.y, z = b.at.z;
        if (b.t < 0) {
          // La scia del razzo che sale.
          if (i < 12) { y += b.t * 3.4 - i * 0.055; x += Math.sin(i) * 0.012; bright = 0.7 * (1 - i / 12); }
        } else if (b.t < 2) {
          // Appena scoppiato sono tutte nello stesso punto, e sommate farebbero una palla bianca.
          const out = b.size * (1 - Math.exp(-2.6 * b.t));
          x += dirs[j] * out;
          y += dirs[j + 1] * out - 0.5 * GRAVITY * b.t * b.t;
          z += dirs[j + 2] * out;
          bright = Math.max(0, 1 - b.t / 2) ** 1.2 * power * (b.t > 1 ? 0.55 + 0.45 * Math.sin(b.t * 40 + i * 2.4) : 1) * Math.min(1, (b.t * 4) ** 2);
        }
        const c = i % 3 ? b.color : b.other;
        at.set([x, y, z], j);
        tint.set([c.r * bright, c.g * bright, c.b * bright], j);
      }
    });
    geometry.attributes.position.needsUpdate = geometry.attributes.color.needsUpdate = true;
  };

  // ---- Coriandoli: davanti al tavolo, ma dietro alle carte in primo piano, che si devono leggere
  const paper = new THREE.PlaneGeometry(0.028, 0.042), flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, toneMapped: false });
  const confetti = new THREE.InstancedMesh(paper, flat, CONFETTI), none = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  confetti.frustumCulled = false;
  confetti.visible = false;
  const bits: Bit[] = Array.from({ length: CONFETTI }, (_, i) => {
    confetti.setMatrixAt(i, none);
    confetti.setColorAt(i, PAPER[i % PAPER.length]);
    return { p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), r: new THREE.Euler(), alive: false };
  });
  const toss = (count: number) => {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let left = count;
    for (const b of bits) {
      if (b.alive || left <= 0) continue;
      left--;
      const d = rand(1.45, 3.2);
      // Nello spazio di chi guarda: dall'alto, larghi quanto lo schermo, un po' per volta.
      b.p.set(rand(-1.05, 1.05) * half * d * camera.aspect, half * d * rand(1.05, 2.6), -d);
      b.v.set(rand(-0.12, 0.12), -rand(0.42, 0.72), 0);
      b.spin.set(rand(-7, 7), rand(-5, 5), rand(-3, 3));
      b.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
      b.alive = true;
    }
  };
  const fall = (dt: number) => {
    confetti.visible = bits.some((b) => b.alive);
    if (!confetti.visible) return;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    bits.forEach((b, i) => {
      if (!b.alive) return;
      b.p.addScaledVector(b.v, dt);
      b.p.x += Math.sin(b.r.x * 0.7 + i) * 0.12 * dt;
      b.r.set(b.r.x + b.spin.x * dt, b.r.y + b.spin.y * dt, b.r.z + b.spin.z * dt);
      if (b.p.y < half * b.p.z * 1.1) b.alive = false;
      confetti.setMatrixAt(i, b.alive ? m.compose(b.p, q.setFromEuler(b.r), one) : none);
    });
    confetti.instanceMatrix.needsUpdate = true;
  };

  own.push(geometry, light, glow, paper, flat, confetti);
  group.add(sparks, confetti);
  /** Quanti secondi di fuochi restano, e tra quanto parte il prossimo. */
  let left = 0, next = 0;
  return {
    group,
    /** Fuochi per `seconds` secondi, e coriandoli. */
    start(seconds: number) {
      left = seconds;
      next = 0;
      toss(CONFETTI);
    },
    toss,
    /** Niente altri fuochi; quello che è già per aria finisce di cadere. */
    stop() { left = 0; },
    update(dt: number) {
      if (left > 0) {
        left -= dt;
        if ((next -= dt) <= 0) {
          launch();
          next = rand(0.35, 1.1);
        }
      }
      fly(dt);
      confetti.position.copy(camera.position);
      confetti.quaternion.copy(camera.quaternion);
      fall(dt);
    },
  };
}
