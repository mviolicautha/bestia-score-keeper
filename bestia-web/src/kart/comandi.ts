/** Tasti e dita, tradotti in quello che chi guida vuole fare. Su ogni schermo, girato come si vuole, i comandi sono gli stessi. */
import { clamp } from "./pista";
import type { Intent, World } from "./mondo";

const WAYS: Record<string, "left" | "right" | "gas" | "brake" | "drift"> = { ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", ArrowUp: "gas", KeyW: "gas", ArrowDown: "brake", KeyS: "brake", Space: "drift", ShiftRight: "drift" };
const USE = ["KeyE", "ShiftLeft", "Enter"];
/** Quanto si sposta il pollice per girare tutto il volante: pixel, non una parte dello schermo, così in verticale e in orizzontale è lo stesso gesto. */
export const REACH = 54;

export class Controls {
  private readonly down = new Set<string>();
  private wheel = 0;
  private fingers = { drift: false, brake: false };
  private uses = false;
  private auto = false;
  constructor(private readonly world: World) {}
  /** Dà un tasto; dice se serve al gioco. */
  key(code: string, on: boolean): boolean {
    if (USE.includes(code)) { if (on) this.uses = true; return true; }
    if (!(code in WAYS)) return false;
    if (on) this.down.add(code); else this.down.delete(code);
    return true;
  }
  /** Con le dita il gas è sempre schiacciato. */
  setAuto(on: boolean) { this.auto = on; }
  /** Il pollice, da -1 a 1. */
  steer(k: number) { this.wheel = clamp(k, -1, 1); }
  press(what: "drift" | "brake", on: boolean) { this.fingers[what] = on; }
  use() { this.uses = true; }
  release() { this.down.clear(); this.wheel = 0; this.fingers = { drift: false, brake: false }; }
  /** Oggetto: vale una volta sola. */
  intent(): Intent {
    const on = (w: string) => [...this.down].some((c) => WAYS[c] === w), drift = on("drift") || this.fingers.drift, brake = on("brake") || this.fingers.brake;
    // Durante il conto alla rovescia, con le dita, il tasto grande dà gas: a tempo giusto si parte a razzo.
    const gas = on("gas") || (this.auto && !brake && (this.world.phase === "via" ? drift : true));
    // Vicino al centro il pollice è più fine.
    const thumb = Math.sign(this.wheel) * Math.abs(this.wheel) ** 1.25;
    const out: Intent = { steer: clamp(thumb + (on("right") ? 1 : 0) - (on("left") ? 1 : 0), -1, 1), gas, brake, drift, use: this.uses };
    this.uses = false;
    return out;
  }
}
