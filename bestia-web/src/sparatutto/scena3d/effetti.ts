/** Scie dei colpi, fiammate, scintille, gettoni che volano e scoppi. Tutto già pronto all'inizio: giocando non si crea niente. */
import * as THREE from "three";
import type { Arena } from "../arena";
import { painted, type Own } from "./batch";

const BITS = 320, TRACES = 48, FLASHES = 10, PUFFS = 28;
const Z = new THREE.Vector3(0, 0, 1), { random, max, min } = Math;
type V = THREE.Vector3;

export function createEffects(own: Own, floor: Arena["floor"]) {
  const group = new THREE.Group(), keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), e = new THREE.Euler();

  // Briciole: schegge, scintille, gettoni.
  const bits = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(1, 1, 0.35, 10)), keep(new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.25, emissive: "#ffffff", emissiveIntensity: 0.06 })), BITS);
  const bit = Array.from({ length: BITS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Vector3(), size: 0, life: 0, long: 1, drag: 0 }));
  bits.frustumCulled = false;
  const ink = new THREE.Color();
  for (let i = 0; i < BITS; i++) { bits.setMatrixAt(i, hidden); bits.setColorAt(i, ink.set("#fff")); }
  let nextBit = 0;
  const throwBit = (at: V, v: readonly [number, number, number], size: number, life: number, color: string) => {
    const b = bit[nextBit];
    b.at.copy(at);
    b.v.set(...v);
    b.spin.set(random() * 6, random() * 6, random() * 6);
    Object.assign(b, { size, life, long: life });
    bits.setColorAt(nextBit, ink.set(color));
    bits.instanceColor!.needsUpdate = true;
    nextBit = (nextBit + 1) % BITS;
  };

  // Scie.
  const line = keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5));
  const traces = Array.from({ length: TRACES }, () => {
    const mesh = new THREE.Mesh(line, keep(new THREE.MeshBasicMaterial({ color: "#ffe9a8", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
    mesh.visible = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, from: new THREE.Vector3(), dir: new THREE.Vector3(), long: 0, t: 0 };
  });
  let nextTrace = 0;

  const star = painted(128, 128, (c) => {
    c.translate(64, 64);
    const g = c.createRadialGradient(0, 0, 2, 0, 0, 62);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.3, "#ffe08a");
    g.addColorStop(0.65, "rgba(255,140,40,.55)");
    g.addColorStop(1, "rgba(255,90,20,0)");
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = i % 2 ? 24 : 62;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.fill();
  }, own);
  const cloud = painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,.9)");
    g.addColorStop(0.55, "rgba(255,255,255,.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }, own);
  const sprite = (map: THREE.Texture, blending: THREE.Blending) => {
    const o = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending })));
    o.visible = false;
    group.add(o);
    return o;
  };
  const flashes = Array.from({ length: FLASHES }, () => ({ o: sprite(star, THREE.AdditiveBlending), t: 0, size: 0 }));
  let nextFlash = 0;
  const puffs = Array.from({ length: PUFFS }, () => ({ o: sprite(cloud, THREE.NormalBlending), v: new THREE.Vector3(), t: 0, long: 1, from: 0, to: 1, alpha: 1 }));
  let nextPuff = 0;
  const puff = (at: V, color: string, from: number, to: number, long: number, v: readonly [number, number, number] = [0, 0.4, 0], alpha = 0.5) => {
    const x = puffs[nextPuff];
    nextPuff = (nextPuff + 1) % PUFFS;
    x.o.position.copy(at);
    x.o.material.color.set(color);
    x.o.material.rotation = random() * 6;
    x.o.visible = true;
    x.v.set(...v);
    Object.assign(x, { t: 0, long, from, to, alpha });
  };
  const ball = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(1, 3)), keep(new THREE.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  ball.visible = false;
  let boom = 9;
  // Una luce sola, sempre accesa (a zero): accenderne di nuove farebbe rifare tutti i materiali.
  const light = new THREE.PointLight("#ffb765", 0, 12, 1.6);
  group.add(bits, ball, light);

  return {
    group,
    shot(from: V, big: boolean, mine: boolean) {
      const f = flashes[nextFlash];
      nextFlash = (nextFlash + 1) % FLASHES;
      f.o.position.copy(from);
      f.o.material.rotation = random() * 6;
      f.o.visible = true;
      Object.assign(f, { t: 0, size: big ? 0.75 : 0.42 });
      if (mine || light.intensity < 3) { light.position.copy(from); light.intensity = big ? 16 : 9; }
    },
    trace(from: V, to: V) {
      const t = traces[nextTrace];
      nextTrace = (nextTrace + 1) % TRACES;
      t.from.copy(from);
      t.dir.subVectors(to, from);
      t.long = t.dir.length();
      if (t.long < 0.4) return;
      t.dir.divideScalar(t.long);
      t.t = 0;
      t.mesh.quaternion.setFromUnitVectors(Z, t.dir);
      t.mesh.visible = true;
    },
    spark(at: V) {
      for (let i = 0; i < 4; i++) throwBit(at, [(random() - 0.5) * 3, 1 + random() * 2.4, (random() - 0.5) * 3], 0.012 + random() * 0.016, 0.35 + random() * 0.25, random() < 0.4 ? "#ffd98a" : "#a89a88");
      puff(at, "#cdbfae", 0.08, 0.42, 0.45, [0, 0.35, 0], 0.4);
    },
    /** Colpito: saltano via gettoni, in testa di più. */
    hit(at: V, head: boolean) {
      for (let i = 0; i < (head ? 9 : 4); i++) throwBit(at, [(random() - 0.5) * 3.6, 1.2 + random() * 2.6, (random() - 0.5) * 3.6], 0.024, 0.55 + random() * 0.3, head ? "#ffd54a" : "#ff6b5f");
    },
    out(at: V, color: string) {
      for (let i = 0; i < 30; i++) throwBit(at, [(random() - 0.5) * 5, 2 + random() * 3.6, (random() - 0.5) * 5], 0.035 + random() * 0.02, 0.9 + random() * 0.6, i % 3 ? "#ffd54a" : color);
    },
    vanish(at: V) {
      for (let i = 0; i < 5; i++) puff(at.clone().add(p.set((random() - 0.5) * 0.9, 0.1, (random() - 0.5) * 0.9)), "#f4ead6", 0.3, 1, 0.6, [0, 0.9, 0], 0.55);
    },
    blow(at: V) {
      boom = 0;
      ball.position.copy(at);
      ball.visible = true;
      light.position.copy(at).setY(at.y + 0.8);
      light.intensity = 90;
      for (let i = 0; i < 26; i++) throwBit(at, [(random() - 0.5) * 11, 2 + random() * 6, (random() - 0.5) * 11], 0.03 + random() * 0.05, 0.7 + random() * 0.6, random() < 0.5 ? "#ff9a3c" : "#4b433c");
      for (let i = 0; i < 8; i++) puff(at.clone().add(p.set((random() - 0.5) * 2, random() * 1.2, (random() - 0.5) * 2)), i < 3 ? "#ffb45e" : "#5d554e", 0.7, 3, 0.9 + random() * 0.5, [(random() - 0.5) * 2, 1.2, (random() - 0.5) * 2], 0.7);
    },
    update(dt: number) {
      bit.forEach((b, i) => {
        if (b.life <= 0) return;
        b.life -= dt;
        b.v.y -= 9.8 * dt;
        b.at.addScaledVector(b.v, dt);
        const low = floor(b.at.x, b.at.z) + b.size;
        if (b.at.y < low) { b.at.y = low; b.v.set(b.v.x * 0.55, Math.abs(b.v.y) * 0.4, b.v.z * 0.55); }
        const k = b.size * min(1, (b.life / b.long) * 3);
        bits.setMatrixAt(i, b.life > 0 ? m.compose(b.at, q.setFromEuler(e.set(b.spin.x + b.life * 9, b.spin.y, b.spin.z + b.life * 7)), s.setScalar(k)) : hidden);
        bits.instanceMatrix.needsUpdate = true;
      });
      for (const t of traces) {
        if (!t.mesh.visible) continue;
        t.t += dt;
        // Un tratto che corre fino al bersaglio.
        const head = min(t.long, 2.5 + t.t * 170), tail = max(0, t.t * 170 - 4);
        if (tail >= t.long || t.t > 0.3) { t.mesh.visible = false; continue; }
        t.mesh.position.copy(t.from).addScaledVector(t.dir, tail);
        t.mesh.scale.set(0.014, 0.014, max(0.01, head - tail));
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75;
      }
      for (const f of flashes) {
        if (!f.o.visible) continue;
        f.t += dt;
        f.o.visible = f.t < 0.055;
        f.o.scale.setScalar(f.size * (1 + f.t * 6));
      }
      for (const x of puffs) {
        if (!x.o.visible) continue;
        x.t += dt;
        const k = x.t / x.long;
        if (k >= 1) { x.o.visible = false; continue; }
        x.o.position.addScaledVector(x.v, dt);
        x.o.scale.setScalar(x.from + (x.to - x.from) * (1 - (1 - k) ** 2));
        x.o.material.opacity = x.alpha * (1 - k) ** 1.4;
      }
      boom += dt;
      if (ball.visible) {
        const k = boom / 0.28;
        ball.visible = k < 1;
        ball.scale.setScalar(0.5 + 3 * Math.sqrt(min(1, k)));
        ball.material.opacity = 0.75 * (1 - k);
      }
      light.intensity = light.intensity < 0.05 ? 0 : light.intensity * Math.exp(-dt * (boom < 0.6 ? 7 : 26));
    },
  };
}
export type Effects = ReturnType<typeof createEffects>;
