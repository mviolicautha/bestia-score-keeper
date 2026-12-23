import { describe, expect, it } from "vitest";
import { createPacer } from "./ritmo";

/** Fotogrammi ogni `gap` ms per `seconds` secondi, con `steps` gradini di qualità da scendere. */
function play(gap: number, seconds: number, steps = 2) {
  let left = steps, slow = 0;
  const pacer = createPacer(() => left > 0 && left-- > 0, () => slow++);
  pacer.ignore(0, 2500);
  for (let now = 0; now < seconds * 1000; now += gap) pacer.frame(now);
  return { lowered: steps - left, slow };
}

describe("fluidità del tavolo 3D", () => {
  it("se va bene non tocca niente", () => expect(play(33, 60)).toEqual({ lowered: 0, slow: 0 }));
  it("sotto i 24 scende di qualità, ma sopra i 15 non si arrende", () => expect(play(50, 60)).toEqual({ lowered: 2, slow: 0 }));
  it("sotto i 15 anche al minimo lo dice, una volta sola", () => expect(play(100, 60)).toEqual({ lowered: 2, slow: 1 }));
  it("i primi secondi non contano", () => expect(play(100, 5)).toEqual({ lowered: 0, slow: 0 }));
  it("la finestra coperta, che disegna una volta al secondo, non è lentezza", () => expect(play(1000, 60)).toEqual({ lowered: 0, slow: 0 }));
});
