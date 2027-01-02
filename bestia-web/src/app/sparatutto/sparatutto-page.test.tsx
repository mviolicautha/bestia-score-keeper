// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setGroupsForTests, type GroupService } from "@/lib/groups";
import { loadChoice } from "@/sparatutto/partita";
import { route } from "@/test/setup-next";
import ShooterHome from "./page";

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

it("si comanda il proprio personaggio, e gli amici della compagnia si aggiungono con un tocco", async () => {
  const member = (name: string, isMe = false) => ({ id: name, name, role: "member", profileId: null, username: null, character: { outfit: "outfit_67" }, isMe });
  setGroupsForTests({ listMine: async () => [{ id: "g" }], get: async () => ({ id: "g", members: [member("Anna", true), member("Bruno")] }) } as unknown as GroupService);
  render(<ShooterHome />);
  const spade = await screen.findByRole("region", { name: "Spade" });
  expect(within(spade).getByText("Anna")).toBeInTheDocument();
  await user.click(await screen.findByRole("button", { name: "Aggiungi Bruno" }));
  expect(within(screen.getByRole("region", { name: "Coppe" })).getByText("Bruno")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Sposta Bruno nelle Spade" }));
  expect(within(screen.getByRole("region", { name: "Spade" })).getByText("Bruno")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "In piazza!" }));
  expect(route.pushed).toEqual(["/sparatutto/gioca"]);
  expect(loadChoice().people).toEqual([expect.objectContaining({ name: "Anna", team: 0 }), { name: "Bruno", team: 0, character: expect.objectContaining({ outfit: "outfit_67" }) }]);
});

it("tutti contro tutti: cambiano i traguardi, e si può comandare un altro", async () => {
  render(<ShooterHome />);
  await user.click(await screen.findByRole("radio", { name: /Tutti contro tutti/ }));
  expect(screen.queryByRole("region", { name: "Spade" })).toBeNull();
  await user.type(screen.getByLabelText("Aggiungi un amico"), "Carla{Enter}");
  await user.type(screen.getByLabelText("Aggiungi un amico"), "carla{Enter}");
  expect(screen.getByRole("alert")).toHaveTextContent("c'è già");
  await user.click(screen.getByRole("button", { name: "Gioca con Carla" }));
  await user.click(within(screen.getByRole("group", { name: "Eliminazioni per vincere" })).getByRole("button", { name: "25" }));
  await user.click(screen.getByRole("button", { name: "In piazza!" }));
  expect(loadChoice()).toMatchObject({ mode: "tutti", goal: 25, people: [{ name: "Carla" }, { name: "Anna" }] });
});

it("si sceglie la piazza, e la volta dopo si ritrova", async () => {
  render(<ShooterHome />);
  const piazze = within(await screen.findByRole("radiogroup", { name: "In che piazza" }));
  expect(piazze.getByRole("radio", { name: /Repubblica/ })).toBeChecked();
  await user.click(piazze.getByRole("radio", { name: /Château-Chinon/ }));
  await user.click(screen.getByRole("button", { name: "In piazza!" }));
  expect(loadChoice().map).toBe("chinon");
});

it("si sceglie come tenere il telefono: orizzontale se non si dice niente, e la scelta resta", async () => {
  render(<ShooterHome />);
  const hold = within(await screen.findByRole("group", { name: "Come tieni il telefono" }));
  expect(hold.getByRole("button", { name: "orizzontale" })).toHaveAttribute("aria-pressed", "true");
  await user.click(hold.getByRole("button", { name: "verticale" }));
  expect(hold.getByRole("button", { name: "verticale" })).toHaveAttribute("aria-pressed", "true");
  expect(window.localStorage.getItem("bestia:pref:sparatutto-verso")).toBe("verticale");
});

it("si va in giro per tutta Camucia, e quanta gente c'è resta scelto", async () => {
  render(<ShooterHome />);
  const giro = within(await screen.findByRole("region", { name: "GTA Camucia" }));
  await user.click(giro.getByRole("button", { name: "Nessuno" }));
  expect(giro.getByText(/Sei da solo/)).toBeInTheDocument();
  await user.click(giro.getByRole("button", { name: "Vai in paese" }));
  expect(route.pushed).toEqual(["/sparatutto/camucia"]);
  expect(window.localStorage.getItem("bestia:pref:sparatutto-gente")).toBe("nessuno");
});
