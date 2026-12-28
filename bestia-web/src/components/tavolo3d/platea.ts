/**
 * La platea: chi guarda la partita da fuori sta sulle poltrone rosse in fondo a sinistra, al posto della band, con il suo
 * personaggio e il suo nome. Ognuno tiene la sua poltrona finché resta; quando reagisce lo fa il personaggio, con
 * l'emoji accanto al nome. Tutto costruito nel codice: si scaricano solo i vestiti.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Fan } from "@/lib/fans";
import { brighten } from "./band";
import { Character3D, type Assets, type Look } from "./characters3d";
import { box, Kit, spot } from "./kit";
import { plainLook } from "./look";

/** Poltrone per fila e file; metri fra una poltrona e l'altra, e quanto ogni fila sta più indietro e più in alto. */
const SEATS = 4, ROWS = 3, GAP = 0.6, BACK = 0.8, UP = 0.42;
/** Posti in tutto: oltre, chi arriva aspetta che se ne liberi uno. */
export const PLATEA_SEATS = SEATS * ROWS;
/** Altezza della prima fila da terra, larghezza della gradinata, profondità di un gradino. */
const FLOOR = 0.14, WIDTH = SEATS * GAP + 0.16, FRONT = 0.55;
const PLACE = { z: -3.75, turn: 0.3, size: 0.82, margin: 0.08 };
/** Fin dove arriva la pedana della moto, a sinistra del centro, con un po' d'aria (metri): la platea si ferma prima. */
const MOTO_EDGE = 1.36;
/** Per chi gioca dal telefono: in fondo, dritta davanti, un po' più su perché si veda sopra chi gli siede di fronte. */
const FACING = { y: 0.62, z: -3.3, size: 0.86 };
/** Quanto la pedana continua sotto la prima fila (metri): si vede solo quando è rialzata. */
const SKIRT = 0.75;
/** Quanto resta l'emoji accanto al nome (secondi). */
const EMOJI_SECONDS = 4;

const PAINTS = {
  legno: { color: "#3b2016", roughness: 0.85 },
  ottone: { color: "#d9a53a", roughness: 0.3, metalness: 0.8 },
  velluto: { color: "#a01f31", roughness: 0.95 },
  bordo: { color: "#5e101c", roughness: 0.95 },
} satisfies Record<string, THREE.MeshStandardMaterialParameters>;

/** Dal centro della fila verso fuori: con pochi spettatori non restano tutti da una parte. */
const spotOf = (seat: number) => {
  const row = Math.floor(seat / SEATS), i = [1, 2, 0, 3][seat % SEATS];
  return { x: (i - (SEATS - 1) / 2) * GAP, y: FLOOR + row * UP, z: -row * BACK };
};

/** Il nome che galleggia sopra la testa, sempre rivolto a chi guarda; con una reazione, l'emoji davanti. */
function nameTag() {
  const W = 512, H = 112, canvas = document.createElement("canvas"), g = canvas.getContext("2d")!;
  canvas.width = W;
  canvas.height = H;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }), sprite = new THREE.Sprite(material);
  sprite.scale.set(0.72, (0.72 * H) / W, 1);
  let written = "";
  return {
    sprite,
    write(name: string, emoji: string) {
      if (written === emoji + name) return;
      written = emoji + name;
      g.clearRect(0, 0, W, H);
      const font = (px: number) => `800 ${px}px system-ui, sans-serif`, head = emoji ? 86 : 0, pad = 26;
      g.font = font(62);
      let text = name;
      const room = W - 2 * pad - head;
      while ([...text].length > 1 && g.measureText(text === name ? text : `${text}…`).width > room) text = [...text].slice(0, -1).join("").trimEnd();
      if (text !== name) text += "…";
      const w = g.measureText(text).width + 2 * pad + head, x = (W - w) / 2;
      g.fillStyle = emoji ? "#fff" : "rgba(13,18,32,.82)";
      g.beginPath(); g.roundRect(x, 6, w, H - 12, 34); g.fill();
      g.textBaseline = "middle";
      g.fillStyle = emoji ? "#0d1220" : "#fff";
      g.fillText(text, x + pad + head, H / 2 + 4);
      if (emoji) { g.font = font(70); g.fillText(emoji, x + 16, H / 2 + 6); }
      map.needsUpdate = true;
    },
    dispose() {
      sprite.removeFromParent();
      map.dispose();
      material.dispose();
    },
  };
}

interface Seated {
  fan: Fan;
  seat: number;
  group: THREE.Group;
  tag: ReturnType<typeof nameTag>;
  /** Aspetto chiesto: quello in scena può essere ancora il precedente, finché si scarica. */
  look: string;
  char: Character3D | null;
  own: { dispose: () => void }[];
  emoji: string;
  /** Gesto arrivato prima del personaggio: lo fa appena è vestito. */
  waiting: string;
  /** Secondi che l'emoji resta ancora. */
  left: number;
}

