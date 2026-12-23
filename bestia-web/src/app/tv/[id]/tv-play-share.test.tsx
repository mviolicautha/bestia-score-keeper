// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getRepository } from "@/lib/repository";
import { route } from "@/test/setup-next";
import TvPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

it("in classifica c'è la percentuale di mani giocate, solo dopo la prima mano", async () => {
  const repo = getRepository();
  const id = await repo.createGame("TV", 30);
  route.id = id;
  for (const [i, name] of ["Anna", "Bruno", "Carla", "Dario", "Elena"].entries())
    await repo.appendEvent(id, { type: "player_added", playerId: `p${i}`, name }, "in_progress");
  render(<TvPage />);
  await screen.findByText("Fa le carte Anna", { exact: false });
  expect(screen.queryByText(/^gioca/)).toBeNull();
  cleanup();

  await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [["p3"]] }, "in_progress");
  await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] }, "in_progress");
  render(<TvPage />);
  expect(await screen.findByTitle("Ha giocato 2 mani su 2")).toHaveTextContent("gioca 100%");
  expect(screen.getByTitle("Ha giocato 1 mani su 2")).toHaveTextContent("gioca 50%");
  expect(screen.getAllByTitle("Ha giocato 0 mani su 2")).toHaveLength(3);
});
