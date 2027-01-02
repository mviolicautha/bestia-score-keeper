// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalStore as BiliardoLocal } from "@/biliardo/localStore";
import { setStoreForTests as setBiliardo, type BiliardoStore } from "@/biliardo/store";
import { CodeEntry } from "@/components/CodeEntry";
import { forgetHome } from "@/home/partite";
import { resetCollectionState, type CollectionState } from "@/lib/avatar/collection";
import { setGroupsForTests, type GroupService } from "@/lib/groups";
import { setHistoryForTests, type HistoryService } from "@/lib/history";
import { setOnlineForTests, type OnlineService } from "@/lib/online";
import { getRepository } from "@/lib/repository";
import { LocalStore as MercanteLocal } from "@/mercante/localStore";
import { setStoreForTests as setMercante, type MercanteStore } from "@/mercante/store";
import { route } from "@/test/setup-next";
import Home from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
const who = { account: null as object | null };
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => ({ account: who.account }) }));

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const game = (o: object) => ({ id: "x", code: "AAAAA", title: "", updatedAt: ago(1), ended: false, mine: false, playing: true, groupId: null, ...o });
const mercante = (o: object) => setMercante(Object.assign(Object.create(new MercanteLocal()) as MercanteStore, o));
const biliardo = (o: object) => setBiliardo(Object.assign(Object.create(new BiliardoLocal()) as BiliardoStore, o));
const online = (o: object) => setOnlineForTests({ playingGames: async () => [], gamesToWatch: async () => [], findGameByCode: async () => null, ...o } as unknown as OnlineService);

beforeEach(() => {
  window.localStorage.clear();
  route.pushed = [];
  who.account = null;
  forgetHome();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  setOnlineForTests(null);
  setHistoryForTests(null);
  setGroupsForTests(null);
  setMercante(null);
  setBiliardo(null);
  resetCollectionState();
});

describe("home", () => {
  it("si sceglie tra i quattro giochi", () => {
    render(<Home />);
    const games = screen.getByRole("region", { name: "A cosa si gioca?" });
    expect(within(games).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/bestia", "/mercante", "/biliardo", "/sparatutto"]);
    expect(screen.queryByRole("region", { name: "In corso" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Ultime partite" })).toBeNull();
  });

  it("mette insieme le partite in corso di tutti i giochi, prima quelle dove gioco", async () => {
    who.account = { userId: "u", username: "anna", displayName: "Anna", character: null };
    const id = await getRepository().createGame("Venerdì", 30);
    online({ gamesToWatch: async () => [{ id: "w", code: "KX7P2", title: "Da Luca", groupId: "c", groupName: "Amici" }] });
    setGroupsForTests({ listMine: async () => [{ id: "c", name: "Amici", memberCount: 4, myRole: "member" }] } as unknown as GroupService);
    mercante({ list: async () => [game({ id: "m", code: "MMMMM", title: "Fiera", groupId: "c" }), game({ id: "m2", title: "Vecchia fiera", ended: true })] });
    biliardo({ list: async () => [game({ id: "b", code: "BBBBB", title: "Sfida", updatedAt: ago(5) })] });
    render(<Home />);
    const live = await screen.findByRole("region", { name: "In corso" });
    await userEvent.click(await within(live).findByRole("button", { name: "Mostra le altre 2" }));
    await screen.findByRole("region", { name: "Le tue compagnie" });
    const rows = within(live).getAllByRole("link");
    expect(rows.map((r) => r.getAttribute("href"))).toEqual([`/partita/${id}`, "/mercante/g/MMMMM", "/biliardo/g/BBBBB", "/guarda/KX7P2"]);
    expect(rows[0]).toHaveTextContent("Bestia · piatto 0,00 €Riprendi");
    expect(rows[1]).toHaveTextContent("Mercante in Fiera · AmiciRientra");
    expect(rows[3]).toHaveTextContent("Guarda");
    expect(screen.getByRole("link", { name: /^Vecchia fiera/ })).toHaveAttribute("href", "/mercante/g/AAAAA");
    expect(within(screen.getByRole("region", { name: "A cosa si gioca?" })).getAllByText(/1 in corso/)).toHaveLength(3);
  });

  it.each([
    ["non risponde", () => Promise.reject(new Error("rete"))],
    ["non finisce mai di rispondere", () => new Promise(() => {})],
  ])("se un gioco %s gli altri si vedono lo stesso", async (_, list) => {
    mercante({ list });
    biliardo({ list: async () => [game({ title: "Sfida" })] });
    render(<Home />);
    expect(await screen.findByRole("link", { name: /^Sfida/ })).toBeInTheDocument();
  });

  it("con l'account mostra gettoni, bustine, premi e il saldo delle ultime serate", async () => {
    who.account = { userId: "u", username: "anna", displayName: "Anna", character: null };
    setHistoryForTests({ myHistory: async () => [{ gameId: "h", title: "Vigilia", endedAt: ago(48), groupId: null, groupName: null, isMaster: false, myName: "Anna", myBalanceCents: -360, playerCount: 5, winnerName: null, winnerBalanceCents: null }] } as unknown as HistoryService);
    resetCollectionState({ status: "ready", collection: { coins: 340, welcome: false, daily: true, owned: new Set(), rewards: [], packs: { classica: 1, oro: 0 }, goalsReady: 2, tradesNews: 1, adventReady: 0 } } as unknown as CollectionState);
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Anna");
    expect(screen.getByRole("link", { name: "340 gettoni: vai alle bustine" })).toHaveAttribute("href", "/bustine");
    const mine = screen.getByRole("region", { name: "La tua collezione" });
    expect(mine).toHaveTextContent("2 bustine da aprire");
    expect(within(mine).getByRole("link", { name: "2 premi da riscuotere" })).toHaveAttribute("href", "/obiettivi");
    expect(within(mine).getByRole("link", { name: "Una novità negli scambi" })).toHaveAttribute("href", "/armadietto?tab=scambi");
    expect(await screen.findByRole("link", { name: /^Vigilia/ })).toHaveTextContent("-3,60 €");
  });
});

describe("codice di una partita", () => {
  const enter = async (code: string) => {
    render(<CodeEntry />);
    await userEvent.click(screen.getByRole("button"));
    await userEvent.type(screen.getByLabelText(/Codice della partita/), code);
    await userEvent.click(screen.getByRole("button", { name: "Entra" }));
  };

  it("trova da solo di quale gioco è", async () => {
    online({});
    biliardo({ open: async (c: string) => (c === "BB7P2" ? "b" : null) });
    await enter("bb7p2");
    await waitFor(() => expect(route.pushed).toEqual(["/biliardo/g/BB7P2"]));
  });

  it("se non lo conosce nessuno può essere una stanza dello sparatutto", async () => {
    online({});
    await enter("zzzzz");
    expect(await screen.findByRole("alert")).toHaveTextContent("Nessuna partita con il codice ZZZZZ");
    expect(screen.getByRole("link", { name: "entra in piazza" })).toHaveAttribute("href", "/sparatutto/s/ZZZZZ");
    expect(route.pushed).toEqual([]);
  });

  it("senza rete non dice che la partita non esiste", async () => {
    online({ findGameByCode: async () => Promise.reject(new Error("rete")) });
    await enter("zzzzz");
    expect(await screen.findByRole("alert")).toHaveTextContent("Non riesco a cercare la partita");
  });
});
