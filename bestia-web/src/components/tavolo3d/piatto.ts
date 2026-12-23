/**
 * Quanto c'è nel piatto, scritto in grande sopra le monete: chi guarda la TV decide da lì se giocare. Stessi numeri della
 * vista 2D (la mano in corso e, col piatto diviso, a che mano si è). È sempre girata verso la camera.
 */
import * as THREE from "three";
import { formatCents, type PotSplit } from "@/engine";

const W = 1024, H = 440;
/** Larghezza della scritta sul tavolo, in metri. */
const WIDTH = 1.5;
const COUNT_SECONDS = 0.9;
const noteOf = (split: PotSplit | null | undefined) =>
  split ? `Mano ${split.current + 1}/${split.hands.length} · dopo ${formatCents(split.nextPotCents)}` : "";

export class PotSign {
  readonly mesh: THREE.Mesh;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  private from: number;
  private to: number;
  /** Conto verso il nuovo valore, da 0 a 1. */
  private k = 1;
  private split: PotSplit | null | undefined;
  private drawn = "";
  private widths: number[] = [];
  /** Grandezza rispetto a quella per la TV. */
  size = 1;

  constructor(cents: number, split: PotSplit | null | undefined, y: number) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, (WIDTH * H) / W).translate(0, (WIDTH * H) / W / 2, 0),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false }),
    );
    this.mesh.position.y = y;
    this.mesh.renderOrder = 2;
    const at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
    this.mesh.onBeforeRender = (_r, _s, camera) => {
      this.mesh.matrixWorld.compose(at.setFromMatrixPosition(this.mesh.matrixWorld), camera.getWorldQuaternion(turn), size.setScalar(this.mesh.scale.x));
    };
    this.from = this.to = cents;
    this.split = split;
    this.draw();
  }

  /** Il piatto adesso: la cifra ci arriva contando, o subito. */
  show(cents: number, split?: PotSplit | null, count = true) {
    this.from = this.shown();
    this.to = cents;
    this.split = split;
    this.k = !count || this.from === cents ? 1 : 0;
    this.draw();
  }

  /** Spazio occupato da quello che c'è scritto (metri). */
  get area() {
    const wide = Math.max(...this.widths), top = noteOf(this.split) ? 26 : 122;
    return { w: ((wide / W) * WIDTH) * this.size, h: (((H - top) / W) * WIDTH) * this.size };
  }

  /** Sta ancora contando. */
  get counting() {
    return this.k < 1;
  }
  says(cents: number, split: PotSplit | null | undefined) {
    return this.to === cents && noteOf(this.split) === noteOf(split);
  }

  private shown() {
    return Math.round(this.from + (this.to - this.from) * (1 - (1 - this.k) ** 3));
  }

  update(dt: number) {
    // Un piccolo salto quando cambia, così si nota anche con la coda dell'occhio.
    this.mesh.scale.setScalar(this.size * (1 + 0.16 * Math.sin(Math.PI * this.k)));
    if (this.k >= 1) return;
    this.k = Math.min(1, this.k + dt / COUNT_SECONDS);
    this.draw();
  }

  private draw() {
    const amount = formatCents(this.shown()), note = noteOf(this.split);
    if (this.drawn === amount + note) return;
    this.drawn = amount + note;
    const g = this.canvas.getContext("2d")!;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    g.clearRect(0, 0, W, H);
    g.textAlign = "center";
    g.lineJoin = "round";
    this.widths = [];
    const write = (text: string, y: number, px: number, weight: number, color: string) => {
      g.font = `${weight} ${px}px ${family}`;
      const wide = g.measureText(text).width;
      if (wide > W - 70) g.font = `${weight} ${Math.floor((px * (W - 70)) / wide)}px ${family}`;
      this.widths.push(Math.min(wide, W - 70) + px * 0.16);
      // Contorno scuro: si legge sul panno, sulle monete e sui vestiti.
      g.lineWidth = px * 0.16;
      g.strokeStyle = "rgba(6, 20, 13, .82)";
      g.strokeText(text, W / 2, y);
      g.fillStyle = color;
      g.fillText(text, W / 2, y);
    };
    g.letterSpacing = "16px";
    // Senza la riga sotto, tutto scende vicino alle monete.
    const down = note ? 0 : 96;
    write("PIATTO", 76 + down, 58, 700, "#f4efe0");
    g.letterSpacing = "0px";
    write(amount, 310 + down, 250, 900, "#ffd54a");
    if (note) write(note, 408, 62, 700, "#ffe9a3");
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
