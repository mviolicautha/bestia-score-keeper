import { describe, expect, it } from "vitest";
import { replay, type GameEvent, type GameState } from "@/engine";
import { back, IDLE, next, pickMajor, start, tap, toggleLink, view, type HandEntry } from "./handEntry";

// Anna, Bruno, Carla, Dario, Elena; messa 0,30. Anna fa le carte: piatto 0,30.
function table(extra: GameEvent[] = []): GameState {
  return replay([
    { type: "game_started", baseBetCents: 30 },
    ...["a", "b", "c", "d", "e"].map((id) => ({ type: "player_added" as const, playerId: id, name: id.toUpperCase() })),
    ...extra,
  ]).state;
}

/** Tocca in sequenza; fallisce se un tocco non è accettato. */
function taps(entry: HandEntry, ...ids: string[]): HandEntry {
  for (const id of ids) {
    const r = tap(entry, id);
    if (r.kind !== "ok") throw new Error(`tocco su ${id}: ${r.kind}`);
    entry = r.entry;
  }
  return entry;
}

describe("inserimento della mano", () => {
  it("fermo: nessuna selezione, i tocchi non cambiano niente", () => {
    expect(view(IDLE, table()).selecting).toBe(false);
    expect(tap(IDLE, "a")).toEqual({ kind: "ok", entry: IDLE });
  });

  it("un vincitore prende 3/3 e si può andare avanti", () => {
    const state = table([{ type: "hand_passed" }]); // piatto 0,60
    const v = view(taps(start(), "c"), state);
    expect(v.marks.c).toEqual({ group: 0, label: "3/3", side: "win" });
    expect(v.preview).toEqual({ c: 60 });
    expect(v.canNext).toBe(true);
  });

  it("due vincitori: finché non si sceglie chi ha fatto 2 prese non si va avanti", () => {
    const state = table([{ type: "hand_passed" }, { type: "hand_passed" }]); // piatto 0,90
    let e = taps(start(), "b", "c");
    expect(view(e, state).marks.b.label).toBe("1");
    expect(view(e, state).canNext).toBe(false);
    expect(next(e)).toBe(e);
    e = pickMajor(e, 1);
    const v = view(e, state);
    expect(v.marks.b.label).toBe("1/3");
    expect(v.marks.c.label).toBe("2/3");
    expect(v.preview).toEqual({ b: 30, c: 60 });
    // cambiano i vincitori: la scelta delle 2 prese si azzera
    expect(taps(e, "d")).toMatchObject({ major: null });
  });

  it("tre vincitori, 1/3 a testa; il quarto è rifiutato", () => {
    const e = taps(start(), "a", "b", "c");
    expect(view(e, table()).marks.a.label).toBe("1/3");
    expect(tap(e, "d")).toEqual({ kind: "rejected", message: "Al massimo 3 vincitori (o società): una presa a testa." });
  });

  it("società: con il collegamento attivo il tocco si unisce all'ultimo gruppo", () => {
    let e = taps(start(), "b");
    e = toggleLink(e);
    expect(view(e, table()).linkTarget).toEqual(["b"]);
    e = taps(e, "c");
    expect(e).toMatchObject({ groups: [["b", "c"]] });
    expect(view(e, table()).marks.c).toEqual({ group: 0, label: "3/3", side: "win" });
  });

  it("toccare di nuovo un selezionato lo toglie", () => {
    expect(taps(start(), "b", "c", "b")).toMatchObject({ groups: [["c"]] });
  });

  it("cambiare passo spegne il collegamento", () => {
    const e = next(toggleLink(taps(start(), "c")));
    expect(e).toMatchObject({ step: "losers", linking: false });
    expect(back(toggleLink(e))).toMatchObject({ step: "winners", linking: false });
  });

  it("bestie: anteprima, evento pronto e nuovo piatto dal motore", () => {
    const state = table([{ type: "hand_passed" }]); // piatto 0,60, mazziere Bruno
    const e = taps(next(taps(start(), "c")), "d");
    const v = view(e, state);
    expect(v.marks.d).toEqual({ group: 0, label: "B", side: "loss" });
    expect(v.preview).toEqual({ c: 60, d: -60 });
    expect(v.event).toEqual({ type: "hand_played", winners: [{ playerIds: ["c"], tricks: 3 }], losers: [["d"]] });
    expect(v.nextPot).toBe(90); // 0,60 di bestia + 0,30 di messa di Carla
    expect(v.nextSplitHandPot).toBeNull();
    expect(v.canNext).toBe(true);
  });

  it("un vincitore in bestia va confermato", () => {
    const e = next(taps(start(), "b", "c", "d"));
    expect(tap(e, "b")).toEqual({ kind: "confirm" });
    const r = tap(e, "b", { confirmed: true });
    expect(r).toMatchObject({ kind: "ok", entry: { groups: [["b"]] } });
    // toglierlo di nuovo non chiede niente
    if (r.kind === "ok") expect(tap(r.entry, "b")).toMatchObject({ kind: "ok", entry: { groups: [] } });
  });

  it("indietro: dalle bestie ai vincitori con le stesse prese, dai vincitori si annulla", () => {
    const winners = pickMajor(taps(start(), "b", "c"), 0);
    const losers = taps(next(winners), "d");
    expect(back(losers)).toEqual({ step: "winners", groups: [["b"], ["c"]], major: 0, linking: false });
    expect(back(winners)).toEqual(IDLE);
  });

  it("piatto diviso: la prossima mano divisa e il piatto che si forma", () => {
    // piatto 1,20 diviso in 2 mani da 0,60
    const state = table([{ type: "hand_passed" }, { type: "hand_passed" }, { type: "hand_passed" }, { type: "pot_split", hands: 2 }]);
    const v = view(taps(next(taps(start(), "a")), "b"), state);
    expect(v.nextSplitHandPot).toBe(60 + 30); // seconda mano + messa del nuovo mazziere
    expect(v.nextPot).toBe(60); // la bestia di Bruno, per dopo
  });
});
