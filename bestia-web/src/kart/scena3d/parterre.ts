/**
 * Quello che c'è solo al Parterre di Cortona: i filari con le panchine di pietra, il muretto verso la valle, la fontana con i
 * delfini, l'obelisco di piazza Carbonaia in mezzo al primo giro di boa, e davanti ai campi da tennis il secondo.
 */
import * as THREE from "three";
import { at, box, lathe, painted, type Batch, type Own } from "@/sparatutto/scena3d/batch";
import type { Track } from "../pista";

const { PI, atan2, cos, floor, hypot, sin } = Math;
interface Tools { own: Own; b: Batch; flat: Batch; std: (o: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial; track: Track; /** Se a tanti metri da lì non ci sono case. */ clear: (x: number, z: number, m: number) => boolean }
/** Il monumento, la fontana e i due campi da tennis, dove stanno su OpenStreetMap. */
const MONUMENT = [-325.4, -231.5] as const, FOUNTAIN = [-285.8, -223.6] as const, COURTS = [[516.6, 253.6], [534.3, 254.2]] as const;

/** Mette tutto e dà gli alberi dei filari: x, z, quanto sono grandi. */
export function decorateParterre({ own, b, flat, std, track, clear }: Tools): (readonly number[])[] {
  const { LAP, ROUNDS, ground, spotAt } = track;
  const stone = std({ color: "#cfc3ab", roughness: 0.85 }), pale = std({ color: "#e9e1cf", roughness: 0.7 }), bronze = std({ color: "#4d5f4c", metalness: 0.5, roughness: 0.5 }), iron = std({ color: "#3a3d40", metalness: 0.6, roughness: 0.45 });
  const text = (c: CanvasRenderingContext2D, t: string, x: number, y: number, font: string, wide: number) => { c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y, wide); };

  // --- Filari, panchine e muretto, lungo il viale ---
  const trees: number[][] = [], stem = (s: number) => spotAt(s).left < 6.6, open = (x: number, z: number, m: number) => clear(x, z, m) && hypot(x - MONUMENT[0], z - MONUMENT[1]) > 7 && hypot(x - FOUNTAIN[0], z - FOUNTAIN[1]) > 10;
  for (let s = 6, k = 0; s < LAP; s += 9, k++) {
    if (!stem(s)) continue;
    const p = spotAt(s, 10.4);
    if (open(p.x, p.z, 2.6)) trees.push([p.x, p.z, 2.3 + (k % 3) * 0.15]);
    const q = spotAt(s + 4.5, 9.2);
    if (k % 3 || !open(q.x, q.z, 1.4)) continue;
    const m = at(q.x, ground(q.x, q.z), q.z, q.yaw), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
    b.add(stone, box(0.55, 0.16, 2.3), on(0, 0.48, 0));
    for (const o of [-0.8, 0.8]) b.add(stone, box(0.45, 0.42, 0.3), on(0, 0.2, o));
  }
  // La valle sta a destra di chi va verso i campi da tennis.
  for (let s = 110; s < 930; s += 3) {
    const p = spotAt(s, 12.6), q = spotAt(s + 3, 12.6), long = hypot(q.x - p.x, q.z - p.z), c = [(p.x + q.x) / 2, (p.z + q.z) / 2] as const;
    if (!clear(c[0], c[1], 1)) continue;
    const y = ground(c[0], c[1]), yaw = atan2(q.x - p.x, q.z - p.z);
    b.add(stone, box(0.45, 1.5, long + 0.05), at(c[0], y - 0.1, c[1], yaw)); b.add(pale, box(0.6, 0.1, long + 0.05), at(c[0], y + 0.7, c[1], yaw));
  }