export type Platea = ReturnType<typeof createPlatea>;
/** `environment` la rischiara: la lampada del tavolo fin lì non arriva. */
export function createPlatea(assets: Assets, environment: THREE.Texture | null) {
  const own: { dispose: () => void }[] = [], group = new THREE.Group(), stand = new THREE.Group(), seated = new Map<string, Seated>();
  let closed = false;
  group.add(stand);
  /** Una fila alla volta: quelle dietro compaiono solo quando servono. */
  const rows = Array.from({ length: ROWS }, (_, row) => {
    const kit = new Kit(PAINTS), y = FLOOR + row * UP, z = -row * BACK, depth = FRONT + 0.36;
    kit.add("legno", box(WIDTH, y + SKIRT, depth), spot(0, (y - SKIRT) / 2, z + FRONT - depth / 2));
    kit.add("ottone", box(WIDTH + 0.01, 0.02, 0.02), spot(0, y, z + FRONT));
    for (let i = 0; i < SEATS; i++) {
      const x = (i - (SEATS - 1) / 2) * GAP;
      kit.add("velluto", new RoundedBoxGeometry(0.44, 0.13, 0.46, 3, 0.05), spot(x, y + 0.39, z + 0.02));
      kit.add("velluto", new RoundedBoxGeometry(0.48, 0.72, 0.1, 3, 0.05), spot(x, y + 0.74, z - 0.235, -0.1));
      kit.add("bordo", box(0.42, 0.33, 0.36), spot(x, y + 0.165, z));
    }
    for (let i = 0; i <= SEATS; i++) kit.add("bordo", new RoundedBoxGeometry(0.075, 0.6, 0.42, 2, 0.03), spot((i - SEATS / 2) * GAP, y + 0.3, z - 0.02));
    const g = new THREE.Group();
    g.add(...kit.build(own));
    g.visible = row === 0;
    stand.add(g);
    return g;
  });
  brighten(stand, environment, own);

  const undress = (s: Seated) => {
    s.char?.dispose();
    s.char = null;
    s.own.splice(0).forEach((x) => x.dispose());
  };
  const dress = async (s: Seated, look: Look) => {
    const key = JSON.stringify(look);
    if (s.look === key) return;
    s.look = key;
    let ready = await assets.fit(look);
    if (ready.body === "body_base") ready = { ...ready, body: (await assets.fit(plainLook(s.seat))).body };
    if (closed || s.look !== key || seated.get(s.fan.id) !== s) return;
    undress(s);
    // Le mani sulle ginocchia: davanti non c'è nessun tavolo.
    s.char = new Character3D(assets, ready);
    s.char.seek(s.seat * 1.7);
    s.group.add(s.char.root);
    s.char.update(0);
    brighten(s.char.root, environment, s.own);
    if (s.waiting && s.left > 0) s.char.play(s.waiting);
    s.waiting = "";
  };
  const leave = (s: Seated) => {
    undress(s);
    s.tag.dispose();
    s.group.removeFromParent();
    seated.delete(s.fan.id);
  };

  return {
    group,
    /** Fa sedere chi c'è e alzare chi se n'è andato; gli altri non si spostano. */
    sit(fans: readonly Fan[], lookOf: (f: Fan) => Look) {
      for (const s of [...seated.values()]) if (!fans.some((f) => f.id === s.fan.id)) leave(s);
      for (const fan of fans) {
        let s = seated.get(fan.id);
        if (!s) {
          const taken = new Set([...seated.values()].map((x) => x.seat)), seat = Array.from({ length: PLATEA_SEATS }, (_, i) => i).find((i) => !taken.has(i));
          if (seat === undefined) continue;
          s = { fan, seat, group: new THREE.Group(), tag: nameTag(), look: "", char: null, own: [], emoji: "", waiting: "", left: 0 };
          const { x, y, z } = spotOf(seat);
          s.group.position.set(x, y, z);
          s.tag.sprite.position.y = 1.62;
          s.group.add(s.tag.sprite);
          group.add(s.group);
          seated.set(fan.id, s);
        }
        s.fan = fan;
        s.tag.write(fan.name, s.emoji);
        void dress(s, lookOf(fan));
      }
      const last = Math.max(0, ...[...seated.values()].map((s) => Math.floor(s.seat / SEATS)));
      rows.forEach((r, i) => { r.visible = i <= last; });
    },
    gesture(id: string, clip: string, emoji: string) {
      const s = seated.get(id);
      if (!s) return;
      if (s.char) s.char.play(clip);
      else s.waiting = clip;
      s.emoji = emoji;
      s.left = EMOJI_SECONDS;
      s.tag.write(s.fan.name, emoji);
    },
    /**
     * Tutta a sinistra dell'inquadratura, dove c'è la band: `y` e `z` della camera che guarda da davanti. Se fra il bordo
     * e la pedana della moto c'è poco spazio (schermi stretti) si rimpicciolisce.
     */
    place(y: number, z: number, wide: number) {
      const edge = Math.hypot(y - 0.9, z - PLACE.z) * wide, size = Math.min(PLACE.size, (edge - PLACE.margin - MOTO_EDGE) / WIDTH);
      group.rotation.y = PLACE.turn;
      group.scale.setScalar(size);
      group.position.set((size * WIDTH) / 2 + PLACE.margin - edge, 0, PLACE.z);
    },
    /** Per chi guarda dal suo posto: dall'altra parte della stanza, girata verso di lui. */
    face(room: number) {
      group.scale.setScalar(FACING.size);
      group.rotation.y = room;
      group.position.set(Math.sin(room) * FACING.z, FACING.y, Math.cos(room) * FACING.z);
    },
    update(dt: number) {
      for (const s of seated.values()) {
        if (s.left > 0 && (s.left -= dt) <= 0) s.tag.write(s.fan.name, (s.emoji = ""));
        if (!s.char) continue;
        s.char.update(dt);
        // Sopra il cappello, e se si alza in piedi il nome sale con lui.
        s.tag.sprite.position.y = s.group.worldToLocal(top.set(0, s.char.headY, 0)).y + s.char.tall + 0.16;
      }
    },
    dispose() {
      closed = true;
      for (const s of [...seated.values()]) leave(s);
      group.removeFromParent();
      own.forEach((x) => x.dispose());
    },
  };
}
const top = new THREE.Vector3();
