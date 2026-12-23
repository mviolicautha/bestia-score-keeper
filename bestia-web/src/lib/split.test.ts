import { describe, expect, it } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { describeEntry } from "./describe";
import { momentAt } from "./moments";
import { buildReport, summarize } from "./report";
import { analyzeNight } from "./stats";
import { tvFacts } from "./tvFacts";
import { nightStatsOf } from "./nightStats";
import { resultsOf } from "./history";

/** Il piatto diviso visto dal resto dell'app: cronologia, TV, resoconto, statistiche. */

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena"];
const plain = (s?: string) => s?.replace(/ /g, " ");
const win = (id: string, losers: string[][] = []): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [id], tricks: 3 }], losers });

// messa 1,20 €: due bestie sulla prima mano → piatto 3,60 €, fa le carte Bruno
const start: GameEvent[] = [
  { type: "game_started", baseBetCents: 120 },
  ...NAMES.map((name) => ({ type: "player_added" as const, playerId: name[0].toLowerCase(), name })),
  win("a", [["b"], ["c"]]),
];

describe("cronologia", () => {
  const events: GameEvent[] = [
    ...start,
    { type: "pot_split", hands: 3 }, // 3 mani da 1,20 €
    { type: "hand_passed" }, // Carla versa: la prima mano sale a 2,40 €
    { type: "misdeal" }, // Carla paga 2,40 € (al prossimo piatto), Dario versa: mano da 3,60 €
    win("d", [["e"]]), // Elena paga 3,60 €; Elena versa sulla seconda: 2,40 €
    win("e"),
    win("a", [["b", "c"]]), // ultima mano (2,40 €): la società paga
  ];
  const { state, history } = replay(events);
  const at = (i: number) => {
    const d = describeEntry(history[i], state);
    return { title: plain(d.title), detail: plain(d.detail), kind: d.kind };
  };
  const i0 = start.length; // indice della divisione

  it("ogni voce ha un testo", () => {
    history.forEach((_, i) => expect(at(i).title).toBeTruthy());
  });

  it("racconta divisione, passa e carte date male con la mano che sale", () => {
    expect(at(i0)).toEqual({ kind: "info", title: "Piatto da 3,60 € diviso in 3 mani", detail: "3 mani da 1,20 €" });
    expect(at(i0 + 1).detail).toBe("Poi fa le carte Carla · si rigioca la mano 1 di 3, ora da 2,40 €");
    expect(at(i0 + 2).title).toBe("Carla sbaglia a dare le carte: va in bestia");
    expect(at(i0 + 2).detail).toBe("Paga 2,40 €, va nel prossimo piatto 2,40 € · poi fa le carte Dario, mano da 3,60 €");
  });

  it("le mani divise dicono quale mano erano e cosa resta per dopo", () => {
    expect(at(i0 + 3)).toMatchObject({ kind: "loss", title: "Mano 1 di 3 da 3,60 €: vince Dario (tutto)" });
    expect(at(i0 + 3).detail).toBe("In bestia: Elena · prossimo piatto 6,00 €");
    expect(at(i0 + 4)).toMatchObject({ kind: "gain", title: "Mano 2 di 3 da 2,40 €: vince Elena (tutto)", detail: "Nessuna bestia · prossimo piatto 6,00 €" });
    // l'ultima chiude la divisione: il nuovo piatto è quello che si è formato, con la messa
    expect(at(i0 + 5).title).toBe("Mano 3 di 3 da 2,40 €: vince Anna (tutto)");
    expect(at(i0 + 5).detail).toBe("In bestia: Bruno & Carla · nuovo piatto 9,60 €");
    expect(state.potCents).toBe(600 + 240 + 120);
  });

  it("le mani fuori dalla divisione restano come prima", () => {
    expect(at(start.length - 1).title).toBe("Piatto da 1,20 €: vince Anna (tutto)");
    expect(at(start.length - 1).detail).toBe("In bestia: Bruno, Carla · nuovo piatto 3,60 €");
  });

  it("un piatto con centesimi dispari elenca le mani", () => {
    const odd = replay([
      { type: "game_started", baseBetCents: 30 },
      ...NAMES.map((name) => ({ type: "player_added" as const, playerId: name[0].toLowerCase(), name })),
      win("a", [["b"], ["c"], ["d"], ["e"]]),
      { type: "pot_split", hands: 4 },
    ]);
    expect(plain(describeEntry(odd.history.at(-1)!, odd.state).detail)).toBe("0,38 € + 0,38 € + 0,37 € + 0,37 €");
  });

  describe("momenti sulla TV", () => {
    it("la divisione ha il suo annuncio", () => {
      expect(momentAt(history, i0, state)).toEqual({ kind: "split", key: i0, hands: [120, 120, 120] });
    });
    it("la bestia di una mano divisa paga quella mano, messe comprese", () => {
      const m = momentAt(history, i0 + 3, state);
      expect(m).toMatchObject({ kind: "bestia", potCents: 360 });
      if (m?.kind === "bestia") {
        expect(m.losers).toEqual([{ id: "e", name: "Elena", cents: -360 }]);
        expect(m.winners).toEqual([{ id: "d", name: "Dario", cents: 360 }]);
      }
    });
    it("passa e carte date male durante la divisione", () => {
      expect(momentAt(history, i0 + 1, state)).toEqual({ kind: "pass", key: i0 + 1, dealer: "Carla" });
      expect(momentAt(history, i0 + 2, state)).toMatchObject({ kind: "bestia", potCents: 240, losers: [{ id: "c", cents: -240 }] });
    });
  });

  describe("statistiche della serata", () => {
    it("contano mani vinte, bestie e carte date male delle mani divise", () => {
      const night = nightStatsOf(state, history);
      expect(night.d).toMatchObject({ won: 1, tris: 1, bestie: 0 });
      expect(night.e).toMatchObject({ won: 1, bestie: 1 });
      expect(night.c).toMatchObject({ misdeal: 1, bestie: 3 }); // prima mano, carte date male, società
      expect(night.a.won).toBe(2);
    });

    it("il piatto vinto da solo è quello della mano divisa", () => {
      const a = analyzeNight(state, history).players.find((p) => p.id === "d")!;
      expect(a.soloPotCents).toBe(360);
    });

    it("i risultati da salvare sommano a zero quando la serata finisce", () => {
      // si gioca senza bestie finché il piatto non torna pulito
      let ev = [...events];
      let s = replay(ev).state;
      while (s.potCents !== s.baseBetCents || s.split) {
        ev = [...ev, win("a")];
        s = replay(ev).state;
      }
      const end = replay([...ev, { type: "game_ended" }]);
      const results = resultsOf(end.state, end.history);
      expect(results.reduce((t, r) => t + r.balanceCents, 0)).toBe(0);
    });
  });
});

