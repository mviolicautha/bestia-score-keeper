import { describe, expect, it } from "vitest";
import { announcement, euroWords, GOOD_VOICE, rankVoices, shortVoiceName, spoken, voiceScore } from "./announcer";
import { money } from "./report";
import type { Moment } from "./moments";

const p = (name: string, cents = 0) => ({ id: name.toLowerCase(), name, cents });

describe("euroWords", () => {
  it("dice gli importi come a voce", () => {
    expect(euroWords(1200)).toBe("12 euro");
    expect(euroWords(1250)).toBe("12 euro e 50");
    expect(euroWords(100)).toBe("un euro");
    expect(euroWords(50)).toBe("50 centesimi");
    expect(euroWords(-300)).toBe("meno 3 euro");
  });
});

describe("spoken", () => {
  it("trasforma gli importi scritti e toglie le emoji", () => {
    expect(spoken(`Luca ha pagato ${money(1250)}. 🍺`)).toBe("Luca ha pagato 12 euro e 50.");
    expect(spoken(`Da ${money(800, true)} a ${money(-300, true)}`)).toBe("Da più 8 euro a meno 3 euro");
    expect(spoken(`Piatto da ${money(123400)}`)).toBe("Piatto da 1234 euro");
  });
});

describe("announcement", () => {
  it("bestia senza presa in giro: grida il nome", () => {
    const lines = announcement({ kind: "bestia", key: 0, losers: [p("Luca")], winners: [], potCents: 500, taunt: null });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toBe("Bestia per Luca!");
  });

  it("bestia con presa in giro che nomina tutti: grido corto, poi la frase", () => {
    const m: Moment = { kind: "bestia", key: 3, losers: [p("Luca")], winners: [], potCents: 500, taunt: "Due di fila per Luca! Una non bastava." };
    const [intro, taunt] = announcement(m);
    expect(intro).toBe("Bestia!");
    expect(taunt).toBe("Due di fila per Luca! Una non bastava.");
  });

  it("bestia di gruppo: i nomi nell'intro se la frase non li dice", () => {
    const m: Moment = { kind: "bestia", key: 1, losers: [p("Anna"), p("Bruno"), p("Carla")], winners: [], potCents: 500, taunt: "Bestia di gruppo: 3 in un colpo solo." };
    expect(announcement(m)[0]).toContain("Anna, Bruno e Carla");
  });

  it("vincita: nome e quanto", () => {
    const lines = announcement({ kind: "win", key: 0, winners: [p("Giulia", 1200)], potCents: 1200, big: false });
    expect(lines.join(" ")).toContain("Giulia");
    expect(lines.at(-1)).toBe("12 euro.");
  });

  it("piatto d'oro e piatto diviso tra più vincitori", () => {
    expect(announcement({ kind: "win", key: 0, winners: [p("Giulia", 4000)], potCents: 4000, big: true })[0]).toBe("Piatto d'oro!");
    const split = announcement({ kind: "win", key: 0, winners: [p("Anna", 600), p("Bruno", 600)], potCents: 1200, big: false });
    expect(split).toEqual(["Anna e Bruno si dividono 12 euro."]);
  });

  it("mano passata e piatto diviso: silenzio", () => {
    expect(announcement({ kind: "pass", key: 0, dealer: "Marco" })).toEqual([]);
    expect(announcement({ kind: "split", key: 0, hands: [400, 400, 400] })).toEqual([]);
  });

  it("frasi brevi: solo l'essenziale, senza prese in giro né importi", () => {
    const bestia: Moment = { kind: "bestia", key: 3, losers: [p("Luca")], winners: [], potCents: 500, taunt: "Due di fila per Luca! Una non bastava." };
    expect(announcement(bestia, { short: true })).toEqual(["Bestia per Luca!"]);
    expect(announcement(bestia)).toEqual(["Bestia!", "Due di fila per Luca! Una non bastava."]);
    expect(announcement({ kind: "win", key: 0, winners: [p("Giulia", 1200)], potCents: 1200, big: false }, { short: true })).toEqual(["Vince Giulia!"]);
    expect(announcement({ kind: "win", key: 0, winners: [p("Anna", 600), p("Bruno", 600)], potCents: 1200, big: false }, { short: true })).toEqual(["Vincono Anna e Bruno!"]);
    expect(announcement({ kind: "win", key: 0, winners: [p("Giulia", 4000)], potCents: 4000, big: true }, { short: true })).toEqual(["Piatto d'oro per Giulia!"]);
    expect(announcement({ kind: "pass", key: 0, dealer: "Marco" }, { short: true })).toEqual([]);
  });

  it("la stessa mano dice sempre la stessa frase", () => {
    const m: Moment = { kind: "win", key: 7, winners: [p("Giulia", 1200)], potCents: 1200, big: false };
    expect(announcement(m)).toEqual(announcement(m));
  });
});

describe("scelta della voce", () => {
  const v = (name: string, lang = "it-IT") => ({ name, lang });

  it("preferisce le voci naturali e scarta le vecchie di Windows", () => {
    const ranked = rankVoices([
      v("Microsoft Cosimo - Italian (Italy)"),
      v("Google UK English Female", "en-GB"),
      v("Google italiano"),
      v("Microsoft Isabella Online (Natural) - Italian (Italy)"),
    ]);
    expect(ranked.map((x) => x.name)).toEqual(["Microsoft Isabella Online (Natural) - Italian (Italy)", "Google italiano", "Microsoft Cosimo - Italian (Italy)"]);
    expect(voiceScore(ranked[0])).toBeGreaterThanOrEqual(GOOD_VOICE);
    expect(voiceScore(ranked[1])).toBeGreaterThanOrEqual(GOOD_VOICE);
    expect(voiceScore(ranked[2])).toBeLessThan(GOOD_VOICE);
  });

  it("le voci migliorate di Apple sono buone, quelle base no", () => {
    expect(voiceScore(v("Alice (Enhanced)"))).toBeGreaterThanOrEqual(GOOD_VOICE);
    expect(voiceScore(v("Alice"))).toBeLessThan(GOOD_VOICE);
  });

  it("nome corto da mostrare", () => {
    expect(shortVoiceName("Microsoft Isabella Online (Natural) - Italian (Italy)")).toBe("Isabella");
    expect(shortVoiceName("Microsoft Cosimo - Italian (Italy)")).toBe("Cosimo");
    expect(shortVoiceName("Alice (Enhanced)")).toBe("Alice");
    expect(shortVoiceName("Google italiano")).toBe("Google italiano");
  });
});
