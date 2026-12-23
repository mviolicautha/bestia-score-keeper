import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { catalog, hasLook, isEmpty, itemsOf, layersFor, normalize, type Category } from "./catalog";
import { coversFace, dealerBadgeOf, SPECIAL_CHARACTERS, specialOf, withSpecial } from "./special";

const first = (cat: Category) => itemsOf(cat)[0];
const iaco = SPECIAL_CHARACTERS.iaco;

describe("personaggi speciali", () => {
  it("le immagini di ogni giocatore speciale esistono", () => {
    for (const s of Object.values(SPECIAL_CHARACTERS))
      for (const src of [s.base, s.face]) expect(fs.existsSync(path.join(__dirname, "../../../public", src)), src).toBe(true);
  });

  it("valgono solo per quel nome, senza badare a maiuscole e spazi", () => {
    expect(specialOf("iaco")).toBe(iaco);
    expect(specialOf("  Iaco ")).toBe(iaco);
    expect(specialOf("Iacopo")).toBeUndefined();
    expect(specialOf("constructor")).toBeUndefined();
    expect(withSpecial("Anna", null)).toBeNull();
    expect(withSpecial("Anna", { hair: first("hair").id })).toEqual({ hair: first("hair").id });
  });

  it("iaco ha la sua faccia anche senza personaggio, e nessun altro la può avere", () => {
    const look = withSpecial("Iaco", null);
    expect(hasLook(look)).toBe(true);
    expect(isEmpty(look)).toBe(true); // non conta come personaggio creato
    expect(layersFor(look).map((l) => l.src)).toEqual([iaco.base, iaco.face]);
    expect(layersFor({}).map((l) => l.key)).toEqual(["base", "eyebrows"]);
    // il segno non si salva
    expect(normalize(withSpecial("iaco", { hair: first("hair").id }))).toEqual({ hair: first("hair").id });
  });

  it("niente gli copre la faccia: via barba, occhiali, bocca e cappelli che la nascondono; la faccia va sopra a tutto", () => {
    const faceHat = catalog.items.find((i) => i.category === "hat" && i.hidesFace);
    const hat = catalog.items.find((i) => i.category === "hat" && !i.hidesFace)!;
    const config = withSpecial("iaco", {
      hair: first("hair").id,
      facial: first("facial").id,
      glasses: first("glasses").id,
      mouth: first("mouth").id,
      outfit: first("outfit").id,
      hat: (faceHat ?? hat).id,
    });
    const keys = layersFor(config).map((l) => l.key);
    expect(keys.at(-1)).toBe("face");
    expect(keys).not.toContain("eyebrows");
    for (const cat of ["facial", "glasses", "mouth"] as const) expect(keys).not.toContain(first(cat).id);
    if (faceHat) expect(keys).not.toContain(faceHat.id);
    expect(keys).toContain(first("outfit").id);
    expect(keys).toContain(first("hair").id);
    expect(layersFor(withSpecial("iaco", { hat: hat.id })).map((l) => l.key)).toEqual(["base", hat.id, "face"]);
    expect(coversFace(first("glasses"))).toBe(true);
    expect(coversFace(first("outfit"))).toBe(false);
  });

  it("quando fa il mazziere ha il suo simbolo al posto della D; gli altri la D", () => {
    expect(dealerBadgeOf(" Iaco")).toBe("♿️");
    expect(dealerBadgeOf("Anna")).toBe("D");
    expect(dealerBadgeOf(undefined)).toBe("D");
  });
});
