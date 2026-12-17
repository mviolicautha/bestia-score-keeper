// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CollectionError, resetCollectionState, type Collection } from "@/lib/avatar/collection";
import { GIFTS } from "@/lib/gifts";
import { TRADE } from "@/lib/avatar/trades";
import { GiftPopupInner } from "./GiftPopup";

vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("@/lib/sounds", () => ({ play: vi.fn(), unlock: vi.fn(async () => {}) }));

const GIFT = "scambi-2026-12";

function ready(gifts?: string[]): Collection {
  return { coins: 40, welcome: false, daily: false, owned: new Set(), rewards: [], packs: { classica: 0, oro: 0 }, gifts };
}

afterEach(() => {
  cleanup();
  resetCollectionState({ status: "off" });
});

describe("popup del regalo", () => {
  it("spiega gli scambi e dice perché si regala la bustina d'oro", () => {
    resetCollectionState({ status: "ready", collection: ready([GIFT]) });
    render(<GiftPopupInner svc={{ claimGift: vi.fn() }} />);
    expect(screen.getByRole("dialog", { name: "Arrivano gli scambi!" })).toBeInTheDocument();
    expect(screen.getByText((t) => t.includes(`annuncio (${TRADE.price} gettoni)`))).toBeInTheDocument();
    expect(screen.getByText(GIFTS[GIFT].reason)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Riscatta bustina e 60 gettoni" })).toBeInTheDocument();
  });

  it("i gettoni del regalo sono quelli del database", () => {
    const sql = (name: string) => readFileSync(join(__dirname, "../../supabase/migrations", name), "utf8");
    const g = GIFTS[GIFT];
    expect(sql("0017_regalo_scambi.sql")).toContain(`values ('${g.id}', '${g.pack}')`);
    expect(sql("0018_regalo_gettoni.sql")).toContain(`update public.gifts set coins = ${g.coins} where id = '${g.id}'`);
  });

  it("il regalo di Natale: 10 bustine d'oro, gli stessi valori del database", async () => {
    const sql = readFileSync(join(__dirname, "../../supabase/migrations/0020_regalo_natale.sql"), "utf8");
    const g = GIFTS["natale-2026"];
    expect(sql).toContain(`values ('${g.id}', '${g.pack}', ${g.coins}, ${g.quantity}, true, true)`);

    resetCollectionState({ status: "ready", collection: ready([g.id]) });
    const claimGift = vi.fn(async () => ({ coins: 40, packs: { classica: 0, oro: 10 } }));
    render(<GiftPopupInner svc={{ claimGift }} />);
    expect(screen.getByRole("dialog", { name: g.title })).toBeInTheDocument();
    expect(screen.getByText("×10")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Riscatta 10 bustine" })));
    expect(claimGift).toHaveBeenCalledWith(g.id);
    expect(screen.getByText("Sono tue!")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Aprile ora/ })).toHaveAttribute("href", "/bustine");
  });

  it("non compare senza regali, con regali sconosciuti o per gli ospiti", () => {
    for (const state of [
      { status: "ready", collection: ready([]) },
      { status: "ready", collection: ready(undefined) },
      { status: "ready", collection: ready(["boh"]) },
      { status: "guest" },
    ] as const) {
      resetCollectionState(state);
      const { unmount } = render(<GiftPopupInner svc={{ claimGift: vi.fn() }} />);
      expect(screen.queryByRole("dialog")).toBeNull();
      unmount();
    }
  });

  it("riscattando, la bustina va tra quelle vinte e il popup dice dove trovarla", async () => {
    resetCollectionState({ status: "ready", collection: ready([GIFT]) });
    const claimGift = vi.fn(async () => ({ coins: 100, packs: { classica: 0, oro: 1 } }));
    render(<GiftPopupInner svc={{ claimGift }} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Riscatta/ })));
    expect(claimGift).toHaveBeenCalledWith(GIFT);
    expect(screen.getByText("È tua!")).toBeInTheDocument();
    expect(screen.getByText(/60 gettoni sono già nel tuo saldo/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Aprila ora/ })).toHaveAttribute("href", "/bustine");
    fireEvent.click(screen.getByRole("button", { name: "Dopo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("se il regalo è già stato riscattato altrove sparisce; se manca la rete si può riprovare", async () => {
    resetCollectionState({ status: "ready", collection: ready([GIFT]) });
    const claimGift = vi
      .fn()
      .mockRejectedValueOnce(new CollectionError("Nessuna connessione.", "offline"))
      .mockRejectedValueOnce(new CollectionError("già", "gift_claimed"));
    render(<GiftPopupInner svc={{ claimGift }} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Riscatta/ })));
    expect(screen.getByText("Nessuna connessione.")).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Riscatta/ })));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("«Più tardi» lo chiude (torna al prossimo accesso)", () => {
    resetCollectionState({ status: "ready", collection: ready([GIFT]) });
    render(<GiftPopupInner svc={{ claimGift: vi.fn() }} />);
    fireEvent.click(screen.getByRole("button", { name: "Più tardi" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
