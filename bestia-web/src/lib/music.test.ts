import { describe, expect, it } from "vitest";
import { composeBar, FORM_BARS } from "./music";

const bars = Array.from({ length: FORM_BARS * 4 }, (_, i) => composeBar(i));

describe("musica di sottofondo", () => {
  it("ogni battuta ha note valide, dentro la battuta e nel registro dello strumento", () => {
    const range = { bass: [28, 46], keys: [50, 61], guitar: [57, 80], ride: [0, 0], brush: [0, 0] };
    for (const n of bars.flat()) {
      expect(n.beat).toBeGreaterThanOrEqual(0);
      expect(n.beat).toBeLessThan(4);
      expect(n.midi).toBeGreaterThanOrEqual(range[n.instrument][0]);
      expect(n.midi).toBeLessThanOrEqual(range[n.instrument][1]);
    }
  });

  it("la stessa battuta è sempre uguale, ma il giro cambia ogni volta", () => {
    expect(composeBar(5)).toEqual(composeBar(5));
    expect(bars.slice(0, FORM_BARS)).not.toEqual(bars.slice(FORM_BARS * 2, FORM_BARS * 3));
  });

  it("la chitarra lascia respirare: tace a giri alterni", () => {
    const guitar = (chorus: number) => bars.slice(chorus * FORM_BARS, (chorus + 1) * FORM_BARS).flat().filter((n) => n.instrument === "guitar").length;
    expect(guitar(0)).toBeGreaterThan(0);
    expect(guitar(1)).toBe(0);
  });
});
