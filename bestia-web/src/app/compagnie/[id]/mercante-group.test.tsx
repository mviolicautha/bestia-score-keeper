// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { route } from "@/test/setup-next";
import MercanteHome from "@/app/mercante/page";
import { setGroupsForTests, type GroupService } from "@/lib/groups";
import { LocalStore } from "@/mercante/localStore";
import { setStoreForTests, type GameInfo, type MercanteStore } from "@/mercante/store";
import GroupPage from "./page";

/** Il Mercante usa le compagnie della Bestia: stessi membri, partite e statistiche a parte. */
vi.mock("next/navigation", async () => {
  const { navigationMock } = await import("@/test/setup-next");
  const router = navigationMock.useRouter();
  return { ...navigationMock, useRouter: () => router };
});
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));
const me = { userId: "u", username: "anna99", displayName: "Anna99", character: null };
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => ({ account: me }) }));

const user = userEvent.setup();
const member = (id: string, name: string, isMe = false) => ({ id, name, role: "member", profileId: isMe ? "u" : null, username: null, character: null, isMe });
const group = { id: "c1", name: "Amici", inviteCode: "X", members: [member("m1", "Anna", true), member("m2", "Bruno")], me: member("m1", "Anna", true), isAdmin: false };

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  route.id = "c1";
  route.pushed = [];
  setGroupsForTests({
    listMine: async () => [{ id: "c1", name: "Amici", memberCount: 2, myRole: "member" }],
    get: async () => group,
    listGames: async () => [{ id: "b", title: "Serata di Bestia", status: "in_progress", updatedAt: "2026-12-28T21:00:00Z", masterId: "x" }],
    subscribe: () => () => {},
  } as unknown as GroupService);
});
afterEach(() => {
  cleanup();
  setGroupsForTests(null);
  setStoreForTests(null);
  window.history.replaceState(null, "", "/");
});

it("dalla compagnia si crea una partita di Mercante con i suoi membri", async () => {
  const create = vi.fn(async () => ({ id: "g1" }) as GameInfo);
  const claim = vi.fn();
  setStoreForTests(Object.assign(Object.create(new LocalStore()) as MercanteStore, { online: true, create, claim }));
  window.history.replaceState(null, "", "/mercante?compagnia=c1");
  render(<MercanteHome />);
  await user.click(await screen.findByRole("button", { name: "Aggiungi Bruno" }));
  expect(screen.getByRole("button", { name: "Togli Anna" })).toBeInTheDocument(); // io, con il nome della compagnia e non quello dell'account
  await user.type(screen.getByLabelText(/^Giocatori/), "Zio{Enter}");
  await user.click(screen.getByRole("button", { name: "Dai le carte" }));
  await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
  expect((create.mock.calls[0] as unknown[])[3]).toEqual({ groupId: "c1", members: { p0: "m1", p1: "m2" } });
  expect(claim).not.toHaveBeenCalled();
});

it("nella compagnia le partite dei due giochi stanno in due elenchi", async () => {
  const game = { id: "g", code: "KX7P2", title: "Mercante di Natale", updatedAt: "2026-12-28T21:00:00Z", ended: true, mine: false, groupId: "c1" };
  setStoreForTests(Object.assign(Object.create(new LocalStore()) as MercanteStore, { online: true, groupGames: async () => [game] }));
  render(<GroupPage />);
  const mercante = within(await screen.findByRole("region", { name: "Mercante in Fiera" }));
  expect(mercante.getByRole("link", { name: /Mercante di Natale/ })).toHaveAttribute("href", "/mercante/g/KX7P2");
  expect(mercante.getByRole("link", { name: /Statistiche del Mercante/ })).toHaveAttribute("href", "/compagnie/c1/statistiche/mercante");
  expect(mercante.queryByText("Serata di Bestia")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Serata di Bestia/ })).toHaveAttribute("href", "/gioca/b");
});
