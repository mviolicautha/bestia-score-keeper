import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { catalog, isEmpty, randomCharacter, type CharacterConfig } from "@/lib/avatar/catalog";
import type { Look } from "./characters3d";
import { lookOf, plainLook } from "./look";
import { isModel } from "./modelled";

const file = (id: string) => existsSync(`public/prova3d/${id}.glb`);
/** Ogni pezzo dell'aspetto ha il suo modello, e il colore è uno del catalogo. */
function check({ body, hair, hat, glasses, face, hairHex }: Look) {
  expect(isModel(body.slice("body_".length)), body).toBe(true);
  for (const id of [body, hair, hat, glasses, ...(face ?? [])]) if (id) expect(file(id), id).toBe(true);
  expect(hairHex === null || catalog.hairColors.some((c) => c.hex === hairHex)).toBe(true);
}
/** Numeri a caso, ma sempre gli stessi. */
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("dal personaggio 2D al 3D", () => {
  it("chi non ha un personaggio ha vestiti e capelli, sempre gli stessi", () => {
    for (let i = 0; i < 40; i++) {
      check(plainLook(i));
      expect(plainLook(i).hair).not.toBeNull();
      expect(lookOf(null, i)).toEqual(plainLook(i));
      expect(lookOf({}, i)).toEqual(plainLook(i));
    }
  });

  it("ogni pezzo del catalogo finisce al suo posto, o si salta se non ha un modello", () => {
    for (const { id, category } of catalog.items) {
      const look = lookOf({ [category]: id } as CharacterConfig, 0);
      check(look);
      const got = { outfit: look.body, costume: look.body, hat: look.hat, hair: look.hair, glasses: look.glasses, facial: look.face![0], mouth: look.face![0], back: null, extra: null }[category];
      const want = category === "back" || category === "extra" ? null : `${category === "outfit" || category === "costume" ? "body_" : ""}${id}`;
      if (isModel(id)) expect(got).toBe(want);
      else expect([look.hat, look.hair, look.glasses, ...look.face!].filter(Boolean)).toEqual([]);
      // Senza vestito, o con uno che in 3D non c'è, resta quello semplice.
      if (!(category === "outfit" || category === "costume") || !isModel(id)) expect(look.body).toBe(plainLook(0).body);
    }
  });

  it("duemila personaggi a caso sono tutti validi", () => {
    const rnd = random(7);
    for (let i = 0; i < 2000; i++) {
      const config = randomCharacter(rnd), look = lookOf(config, i % 10);
      check(look);
      if (isEmpty(config)) continue;
      if (config.costume) expect(look.hat).toBeNull();
      expect(look.hairHex).toBe(catalog.hairColors.find((c) => c.id === config.hairColor)?.hex ?? null);
    }
  }, 30_000);

  it("pezzi che non esistono più non danno errori", () => {
    check(lookOf({ outfit: "outfit_mai_visto", hat: "hat_mai_visto", hair: "hair_mai_visto", hairColor: "boh" }, 3));
  });

  it("chi ha la faccia sua non porta niente che la copra", () => {
    const covers = catalog.items.filter((i) => ["hat", "costume", "glasses", "facial", "mouth"].includes(i.category));
    let removed = 0;
    for (const { id, category } of covers) {
      const config = { [category]: id, hair: "hair_short" } as CharacterConfig, plain = lookOf(config, 0), special = lookOf({ ...config, special: "iaco" }, 0);
      check(special);
      expect(special.hair).toBe(plain.hair);
      if (JSON.stringify(plain) !== JSON.stringify(special)) removed++;
    }
    expect(removed).toBeGreaterThan(0);
    expect(removed).toBeLessThan(covers.length);
  });
});
