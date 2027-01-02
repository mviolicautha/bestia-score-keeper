/** Scintille, fumo, polvere, coriandoli e sgommate. Tutti i puntini stanno in due disegni soli: uno che fa luce, uno no. */
import * as THREE from "three";
import { painted, type Own } from "@/sparatutto/scena3d/batch";

const MAX = 700, MARKS = 700;
interface Dot { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; full: number; size: number; grow: number; fall: number; r: number; g: number; b: number; a: number }
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;

function pool(own: Own, bright: boolean) {
  const dots: Dot[] = [], geo = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 4), size = new Float32Array(MAX);
  for (const [name, list, n] of [["position", pos, 3], ["tint", col, 4], ["size", size, 1]] as const) geo.setAttribute(name, new THREE.BufferAttribute(list, n).setUsage(THREE.DynamicDrawUsage));
  const map = painted(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, "#fff"); g.addColorStop(bright ? 0.3 : 0.55, bright ? "rgba(255,255,255,.75)" : "rgba(255,255,255,.8)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, own);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, scale: { value: 500 } }, transparent: true, depthWrite: false, blending: bright ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: "attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vTint; void main(){ vTint=tint; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(220.,size*scale/max(.3,-p.z)); gl_Position=projectionMatrix*p; }",
    fragmentShader: "uniform sampler2D map; varying vec4 vTint; void main(){ gl_FragColor=vTint*texture2D(map,gl_PointCoord); }",
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  own.push(geo, mat);
  return {
    points,
    add(d: Partial<Dot> & { x: number; y: number; z: number; color: THREE.Color }) {
      if (dots.length >= MAX) dots.shift();
      const life = d.life ?? 0.5;
      dots.push({ vx: 0, vy: 0, vz: 0, size: 0.2, grow: 0, fall: 0, a: 1, ...d, life, full: life, r: d.color.r, g: d.color.g, b: d.color.b });
    },
    update(dt: number, scale: number) {
      let n = 0;
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if ((d.life -= dt) <= 0) continue;
        d.vy -= d.fall * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.size += d.grow * dt;
        dots[n] = d;
        pos.set([d.x, d.y, d.z], n * 3); col.set([d.r, d.g, d.b, d.a * Math.min(1, (d.life / d.full) * 1.6)], n * 4); size[n] = d.size;
        n++;
      }
      dots.length = n;
      geo.setDrawRange(0, n);
      for (const a of Object.values(geo.attributes)) (a as THREE.BufferAttribute).needsUpdate = true;
      mat.uniforms.scale.value = scale;
    },
  };
}

