/** Quello che arriva da tastiera, mouse e dita, tradotto in quello che il giocatore vuole fare. */
import { ARSENAL, type WeaponId } from "./armi";
import { clamp, turnOf } from "./arena";
import type { Intent, World } from "./mondo";

/** Radianti per pixel. */
const MOUSE = 0.0023, FINGER = 0.0062;
export const SPEEDS = { lenta: 0.6, media: 1, veloce: 1.6 } as const;
export type Speed = keyof typeof SPEEDS;

const WAYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export class Controls {
  private speed: number = SPEEDS.media;
  /** La levetta: a destra e in avanti, da -1 a 1. */
  private stick: [number, number] = [0, 0];
  private fire = false;
  /** Un tocco più breve di un fotogramma: vale comunque un colpo. */
  private tap = false;
  private yaw: number;
  private pitch = 0;
  private readonly down = new Set<string>();
  private rolls = false;
  private reloads = false;
  private swaps: WeaponId | null = null;
  private uses = false;
  private hand = false;
  /** Come era girata la macchina, e da quanto non si guarda attorno. */
  private car: number | null = null;
  private idle = 0;
  constructor(private readonly world: World) {
    this.yaw = world.me.yaw;
  }
  look(dx: number, dy: number, finger: boolean) {
    // Con il dito, sopra qualcuno la mira rallenta: se no scappa via.
    const k = (finger ? FINGER * (this.world.target || this.world.onFolk ? 0.55 : 1) : MOUSE) * this.speed;
    if (Math.abs(dx) + Math.abs(dy) > 1) this.idle = 0;
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch - dy * k, -1.1, 0.9);
  }
  /** Dà un tasto; dice se serve al gioco. `held`: è solo la ripetizione di un tasto già giù. */
  key(code: string, on: boolean, held = false): boolean {
    if (held) return code in WAYS || code === "Space";
    if (code === "Space") this.hand = on;
    if (code in WAYS) { if (on) this.down.add(code); else this.down.delete(code); return true; }
    if (!on) return false;
    if (code === "Space" || code === "ShiftLeft") this.roll();
    else if (code === "KeyE") this.use();
    else if (code === "KeyR") this.reload();
    else if (/^Digit[1-4]$/.test(code)) this.swap(ARSENAL[Number(code.at(-1)) - 1]);
    else if (code === "KeyQ") this.cycle(1);
    else return false;
    return true;
  }
  setSpeed(k: number) { this.speed = k; }
  lean(right: number, ahead: number) { this.stick = [right, ahead]; }
  trigger(on: boolean) { this.fire = on; if (on) this.tap = true; }
  roll() { this.rolls = true; }
  /** Il freno a mano, finché si tiene. */
  brake(on: boolean) { this.hand = on; }
  /** Fa quello che si può fare qui: salire, scendere, prendere un lavoro. */
  use() { this.uses = true; }
  /** Se dall'ultima volta si è chiesto di farlo. */
  used(): boolean { const u = this.uses; this.uses = false; return u; }
  /** Al volante la camera gira con la macchina, e dopo un po' che non si guarda altrove le torna dietro. */
  ride(heading: number | null, dt: number) {
    if (heading === null) { this.car = null; return; }
    if (this.car === null) this.idle = 9; else this.yaw += turnOf(heading - this.car);
    this.car = heading;
    if ((this.idle += dt) < 1.2) return;
    const k = 1 - Math.exp(-3.2 * dt);
    this.yaw += turnOf(heading - this.yaw) * k;
    this.pitch += (-0.17 - this.pitch) * k;
  }
  reload() { this.reloads = true; }
  swap(id: WeaponId) { this.swaps = id; }
  /** L'arma dopo, tra quelle che ha. */
  cycle(by: 1 | -1) {
    const has = ARSENAL.filter((id) => this.world.me.bag[id]);
    this.swaps = has[(has.indexOf(this.world.me.weapon) + by + has.length) % has.length];
  }
  /** Lascia tutto: in pausa, o se la finestra perde il fuoco. */
  release() {
    this.down.clear();
    this.fire = this.tap = this.hand = this.uses = false;
    this.stick = [0, 0];
  }
  /** Rientrando in campo si guarda verso il centro. */
  face(yaw: number) { this.yaw = yaw; this.pitch = 0; }

  /** Dall'ultimo fotogramma a adesso: tocco, capriola, ricarica e cambio valgono una volta. */
  intent(): Intent {
    let [right, ahead] = this.stick;
    for (const code of this.down) { right += WAYS[code][0]; ahead += WAYS[code][1]; }
    const out: Intent = { right, ahead, yaw: this.yaw, pitch: this.pitch, fire: this.fire || this.tap, reload: this.reloads, roll: this.rolls, swap: this.swaps, hand: this.hand };
    this.rolls = this.reloads = this.tap = false;
    this.swaps = null;
    return out;
  }
}
