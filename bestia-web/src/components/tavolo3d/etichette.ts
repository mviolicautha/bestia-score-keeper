/**
 * Dove mettere nome e saldo di ogni giocatore: vicino alla sua testa, senza coprire volti, cartello del piatto e altre
 * etichette. Tutto in pixel dello schermo.
 */
export interface Box { x0: number; y0: number; x1: number; y1: number }
/** Un viso sullo schermo: centro, raggio, e altezza di quello che ha in testa sopra il centro. */
export interface Head { x: number; y: number; r: number; tall: number }
/** Il tavolo inquadrato da un punto della camera (che si muove piano): `heads` nell'ordine dei giocatori, null se non si vede. */
export interface Shot { heads: readonly (Head | null)[]; sign: Box }
interface Size { w: number; h: number }
export interface Offset { dx: number; dy: number }

const boxAt = (x: number, y: number, { w, h }: Size): Box => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
export const faceBox = ({ x, y, r }: Head): Box => ({ x0: x - r * 0.8, y0: y - r, x1: x + r * 0.8, y1: y + r });
/** Quanto è lontano un punto da una testa, cappello compreso: di lato conta metà, perché le etichette sono larghe. */
const reach = (x: number, y: number, h: Head) => Math.hypot((x - h.x) / 2, y - Math.min(h.y, Math.max(h.y - h.tall, y)));
const GAP = 3;

/**
 * Spostamento del centro di ogni etichetta dal centro del viso. Ognuna sceglie il posto migliore tra quelli attorno alla
 * testa, qualche giro di seguito perché dipende da dove si sono messe le altre. `before`: a parità resta dov'era.
 * `taken`: zone dello schermo già occupate (pulsanti, etichetta di chi guarda).
 */
export function placeLabels(shots: readonly Shot[], sizes: readonly Size[], frame: Size, before: readonly (Offset | undefined)[] = [], taken: readonly Box[] = []): (Offset | null)[] {
  /** Quanto è scomodo un posto senza guardare le altre etichette. */
  const alone = (i: number, o: Offset) => {
    const area = sizes[i].w * sizes[i].h;
    let sum = 0;
    for (const { heads, sign } of shots) {
      const own = heads[i];
      if (!own) continue;
      const x = own.x + o.dx, y = own.y + o.dy, box = boxAt(x, y, sizes[i]);
      const inside = overlap(box, { x0: 2, y0: 2, x1: frame.w - 2, y1: frame.h - 2 });
      sum += 60 * (1 - inside / area) + (40 * overlap(box, sign)) / area;
      for (const t of taken) sum += (40 * overlap(box, t)) / area;
      const near = reach(x, y, own);
      heads.forEach((h, j) => {
        if (!h) return;
        sum += (40 * overlap(box, faceBox(h))) / area;
        if (j === i) return;
        // Cappello e petto degli altri si possono coprire, meglio di no; e l'etichetta deve essere chiaramente di chi è.
        sum += (5 * overlap(box, { x0: h.x - h.r, y0: h.y - h.tall, x1: h.x + h.r, y1: h.y + 3 * h.r })) / area;
        if (reach(x, y, h) < near) sum += 4;
      });
      // Vicino alla testa: meglio sopra, o dalla parte esterna del tavolo; sotto il mento solo se serve.
      const inward = o.dx * (frame.w / 2 - own.x) > 0 ? Math.abs(o.dx) / sizes[i].w : 0;
      sum += Math.hypot(o.dx, o.dy) / sizes[i].h * 0.5 + 3 * inward + (o.dy > own.r ? 2 : 0);
    }
    return sum / shots.length - (o === before[i] ? 0.4 : 0);
  };
  /** Quanto copre le altre etichette, messe come in `out`. */
  const clash = (i: number, o: Offset, out: readonly (Offset | null)[]) => {
    let sum = 0;
    for (const { heads } of shots) {
      const own = heads[i];
      if (!own) continue;
      const box = boxAt(own.x + o.dx, own.y + o.dy, sizes[i]);
      out.forEach((other, j) => {
        const h = heads[j];
        if (other && h && j !== i) sum += overlap(box, boxAt(h.x + other.dx, h.y + other.dy, { w: sizes[j].w + GAP, h: sizes[j].h + GAP }));
      });
    }
    return (60 * sum) / (sizes[i].w * sizes[i].h * shots.length);
  };

  /** I posti possibili di ogni etichetta, dal più comodo. */
  const spots = sizes.map((s, i) => {
    const h = shots[0].heads[i], was = before[i];
    // Senza misure (tavolo nascosto dalla pagina) si riprova quando torna visibile.
    if (!h || !s.h) return [];
    const side = h.r + GAP + s.w / 2, top = Math.max(h.r, h.tall) + GAP + s.h / 2, bottom = h.r + GAP + s.h / 2;
    const list: Offset[] = [{ dx: 0, dy: -top }];
    // Se la testa si vede, l'etichetta non esce di lato; se è fuori (chi guarda dal suo posto si deve voltare) la segue.
    const seen = h.x > 0 && h.x < frame.w, inside = (dx: number) => (seen ? Math.max(s.w / 2 + 2, Math.min(frame.w - s.w / 2 - 2, h.x + dx)) - h.x : dx);
    if (was) list.push(was);
    for (const k of [0, -0.33, 0.33, -0.66, 0.66, -1, 1])
      for (let dy = -top - s.h * 1.5; dy <= bottom + s.h * 1.5; dy += s.h / 4) list.push({ dx: inside(k * side), dy });
    return list.map((o) => ({ o, cost: alone(i, o) })).sort((a, b) => a.cost - b.cost);
  });

  // Conta anche chi sceglie per primo: si prova dai due capi del giro, dal fondo e dal davanti, e si tiene il meglio.
  const turns = sizes.map((_, i) => i), y = (i: number) => shots[0].heads[i]?.y ?? 0;
  let best: (Offset | null)[] = [], least = Infinity;
  for (const order of [turns, [...turns].reverse(), [...turns].sort((a, b) => y(a) - y(b)), [...turns].sort((a, b) => y(b) - y(a))]) {
    const out: (Offset | null)[] = sizes.map(() => null), costs = sizes.map(() => 0);
    for (let round = 0; round < 4; round++)
      for (const i of order) {
        costs[i] = Infinity;
        for (const { o, cost } of spots[i]) {
          if (cost >= costs[i]) break;
          const c = cost + clash(i, o, out);
          if (c < costs[i]) { costs[i] = c; out[i] = o; }
        }
      }
    const total = costs.reduce((a, c) => a + (c < Infinity ? c : 0), 0);
    if (total < least) { least = total; best = out; }
  }
  return best;
}