export function createEffects(own: Own) {
  const group = new THREE.Group(), lights = pool(own, true), dust = pool(own, false), C = (c: string) => new THREE.Color(c);
  const smoke = C("#d8d2c8"), earth = C("#b59c74"), gold = C("#ffd76a"), hot = C("#ff8a2e"), paper = ["#e0392b", "#ffc21a", "#2f7fe0", "#2fa35a", "#f4ead2", "#e85a9a"].map(C), splinter = C("#c98a4a"), oil = C("#b7a52a"), boar = C("#5a4030");
  // Le sgommate: un nastro di quadratini che si riscrive da capo.
  const marks = new Float32Array(MARKS * 18), tracks = new THREE.BufferGeometry(), ink = new THREE.MeshBasicMaterial({ color: "#1a181c", transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }), skid = new THREE.Mesh(tracks, ink);
  tracks.setAttribute("position", new THREE.BufferAttribute(marks, 3).setUsage(THREE.DynamicDrawUsage));
  skid.frustumCulled = false; skid.receiveShadow = false;
  own.push(tracks, ink);
  let pen = 0;
  const last = new Map<number, readonly [number, number, number]>();
  group.add(lights.points, dust.points, skid);
  return {
    group,
    /** Scintille della derapata, da una gomma. */
    spark(x: number, y: number, z: number, color: THREE.Color, level: number) { for (let i = 0; i < 1 + level; i++) lights.add({ x: x + rnd(0.08), y: y + 0.06, z: z + rnd(0.08), vx: rnd(1.6), vy: 1 + Math.random() * 2.4, vz: rnd(1.6), fall: 9, life: 0.22 + Math.random() * 0.25, size: 0.1 + 0.05 * level + Math.random() * 0.1, color }); },
    smoke(x: number, y: number, z: number, k = 1) { dust.add({ x: x + rnd(0.1), y: y + 0.1, z: z + rnd(0.1), vx: rnd(0.5), vy: 0.5 + Math.random() * 0.5, vz: rnd(0.5), life: 0.55, size: 0.25 * k, grow: 1.3 * k, a: 0.3, color: smoke }); },
    fire(x: number, y: number, z: number, color: THREE.Color, vx: number, vz: number) { lights.add({ x, y, z, vx: vx + rnd(0.4), vy: rnd(0.4), vz: vz + rnd(0.4), life: 0.24, size: 0.34, grow: -0.9, color }); },
    glitter(x: number, y: number, z: number, hue: number) { lights.add({ x: x + rnd(0.7), y: y + Math.random() * 1.5, z: z + rnd(0.7), vy: 0.6, life: 0.5, size: 0.22, color: new THREE.Color().setHSL(hue % 1, 1, 0.6) }); },
    land(x: number, y: number, z: number, k: number) { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; dust.add({ x, y: y + 0.1, z, vx: Math.sin(a) * 3 * k, vy: 0.5, vz: Math.cos(a) * 3 * k, life: 0.5, size: 0.3, grow: 1.2, a: 0.4, color: earth }); } },
    crash(x: number, y: number, z: number, k: number) { for (let i = 0; i < 6 + 12 * k; i++) lights.add({ x, y, z, vx: rnd(4), vy: Math.random() * 4, vz: rnd(4), fall: 11, life: 0.35, size: 0.13, color: i % 2 ? gold : hot }); for (let i = 0; i < 4; i++) this.smoke(x, y, z, 1.4); },
    crate(x: number, y: number, z: number) { for (let i = 0; i < 22; i++) dust.add({ x, y, z, vx: rnd(4), vy: 1 + Math.random() * 4, vz: rnd(4), fall: 11, life: 0.6, size: 0.17, color: i % 3 ? splinter : gold }); for (let i = 0; i < 10; i++) lights.add({ x, y, z, vx: rnd(3), vy: rnd(3), vz: rnd(3), life: 0.35, size: 0.3, color: gold }); },
    splash(x: number, y: number, z: number, what: "olio" | "cinghiale" | "boccia") { for (let i = 0; i < 20; i++) dust.add({ x, y: y + 0.3, z, vx: rnd(4), vy: 2 + Math.random() * 3, vz: rnd(4), fall: 12, life: 0.55, size: 0.18, color: what === "olio" ? oil : what === "cinghiale" ? boar : paper[0] }); },
    confetti(x: number, y: number, z: number) { for (let i = 0; i < 60; i++) dust.add({ x: x + rnd(4), y: y + 3 + Math.random() * 3, z: z + rnd(4), vx: rnd(1.4), vy: rnd(1), vz: rnd(1.4), fall: 1.5, life: 2.4 + Math.random(), size: 0.12, color: paper[i % 6] }); },
    /** Un pezzo di sgommata: `key` è la gomma. */
    mark(key: number, x: number, y: number, z: number, on: boolean) {
      const p = last.get(key);
      if (!on) { last.delete(key); return; }
      if (!p) { last.set(key, [x, y, z]); return; }
      const dx = x - p[0], dz = z - p[2], d = Math.hypot(dx, dz);
      if (d < 0.35) return;
      last.set(key, [x, y, z]);
      if (d > 2.5) return;
      const sx = (-dz / d) * 0.11, sz = (dx / d) * 0.11, e = 0.018;
      marks.set([p[0] - sx, p[1] + e, p[2] - sz, x - sx, y + e, z - sz, p[0] + sx, p[1] + e, p[2] + sz, p[0] + sx, p[1] + e, p[2] + sz, x - sx, y + e, z - sz, x + sx, y + e, z + sz], pen * 18);
      pen = (pen + 1) % MARKS;
      tracks.attributes.position.needsUpdate = true;
    },
    update(dt: number, scale: number) { lights.update(dt, scale); dust.update(dt, scale); },
  };
}
