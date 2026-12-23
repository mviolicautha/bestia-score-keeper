// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replay, type GameEvent } from "@/engine";
import type { GroupNight } from "@/lib/groupStats";
import GroupStatsPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("@/lib/useAccount", () => ({ useAccount: () => ({ account: { username: "anna", userId: "u-anna" } }) }));

const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena", "Fabio"];
const members = NAMES.map((name, i) => ({ id: `m${i}`, name, role: "member", profileId: null, username: null, character: null, isMe: i === 0 }));
const nights: GroupNight[] = [];
const games = [
  { id: "g1", title: "Venerdì", status: "ended", updatedAt: "2026-11-06T23:00:00Z", masterId: null },
  { id: "g2", title: "Sabato", status: "ended", updatedAt: "2026-11-07T23:00:00Z", masterId: null },
];

vi.mock("@/lib/groups", () => ({
  getGroups: () => ({
    get: async () => ({ id: "c1", name: "Gli amici del giovedì", inviteCode: "X", members, me: members[0], isAdmin: false }),
    listGames: async () => games,
  }),
}));
vi.mock("@/lib/statsData", () => ({ getStats: () => ({ groupNights: async () => nights }) }));

const win = (id: string, losers: string[][] = []): GameEvent => ({ type: "hand_played", winners: [{ playerIds: [id], tricks: 3 }], losers });
function night(gameId: string, title: string, endedAt: string, events: GameEvent[]): GroupNight {
  const added: GameEvent[] = NAMES.map((name, i) => ({ type: "player_added", playerId: `p${i}`, name }));
  return { gameId, title, endedAt, ...replay([{ type: "game_started", baseBetCents: 30 }, ...added, ...events]), memberOf: Object.fromEntries(NAMES.map((_, i) => [`p${i}`, `m${i}`])) };
}

afterEach(cleanup);

describe("statistiche della compagnia", () => {
  it("mostra premi, classifica, chi mantiene chi e record", async () => {
    // Dario vince due volte con Anna in bestia
    nights.splice(0, nights.length, night("g1", "Venerdì", games[0].updatedAt, [win("p3", [["p0"]])]), night("g2", "Sabato", games[1].updatedAt, [win("p3", [["p0"]])]));
    render(<GroupStatsPage />);
    expect(await screen.findByText("Il tribunale della compagnia")).toBeInTheDocument();
    expect(screen.getByText("Il Bancomat")).toBeInTheDocument();
    expect(screen.getByText(/offerti alla compagnia/)).toBeInTheDocument();
    expect(screen.getByText("Il Padrone del tavolo")).toBeInTheDocument();
    expect(screen.getByText("Classifica di sempre")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dario: vetrina degli obiettivi" })).toHaveAttribute("href", "/compagnie/c1/vetrina/m3");
    const dario = screen.getByRole("link", { name: "Dario: vetrina degli obiettivi" });
    expect(dario).toHaveTextContent("Giocate 2 su 2 · 100%");
    expect(dario).toHaveTextContent("Vinte 2 su 2 · 100%");
    const elena = screen.getByRole("link", { name: "Elena: vetrina degli obiettivi" });
    expect(elena).toHaveTextContent("Lasciate 2 su 2 · 100%");
    expect(elena).toHaveTextContent("Vinte 0 su 0 · —");
    expect(screen.getAllByText("ha mantenuto").length).toBeGreaterThan(0);
    expect(screen.getByText("Serata migliore")).toBeInTheDocument();
    expect(screen.getByText("Gli amici del giovedì")).toBeInTheDocument();
  });

  it("senza serate terminate lo dice", async () => {
    nights.splice(0, nights.length);
    render(<GroupStatsPage />);
    expect(await screen.findByText(/Ancora nessuna serata terminata/)).toBeInTheDocument();
  });
});
