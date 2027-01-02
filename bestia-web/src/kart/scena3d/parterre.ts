/**
 * Quello che c'è solo al Parterre di Cortona. Com'è fatto viene dalle foto e dagli articoli su ValdichianaOggi e Arezzo24:
 * il monumento ai Caduti di Delfo Paoletti (1925), la fontana dei delfini di Ignazio Lucibello (1954), la colomba della pace
 * di John Kehoe (1994), l'Alberone, l'obelisco di Garibaldi in piazza Carbonaia (1894). Chiome, muro dello spiazzo e campi da
 * tennis stanno dove li danno la foto aerea e OpenStreetMap. Di inventato c'è il secondo giro di boa.
 */
import * as THREE from "three";
import { at, box, lathe, painted } from "@/sparatutto/scena3d/batch";
import * as far from "../parterre/dintorni";
import * as town from "../parterre/paese";
import { TRACKS } from "../piste";
import type { Kit, Place } from "./citta";

const { PI, atan2, cos, floor, hypot, sin } = Math;
/** Il monumento, la fontana e i due campi da tennis, dove stanno su OpenStreetMap; la colomba e l'Alberone, all'incirca. */
const MONUMENT = [-325.4, -231.5] as const, FOUNTAIN = [-285.8, -223.6] as const, COURTS = [[516.6, 253.6], [534.3, 254.2]] as const, DOVE = 92, CEDAR = 664;
/** Dove un albero della foto finirebbe nella vasca o sul monumento. */
const occupied = (x: number, z: number) => hypot(x - FOUNTAIN[0], z - FOUNTAIN[1]) < 7.5 || hypot(x - MONUMENT[0], z - MONUMENT[1]) < 4.5;
/** Il muro di sostegno attorno allo spiazzo della fontana. */
const WALL = [[-339.9, -238.3], [-312.5, -207.4], [-304.7, -201.2], [-296.6, -196.8], [-289.3, -194.4], [-282.1, -193.2], [-272.9, -193.7], [-265.5, -196.6], [-259, -201.8], [-253.3, -202.5], [-248.1, -204.6], [-244.2, -207.3], [-240.9, -211.2], [-239, -215.2]] as const;
/** Lo spiazzo: il muro, chiuso dal viale. */
const RONDO: readonly (readonly [number, number])[] = [...WALL, [-242, -224.5], [-263.4, -239.4], [-284.5, -246.9], [-302.6, -247.3], [-333, -244.3]];

const open = (clear: Kit["clear"], x: number, z: number, m: number) => clear(x, z, m) && hypot(x - MONUMENT[0], z - MONUMENT[1]) > 7 && hypot(x - FOUNTAIN[0], z - FOUNTAIN[1]) > 10;
/** Gli alberi del viale: x, z, quanto sono grandi (3 è l'Alberone). */
const rows = (clear: Kit["clear"]): (readonly number[])[] => { const big = TRACKS.parterre.track.spotAt(CEDAR, -10.6); return [...town.CROWNS.filter(([x, z]) => open(clear, x, z, 1.6) && hypot(x - big.x, z - big.z) > 8), [big.x, big.z, 3]]; };

