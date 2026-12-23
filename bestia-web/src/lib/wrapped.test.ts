import { describe, expect, it } from "vitest";
import { formatCents, replay, type GameEvent } from "@/engine";
import { hasLook, itemsOf, layersFor } from "./avatar/catalog";
import type { GroupNight } from "./groupStats";
import { canPreviewWrapped, inWrappedSeason, wrappedLook, wrappedOf, type CastId, type Wrapped } from "./wrapped";
import { demoSeason } from "./wrappedDemo";

const fmt = (c: number, signed = false) => formatCents(c, { signed });
const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio"];
const members = NAMES.map((name, i) => ({ id: `m${i}`, name }));
const win = (ids: string[], losers: string[] = []): GameEvent => ({ type: "hand_played", winners: [{ playerIds: ids, tricks: 3 }], losers: losers.map((l) => [l]) });

function night(events: GameEvent[], endedAt = "2026-12-01T22:00:00Z"): GroupNight {
  const added: GameEvent[] = NAMES.map((name, i) => ({ type: "player_added", playerId: `p${i}`, name }));
  return {
    gameId: endedAt,
    title: "Serata",
    endedAt,
    ...replay([{ type: "game_started", baseBetCents: 30 }, ...added, ...events]),
    memberOf: Object.fromEntries(NAMES.map((_, i) => [`p${i}`, `m${i}`])),
  };
}
const role = (w: Wrapped | null, id: CastId) => w?.cast.find((c) => c.id === id);

describe("wrapped di Natale", () => {
  it("conta solo le serate della stagione, con almeno una mano", () => {
    expect(inWrappedSeason("2026-12-26T23:30:00Z")).toBe(true);
    expect(inWrappedSeason("2026-12-27T20:00:00Z")).toBe(false);
    expect(wrappedOf([], members, fmt)).toBeNull();
    expect(wrappedOf([night([])], members, fmt)).toBeNull();
    const w = wrappedOf([night([win(["p0"])]), night([win(["p0"])], "2026-10-01T22:00:00Z"), night([win(["p0"])], "2027-01-03T22:00:00Z")], members, fmt);
    expect(w?.nights).toBe(1);
  });

  it("l'antagonista è chi vinceva quando gli altri andavano in bestia, con le sue vittime", () => {
    // Dario ne manda in bestia 4 (Anna 3 volte), Carla 1; Dario però è già il protagonista
    const w = wrappedOf([night([win(["p3"], ["p0"]), win(["p3"], ["p0"]), win(["p3"], ["p0", "p1"]), win(["p2"], ["p4"])])], members, fmt);
    const a = role(w, "antagonista")!;
    // nessun altro arriva alla soglia: resta la persona giusta, anche se ha già una parte
    expect(a).toMatchObject({ value: 4 });
    expect(a.others[0]).toMatchObject({ name: "Anna", value: 3 });
    expect(w!.parts["m:m0"].nemesis).toMatchObject({ name: a.name, value: 3 });
  });

  it("il miglior compagno è chi ha vinto di più in società", () => {
    const w = wrappedOf([night([win(["p4", "p5"]), win(["p4", "p5"]), win(["p4", "p2"])])], members, fmt);
    const c = role(w, "compagno")!;
    const wins: Record<string, number> = { Elena: 3, Fabio: 2 };
    expect(c.value).toBe(wins[c.name]);
    // se Elena ha già una parte, si dice che era davanti
    if (c.name === "Fabio") expect(c.note).toContain("Elena");
    expect(w!.parts["m:m4"].partner).toMatchObject({ name: "Fabio", value: 2 });
  });

  it("la rimonta segue il saldo della serata fino alla fine", () => {
    const w = wrappedOf([night([win(["p1"], ["p0"]), win(["p2"], ["p0"]), win(["p0"], ["p1", "p2"]), win(["p0"])])], members, fmt);
    const t = w!.twists.find((x) => x.kind === "rimonta")!;
    expect(t.name).toBe("Anna");
    expect(t.fromCents).toBe(Math.min(...t.points));
    expect(t.points[0]).toBe(0);
    expect(t.points.at(-1)).toBe(t.toCents);
  });

  it("in tante stagioni finte: numeri coerenti, una parte per tutti e nessuna bugia", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { members: m, nights } = demoSeason(seed);
      const w = wrappedOf(nights, m, fmt)!;
      expect(w.credits).toHaveLength(w.people.length);
      expect(w.credits.every((c) => c.role)).toBe(true);
      expect(role(w, "protagonista")!.key).toBe(w.people[0].key);
      expect(role(w, "finanziatore")!.key).toBe(w.people.at(-1)!.key);
      const b = role(w, "bestia")!;
      const person = w.people.find((p) => p.key === b.key)!;
      expect(b.value).toBe(person.bestie);
      // chi aveva più bestie di chi ha preso la parte deve essere nominato
      for (const p of w.people) if (p.bestie > person.bestie) expect(b.note).toContain(p.name);
      // bestie fatte prendere = somma delle vittime, contate una per una
      const a = role(w, "antagonista")!;
      let sent = 0;
      for (const n of nights)
        for (const { event: e } of n.history)
          if (e.type === "hand_played" && e.winners.some((g) => g.playerIds.some((id) => `m:${n.memberOf[id]}` === a.key))) sent += e.losers.flat().length;
      expect(a.value).toBe(sent);
      for (const c of w.cast) {
        expect(Number.isFinite(c.value)).toBe(true);
        expect(c.line + (c.note ?? "")).not.toMatch(/undefined|NaN|\?\s*:/);
      }
    }
  });

  it("l'anteprima è solo del custode", () => {
    expect(canPreviewWrapped("vio")).toBe(true);
    expect(canPreviewWrapped("anna")).toBe(false);
    expect(canPreviewWrapped(undefined)).toBe(false);
  });
});

describe("personaggi nel wrapped", () => {
  it("chi ha una faccia speciale qui ha quella di tutti, con i suoi pezzi", () => {
    const outfit = itemsOf("outfit")[1].id;
    const mine = wrappedLook("Iaco", { outfit, special: "iaco" });
    expect(mine).toEqual({ outfit });
    for (const look of [mine, wrappedLook(" iaco ", null)]) {
      expect(hasLook(look)).toBe(true);
      expect(layersFor(look).some((l) => l.src.includes("speciali"))).toBe(false);
    }
    expect(wrappedLook("Anna", null)).toBeNull();
  });
});
