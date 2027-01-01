/** La sala attorno al tavolo: parquet, boiserie, il bancone con le bottiglie, le stecche al muro e la lampada sul panno. */
import * as THREE from "three";
import { Kit, box, rod, spot } from "@/components/tavolo3d/kit";
import { createStools } from "@/components/tavolo3d/stage";
import { HALF_L } from "../table";
import { dice, grain, painted } from "./tavolo";

type Own = { dispose: () => void }[];
/** Metà della sala e altezza. */
export const ROOM_X = 4.3, ROOM_Z = 3.7, ROOM_Y = 3.1;
const LAMP_Y = 1.98;

export function createRoom(own: Own) {
  const group = new THREE.Group();
  const keep = <T extends { dispose: () => void }>(x: T) => { own.push(x); return x; };
  const flat = (w: number, h: number, m: THREE.Material, place: THREE.Matrix4, shadow = false) => {
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), m);
    mesh.applyMatrix4(place);
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  };

  // Pavimento a listoni.
  const planks = painted(1024, 1024, (c) => {
    grain(c, "#6b452a", "#20100a", 21, 260);
    const r = dice(8);
    for (let i = 0; i < 8; i++) {
      const y = i * 128, cut = r() * 1024;
      c.fillStyle = `rgba(${r() < 0.5 ? "255,210,160" : "0,0,0"},${0.05 + r() * 0.1})`;
      c.fillRect(0, y, 1024, 128);
      c.fillStyle = "rgba(0,0,0,.55)";
      c.fillRect(0, y, 1024, 3);
      c.fillRect(cut, y, 3, 128);
    }
  }, own, [5, 4.3]);
  flat(ROOM_X * 2, ROOM_Z * 2, keep(new THREE.MeshStandardMaterial({ map: planks, roughness: 0.55 })), new THREE.Matrix4().makeRotationX(-Math.PI / 2), true);
  // Tappeto sotto il tavolo.
  const rug = painted(512, 320, (c) => {
    c.fillStyle = "#5d1620"; c.fillRect(0, 0, 512, 320);
    c.strokeStyle = "#c9a14a"; c.lineWidth = 5; c.strokeRect(16, 16, 480, 288);
    c.lineWidth = 2; c.strokeRect(28, 28, 456, 264);
    c.strokeStyle = "rgba(201,161,74,.35)";
    for (let x = 48; x < 480; x += 32) for (let y = 46; y < 290; y += 32) { c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 8, y); c.lineTo(x, y + 8); c.lineTo(x - 8, y); c.closePath(); c.stroke(); }
  }, own);
  flat(4.5, 3.3, keep(new THREE.MeshStandardMaterial({ map: rug, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 })), spot(0, 0.004, 0, -Math.PI / 2), true);

  // Muri: sotto legno, sopra verde bottiglia a righe.
  const walls = painted(512, 512, (c) => {
    c.fillStyle = "#17372f"; c.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 64) { c.fillStyle = "rgba(255,255,255,.035)"; c.fillRect(x, 0, 32, 512); }
    c.fillStyle = "#3b2013"; c.fillRect(0, 330, 512, 182);
    for (let x = 0; x < 512; x += 128) { c.strokeStyle = "rgba(0,0,0,.5)"; c.lineWidth = 5; c.strokeRect(x + 16, 358, 96, 120); c.strokeStyle = "rgba(255,220,170,.12)"; c.lineWidth = 2; c.strokeRect(x + 20, 362, 88, 112); }
    c.fillStyle = "#6e4022"; c.fillRect(0, 322, 512, 12); c.fillRect(0, 494, 512, 18);
  }, own, [3, 1]);
  const wall = keep(new THREE.MeshStandardMaterial({ map: walls, roughness: 0.85 }));
  for (const [w, x, z, turn] of [[ROOM_X * 2, 0, -ROOM_Z, 0], [ROOM_X * 2, 0, ROOM_Z, Math.PI], [ROOM_Z * 2, -ROOM_X, 0, Math.PI / 2], [ROOM_Z * 2, ROOM_X, 0, -Math.PI / 2]]) flat(w, ROOM_Y, wall, spot(x, ROOM_Y / 2, z, 0, turn));
  flat(ROOM_X * 2, ROOM_Z * 2, keep(new THREE.MeshStandardMaterial({ color: "#191313", roughness: 1 })), spot(0, ROOM_Y, 0, Math.PI / 2));

  const kit = new Kit({
    wood: { color: "#4a2716", roughness: 0.45 }, dark: { color: "#1b110c", roughness: 0.6 }, brass: { color: "#c9a14a", metalness: 0.9, roughness: 0.3 }, maple: { color: "#d9b277", roughness: 0.4 },
    green: { color: "#1e6b3c", roughness: 0.1, transparent: true, opacity: 0.85 }, amber: { color: "#a3541a", roughness: 0.1 }, clear: { color: "#cfe3e6", roughness: 0.08 }, red: { color: "#8b1a1f", roughness: 0.2 }, mirror: { color: "#3a4a50", metalness: 0.9, roughness: 0.18 },
  });
  // Bancone in fondo.
  const bz = -ROOM_Z + 0.95;
  kit.add("wood", box(3.4, 1.02, 0.5), spot(0, 0.51, bz));
  kit.add("dark", box(3.6, 0.06, 0.66), spot(0, 1.05, bz));
  kit.add("brass", rod(0.02, 3.4).rotateZ(Math.PI / 2), spot(0, 0.22, bz + 0.34));
  for (let i = 0; i < 6; i++) kit.add("dark", box(0.46, 0.7, 0.02), spot(-1.4 + i * 0.56, 0.52, bz + 0.25));
  kit.add("mirror", box(3, 1.15, 0.02), spot(0, 1.85, -ROOM_Z + 0.02));
  const r = dice(77);
  for (const y of [1.3, 1.72, 2.14]) {
    kit.add("wood", box(3.1, 0.035, 0.24), spot(0, y, -ROOM_Z + 0.13));
    for (let x = -1.45; x < 1.46; x += 0.115) {
      const h = 0.2 + r() * 0.07, paint = (["green", "amber", "clear", "red"] as const)[Math.floor(r() * 4)];
      kit.add(paint, rod(0.032, h, 0.032, 10), spot(x, y + 0.018 + h / 2, -ROOM_Z + 0.13));
      kit.add(paint, rod(0.012, 0.09, 0.011, 8), spot(x, y + 0.05 + h, -ROOM_Z + 0.13));
    }
  }
  for (const x of [-1.62, 1.62]) kit.add("wood", box(0.1, 1.5, 0.26), spot(x, 1.95, -ROOM_Z + 0.13));
  // Rastrelliera delle stecche.
  const rx = ROOM_X - 0.06;
  kit.add("wood", box(0.06, 0.12, 1.1), spot(rx, 0.55, 0.9));
  kit.add("wood", box(0.06, 0.08, 1.1), spot(rx, 1.55, 0.9));
  for (let i = 0; i < 7; i++) {
    kit.add("maple", rod(0.011, 0.75, 0.007, 8), spot(rx - 0.05, 1.64, 0.45 + i * 0.15));
    kit.add(i % 2 ? "dark" : "red", rod(0.016, 0.72, 0.012, 8), spot(rx - 0.05, 0.91, 0.45 + i * 0.15));
  }
  // Panche imbottite ai lati corti.
  for (const s of [-1, 1]) {
    kit.add("wood", box(0.5, 0.42, 2), spot(s * (ROOM_X - 0.27), 0.21, -1.4));
    kit.add("red", box(0.52, 0.1, 2), spot(s * (ROOM_X - 0.28), 0.47, -1.4));
    kit.add("red", box(0.1, 0.5, 2), spot(s * (ROOM_X - 0.06), 0.8, -1.4));
  }
  for (const m of kit.build(own)) { m.castShadow = false; m.receiveShadow = true; group.add(m); }

  // Quadri, lavagna e insegna.
  const hang = (w: number, h: number, at: THREE.Matrix4, draw: (c: CanvasRenderingContext2D) => void, glow = false) => {
    const map = painted(Math.round(w * 400), Math.round(h * 400), draw, own);
    const mesh = flat(w, h, keep(glow ? new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }) : new THREE.MeshStandardMaterial({ map, roughness: 0.6 })), at);
    mesh.position.y += 0.0001;
  };
  const poster = (bg: string, big: string, small: string, ball: string) => (c: CanvasRenderingContext2D) => {
    const { width: w, height: h } = c.canvas;
    c.fillStyle = "#c9a14a"; c.fillRect(0, 0, w, h);
    c.fillStyle = bg; c.fillRect(10, 10, w - 20, h - 20);
    c.fillStyle = ball; c.beginPath(); c.arc(w / 2, h * 0.4, w * 0.27, 0, 7); c.fill();
    c.fillStyle = "#f6efdd"; c.beginPath(); c.arc(w / 2, h * 0.38, w * 0.13, 0, 7); c.fill();
    c.fillStyle = "#15120f"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `bold ${w * 0.19}px Georgia, serif`; c.fillText(big, w / 2, h * 0.385);
    c.fillStyle = "#f6efdd"; c.font = `bold ${w * 0.105}px Georgia, serif`; c.fillText(small, w / 2, h * 0.84, w * 0.86);
  };
  hang(0.6, 0.8, spot(-ROOM_X + 0.02, 1.95, 1.1, 0, Math.PI / 2), poster("#7a1e22", "8", "PALLA OTTO", "#15120f"));
  hang(0.6, 0.8, spot(-ROOM_X + 0.02, 1.95, 2.1, 0, Math.PI / 2), poster("#1d3c57", "3", "SALA CORSE", "#cf2b23"));
  hang(0.6, 0.8, spot(-1.5, 1.95, ROOM_Z - 0.02, 0, Math.PI), poster("#1f4a35", "1", "VAL DI CHIANA", "#f0b51d"));
  hang(1.2, 0.8, spot(1.1, 1.95, ROOM_Z - 0.02, 0, Math.PI), (c) => {
    const { width: w, height: h } = c.canvas;
    c.fillStyle = "#5b3a22"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#1e2b27"; c.fillRect(12, 12, w - 24, h - 24);
    c.fillStyle = "rgba(245,245,235,.85)"; c.textAlign = "center"; c.font = "italic bold 46px Georgia, serif"; c.fillText("Stasera si gioca", w / 2, 86);
    c.font = "italic 31px Georgia, serif";
    ["chi perde offre da bere", "non si appoggia il bicchiere", "sul panno!"].forEach((t, i) => c.fillText(t, w / 2, 150 + i * 46));
  });
  hang(1.9, 0.62, spot(0, 2.72, -ROOM_Z + 0.06), (c) => {
    const { width: w, height: h } = c.canvas;
    c.textAlign = "center"; c.textBaseline = "middle"; c.font = "italic bold 150px Georgia, serif";
    for (const [blur, color] of [[46, "#ff3d6e"], [20, "#ff6a8f"], [6, "#ffe9ef"]] as const) { c.shadowColor = "#ff3d6e"; c.shadowBlur = blur; c.fillStyle = color; c.fillText("Biliardo", w / 2, h / 2); }
  }, true);

  // Sgabelli al bancone.
  const stools = createStools();
  own.push(stools);
  for (const x of [-1.2, -0.4, 0.4, 1.2]) {
    const s = stools.make();
    s.position.set(x, 0, bz + 0.62);
    s.scale.y = 1.5;
    group.add(s);
  }

  // Lampada: tre paralumi su una barra, appesa sopra il panno.
  const lamp = new THREE.Group();
  const shade = keep(new THREE.LatheGeometry([[0.03, 0.2], [0.06, 0.19], [0.13, 0.1], [0.19, 0], [0.184, 0], [0.125, 0.095], [0.05, 0.18]].map(([x, y]) => new THREE.Vector2(x, y)), 36));
  const glass = keep(new THREE.MeshPhysicalMaterial({ color: "#0f5132", roughness: 0.2, clearcoat: 1, side: THREE.DoubleSide, emissive: "#0b3a22", emissiveIntensity: 0.5 }));
  const bulb = keep(new THREE.SphereGeometry(0.06, 16, 12)), hot = keep(new THREE.MeshBasicMaterial({ color: "#fff3d2" }));
  const metal = keep(new THREE.MeshStandardMaterial({ color: "#c9a14a", metalness: 0.9, roughness: 0.3 }));
  for (const x of [-0.72, 0, 0.72]) {
    const s = new THREE.Mesh(shade, glass), b = new THREE.Mesh(bulb, hot);
    s.position.set(x, LAMP_Y, 0);
    b.position.set(x, LAMP_Y + 0.05, 0);
    lamp.add(s, b);
  }
  const bar = new THREE.Mesh(keep(rod(0.014, 1.7).rotateZ(Math.PI / 2)), metal);
  bar.position.y = LAMP_Y + 0.22;
  lamp.add(bar);
  for (const x of [-0.6, 0.6]) {
    const chain = new THREE.Mesh(keep(rod(0.006, ROOM_Y - LAMP_Y - 0.22)), metal);
    chain.position.set(x, (ROOM_Y + LAMP_Y + 0.22) / 2, 0);
    lamp.add(chain);
  }
  group.add(lamp);

  // Luce della lampada sul panno, e due punti caldi che staccano gli omini dal muro.
  const beam = new THREE.SpotLight("#fff0d0", 25, 9, 1.12, 0.55, 1.6);
  beam.position.set(0, 2.7, 0);
  beam.target.position.set(0, 0, 0);
  beam.castShadow = true;
  beam.shadow.mapSize.set(2048, 2048);
  beam.shadow.camera.near = 0.6;
  beam.shadow.camera.far = 4;
  beam.shadow.bias = -0.0004;
  beam.shadow.normalBias = 0.008;
  beam.shadow.radius = 5;
  const bar1 = new THREE.PointLight("#ffb56b", 7, 5, 1.6), bar2 = new THREE.PointLight("#ffc98c", 5, 6, 1.6), neon = new THREE.PointLight("#ff4f7d", 3, 4, 1.7);
  bar1.position.set(0, 2.4, -ROOM_Z + 1.2);
  bar2.position.set(0, 2.5, ROOM_Z - 1);
  neon.position.set(0, 2.7, -ROOM_Z + 0.5);
  group.add(beam, beam.target, bar1, bar2, neon);
  return { group, lamp, beam, halfTable: HALF_L };
}