function scenery({ own, b, flat, std, track, clear }: Kit) {
  const { LAP, ROUNDS, ground, spotAt } = track, trees = rows(clear);
  const stone = std({ color: "#cfc3ab", roughness: 0.85 }), pale = std({ color: "#e9e1cf", roughness: 0.7 }), bronze = std({ color: "#4d5f4c", metalness: 0.5, roughness: 0.5 }), iron = std({ color: "#3a3d40", metalness: 0.6, roughness: 0.45 });
  const text = (c: CanvasRenderingContext2D, t: string, x: number, y: number, font: string, wide: number) => { c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, x, y, wide); };

  // --- Le chiome del viale, le panchine di pietra e il muro dello spiazzo ---
  const bench = (s: number, d: number) => {
    const q = spotAt(s, d); if (!open(clear, q.x, q.z, 1.4) || trees.some(([x, z]) => hypot(x - q.x, z - q.z) < 1.9)) return;
    const m = at(q.x, ground(q.x, q.z), q.z, q.yaw), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
    b.add(stone, box(0.55, 0.16, 2.3), on(0, 0.48, 0)); for (const o of [-0.8, 0.8]) b.add(stone, box(0.45, 0.42, 0.3), on(0, 0.2, o));
  };
  for (let s = 9; s < LAP; s += 27) if (spotAt(s).left < 6.6) bench(s, 8.6);
  bench(CEDAR, -8.2);
  WALL.forEach(([x0, z0], i) => {
    const e = WALL[i + 1]; if (!e) return;
    const l = hypot(e[0] - x0, e[1] - z0), m = Math.ceil(l / 3);
    for (let k = 0; k < m; k++) { const u = (k + 0.5) / m, x = x0 + (e[0] - x0) * u, z = z0 + (e[1] - z0) * u, y = ground(x, z), yaw = atan2(e[0] - x0, e[1] - z0); b.add(stone, box(0.45, 2.6, l / m + 0.05), at(x, y - 0.6, z, yaw)); b.add(pale, box(0.6, 0.1, l / m + 0.05), at(x, y + 0.75, z, yaw)); }
  });

  // --- La fontana dei delfini: vasca, basamento di travertino, due putti a testa in giù avvolti dai delfini e in mezzo la conchiglia ---
  const verdigris = std({ color: "#5b6f62", metalness: 0.35, roughness: 0.55 }), travertine = std({ color: "#cdb083", roughness: 0.75 }), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const pipe = (r: number, ...p: THREE.Vector3[]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 16, r, 8);
  { const [x, z] = FOUNTAIN, y = ground(x, z), e = spotAt(track.locate(x, z).s), water = std({ color: "#7f9a4e", roughness: 0.1, metalness: 0.15 }), spray = std({ color: "#f2fbff", transparent: true, opacity: 0.6 }), m = at(x, y, z, atan2(e.x - x, e.z - z)), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v));
    b.add(pale, lathe([[4.7, -1], [5.3, -1], [5.3, 0.55], [5.5, 0.62], [5.5, 0.75], [4.7, 0.75], [4.7, 0]], 44), on(0, 0, 0));
    flat.add(water, new THREE.CylinderGeometry(4.75, 4.75, 0.05, 44), on(0, 0.52, 0));
    b.add(travertine, box(3.3, 1.5, 1.5), on(0, 1, 0)); b.add(travertine, box(3.7, 0.2, 1.9), on(0, 1.72, 0)); b.add(travertine, box(4, 0.24, 2.2), on(0, 1.92, 0)); b.add(travertine, box(3.5, 0.18, 1.7), on(0, 2.12, 0));
    for (const k of [-1, 1]) {
      const g = (v: THREE.BufferGeometry) => b.add(verdigris, v, on(k * 1.08, 2.2, 0, k > 0 ? 0 : PI));
      // Il delfino: la testa in basso, il corpo che sale girando.
      g(pipe(0.3, V(0.5, 0.28, 0.5), V(0.1, 0.42, 0.55), V(-0.38, 0.75, 0.2), V(-0.2, 1.1, -0.38), V(0.3, 1.4, -0.2), V(0.25, 1.7, 0.25), V(-0.15, 1.9, 0.2)));
      g(new THREE.SphereGeometry(0.42, 14, 10).scale(1.25, 0.85, 1).translate(0.42, 0.34, 0.45)); g(new THREE.ConeGeometry(0.34, 0.75, 4).scale(1, 1, 0.25).rotateZ(-1).translate(-0.35, 2, 0.2)); g(new THREE.CylinderGeometry(0.75, 0.85, 0.25, 9).translate(0, 0.1, 0));
      // Il putto: testa e braccia giù, le gambe per aria.
      g(new THREE.SphereGeometry(0.24, 12, 10).translate(-0.1, 0.85, 0.5)); g(new THREE.SphereGeometry(0.34, 12, 10).scale(0.9, 1.5, 0.85).translate(0.02, 1.5, 0.08));
      g(pipe(0.15, V(-0.1, 1.85, 0), V(-0.3, 2.3, 0.05), V(-0.12, 2.7, 0.1), V(-0.2, 3.1, 0.15))); g(pipe(0.15, V(0.12, 1.85, 0.05), V(0.3, 2.35, -0.05), V(0.38, 2.8, -0.1), V(0.3, 3.2, -0.02)));
      for (const q of [0, 1]) g(pipe(0.09, V(q * 0.4 - 0.2, 1.2, 0.3), V(q * 0.7 - 0.35, 0.85, 0.6), V(q * 0.5 - 0.1, 0.5, 0.72)));
    }
    // La conchiglia, a spicchi.
    for (const o of [1, -1]) for (let i = -4; i <= 4; i++) { const a = i * 0.27; b.add(verdigris, new THREE.ConeGeometry(0.15, 1.05, 6).rotateX(PI).translate(0, 0.55, 0), on(0, 2.35, o * 0.15, o > 0 ? 0 : PI, 0.3, -a)); }
    b.add(verdigris, new THREE.SphereGeometry(0.75, 16, 8, 0, PI * 2, PI / 2, PI / 2).scale(1, 0.35, 0.9), on(0, 2.45, 0));
    for (let i = 0; i < 22; i++) { const a = (i / 22) * PI * 2, c0 = [sin(a) * 1.9, cos(a) * 1] as const; flat.add(spray, pipe(0.022, V(c0[0], 1.75, c0[1]), V(c0[0] + sin(a) * 1, 1.6, c0[1] + cos(a) * 1.2), V(c0[0] + sin(a) * 2, 0.55, c0[1] + cos(a) * 2.6)), on(0, 0, 0)); }
    flat.add(spray, new THREE.CylinderGeometry(0.02, 0.05, 2.6, 6), on(0, 4, 0)); }

  // --- Il monumento ai Caduti: granito rosa di Baveno, e sopra l'angelo che sostiene il soldato che muore ---
  { const [x, z] = MONUMENT, y = ground(x, z), e = spotAt(track.locate(x, z).s), m = at(x, y, z, atan2(e.x - x, e.z - z)), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v)), granite = std({ color: "#c2a79b", roughness: 0.7, flatShading: true }), bronze3 = std({ color: "#4b4a3a", metalness: 0.5, roughness: 0.5 }), g = (v: THREE.BufferGeometry) => b.add(bronze3, v, on(0, 5.25, 0));
    for (const [w, h, up] of [[4.6, 0.7, 0], [3.9, 0.35, 0.5], [3, 0.5, 0.9]]) b.add(granite, box(w, h, w * 0.9), on(0, up, 0));
    b.add(granite, new THREE.CylinderGeometry(1.62, 1.8, 2.8, 4).rotateY(PI / 4), on(0, 2.5, 0)); b.add(granite, box(2.7, 0.22, 2.7), on(0, 3.98, 0)); b.add(granite, box(3, 0.28, 3), on(0, 4.22, 0)); b.add(granite, new THREE.IcosahedronGeometry(1.25, 1).scale(1, 0.55, 1), on(0, 4.55, 0));
    const words = std({ transparent: true, map: painted(512, 512, (c) => { c.clearRect(0, 0, 512, 512); c.fillStyle = "#4a332a"; ["AI", "SEICENTO CORTONESI", "CADUTI", "NELLA GUERRA", "MCMXV · MCMXVIII"].forEach((t, i) => text(c, t, 256, 70 + i * 86, `700 ${i === 4 ? 36 : 46}px Georgia, serif`, 480)); }, own) });
    flat.add(words, new THREE.PlaneGeometry(2, 2), on(0, 2.55, 1.245, 0, -0.045));
    // L'angelo, in piedi, con le ali alte.
    g(new THREE.CylinderGeometry(0.3, 0.52, 1.7, 9).translate(0, 0.75, -0.15)); g(new THREE.SphereGeometry(0.4, 12, 10).scale(1, 1.25, 0.75).translate(0, 1.85, -0.12)); g(new THREE.SphereGeometry(0.22, 12, 10).translate(0.05, 2.55, -0.05));
    for (const k of [-1, 1]) { for (let i = 0; i < 5; i++) g(new THREE.SphereGeometry(0.2, 8, 6).scale(0.8, 4.2 - i * 0.45, 0.35).rotateZ(-k * (0.28 + i * 0.2)).translate(k * (0.55 + i * 0.13), 2.35 - i * 0.18, -0.42)); g(pipe(0.11, V(k * 0.38, 2.15, 0), V(k * 0.5, 1.75, 0.3), V(k * 0.18, 1.5, 0.5))); }
    // Il soldato, che gli si abbandona addosso.
    g(pipe(0.27, V(0.05, 1.75, 0.35), V(-0.1, 1.35, 0.42), V(-0.12, 0.95, 0.38))); g(new THREE.SphereGeometry(0.21, 12, 10).translate(0.28, 2.05, 0.38));
    g(pipe(0.15, V(-0.2, 0.95, 0.38), V(-0.38, 0.5, 0.6), V(-0.3, 0, 0.5))); g(pipe(0.15, V(0, 0.95, 0.38), V(0.22, 0.5, 0.62), V(0.3, 0, 0.45))); g(pipe(0.09, V(0.3, 1.75, 0.4), V(0.62, 1.3, 0.5), V(0.66, 0.85, 0.45))); }

  // --- La colomba della pace, poco oltre la fontana sulla destra ---
  { const p = spotAt(DOVE, 12), m = at(p.x, ground(p.x, p.z), p.z, p.yaw - PI / 2), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v)), white = std({ color: "#f1ece0", roughness: 0.6 });
    b.add(stone, box(1.3, 1.5, 1.3), on(0, 0.6, 0)); b.add(white, new THREE.SphereGeometry(0.42, 14, 10).scale(1.5, 0.85, 0.8), on(0, 1.85, 0, 0, 0, 0.35)); b.add(white, new THREE.SphereGeometry(0.23, 12, 10), on(0.58, 2.2, 0)); b.add(white, new THREE.ConeGeometry(0.08, 0.25, 6).rotateZ(-PI / 2), on(0.84, 2.18, 0));
    for (const k of [-1, 1]) b.add(white, new THREE.SphereGeometry(0.5, 10, 8).scale(0.75, 1.5, 0.16), on(-0.1, 2.45, k * 0.38, 0, k * 0.4, 0.3)); b.add(white, new THREE.ConeGeometry(0.34, 0.8, 5).scale(1, 1, 0.3).rotateZ(-PI / 2), on(-0.8, 1.6, 0, 0, 0, 0.2)); }

  // --- Prima boa: l'obelisco di Garibaldi, su una base di roccia, con il medaglione di bronzo e in cima la stella d'Italia ---
  { const { x, z, r } = ROUNDS[0], y = ground(x, z) + 0.4, door = spotAt(LAP - 90), turn = atan2(door.x - x, door.z - z), m = at(x, y, z, turn), on = (...v: Parameters<typeof at>) => m.clone().multiply(at(...v)), rocky = std({ color: "#a79b86", roughness: 1, flatShading: true }), marble = std({ color: "#d8cfbd", roughness: 0.8, flatShading: true });
    for (let k = 0; k < 9; k++) { const a = k * 0.698, q = r * 0.34; b.add(rocky, new THREE.IcosahedronGeometry(1.15 + (k % 3) * 0.2, 0).scale(1, 0.8, 1), on(sin(a) * q, 0.35 + (k % 2) * 0.25, cos(a) * q, k, k * 0.7)); }
    b.add(rocky, new THREE.IcosahedronGeometry(1.9, 1).scale(1, 0.95, 1), on(0, 1, 0)); b.add(pale, box(2, 0.3, 2), on(0, 2.75, 0)); b.add(pale, box(1.7, 1.5, 1.7), on(0, 3.6, 0)); b.add(pale, box(2, 0.22, 2), on(0, 4.45, 0));
    b.add(marble, new THREE.CylinderGeometry(0.6, 1.02, 7.2, 4).rotateY(PI / 4), on(0, 8.1, 0)); b.add(marble, new THREE.ConeGeometry(0.6, 0.8, 4).rotateY(PI / 4), on(0, 12.1, 0));
    const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const q = k % 2 ? 0.22 : 0.55, a = k * 0.6283; star.lineTo(sin(a) * q, cos(a) * q); }
    b.add(bronze, new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06), on(0, 12.95, 0));
    for (const k of [0, PI]) { b.add(bronze, new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24).rotateX(PI / 2), on(0, 5.6, 0, k).multiply(at(0, 0, 0.72))); b.add(bronze, new THREE.SphereGeometry(0.3, 12, 10).scale(0.85, 1.1, 0.5), on(0, 5.62, 0, k).multiply(at(0, 0, 0.78))); }
    const plaque = std({ map: painted(512, 256, (c) => { c.fillStyle = "#e9e1cf"; c.fillRect(0, 0, 512, 256); c.fillStyle = "#5b4a35"; text(c, "A GIUSEPPE", 256, 86, "700 64px Georgia, serif", 480); text(c, "GARIBALDI", 256, 168, "700 78px Georgia, serif", 480); }, own) });
    for (const k of [0, PI]) flat.add(plaque, new THREE.PlaneGeometry(1.5, 0.75), on(0, 3.65, 0, k).multiply(at(0, 0, 0.87))); }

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
}

