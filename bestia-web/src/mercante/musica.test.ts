import { describe, expect, it } from "vitest";
import { composeBar, effectsOf, FORM_BARS } from "./musica";
import type { PrizeResult } from "./engine";

const result = (prize: PrizeResult["prize"]): PrizeResult => ({ prize, card: 1, playerId: "a", cents: 100 });

describe("il valzer della fiera", () => {
  it("ogni battuta è di tre movimenti, con basso e accompagnamento, e il giro si ripete uguale", () => {
    for (let i = 0; i < FORM_BARS; i++) {
      const notes = composeBar(i);
      expect(notes.every((n) => n.beat >= 0 && n.beat < 3 && n.gain > 0 && n.beats > 0)).toBe(true);
      expect(notes.filter((n) => n.voice === "basso")).toHaveLength(1);
      expect(composeBar(i + FORM_BARS)).toEqual(notes);
    }
  });
  it("sta sempre in sol maggiore, con il fa naturale di passaggio", () => {
    const scale = [7, 9, 11, 0, 2, 4, 6, 5];
    for (let i = 0; i < FORM_BARS; i++) for (const n of composeBar(i)) if (n.midi) expect(scale).toContain(n.midi % 12);
  });
});

describe("i suoni di quello che succede", () => {
  it("prima di scoprire un premio rulla il tamburo, e chi ha vinto si sente solo dopo", () => {
    const last = { kind: "premio", results: [result("primo"), result("tonto")] } as const;
    expect(effectsOf({ ...last, results: [...last.results] }, false)).toEqual(["rullo lungo"]);
    expect(effectsOf({ ...last, results: [...last.results] }, true)).toEqual(["trionfo"]);
    expect(effectsOf({ kind: "premio", results: [result("quarto")] }, true)).toEqual(["premio"]);
  });
  it("un lotto preso a zero non fa suonare le monete", () => {
    const sale = (cents: number) => ({ kind: "vendita", sale: { playerId: "a", cents, cards: [1] } }) as Parameters<typeof effectsOf>[0];
    expect(effectsOf(sale(100), false)).toEqual(["martello"]);
    expect(effectsOf(sale(100), true)).toEqual(["monete"]);
    expect(effectsOf(sale(0), true)).toEqual([]);
    expect(effectsOf(sale(100), true, true)).toEqual(["colpo", "monete"]);
  });
  it("senza niente da mostrare si tace", () => expect(effectsOf(null, true)).toEqual([]));
});
