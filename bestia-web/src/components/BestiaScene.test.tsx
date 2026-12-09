// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { itemsOf } from "@/lib/avatar/catalog";
import { BestiaScene, sceneFor } from "./BestiaScene";
import { BY_BACK, WIN_BY_BACK } from "./bestia/scenes";

const outfit = itemsOf("outfit")[0].id;

describe("scenette della bestia", () => {
  afterEach(cleanup);

  it("sceglie la scena dal dietro: dedicata, generica, o nessuna senza personaggio", () => {
    expect(sceneFor({ outfit, back: "back_dragon" })).toBe("drago");
    expect(sceneFor({ outfit, back: "back_bara" })).toBe("bara");
    expect(sceneFor({ outfit, back: "back_presidente" })).toBe("presidente");
    expect(sceneFor({ outfit, back: "back_aura" })).toBe("aura");
    expect(sceneFor({ outfit })).toBe("generica");
    expect(sceneFor({})).toBeNull();
    expect(sceneFor(null)).toBeNull();
  });

  it("ogni scena dedicata corrisponde a un dietro che esiste", () => {
    const backs = new Set(itemsOf("back").map((b) => b.id));
    for (const id of Object.keys(BY_BACK)) expect(backs).toContain(id);
  });

  it("gli esattori si portano via il vestito ma lasciano il personaggio", () => {
    const { container } = render(<BestiaScene config={{ outfit, back: "back_esattori" }} />);
    expect((container.querySelector(`[data-layer="${outfit}"]`) as HTMLElement).style.animation).toContain("bestia-take");
    expect((container.querySelector('[data-layer="base"]') as HTMLElement).style.animation).toBe("");
  });

  it("anima il dietro a parte dal resto del personaggio", () => {
    const { container } = render(<BestiaScene config={{ outfit, back: "back_bara" }} />);
    const back = container.querySelector('[data-layer="back_bara"]') as HTMLElement;
    expect(back.style.animation).toContain("bestia-dim");
    expect(back.parentElement!.querySelector('[data-layer="base"]')!.parentElement).not.toBe(back.parentElement);
  });

  it("senza personaggio non disegna niente (resta il cinghiale)", () => {
    const { container } = render(<BestiaScene config={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("scenette della vittoria", () => {
  afterEach(cleanup);
  const outfit = itemsOf("outfit")[0]?.id;

  it("ogni dietro ha la sua festa, e chi non ha dietro la corona generica", () => {
    for (const back of itemsOf("back")) expect(sceneFor({ outfit, back: back.id }, "vittoria")).toBe(WIN_BY_BACK[back.id]);
    expect(sceneFor({ outfit, back: "back_dragon" }, "vittoria")).toBe("v_drago");
    expect(sceneFor({ outfit }, "vittoria")).toBe("v_generica");
    expect(sceneFor(null, "vittoria")).toBeNull();
  });

  it("disegna la scena di vittoria al posto di quella della bestia", () => {
    const { container } = render(<BestiaScene config={{ outfit, back: "back_dragon" }} mood="vittoria" />);
    expect(container.querySelector("[data-scene]")).toHaveAttribute("data-scene", "v_drago");
  });
});
