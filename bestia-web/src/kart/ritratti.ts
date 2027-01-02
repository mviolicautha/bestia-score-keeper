/** Le facce della classifica, pronte prima del via: una sola immagine piccola a testa, invece di una pila di livelli grandi da caricare proprio al traguardo. */
import { layersFor, type CharacterConfig } from "@/lib/avatar/catalog";
import { characterCanvas, CROP, freshImage } from "@/lib/reportCard";

const SIDE = 96;
/** Un indirizzo per ognuno, o `null` per chi non ha un personaggio (o se qui non si può disegnare). Una alla volta, per non riempire la memoria. */
export async function portraits(all: readonly (CharacterConfig | null)[]): Promise<(string | null)[]> {
  const out: (string | null)[] = [], [x, y, side] = CROP.head;
  for (const c of all) {
    try {
      const layers = c ? layersFor(c) : [];
      if (!layers.length) { out.push(null); continue; }
      const full = await characterCanvas(layers, freshImage), S = full.width, small = document.createElement("canvas");
      small.width = small.height = SIDE;
      small.getContext("2d")!.drawImage(full, x * S, y * S, side * S, side * S, 0, 0, SIDE, SIDE);
      out.push(small.toDataURL("image/png"));
      full.width = full.height = small.width = small.height = 0;
    } catch {
      out.push(null);
    }
  }
  return out;
}
