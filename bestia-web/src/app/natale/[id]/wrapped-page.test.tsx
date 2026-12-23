// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { route } from "@/test/setup-next";
import { demoSeason } from "@/lib/wrappedDemo";
import WrappedPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/font/google", () => ({ Shrikhand: () => ({ variable: "v", style: { fontFamily: "Shrikhand" } }) }));
vi.mock("@/components/wrapped/wrapped.css", () => ({}));
vi.mock("@/lib/wrappedPoster", () => ({ drawPoster: () => Promise.reject(new Error("niente canvas")) }));

const world = vi.hoisted(() => ({ username: "anna", published: false, loaded: 0, watcher: () => {} }));
vi.mock("@/lib/useAccount", () => ({ useAccount: () => ({ account: { username: world.username, userId: "u" } }) }));
vi.mock("@/lib/releases", () => ({
  getReleases: () => ({ isPublished: async () => world.published, watch: (fn: () => void) => ((world.watcher = fn), () => {}) }),
}));
const demo = demoSeason();
vi.mock("@/lib/groups", () => ({
  getGroups: () => ({
    get: async () => ({ id: "c1", name: "I bestioni", members: demo.members, me: demo.members[0], isAdmin: false, inviteCode: "X" }),
    listGames: async () => demo.nights.map((n) => ({ id: n.gameId, title: n.title, status: "ended", updatedAt: n.endedAt, masterId: null })),
  }),
}));
vi.mock("@/lib/statsData", () => ({ getStats: () => ({ groupNights: async () => (world.loaded++, demo.nights) }) }));

const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(50)));
const stage = () => screen.getByRole("region", { name: "Natale in Bestia" });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse("2026-12-24T12:00:00+01:00") });
  Object.assign(world, { username: "anna", loaded: 0 });
  route.id = "c1";
  route.pushed = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Natale in Bestia", () => {
  it("prima dell'uscita resta segreto, e alle 20 del 26 si apre da solo", async () => {
    vi.setSystemTime(Date.parse("2026-12-26T19:59:20+01:00"));
    render(<WrappedPage />);
    await settle();
    expect(screen.getByText(/il cast è segreto/)).toBeInTheDocument();
    expect(world.loaded).toBe(0);
    await act(async () => void (await vi.advanceTimersByTimeAsync(61_000)));
    expect(stage()).toHaveAttribute("data-slide", "copertina");
  });

  it("il custode lo vede in anteprima", async () => {
    world.username = "vio";
    render(<WrappedPage />);
    await settle();
    expect(stage()).toBeInTheDocument();
  });

  it("si sfoglia fino in fondo e indietro, e si chiude", async () => {
    world.username = "vio";
    render(<WrappedPage />);
    await settle();
    const seen = new Set<string>();
    for (let i = 0; i < 60 && stage().dataset.slide !== "locandina"; i++) {
      seen.add(stage().dataset.slide!);
      fireEvent.keyDown(window, { key: "ArrowRight" });
      await settle();
    }
    for (const id of ["numeri", "soldi", "antagonista", "finanziatore", "compagno", "bestia", "protagonista", "podio", "tu", "coda"]) expect(seen).toContain(id);
    expect(screen.getByText("Non sono riuscito a creare la locandina.")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    await settle();
    expect(stage()).toHaveAttribute("data-slide", "coda");
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(route.pushed).toEqual(["/compagnie/c1"]);
  });

  // per ultimo: una volta pubblicato resta tale finché la pagina è aperta
  it("se il custode lo pubblica, chi è sulla pagina lo vede subito", async () => {
    render(<WrappedPage />);
    await settle();
    expect(screen.getByText(/il cast è segreto/)).toBeInTheDocument();
    world.published = true;
    world.watcher();
    await settle();
    await settle();
    expect(stage()).toBeInTheDocument();
  });
});