  // --- La fontana: una vasca tonda, l'acqua e i delfini intrecciati ---
  { const [x, z] = FOUNTAIN, y = ground(x, z), water = std({ color: "#5fa9b5", roughness: 0.12, metalness: 0.2 });
    b.add(stone, new THREE.CylinderGeometry(6.4, 6.6, 3, 40), at(x, y - 1.35, z));
    b.add(pale, lathe([[3.9, 0], [4.5, 0], [4.5, 0.75], [4.7, 0.85], [4.2, 0.95], [3.9, 0.85], [3.9, 0]], 40), at(x, y + 0.1, z));
    flat.add(water, new THREE.CylinderGeometry(3.95, 3.95, 0.05, 40), at(x, y + 0.72, z));
    b.add(stone, lathe([[0, 0], [1.1, 0], [0.7, 0.9], [0.5, 1.5], [0.9, 1.8], [0, 1.85]], 20), at(x, y + 0.2, z));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * PI * 2, curve = new THREE.CatmullRomCurve3([[0.75, 1.9], [1.15, 2.3], [0.9, 3], [0.35, 3.4], [0.3, 4.1]].map(([r, h], i) => new THREE.Vector3(sin(a + i * 0.5) * r, h, cos(a + i * 0.5) * r)));
      b.add(bronze, new THREE.TubeGeometry(curve, 18, 0.24, 9), at(x, y + 0.1, z));
      b.add(bronze, new THREE.SphereGeometry(0.34, 12, 9), at(x + sin(a) * 0.75, y + 2, z + cos(a) * 0.75, a, 0.5, 0, 0.9, 0.9, 1.5));
      b.add(bronze, new THREE.ConeGeometry(0.4, 0.5, 4), at(x + sin(a + 2) * 0.3, y + 4.4, z + cos(a + 2) * 0.3, a, PI, 0, 1, 1, 0.3));
      flat.add(water, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(sin(a) * 1.2, 2, cos(a) * 1.2), new THREE.Vector3(sin(a) * 2.3, 2.5, cos(a) * 2.3), new THREE.Vector3(sin(a) * 3.1, 0.6, cos(a) * 3.1)), 12, 0.05, 6), at(x, y + 0.1, z));
    } }

  // --- Il monumento all'ingresso del viale ---
  { const [x, z] = MONUMENT, y = ground(x, z), turn = PI;
    for (const [w, h, up] of [[4.4, 0.4, 0.1], [3.4, 0.4, 0.5], [2.2, 2.2, 1.8]]) b.add(w > 3 ? stone : pale, box(w, h, w * 0.8), at(x, y + up, z, turn));
    b.add(bronze, lathe([[0, 0], [0.55, 0], [0.4, 0.9], [0.5, 1.5], [0.2, 1.8], [0, 1.85]], 14), at(x, y + 2.9, z)); b.add(bronze, new THREE.SphereGeometry(0.24, 12, 9), at(x, y + 4.95, z)); b.add(bronze, box(0.16, 1.2, 0.16), at(x + 0.5, y + 4.9, z, 0, 0, -0.5)); }

  // --- Prima boa: l'obelisco di Garibaldi ---
  { const { x, z, r } = ROUNDS[0], y = ground(x, z) + 0.4, door = spotAt(LAP - 90), turn = atan2(door.x - x, door.z - z);
    for (const [w, h, up] of [[r * 1.05, 0.5, 0.4], [r * 0.8, 0.4, 0.8], [2.2, 2, 2]]) b.add(pale, box(w, h, w), at(x, y + up, z, turn));
    b.add(pale, box(2.6, 0.25, 2.6), at(x, y + 3.1, z, turn));
    b.add(stone, new THREE.CylinderGeometry(0.62, 1.05, 7.6, 4).rotateY(PI / 4), at(x, y + 7, z, turn)); b.add(stone, new THREE.ConeGeometry(0.62, 0.9, 4).rotateY(PI / 4), at(x, y + 11.25, z, turn));
    const plaque = std({ map: painted(512, 256, (c) => { c.fillStyle = "#e9e1cf"; c.fillRect(0, 0, 512, 256); c.fillStyle = "#5b4a35"; text(c, "A GIUSEPPE", 256, 86, "700 64px Georgia, serif", 480); text(c, "GARIBALDI", 256, 168, "700 78px Georgia, serif", 480); }, own) });
    for (const k of [0, PI]) flat.add(plaque, new THREE.PlaneGeometry(1.9, 0.95), at(x, y + 2.1, z, turn + k).multiply(at(0, 0, 1.12))); }

  // --- Seconda boa: una palla da tennis grande come un kart ---
  const felt = std({ roughness: 1, map: painted(512, 256, (c) => {
    c.fillStyle = "#cfe03a"; c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 3000; i++) { c.fillStyle = i % 2 ? "rgba(255,255,190,.22)" : "rgba(110,130,10,.2)"; c.fillRect((i * 137) % 512, (i * 71) % 256, 3, 1.5); }
    // La cucitura, che gira due volte attorno.
    c.strokeStyle = "#fbfbf2"; c.lineWidth = 11; c.beginPath(); for (let i = 0; i <= 128; i++) c.lineTo(i * 4, 128 + sin((i / 128) * PI * 4) * 62); c.stroke();
  }, own) });
  { const { x, z } = ROUNDS[1], y = ground(x, z); b.add(pale, new THREE.CylinderGeometry(1.3, 1.6, 0.8, 24), at(x, y + 1, z)); b.add(felt, new THREE.SphereGeometry(2.3, 32, 22), at(x, y + 3.4, z, 0.6, 0.35)); }

  // --- I cartelli delle boe: la freccia blu sull'isola e il pannello in fondo ---
  const keep = std({ side: THREE.DoubleSide, map: painted(256, 256, (c) => { c.fillStyle = "#fff"; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.fillStyle = "#1f5fb0"; c.beginPath(); c.arc(128, 128, 114, 0, 7); c.fill(); c.translate(128, 128); c.rotate(PI / 4); c.fillStyle = "#fff"; c.fillRect(-70, -16, 84, 32); c.beginPath(); c.moveTo(4, -50); c.lineTo(76, 0); c.lineTo(4, 50); c.fill(); }, own), transparent: true, alphaTest: 0.5 });
  ROUNDS.forEach(({ x, z, r, out }, i) => {
    const s = i ? track.STREETS[1][0] - 4 : track.STREETS[3][0] - 4, e = spotAt(s), turn = atan2(e.x - x, e.z - z), y = ground(x, z), m = at(x, y, z, turn), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
    b.add(iron, box(0.09, 2, 0.09), on(0, 1.2, r - 0.5)); flat.add(keep, new THREE.CircleGeometry(0.85, 28), on(0, 2.5, r - 0.42));
    const board = std({ side: THREE.DoubleSide, map: painted(1024, 256, (c) => { c.fillStyle = i ? "#b5532c" : "#1b2a4a"; c.fillRect(0, 0, 1024, 256); c.fillStyle = "#ffd54a"; text(c, "GIRO DI BOA", 512, 84, "900 104px system-ui, sans-serif", 960); c.fillStyle = "#fff3da"; text(c, i ? "CAMPI DA TENNIS" : "PIAZZA CARBONAIA", 512, 190, "800 66px system-ui, sans-serif", 960); }, own) });
    // Sta oltre il bordo dello slargo, di fronte a chi arriva.
    flat.add(board, new THREE.PlaneGeometry(9, 2.25), on(0, 3.6, -out - 1.6)); for (const o of [-4, 4]) b.add(iron, box(0.14, 5, 0.14), on(o, 2.2, -out - 1.75));
  });

  // --- I campi da tennis, in terra rossa ---
  { const edge = spotAt(track.STREETS[1][0] + 50), y = ground(edge.x, edge.z) + 0.15, turn = -0.035, net = std({ color: "#f4f1e8", transparent: true, opacity: 0.5, side: THREE.DoubleSide }), mesh = std({ color: "#3f6b4b", transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    const clay = std({ map: painted(512, 1024, (c) => {
      c.fillStyle = "#c8683f"; c.fillRect(0, 0, 512, 1024);
      for (let i = 0; i < 5000; i++) { c.fillStyle = i % 2 ? "rgba(255,190,150,.12)" : "rgba(90,30,10,.1)"; c.fillRect((i * 97.3) % 512, (i * 53.7) % 1024, 5, 2); }
      // Le righe vere: 23,77 per 10,97, in un campo di 17,4 per 34,4.
      const u = (v: number) => 256 + v * 29.4, w = (v: number) => 512 + v * 29.8, line = (a: number, e: number, f: number, g: number) => { c.beginPath(); c.moveTo(u(a), w(e)); c.lineTo(u(f), w(g)); c.stroke(); };
      c.strokeStyle = "#fbf6ea"; c.lineWidth = 3;
      for (const o of [-5.485, -4.115, 4.115, 5.485]) line(o, -11.885, o, 11.885); for (const o of [-11.885, 11.885]) line(-5.485, o, 5.485, o); for (const o of [-6.4, 6.4]) line(-4.115, o, 4.115, o); line(0, -6.4, 0, 6.4);
    }, own) });
    for (const [x, z] of COURTS) {
      const m = at(x, y, z, turn), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
      b.add(stone, box(17.6, 14, 34.6), on(0, -7.05, 0)); flat.add(clay, new THREE.PlaneGeometry(17.4, 34.4).rotateX(-PI / 2), on(0, 0.02, 0));
      flat.add(net, box(12.6, 0.9, 0.03), on(0, 0.5, 0)); b.add(pale, box(12.6, 0.07, 0.06), on(0, 0.97, 0)); for (const o of [-6.3, 6.3]) b.add(iron, box(0.1, 1.05, 0.1), on(o, 0.5, 0));
      for (const o of [-17.3, 17.3]) { flat.add(mesh, new THREE.PlaneGeometry(17.5, 3.2), on(0, 1.6, o)); b.add(iron, box(17.5, 0.06, 0.06), on(0, 3.2, o)); for (let k = 0; k < 5; k++) b.add(iron, box(0.08, 3.2, 0.08), on(-8.7 + k * 4.35, 1.6, o)); }
      const o = x < 525 ? -8.75 : 8.75; flat.add(mesh, new THREE.PlaneGeometry(34.6, 3.2).rotateY(PI / 2), on(o, 1.6, 0)); b.add(iron, box(0.06, 0.06, 34.6), on(o, 3.2, 0)); for (let k = 0; k < 9; k++) b.add(iron, box(0.08, 3.2, 0.08), on(o, 1.6, -17.3 + k * 4.325));
      for (let k = 0; k < 5; k++) b.add(felt, new THREE.SphereGeometry(0.07, 8, 6), on(-5 + k * 2.3, 0.1, 9 - floor(k * 3.7)));
    } }
  return trees;
}
