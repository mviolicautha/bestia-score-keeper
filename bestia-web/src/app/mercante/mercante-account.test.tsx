// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { route } from "@/test/setup-next";
import { itemsOf } from "@/lib/avatar/catalog";
import { characterKey, resetCharacterCache, saveCharacter } from "@/lib/avatar/store";
import { SPLITS, deal, replay } from "@/mercante/engine";
import { LocalStore } from "@/mercante/localStore";
import { setStoreForTests, type MercanteStore } from "@/mercante/store";
import MercanteHome from "./page";
import MercantePlayerPage from "./g/[code]/page";
import MercanteTvPage from "./tv/[code]/page";
import MercanteStatsPage from "./statistiche/page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));

const me = { userId: "u", username: "anna" as string | null, displayName: "Anna" as string | null, character: null };
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => ({ account: me }) }));

const hair = itemsOf("hair")[0].id;
const user = userEvent.setup();

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetCharacterCache();
  route.pushed = [];
  Object.assign(me, { username: "anna", displayName: "Anna" });
});
afterEach(() => {
  cleanup();
  setStoreForTests(null);
});

async function table(faces: Record<string, object> = {}) {
  const { event, secret } = deal({ players: ["Anna", "Bruno"].map((name, i) => ({ id: `p${i}`, name })), entryCents: 500, handSize: 3, split: [...SPLITS.equilibrato.split], foolRefund: false });
  const store = new LocalStore();
  const load = store.load.bind(store);
  store.load = async (id) => {
    const snap = await load(id);
    return snap && { ...snap, faces };
  };
  setStoreForTests(store);
  const game = await store.create("Natale", event, secret);
  route.code = game.code;
  return store;
}

it("chi ha un account è già tra i giocatori, prende il posto e porta i personaggi", async () => {
  const claimed: string[] = [];
  const local = new LocalStore();
  const online = Object.assign(Object.create(local) as MercanteStore, { online: true, claim: async (_: string, p: string) => void claimed.push(p) });
  setStoreForTests(online);
  saveCharacter("Bruno", { hair });
  render(<MercanteHome />);
  await user.click(screen.getByRole("button", { name: /Nuova partita/ }));
  await user.type(screen.getByLabelText(/^Giocatori/), "Bruno{Enter}");
  // chi conduce gioca: c'è già, ma si può togliere e rimettere
  await user.click(await screen.findByRole("button", { name: "Togli Anna" }));
  await user.click(screen.getByRole("button", { name: "Anna (tu)" }));
  expect(screen.queryByRole("button", { name: "Anna (tu)" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Togli Anna" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Dai le carte" }));
  await vi.waitFor(() => expect(route.pushed).toHaveLength(1));
  expect(claimed).toEqual(["p0"]);
  const [start] = JSON.parse(window.localStorage.getItem("mercante:games")!)[0].events;
  expect(start.characters).toEqual({ p1: { hair } });
  expect(replay([start]).phase).toBe("asta");
});

it("la TV mostra il personaggio del profilo di chi è collegato", async () => {
  await table({ p1: { hair } });
  render(<MercanteTvPage />);
  const rows = within(await screen.findByRole("list", { name: "Giocatori" })).getAllByRole("listitem");
  expect(rows[0].querySelector("svg, img")).toBeNull(); // Anna: solo l'iniziale
  expect(rows[1].querySelector("svg, img")).not.toBeNull();
});

it("dal telefono si cambia il personaggio, e va nel profilo", async () => {
  const store = await table();
  const save = vi.spyOn(store, "saveCharacter");
  render(<MercantePlayerPage />);
  await user.click(await screen.findByRole("button", { name: /Anna/ }));
  await user.click(await screen.findByRole("button", { name: "Il mio personaggio" }));
  await user.click(screen.getByRole("button", { name: /A caso|Sorprendimi|casuale/i }));
  await user.click(screen.getByRole("button", { name: /^Salva/ }));
  await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(Object.keys(JSON.parse(window.localStorage.getItem("bestia:characters")!))).toEqual([characterKey("Anna")]);
});

it("un ospite può entrare con l'account e tornare alla partita", async () => {
  Object.assign(me, { username: null, displayName: null });
  await table();
  render(<MercantePlayerPage />);
  expect(await screen.findByRole("link", { name: "Entra prima" })).toHaveAttribute("href", `/account?next=${encodeURIComponent(`/mercante/g/${route.code}`)}`);
});

it("le statistiche sono divise: da quelle del Mercante si passa a quelle della Bestia", async () => {
  setStoreForTests(new LocalStore());
  render(<MercanteStatsPage />);
  expect(await screen.findByText(/Ancora nessuna partita finita di Mercante/)).toBeInTheDocument();
  const nav = within(screen.getByRole("navigation", { name: "Scegli il gioco" }));
  expect(nav.getByRole("link", { name: "Bestia" })).toHaveAttribute("href", "/statistiche");
  expect(nav.getByRole("link", { name: "Mercante in Fiera" })).toHaveAttribute("aria-current", "page");
});
