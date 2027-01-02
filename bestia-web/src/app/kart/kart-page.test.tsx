// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { World } from "@/kart/mondo";
import { DEFAULT, loadChoice, loadRace, saveChoice, saveRace, setupOf } from "@/kart/partita";
import { setGroupsForTests, type GroupService } from "@/lib/groups";
import { route } from "@/test/setup-next";
import KartHome from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));
const me = { userId: "u", username: "anna", displayName: "Anna", character: null };
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => ({ account: me }) }));

const user = userEvent.setup();
beforeEach(() => {
  window.localStorage.clear();
  route.pushed = [];
});
afterEach(() => {
  cleanup();
  setGroupsForTests(null);
});

it("si sceglie chi corre e come, e si va in pista", async () => {
  const member = (name: string, isMe = false) => ({ id: name, name, role: "member", profileId: null, username: null, character: { outfit: "outfit_67" }, isMe });
  setGroupsForTests({ listMine: async () => [{ id: "g" }], get: async () => ({ id: "g", members: [member("Anna", true), member("Bruno")] }) } as unknown as GroupService);
  render(<KartHome />);
  await user.click(await screen.findByRole("button", { name: "Aggiungi Bruno" }));
  const grid = screen.getByRole("region", { name: "Chi corre" });
  expect(within(grid).getAllByRole("listitem")).toHaveLength(8);
  await user.click(within(screen.getByRole("group", { name: "Quanti kart" })).getByRole("button", { name: "4" }));
  await user.click(within(screen.getByRole("group", { name: "Cilindrata" })).getByRole("button", { name: "150cc" }));
  await user.click(within(screen.getByRole("group", { name: "Giri" })).getByRole("button", { name: "2" }));
  await user.click(screen.getByRole("button", { name: "Guida con Bruno" }));
  const tracks = screen.getByRole("radiogroup", { name: "Su che pista" });
  expect(within(tracks).getByRole("radio", { name: /Camucia/ })).toBeChecked();
  await user.click(within(tracks).getByRole("radio", { name: /Cortona/ }));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Gran Premio di Cortona");
  await user.click(screen.getByRole("button", { name: "In pista!" }));
  expect(route.pushed).toEqual(["/kart/gioca"]);
  expect(loadChoice()).toMatchObject({ track: "cortona", size: 4, laps: 2, engine: "150", people: [{ name: "Bruno" }, { name: "Anna" }] });
});

it("a tempo si corre da soli, e non si sceglie quanto sono forti gli altri", async () => {
  render(<KartHome />);
  await user.click(await screen.findByRole("button", { name: "A tempo" }));
  expect(within(screen.getByRole("region", { name: "Chi corre" })).getAllByRole("listitem")).toHaveLength(1);
  expect(screen.queryByRole("group", { name: "Quanto vanno forte gli altri" })).toBeNull();
});

it("si sceglie il Parterre, con i giri che ci si possono fare", async () => {
  render(<KartHome />);
  await user.click(await screen.findByRole("radio", { name: /^Parterre/ }));
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Su e giù per il Parterre");
  const laps = within(screen.getByRole("group", { name: "Giri" }));
  expect(laps.getAllByRole("button").map((b) => b.textContent)).toEqual(["1", "2", "3"]);
  await user.click(laps.getByRole("button", { name: "1" }));
  await user.click(screen.getByRole("button", { name: "In pista!" }));
  expect(loadChoice()).toMatchObject({ track: "parterre", laps: 1 });
});

it("una gara rimasta a metà si riprende; cominciandone un'altra si butta", async () => {
  const choice = { ...DEFAULT, people: [{ name: "Anna" }] }, w = new World(setupOf(choice));
  for (let i = 0; i < 60 * 8; i++) w.step(1 / 60, { steer: 0, gas: true, brake: false, drift: false, use: false });
  saveChoice(choice);
  saveRace(w);
  render(<KartHome />);
  await user.click(await screen.findByRole("button", { name: /Riprendi la gara interrotta/ }));
  expect(route.pushed).toEqual(["/kart/gioca"]);
  expect(loadRace(loadChoice())).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "In pista!" }));
  expect(loadRace(loadChoice())).toBeNull();
});
