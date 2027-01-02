/**
 * Un personaggio mosso da un altro telefono. Le sue posizioni arrivano a scatti e con ritardo che cambia: lo si fa vedere
 * un attimo indietro, così tra una e l'altra si muove liscio.
 */
import { clamp, turnOf } from "../arena";
import type { Pose } from "./pacco";

export class Trail {
  private from = "";
  private list: { t: number; p: Pose }[] = [];
  /** Differenza tra il nostro orologio e il suo, nei messaggi più svelti. */
  private shift = 0;
  private gap = 60;
  private late = 0;

  clear() { this.list = []; }
  push(from: string, t: number, p: Pose, now: number) {
    if (from !== this.from) { this.from = from; this.list = []; this.shift = now - t; this.late = 0; }
    const last = this.list.at(-1);
    if (last && t <= last.t) return;
    const off = now - t;
    // Chi è stato fermo a lungo (o ha ricaricato la pagina) ha un altro orologio.
    if (Math.abs(off - this.shift) > 2000) { this.shift = off; this.list = []; }
    this.shift = off < this.shift ? off : this.shift + (off - this.shift) * 0.02;
    this.late += (off - this.shift - this.late) * 0.1;
    if (last) this.gap += (clamp(t - last.t, 16, 1000) - this.gap) * 0.15;
    this.list.push({ t, p });
    if (this.list.length > 30) this.list.shift();
  }
  /** Dov'è adesso; null se non se ne sa niente. */
  at(now: number): Pose | null {
    const { list } = this;
    if (!list.length) return null;
    const t = now - this.shift - clamp(this.gap * 1.3 + this.late * 2, 50, 1100);
    while (list.length > 1 && list[1].t <= t) list.shift();
    const [a, b] = list;
    if (!b || t <= a.t) {
      // Non è ancora arrivato il seguito: va avanti dritto, ma per poco.
      const s = clamp(t - a.t, 0, 200) / 1000;
      return [a.p[0] + a.p[2] * s, a.p[1] + a.p[3] * s, ...a.p.slice(2)];
    }
    if (Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) > 4) return a.p;
    const k = (t - a.t) / (b.t - a.t), out = [...a.p];
    for (const i of [0, 1, 2, 3, 5]) out[i] += (b.p[i] - a.p[i]) * k;
    out[4] += turnOf(b.p[4] - a.p[4]) * k;
    return out;
  }
}
