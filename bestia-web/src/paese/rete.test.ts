import { describe, expect, it } from "vitest";
import { PARKED } from "@/sparatutto/mappe/camucia";
import { still, type Intent } from "@/sparatutto/mondo";
import { dice } from "@/sparatutto/scena3d/batch";
import type { Msg, Wire } from "@/sparatutto/rete/filo";
import { sizeOf } from "./auto";
import { openWorld, Paese } from "./paese";
import { Meeting, type Person } from "./rete";

Object.assign(globalThis, { window: { localStorage: { getItem: () => null, setItem: () => {} } } });
/** Un filo finto: quello che si dice arriva al giro dopo, passando da JSON come quello vero. */
function town() {
  const all = new Map<string, { hear: (from: string, m: Msg) => void; known: Set<string> }>();
  let mail: (() => void)[] = [], now = performance.now();
  const join = (id: string, name: string) => {
    const r = dice(id.charCodeAt(0)), paese = new Paese(openWorld(name, r), id, r, () => 100), known = new Set<string>();
    const post = (m: Msg, to: Iterable<string>) => { const text = JSON.stringify(m); for (const t of [...to]) mail.push(() => { if (t !== id) all.get(t)?.hear(id, JSON.parse(text)); }); };
    const meeting = new Meeting(paese, { name, character: null }, (hear): Wire => {
      all.set(id, { hear, known });
      return { up: true, tell: (m, to) => post(m, to ? [to] : known), quick: (m) => post(m, known), shout: (m) => post(m, all.keys()), meet: (x) => void known.add(x), forget: (x) => void known.delete(x), direct: () => true, beat: () => {}, flush: () => {}, close: () => void all.delete(id) };
    });
    meeting.subscribe(() => meeting.show(meeting.people()));
    const one = { id, paese, meeting, want: {} as Partial<Intent> };
    players.push(one);
    return one;
  };
  const players: { id: string; paese: Paese; meeting: Meeting; want: Partial<Intent> }[] = [];
  const run = (seconds: number, who = players) => { for (let t = 0; t < seconds * 20; t++) { now += 50; for (const p of who) { p.meeting.beat(now); p.meeting.place(now); p.meeting.send(p.paese.play(0.05, { ...still(p.paese.world.me.yaw), ...p.want }), p.paese.take().some((n) => n.mine)); } const m = mail; mail = []; m.forEach((f) => f()); } };
  return { join, run };
}
const names = (l: readonly Person[]) => l.map((p) => p.name);

describe("il mondo di tutti", () => {
  it("chi entra si vede, chi si muove si vede muovere, chi esce sparisce", () => {
    const t = town(), a = t.join("a", "Ale"), b = t.join("b", "Luca");
    t.run(1);
    expect(names(a.meeting.people())).toEqual(["Luca"]);
    expect(names(b.meeting.people())).toEqual(["Ale"]);
    b.want = { ahead: 1 };
    t.run(1.5);
    b.want = {};
    t.run(1.5);
    const ghost = a.paese.world.fighters[1], { me } = b.paese.world;
    expect(ghost.out).toBe(0);
    expect(Math.hypot(ghost.x - me.x, ghost.z - me.z)).toBeLessThan(0.3);
    b.meeting.say(2);
    t.run(0.2);
    expect(a.paese.words.get(1)?.text).toBe("Sali in macchina!");
    b.meeting.close();
    t.run(0.2, [a]);
    expect(a.meeting.people()).toEqual([]);
    expect(ghost.out).toBe(Infinity);
  });
  it("due con lo stesso nome si distinguono, e in più di dodici non si rompe niente", () => {
    const t = town(), a = t.join("a", "Ale");
    for (const id of "bcdefghijklmn") t.join(id, "Ale");
    t.run(0.3);
    expect(new Set(names(a.meeting.people())).size).toBe(11);
    expect(names(a.meeting.people())).not.toContain("Ale");
  });
  it("una macchina presa da uno sparisce dal parcheggio di tutti, e dove la lascia la trovano gli altri, anche chi arriva dopo", () => {
    const t = town(), a = t.join("a", "Ale"), b = t.join("b", "Luca");
    t.run(0.5);
    const i = 4, c = PARKED[i], d = sizeOf(c.look).wide / 2 + 0.6;
    Object.assign(b.paese.world.me, { x: c.x + Math.cos(c.turn) * d, z: c.z - Math.sin(c.turn) * d });
    b.paese.chance = { kind: "sali", text: "" };
    b.paese.use();
    const id = b.paese.mine!.id;
    t.run(1);
    expect(a.paese.moved.get(id)?.by).toBe("b");
    expect(a.paese.riders.get(1)?.look).toBe(b.paese.mine!.look);
    expect(a.paese.world.fighters[1].inside).toBe(true);
    b.paese.leave();
    t.run(1);
    expect(a.paese.free.has(id)).toBe(true);
    expect(a.paese.riders.size).toBe(0);
    const late = t.join("z", "Vio");
    t.run(0.6);
    expect(late.paese.free.has(id)).toBe(true);
  });
  it("chi sparisce senza salutare viene tolto, e la sua macchina resta lì", () => {
    const t = town(), a = t.join("a", "Ale"), b = t.join("b", "Luca");
    t.run(0.5);
    const c = PARKED[4];
    b.paese.hear({ id: "p4", look: c.look, x: c.x, z: c.z, yaw: c.turn, by: "", at: 1 });
    Object.assign(b.paese.world.me, { x: c.x, z: c.z });
    b.paese.chance = { kind: "sali", text: "" };
    b.paese.use();
    const id = b.paese.mine!.id;
    t.run(0.5);
    t.run(14, [a]);
    expect(a.meeting.people()).toEqual([]);
    expect(a.paese.free.has(id)).toBe(true);
    expect(a.paese.riders.size).toBe(0);
  });
  it("messaggi scritti male non fanno danni", () => {
    const t = town(), a = t.join("a", "Ale"), b = t.join("b", "Luca"), bad = (b.meeting as unknown as { wire: Wire }).wire;
    t.run(0.3);
    for (const m of [{ k: "p", t: 1, p: "x" }, { k: "p", t: null, p: [1, 2] }, { k: "m", l: [{ id: 3 }, null, { id: "p9999", look: 1, x: 0, z: 0, yaw: 0, by: "b", at: 5 }] }, { k: "s", e: { type: "sparo" } }, { k: "d", w: 999 }, { k: "boh" }, { k: "io", n: 7 }] as Msg[]) bad.tell(m);
    expect(() => t.run(0.5)).not.toThrow();
    expect(names(a.meeting.people())).toEqual(["Luca"]);
  });
});
