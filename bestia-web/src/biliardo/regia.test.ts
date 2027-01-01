import { describe, expect, it, vi } from "vitest";
import { placed, replay, type BiliardoEvent, type ShotEvent, type StartedEvent } from "./engine";
import { strike, type Strike } from "./physics";
import { Regia, firstAim, pullOf, speedOf, turnTo } from "./regia";
import { rack } from "./table";

const dice = (seed: number) => () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const started: StartedEvent = { type: "started", players: [{ id: "a", name: "Anna" }, { id: "b", name: "Bruno" }], teams: [["a"], ["b"]], target: 1, aid: true, rack: rack(dice(5)) };
const next = (events: BiliardoEvent[], how: Partial<Strike> = {}): BiliardoEvent[] => {
  const s = replay(events), shot: Strike = { dir: firstAim(s).dir, speed: 3, spin: [0, 0], ...how };
  return [...events, { type: "shot", playerId: s.turn.playerId, ...shot, result: strike(placed(s.balls), shot).outcome } satisfies ShotEvent];
};
const run = (r: Regia, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) r.tick(1 / 30); };

describe("regia del biliardo", () => {
  it("fa vedere un tiro dall'inizio alla fine, e solo allora cambia lo stato", () => {
    const events = next([started]), r = new Regia([started]), knock = vi.fn(), end = vi.fn(), phases: string[] = [];
    Object.assign(r, { onKnock: knock, onEnd: end });
    r.subscribe(() => { if (phases.at(-1) !== r.phase) phases.push(r.phase); });
    r.sync(events);
    expect(r.phase).toBe("prepara");
    run(r, 2);
    expect(r.state.breaking).toBe(true);
    run(r, 30);
    expect(phases).toEqual(["prepara", "colpo", "bilie", "esito", "mira"]);
    expect(r.state).toEqual(replay(events));
    expect(knock).toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
    for (const [n, [x, y]] of Object.entries(r.state.balls)) expect(r.balls.get(Number(n))).toMatchObject({ x, y });
  });

  it("il proprio tiro parte subito", () => {
    const r = new Regia([started]);
    r.sync(next([started]), true);
    expect(r.phase).toBe("colpo");
  });

  it("il tiro tornato dal database, con i campi in un altro ordine, è sempre lo stesso", () => {
    const events = next([started]), r = new Regia([started]);
    r.sync(events, true);
    run(r, 1);
    const back = events.map((e) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(e)) as object).reverse()) as unknown as BiliardoEvent);
    r.sync(back);
    expect(r.phase).toBe("bilie");
    run(r, 40);
    r.sync([...events]);
    expect(r.phase).toBe("mira");
    expect(r.state.last).not.toBeNull();
  });

  it("aspetta che chi tira sia al suo posto, ma non per sempre", () => {
    const r = new Regia([started]);
    r.ready = () => false;
    r.sync(next([started]));
    run(r, 2);
    expect(r.phase).toBe("prepara");
    run(r, 2.6);
    expect(r.phase).not.toBe("prepara");
  });

  it("gli altri, presa la mira, provano il colpo due volte prima di tirare", () => {
    const r = new Regia([started]), pulls: number[] = [];
    r.sync(next([started]));
    for (let i = 0; i < 200 && r.phase === "prepara"; i++) { r.tick(1 / 60); pulls.push(r.aim.pull); }
    expect(pulls.filter((p, i) => p > 0.1 && p > pulls[i - 1] && p >= pulls[i + 1])).toHaveLength(2);
    expect(r.phase).toBe("colpo");
  });

  it("con tanti tiri arretrati fa vedere solo l'ultimo; se la storia cambia salta al presente", () => {
    let events: BiliardoEvent[] = [started];
    for (let i = 0; i < 5; i++) events = next(events, { speed: 1 + i * 0.3 });
    const r = new Regia([started]);
    r.sync(events);
    expect(r.state).toEqual(replay(events.slice(0, 5)));
    run(r, 40);
    expect(r.state).toEqual(replay(events));
    r.sync(events.slice(0, 2));
    expect(r.state).toEqual(replay(events.slice(0, 2)));
    expect(r.phase).toBe("mira");
  });

  it("se il proprio tiro non si salva le bilie tornano dov'erano, e si può riprovare", () => {
    const r = new Regia([started]), failed = next([started]), retry = next([started], { speed: 5 });
    r.sync(failed, true);
    run(r, 1);
    expect(r.phase).toBe("bilie");
    r.sync([started]);
    expect(r.phase).toBe("mira");
    expect(r.state).toEqual(replay([started]));
    expect(r.balls.get(0)).toMatchObject({ x: started.rack[0][0], y: started.rack[0][1], drop: null });
    r.sync(retry, true);
    run(r, 40);
    expect(r.state).toEqual(replay(retry));
  });

  it("un tiro arrivato mentre ne corre un altro aspetta il suo momento", () => {
    const one = next([started]), two = next(one), r = new Regia([started]);
    r.sync(one);
    run(r, 2.5);
    r.sync(two);
    run(r, 60);
    expect(r.state).toEqual(replay(two));
  });

  it("se qualcosa si rompe a metà di un tiro si salta a com'è finito, e si va avanti", () => {
    const one = next([started]), two = next(one), r = new Regia([started]);
    r.sync(one);
    run(r, 4);
    expect(r.phase).not.toBe("mira");
    r.recover();
    expect(r.phase).toBe("mira");
    expect(r.state).toEqual(replay(one));
    r.sync(two);
    run(r, 40);
    expect(r.state).toEqual(replay(two));
  });

  it("forza e cursore vanno d'accordo, e la mira gira dalla parte corta", () => {
    for (const p of [0, 0.2, 0.7, 1]) expect(pullOf(speedOf(p))).toBeCloseTo(p, 3);
    const half = turnTo([1, 0.05], [1, -0.05], 0.5);
    expect(half[0]).toBeCloseTo(1, 2);
    expect(half[1]).toBeCloseTo(0, 5);
  });
});
