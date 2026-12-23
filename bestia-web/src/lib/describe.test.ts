import { describe, expect, it } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { dealerOf, describeEntry } from "./describe";
import { momentAt } from "./moments";

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena"];

describe("cronologia del piatto diviso", () => {
  const events: GameEvent[] = [
    { type: "game_started", baseBetCents: 30 },
    ...NAMES.map((name) => ({ type: "player_added" as const, playerId: name[0].toLowerCase(), name })),
    { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["b"], ["c"]] },
    { type: "pot_split", hands: 2 },
    { type: "hand_played", winners: [{ playerIds: ["d"], tricks: 3 }], losers: [["e"]] },
    { type: "hand_passed" },
    { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [] },
  ];
  const { state, history } = replay(events);
  // Intl separa importo e "€" con uno spazio indivisibile
  const plain = (s?: string) => s?.replace(/ /g, " ");
  const text = (i: number) => {
    const d = describeEntry(history[i], state);
    return { ...d, title: plain(d.title)!, detail: plain(d.detail) };
  };

  it("racconta la divisione e le mani divise", () => {
    expect(text(7)).toMatchObject({ title: "Piatto da 0,90 € diviso in 2 mani", detail: "2 mani da 0,45 €" });
    expect(text(8).title).toBe("Mano 1 di 2 da 0,45 €: vince Dario (tutto)");
    expect(text(8).detail).toBe("In bestia: Elena · prossimo piatto 0,45 €");
    expect(text(9).detail).toBe("Poi fa le carte Dario · si rigioca la mano 2 di 2, ora da 1,05 €");
    // l'ultima mano chiude il piatto diviso: il nuovo piatto è quello che si è formato
    expect(text(10)).toMatchObject({ title: "Mano 2 di 2 da 1,05 €: vince Anna (tutto)", detail: "Nessuna bestia" });
    expect(state.potCents).toBe(45 + 30); // la bestia di Elena e la messa del nuovo mazziere
  });

  it("dice chi ha dato le carte in ogni mano, e solo nelle mani", () => {
    const { state, history } = replay([...events, { type: "misdeal" }]);
    const dealers = history.map((entry) => dealerOf(entry, state));
    expect(dealers.slice(6)).toEqual(["Anna", null, "Bruno", "Carla", "Dario", "Elena"]);
    expect(dealers.slice(0, 6).every((d) => d === null)).toBe(true);
  });

  it("sulla TV la divisione ha il suo momento", () => {
    expect(momentAt(history, 7, state)).toEqual({ kind: "split", key: 7, hands: [45, 45] });
  });
});