describe("resoconto e fatti TV durante la divisione", () => {
  const events: GameEvent[] = [...start, { type: "pot_split", hands: 3 }, win("d", [["e"]])];
  const { state, history } = replay(events);
  // sul tavolo: seconda mano 1,20 + 1,20 di messa, terza mano 1,20, bestia di Elena 1,20
  const onTable = 240 + 120 + 120;

  it("il resoconto non chiude i conti e mostra tutti i soldi sul tavolo", () => {
    const r = summarize({ state, history });
    expect(r.transfers).toBeNull();
    expect(r.potCents).toBe(onTable);
    expect(plain(buildReport({ state, history }))).toContain("Nel piatto: *4,80 €*");
  });

  it("il record della serata è il piatto più ricco giocato", () => {
    const r = summarize({ state, history });
    expect(r.records.find((x) => x.label === "Piatto più ricco")?.value).toMatch(/^1,20/);
  });

  it("il fatto 'Nel piatto adesso' conta anche le altre mani", () => {
    const f = tvFacts(state, history).facts.find((x) => x.id === "piatto");
    expect(plain(f?.headline)).toBe("4,80 €");
  });

  it("nessun fatto con nomi sconosciuti", () => {
    for (const f of tvFacts(state, history).facts) expect(f.headline).not.toMatch(/^\?|\?$/);
  });

  it("a divisione finita il resoconto torna a dire chi paga chi", () => {
    const done = replay([...events, win("a"), win("b")]); // nessuna bestia: resta 1,20 di bestia + messa
    expect(done.state.split).toBeNull();
    const clean = replay([...events, win("a"), win("b"), win("c")]);
    expect(clean.state.potCents).toBe(120);
    expect(summarize(clean).transfers).not.toBeNull();
  });
});
