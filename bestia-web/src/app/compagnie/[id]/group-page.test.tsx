// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BestiaHome from "@/app/bestia/page";
import { setOnlineForTests, type OnlineService } from "@/lib/online";
import { route } from "@/test/setup-next";
import GroupPage from "./page";

/** Chi è nella compagnia ma non gioca guarda la partita con un tocco, senza QR né codice. */
vi.mock("next/navigation", async () => {
  const { navigationMock } = await import("@/test/setup-next");
  const router = navigationMock.useRouter(); // sempre lo stesso, come in Next
  return { ...navigationMock, useRouter: () => router };
});
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("@/lib/useAccount", () => {
  const account = { username: "anna", userId: "u", character: null };
  return { useAccount: () => ({ account }) };
});
vi.mock("@/lib/groups", () => {
  const game = (id: string, masterId: string) => ({ id, title: id, status: "in_progress", updatedAt: "2026-12-28T21:00:00Z", masterId });
  const service = {
    listMine: async () => [{ id: "c1", name: "Amici", memberCount: 6, myRole: "member" }],
    get: async () => ({ id: "c1", name: "Amici", inviteCode: "X", members: [], me: null, isAdmin: false }),
    listGames: async () => [game("Da Luca", "luca"), game("Gioco qui", "luca"), game("Conduco io", "u")],
    subscribe: () => () => {},
  };
  return { getGroups: () => service };
});

beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  route.id = "c1";
  setOnlineForTests({
    playingGames: async () => [],
    gamesToWatch: async () => [{ id: "Da Luca", code: "KX7P2", title: "Da Luca", groupId: "c1", groupName: "Amici" }],
  } as unknown as OnlineService);
});
afterEach(() => {
  cleanup();
  setOnlineForTests(null);
});

it("nella compagnia 'Guarda' c'è solo accanto alla partita in cui non gioco", async () => {
  render(<GroupPage />);
  expect(await screen.findByRole("link", { name: "Guarda Da Luca" })).toHaveAttribute("href", "/guarda/KX7P2");
  expect(screen.getAllByRole("link", { name: /^Guarda/ })).toHaveLength(1);
  expect(screen.getByRole("link", { name: /Conduco io/ })).toHaveAttribute("href", "/partita/Conduco io");
});

it("tra le partite di Bestia quella in diretta della compagnia si apre per guardarla", async () => {
  render(<BestiaHome />);
  const card = await screen.findByRole("link", { name: /In diretta · Amici/ });
  expect(card).toHaveAttribute("href", "/guarda/KX7P2");
  expect(card).toHaveTextContent("Guarda");
  expect(screen.queryByText(/Nessuna partita ancora/)).not.toBeInTheDocument();
});
