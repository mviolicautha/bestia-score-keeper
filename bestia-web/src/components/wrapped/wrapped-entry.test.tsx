// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import AccountPage from "@/app/account/page";
import GroupPage from "@/app/compagnie/[id]/page";
import { route } from "@/test/setup-next";

/** Da dove si arriva a "Natale in Bestia": pagina iniziale, compagnia, e il pulsante del custode. */
vi.mock("next/navigation", async () => {
  const { navigationMock } = await import("@/test/setup-next");
  const router = navigationMock.useRouter(); // sempre lo stesso, come in Next
  return { ...navigationMock, useRouter: () => router };
});
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));

const world = vi.hoisted(() => ({ username: "anna", keeper: false, published: false, publish: 0, watchers: new Set<() => void>() }));
vi.mock("@/lib/useAccount", async (original) => {
  const accounts = {};
  return { ...(await original<object>()), restartApp: () => {}, useAccount: () => ({ account: { username: world.username, userId: "u", character: null }, reload: async () => {}, accounts }) };
});
vi.mock("@/lib/releases", () => ({
  getReleases: () => ({
    isPublished: async () => world.published,
    canPublish: async () => world.keeper && !world.published,
    publish: async () => {
      world.publish++;
      world.published = true;
      world.watchers.forEach((f) => f());
    },
    watch: (f: () => void) => (world.watchers.add(f), () => void world.watchers.delete(f)),
  }),
}));
vi.mock("@/lib/groups", () => {
  const service = {
    listMine: async () => [
      { id: "c1", name: "I bestioni", memberCount: 6, myRole: "member" },
      { id: "c2", name: "Mai giocato", memberCount: 2, myRole: "member" },
    ],
    get: async () => ({ id: "c1", name: "I bestioni", inviteCode: "X", members: [], me: null, isAdmin: false }),
    listGames: async () => [{ id: "g1", title: "Vigilia", status: "ended", updatedAt: "2026-12-20T22:00:00Z", masterId: null }],
    subscribe: () => () => {},
  };
  return { getGroups: () => service };
});
vi.mock("@/lib/history", () => {
  const service = {
    myHistory: async () => [{ gameId: "g1", title: "Vigilia", endedAt: "2026-12-20T22:00:00Z", groupId: "c1", groupName: "I bestioni", isMaster: false, myName: "Anna", myBalanceCents: 30, playerCount: 6, winnerName: "Anna", winnerBalanceCents: 30 }],
    resultsOf: async () => ({}),
  };
  return { getHistory: () => service };
});

const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(50)));
const card = () => screen.queryByRole("link", { name: /Natale in Bestia/ });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-26T19:00:00+01:00") });
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia;
  Object.assign(world, { username: "anna", keeper: false });
  route.id = "c1";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("arrivare a Natale in Bestia", () => {
  it("in Home compare alle 20, solo per le compagnie con cui ho giocato, e poi sparisce", async () => {
    render(<Home />);
    await settle();
    expect(card()).toBeNull();
    await act(async () => void (await vi.advanceTimersByTimeAsync(61 * 60_000)));
    expect(card()).toHaveAttribute("href", "/natale/c1");
    expect(screen.queryByText(/Mai giocato è uscito/)).toBeNull();
    vi.setSystemTime(Date.parse("2027-01-08T12:00:00+01:00"));
    await act(async () => void (await vi.advanceTimersByTimeAsync(31_000)));
    expect(card()).toBeNull();
  });

  it("nella compagnia prima dell'uscita lo vede solo il custode", async () => {
    render(<GroupPage />);
    await settle();
    expect(screen.getByText("I bestioni")).toBeInTheDocument();
    expect(card()).toBeNull();
    cleanup();
    world.username = "vio";
    render(<GroupPage />);
    await settle();
    expect(card()).toHaveTextContent("Anteprima");
  });

  // per ultimo: una volta pubblicato resta tale finché la pagina è aperta
  it("il pulsante c'è solo per il custode, chiede conferma, pubblica e sparisce", async () => {
    render(<AccountPage />);
    await settle();
    expect(screen.queryByText("Pubblica Natale in Bestia")).toBeNull();
    cleanup();
    Object.assign(world, { username: "vio", keeper: true });
    render(<AccountPage />);
    await settle();
    fireEvent.click(screen.getByText("Pubblica Natale in Bestia"));
    expect(world.publish).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Pubblica" }));
    await settle();
    expect(world.publish).toBe(1);
    expect(screen.queryByText("Pubblica Natale in Bestia")).toBeNull();
    cleanup();
    world.username = "anna";
    render(<Home />);
    await settle();
    expect(card()).toBeInTheDocument();
  });
});
