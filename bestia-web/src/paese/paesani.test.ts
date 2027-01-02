import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { isModel } from "@/components/tavolo3d/modelled";
import { dice } from "@/sparatutto/scena3d/batch";
import { People, type Mood, type Type, type Walker } from "./gente";
import { stanceOf } from "./paesani";
import { FOLK_FILE, folkId, WARDROBE } from "./vestiti";

const all = (Object.keys(WARDROBE) as Type[]).flatMap((t) => WARDROBE[t].map((look, i) => ({ t, i, look })));
it("i paesani sono fatti solo di pezzi che abbiamo già, e il loro file li ha tutti, da vicino e da lontano", () => {
  const file = readFileSync(`public${FOLK_FILE}`), json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number }[] };
  const nodes = json.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name);
  expect(nodes.toSorted()).toEqual(all.flatMap(({ t, i }) => [folkId(t, i), `${folkId(t, i)}_lontano`]).toSorted());
  for (const { look } of all) for (const id of [look.body.replace("body_", ""), look.hair, look.hat, look.glasses, ...(look.face ?? [])]) if (id) expect(isModel(id), id).toBe(true);
});
it("in panchina non ci sono nonne", () => {
  for (let seed = 1; seed < 12; seed++) { const p = new People(dice(seed)); p.fill({ x: -590, z: -12, dx: 0, dz: 1 }); expect(p.list.filter((w) => w.mood === "siede" && w.type !== "nonno")).toEqual([]); }
});
it("ogni umore ha una posa con numeri veri", () => {
  const numbers = (v: unknown): number[] => (typeof v === "number" ? [v] : Object.values(v as object).flatMap(numbers));
  for (const mood of ["va", "sta", "siede", "scappa", "tuffo", "steso", "mira"] as Mood[]) for (const saying of [0, 1]) for (let look = 0; look < 3; look++) {
    const s = stanceOf({ type: "nonno", mood, saying, look, gun: "doppietta", fired: 0.1 } as Walker, 1.3, 4.2, 0.6, mood === "scappa" ? 1 : 0);
    expect(numbers(s)).toHaveLength(46);
    expect(numbers(s).every(Number.isFinite)).toBe(true);
  }
});
