/** I piccioni delle piazze: beccano per terra, e se si corre in mezzo o si spara partono tutti insieme, fanno un giro e tornano. */
import { CAMUCIA } from "@/sparatutto/mappe/camucia";
import { clamp, turnOf } from "@/sparatutto/arena";

const { sin, cos, hypot, atan2, PI, max } = Math;
export interface Bird { x: number; y: number; z: number; yaw: number; /** Battito d'ali: 0 chiuse. */ flap: number; /** Becca. */ peck: number; flying: boolean; flock: number; left: number; spin: number; high: number }
/** Dove stanno, quanti sono e quanto si allargano. */
export const FLOCKS = [{ x: -573, z: 50, n: 16, r: 5 }, { x: -943, z: 8, n: 8, r: 4 }, { x: -527, z: -25, n: 8, r: 3.5 }, { x: -14, z: 6, n: 12, r: 7 }] as const;
const SCARE = 4.2;

export class Birds {
  readonly list: Bird[] = [];
  constructor(private readonly random: () => number) {
    FLOCKS.forEach(({ x, z, n, r }, flock) => {
      for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
        const a = random() * PI * 2, d = Math.sqrt(random()) * r, bx = x + sin(a) * d, bz = z + cos(a) * d;
        if (CAMUCIA.blocked(bx, bz, 0.15)) continue;
        i++;
        this.list.push({ x: bx, y: 0, z: bz, yaw: random() * 6.28, flap: 0, peck: random() * 9, flying: false, flock, left: 0, spin: random() < 0.5 ? 1 : -1, high: 7 + random() * 6 });
      }
    });
  }
  /** Chi sta entro `reach` prende il volo, e si porta dietro il suo stormo. Dice se qualcuno è partito. */
  scare(x: number, z: number, reach: number): boolean {
    const off = new Set(this.list.filter((b) => !b.flying && hypot(b.x - x, b.z - z) < reach).map((b) => b.flock));
    for (const b of this.list) if (!b.flying && off.has(b.flock)) { b.flying = true; b.left = 6 + this.random() * 5; b.yaw = atan2(b.x - x, b.z - z) + (this.random() - 0.5) * 1.6; b.flap = this.random() * 6; }
    return off.size > 0;
  }
  /** `y` è quanto stanno sopra al suolo. Dice dove qualcuno ha preso il volo. */
  step(dt: number, near: readonly { x: number; z: number; v: number }[]): { x: number; z: number } | null {
    let up: { x: number; z: number } | null = null;
    for (const p of near) if (p.v > 1.6 && this.scare(p.x, p.z, p.v > 6 ? SCARE * 1.7 : SCARE)) up = p;
    for (const b of this.list) {
      if (!b.flying) {
        b.peck += dt;
        // Due passetti ogni tanto.
        if (b.peck % 3.4 < dt) b.yaw += (this.random() - 0.5) * 2.4;
        if (b.peck % 3.4 < 0.5) { const x = b.x + sin(b.yaw) * 0.5 * dt, z = b.z + cos(b.yaw) * 0.5 * dt, f = FLOCKS[b.flock]; if (hypot(x - f.x, z - f.z) < f.r && !CAMUCIA.blocked(x, z, 0.12)) { b.x = x; b.z = z; } else b.yaw += PI; }
        continue;
      }
      b.left -= dt;
      const f = FLOCKS[b.flock], dx = f.x - b.x, dz = f.z - b.z, d = hypot(dx, dz), landing = b.left <= 0;
      b.flap += dt * (landing ? 16 : 24);
      // In tondo sopra alla piazza; poi giù, verso casa.
      const want = landing ? atan2(dx, dz) : atan2(dx, dz) + b.spin * (d < 9 ? 1.9 : d < 16 ? 1.3 : 0.5);
      b.yaw = turnOf(b.yaw + clamp(turnOf(want - b.yaw), -2.6 * dt, 2.6 * dt));
      const v = landing ? clamp(d, 1.5, 7) : 8;
      b.x += sin(b.yaw) * v * dt; b.z += cos(b.yaw) * v * dt;
      b.y = max(0, b.y + (landing ? clamp((d < 3.5 ? 0 : d * 0.55) - b.y, -3.2, 2) : clamp(b.high - b.y, -3, 5.5)) * dt);
      if (landing && b.y < 0.08 && d < f.r) { if (near.some((p) => hypot(p.x - b.x, p.z - b.z) < SCARE + 1)) { b.left = 4; continue; } if (CAMUCIA.blocked(b.x, b.z, 0.12)) continue; b.flying = false; b.y = 0; b.peck = this.random() * 3; }
    }
    return up;
  }
}
