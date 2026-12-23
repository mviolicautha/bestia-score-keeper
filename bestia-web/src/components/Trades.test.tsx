// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Collection } from "@/lib/avatar/collection";
import { catalog } from "@/lib/avatar/catalog";
import { collectibles } from "@/lib/avatar/packs";
import { setTradesForTests, type TradeBoard, type TradeOffer, type TradeService } from "@/lib/avatar/trades";
import { Trades } from "./Trades";

vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("@/lib/avatar/collection", () => ({ refreshCollection: vi.fn(async () => {}) }));

const [W, A, B] = collectibles.map((i) => i.id);
const label = (id: string) => collectibles.find((i) => i.id === id)!.label;

const offer: TradeOffer = {
  id: 7,
  groupId: "g1",
  groupName: "Amici",
  mine: false,
  author: { name: "Bruno", character: null },
  wanted: W,
  options: [A, B],
  status: "open",
  taker: null,
  given: null,
  createdAt: new Date().toISOString(),
  closedAt: null,
};

function setup(board: Partial<TradeBoard>, collection: Partial<Collection>) {
  const svc = {
    load: vi.fn(async () => ({ groups: [{ id: "g1", name: "Amici" }], open: [offer], recent: [], news: [], ...board })),
    accept: vi.fn(async () => ({ received: B, gave: W })),
    cancel: vi.fn(async () => {}),
    create: vi.fn(async () => ({ id: 8, coins: 0 })),
    markSeen: vi.fn(async () => {}),
  };
  setTradesForTests(svc as unknown as TradeService);
  const full: Collection = { coins: 300, welcome: false, daily: false, owned: new Set([W, A]), rewards: [], duplicates: [{ id: 1, itemId: W }], tradesNews: 0, ...collection };
  const onToast = vi.fn();
  render(<Trades collection={full} preselect={null} onPreselectUsed={() => {}} onToast={onToast} />);
  return { svc, onToast };
}

afterEach(() => {
  cleanup();
  setTradesForTests(null);
});

describe("scheda Scambi", () => {
  it("chi ha il pezzo cercato come doppione sceglie un pezzo offerto e lo scambio parte subito", async () => {
    const { svc, onToast } = setup({}, {});
    const card = await screen.findByRole("listitem", { name: `Annuncio di Bruno: cerca ${label(W)}` });
    expect(within(card).getByText("Ce l'hai doppio!")).toBeInTheDocument();
    // A ce l'ho già: non si prende
    expect(within(card).queryByRole("button", { name: `Scambia con ${label(A)}` })).toBeNull();
    fireEvent.click(within(card).getByRole("button", { name: `Scambia con ${label(B)}` }));
    fireEvent.click(screen.getByRole("button", { name: "Scambia" }));
    await waitFor(() => expect(svc.accept).toHaveBeenCalledWith(7, B));
    await waitFor(() => expect(onToast).toHaveBeenCalledWith(expect.objectContaining({ kind: "success" })));
  });

  it("senza il doppione del pezzo cercato non si accetta", async () => {
    setup({}, { duplicates: [] });
    const card = await screen.findByRole("listitem", { name: `Annuncio di Bruno: cerca ${label(W)}` });
    expect(within(card).queryByRole("button", { name: /Scambia con/ })).toBeNull();
    expect(within(card).getByText(`Hai ${label(W)}, ma non come doppione libero.`)).toBeInTheDocument();
  });

  it("il mio annuncio si annulla; con 3 annunci aperti non se ne crea un altro", async () => {
    const mine = (id: number) => ({ ...offer, id, mine: true });
    const { svc } = setup({ open: [mine(1), mine(2), mine(3)] }, {});
    expect(await screen.findByText("Hai già 3 annunci aperti")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nuovo annuncio/ })).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Annulla" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Annulla annuncio" }));
    await waitFor(() => expect(svc.cancel).toHaveBeenCalledWith(1));
  });

  it("si pubblica un annuncio: pezzo cercato e doppioni offerti", async () => {
    const { svc } = setup({ open: [] }, { owned: new Set([A, B]), duplicates: [{ id: 11, itemId: A }, { id: 12, itemId: B }] });
    fireEvent.click(await screen.findByRole("button", { name: /Nuovo annuncio/ }));
    const category = catalog.categories.find((c) => c.id === collectibles.find((i) => i.id === W)!.category)!.label;
    fireEvent.click(screen.getByRole("button", { name: category }));
    fireEvent.click(screen.getByRole("button", { name: `Cerco ${label(W)}` }));
    fireEvent.click(screen.getByRole("button", { name: `Offro ${label(B)}` }));
    fireEvent.click(screen.getByRole("button", { name: /Pubblica/ }));
    await waitFor(() => expect(svc.create).toHaveBeenCalledWith("g1", W, [12]));
  });
});
