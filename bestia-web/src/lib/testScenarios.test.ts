import { describe, expect, it } from "vitest";
import { momentAt } from "./moments";
import { buildScenario, SCENARIOS } from "./testScenarios";

const momentOf = (id: string, name = "Dario", variant = 0) => {
  const { state, history } = buildScenario(id, name, variant);
  return momentAt(history, history.length - 1, state);
};

/** Cosa deve uscire per ogni situazione della pagina di prova. */
const EXPECTED: Record<string, RegExp> = {
  prima: /Prima mano|ghiaccio/,
  seconda: /[Ss]econda bestia/,
  "due-di-fila": /Due di fila|bis/,
  "tre-di-fila": /3 bestie di fila/,
  terza: /[Tt]erza bestia/,
  "vinto-prima": /mano prima|Mano prima/,
  "piatto-pesante": /ha appena pagato|con quei soldi/,
  crollo: /Bastava andare a dormire|ha fatto tutto da solo/,
  "carte-male": /carte|Contare/,
  doppia: /Doppia bestia|In due in bestia/,
  gruppo: /Bestia di gruppo: 3/,
  traguardo: /Decima bestia della serata/,
};

describe("situazioni della pagina /testadmin", () => {
  it.each(Object.entries(EXPECTED))("%s: la presa in giro giusta", (id, re) => {
    const m = momentOf(id);
    expect(m?.kind).toBe("bestia");
    expect(m?.kind === "bestia" && m.taunt).toMatch(re);
  });

  it("niente di speciale: una frase generica col nome", () => {
    const m = momentOf("generica", "Zeno");
    expect(m?.kind === "bestia" && m.taunt).toMatch(/Zeno/);
  });

  it("gli altri momenti", () => {
    expect(momentOf("vittoria")).toMatchObject({ kind: "win", big: false });
    expect(momentOf("piatto-oro")).toMatchObject({ kind: "win", big: true });
    expect(momentOf("passata")?.kind).toBe("pass");
    expect(momentOf("diviso")).toMatchObject({ kind: "split" });
  });

  it("la variante cambia la frase, non la situazione", () => {
    const lines = new Set([0, 1, 2, 3, 4, 5].map((n) => {
      const m = momentOf("generica", "Dario", n);
      return m?.kind === "bestia" ? m.taunt : null;
    }));
    expect(lines.size).toBeGreaterThan(1);
    for (const n of [1, 2, 3]) expect(momentOf("due-di-fila", "Dario", n)?.kind === "bestia" && (momentOf("due-di-fila", "Dario", n) as { taunt: string }).taunt).toMatch(/Due di fila|bis/);
  });

  it("ogni situazione ha un id diverso", () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });
});