/** In piazza c'è l'asfalto; dal monumento in poi il viale è di ghiaia. */
const { LAP, LINE } = TRACKS.parterre.track, GATE = (LINE.findLastIndex(([x]) => x > -343) * LAP) / LINE.length;
export const PARTERRE: Place = {
  town, far, name: "Parterre", title: "SU E GIÙ PER IL PARTERRE", scenery, trees: rows, gravel: GATE,
  // Un disegno più largo di 4096 punti i telefoni non lo reggono.
  map: { x: -580, z: -400, w: 1180, h: 780, px: 3, cells: 236, cellsZ: 156 }, walk: { wide: 1.7, high: 0.13 }, lane: "#68676b",
  draw(c) { c.fillStyle = "#c8b995"; c.beginPath(); RONDO.forEach(([x, z]) => c.lineTo(x, z)); c.fill(); },
  zebra: [], flags: [34, 60, 540, 566, 860, 2240, 2262], lamp: () => "globi", cars: () => false,
  tree(x, z, i, off, k) {
    if (i >= town.TREES.length) return k > 2 ? "cedro" : "viale";
    return occupied(x, z) ? null : i % 9 === 0 ? "cipresso" : i % 7 === 0 ? "pino" : off < 24 ? "frondoso" : "macchia";
  },
  size: (kind, k, dice) => (kind === "cedro" ? 1.15 : kind === "viale" ? (k > 1 ? 1.28 : 0.98) * (0.94 + dice * 0.14) : (k / 2) * (0.85 + dice * 0.45) * 1.6),
  // Il traguardo è 235 metri più su di quello di Camucia: i campi stanno laggiù, e fin qui arrivano gli olivi.
  bands: [-221, 65],
};
