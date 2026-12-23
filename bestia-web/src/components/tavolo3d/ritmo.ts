/** Quanto si misura prima di decidere (ms). */
const WINDOW = 3000;
/** Tra un fotogramma e l'altro così tanto (ms) non è lentezza: è la finestra coperta, che il browser quasi ferma. */
const ASLEEP = 900;

/**
 * Tiene d'occhio la fluidità: sotto i 24 fotogrammi al secondo chiede di abbassare la qualità (`lower`, false se è già
 * al minimo); se al minimo resta sotto i 15 lo dice, una volta sola (`slow`).
 */
export function createPacer(lower: () => boolean, slow: () => void) {
  let from = 0, start = 0, last = 0, frames = 0, told = false;
  return {
    /** Per `ms` i fotogrammi non contano: caricamenti, disegni preparati per la prima volta, scheda appena riaperta. */
    ignore(now: number, ms: number) {
      from = Math.max(from, now + ms);
      frames = 0;
    },
    frame(now: number) {
      const gap = now - last;
      last = now;
      if (now < from) return;
      if (gap > ASLEEP) frames = 0;
      if (frames++ === 0) start = now;
      const span = now - start;
      if (span < WINDOW) return;
      const fps = ((frames - 1) * 1000) / span;
      frames = 0;
      if (fps >= 24) return;
      if (lower()) this.ignore(now, 800);
      else if (fps < 15 && !told) {
        told = true;
        slow();
      }
    },
  };
}
