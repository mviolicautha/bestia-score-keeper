// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replay, type BiliardoEvent, type StartedEvent } from "@/biliardo/engine";
import { LocalStore } from "@/biliardo/localStore";
import { setStoreForTests, type BiliardoStore, type GameInfo, type Snapshot } from "@/biliardo/store";
import { rack } from "@/biliardo/table";
import GroupPage from "@/app/compagnie/[id]/page";
import { setGroupsForTests, type GroupService } from "@/lib/groups";
import { route } from "@/test/setup-next";
import BiliardoGamePage from "./g/[code]/page";
import BiliardoHome from "./page";
import BiliardoStatsPage from "./statistiche/page";
import BiliardoTvPage from "./tv/[code]/page";

vi.mock("next/navigation", async () => {
  const { navigationMock } = await import("@/test/setup-next");
  const router = navigationMock.useRouter();
  return { ...navigationMock, useRouter: () => router };
});
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));
const me = { userId: "u", username: "anna" as string | null, displayName: "Anna" as string | null, character: null };
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => ({ account: me }) }));

const user = userEvent.setup();
/** I fotogrammi li decide il test. */
let frames: FrameRequestCallback[] = [];
let now = 0;
const run = (seconds: number) =>
  act(async () => {
    for (let t = 0; t < seconds; t += 0.05) {
      now += 50;
      const due = frames;
      frames = [];
      due.forEach((fn) => fn(now));
    }
  });

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  // jsdom non disegna: si gioca dall'alto, su un canvas finto.
  window.localStorage.setItem("bestia:pref:biliardo-vista", "alto");
  window.localStorage.setItem("bestia:pref:biliardo-vista-tv", "alto");
  const paint = new Proxy({}, { get: (_, k) => (k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(paint as never);
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  frames = [];
  now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => frames.push(fn));
  vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
  Element.prototype.setPointerCapture = () => {};
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, value: 300 });
  route.pushed = [];
  Object.assign(me, { username: "anna", displayName: "Anna" });
});
afterEach(() => {
  cleanup();
  setStoreForTests(null);
  setGroupsForTests(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "clientHeight");
  window.history.replaceState(null, "", "/");
});

const first = (o: Partial<StartedEvent> = {}): StartedEvent => ({
  type: "started", players: [{ id: "p0", name: "Anna" }, { id: "p1", name: "Bruno" }], teams: [["p0"], ["p1"]], target: 1, aid: true, rack: rack(() => 0.4), ...o,
});
async function table(o: Partial<StartedEvent> = {}) {
  const store = new LocalStore();
  setStoreForTests(store);
  const game = await store.create("Sfida", first(o));
  route.code = game.code;
  return { store, game };
}
/** La stessa partita, ma online e con i posti dati. */
async function online(seat: Partial<Snapshot>, o: Partial<GameInfo> = {}) {
  const { store, game } = await table();
  const load: BiliardoStore["load"] = async (id) => {
    const snap = await store.load(id);
    return snap && { ...snap, ...seat, game: { ...snap.game, ...o } };
  };
  const fake = Object.assign(Object.create(store) as BiliardoStore, { online: true, load, claim: vi.fn(async () => {}) });
  setStoreForTests(fake);
  return { fake, game, store };
}
const power = () => screen.getByRole("slider", { name: /Forza/ });
function pull(by: number) {
  fireEvent.pointerDown(power(), { pointerId: 1, clientY: 0 });
  fireEvent.pointerMove(power(), { pointerId: 1, clientY: by });
  fireEvent.pointerUp(power(), { pointerId: 1, clientY: by });
}
const events = async (store: BiliardoStore, id: string): Promise<BiliardoEvent[]> => (await store.load(id))!.events;

describe("nuova partita", () => {
  it("chi ha un account c'è già; in tre non si gioca, in quattro si fanno le coppie", async () => {
    const store = new LocalStore();
    setStoreForTests(store);
    render(<BiliardoHome />);
    await user.click(await screen.findByRole("button", { name: /Nuova partita/ }));
    const add = (name: string) => user.type(screen.getByLabelText(/^Giocatori/), `${name}{Enter}`);
    expect(screen.getByRole("button", { name: "Servono due o quattro giocatori" })).toBeDisabled();
    await add("Bruno");
    await add("Carla");
    expect(screen.getByRole("button", { name: /in tre non si gioca/ })).toBeDisabled();
    await add("Dino");
    await user.click(screen.getByRole("button", { name: "Sposta Anna dall'altra parte" }));
    const breakers = within(screen.getByRole("region", { name: "Chi spacca" }));
    expect(breakers.getByText("Bruno")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "3" }));
    await user.click(screen.getByRole("checkbox", { name: /Aiuto alla mira/ }));
    await user.click(screen.getByRole("button", { name: "Metti le bilie" }));
    await vi.waitFor(() => expect(route.pushed).toHaveLength(1));
    const [game] = await store.list(), [start] = (await events(store, game.id)) as [StartedEvent];
    expect(route.pushed).toEqual([`/biliardo/g/${game.code}`]);
    expect(start).toMatchObject({ target: 3, aid: false, teams: [["p1", "p2"], ["p0", "p3"]] });
    expect(replay([start]).turn.playerId).toBe("p1");
  });

  it("da una compagnia ci sono i suoi membri, e la partita resta lì", async () => {
    const member = (id: string, name: string, isMe = false) => ({ id, name, role: "member", profileId: isMe ? "u" : null, username: null, character: null, isMe });
    const group = { id: "c1", name: "Amici", inviteCode: "X", members: [member("m1", "Annina", true), member("m2", "Bruno")], me: member("m1", "Annina", true), isAdmin: false };
    setGroupsForTests({ listMine: async () => [{ id: "c1", name: "Amici", memberCount: 2, myRole: "member" }], get: async () => group, listGames: async () => [], subscribe: () => () => {} } as unknown as GroupService);
    const create = vi.fn(async () => ({ id: "g1", code: "KX7P2" }) as GameInfo), claim = vi.fn();
    const ended = { id: "g", code: "KX7P2", title: "Biliardo di Natale", updatedAt: "2026-12-28T21:00:00Z", ended: true, mine: false, groupId: "c1" };
    setStoreForTests(Object.assign(Object.create(new LocalStore()) as BiliardoStore, { online: true, create, claim, groupGames: async () => [ended] }));
    window.history.replaceState(null, "", "/biliardo?compagnia=c1");
    render(<BiliardoHome />);
    await user.click(await screen.findByRole("button", { name: "Aggiungi Bruno" }));
    await user.click(screen.getByRole("button", { name: "Metti le bilie" }));
    await vi.waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect((create.mock.calls[0] as unknown[])[2]).toEqual({ groupId: "c1", members: { p0: "m1", p1: "m2" } });
    expect(claim).not.toHaveBeenCalled();
    cleanup();
    route.id = "c1";
    render(<GroupPage />);
    const section = within(await screen.findByRole("region", { name: "Biliardo" }));
    expect(section.getByRole("link", { name: /Biliardo di Natale/ })).toHaveAttribute("href", "/biliardo/g/KX7P2");
    expect(section.getByRole("link", { name: /Statistiche del biliardo/ })).toHaveAttribute("href", "/compagnie/c1/statistiche/biliardo");
    await user.click(screen.getByRole("button", { name: "Nuova partita di biliardo" }));
    expect(route.pushed).toContain("/biliardo?compagnia=c1");
  });
});

it("nell'elenco si legge chi ha giocato contro chi e com'è finita, anche nelle partite con il vecchio nome", async () => {
  const store = new LocalStore();
  setStoreForTests(store);
  const old = await store.create("Biliardo del 2/1/2027", first());
  await store.play(old.id, { type: "resigned", playerId: "p1" }, 1, true);
  await store.create("La bella", first({ target: 3 }));
  render(<BiliardoHome />);
  const done = within(await screen.findByRole("region", { name: "Finite" })).getByRole("link");
  expect(done).toHaveTextContent(/Anna vs Bruno.*Vince Anna per abbandono/);
  expect(done).not.toHaveTextContent("Biliardo del");
  expect(within(screen.getByRole("region", { name: "In corso" })).getByRole("link")).toHaveTextContent(/Anna vs Bruno.*Si arriva a 3.*La bella/);
  await user.click(screen.getAllByRole("button", { name: "Elimina Anna vs Bruno" })[1]);
  expect(screen.getByText(/"Anna vs Bruno" verrà eliminata/)).toBeInTheDocument();
});

describe("in sala", () => {
  it("si tira indietro la stecca e il tiro parte; poi tocca all'altro", async () => {
    const { store, game } = await table();
    render(<BiliardoGamePage />);
    await screen.findByText("Trascina la bianca dietro la linea");
    pull(4); // riportata in cima: non succede niente
    expect(await events(store, game.id)).toHaveLength(1);
    pull(140);
    await vi.waitFor(async () => expect(await events(store, game.id)).toHaveLength(2));
    const [, shot] = await events(store, game.id);
    expect(shot).toMatchObject({ type: "shot", playerId: "p0", spin: [0, 0] });
    expect(power()).toHaveAttribute("aria-disabled", "true"); // le bilie corrono
    await run(25);
    const s = replay(await events(store, game.id));
    expect(screen.getByText(new RegExp(`Tocca a ${s.turn.playerId === "p0" ? "Anna" : "Bruno"}\\.`))).toBeInTheDocument();
    expect(power()).toHaveAttribute("aria-disabled", "false");
  });

  it("effetto e mira fine cambiano il tiro", async () => {
    const { store, game } = await table();
    render(<BiliardoGamePage />);
    await user.click(await screen.findByRole("button", { name: "Un filo a sinistra" }));
    const spin = screen.getByRole("button", { name: "Effetto: Al centro" });
    await user.click(spin);
    const face = screen.getByText("Al centro").previousElementSibling as HTMLElement;
    face.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    fireEvent.pointerDown(face, { pointerId: 1, clientX: 50, clientY: 75, buttons: 1 });
    expect(screen.getByRole("button", { name: "Effetto: Torna indietro" })).toBeInTheDocument();
    pull(100);
    await vi.waitFor(async () => expect(await events(store, game.id)).toHaveLength(2));
    const shot = (await events(store, game.id))[1];
    if (shot.type !== "shot") throw new Error("non è un tiro");
    expect(shot.spin[1]).toBeCloseTo(-0.806, 2);
    expect(shot.dir[1]).toBeGreaterThan(0);
  });

  it("chi abbandona perde, e si vede com'è finita", async () => {
    await table();
    render(<BiliardoGamePage />);
    await user.click(await screen.findByRole("button", { name: "Menu" }));
    await user.click(screen.getByRole("button", { name: "Abbandona Anna" }));
    await user.click(screen.getByRole("button", { name: "Abbandona" }));
    const end = within(await screen.findByRole("region", { name: "Fine" }));
    expect(end.getByRole("heading", { name: "Vince Bruno" })).toBeInTheDocument();
    expect(end.getByText(/Anna ha abbandonato/)).toBeInTheDocument();
  });

  it("online si dice chi si è; i posti presi restano di chi li ha", async () => {
    const { fake } = await online({ seats: ["p1"], mySeat: null });
    render(<BiliardoGamePage />);
    expect(await screen.findByRole("button", { name: /Bruno/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Anna/ }));
    expect(fake.claim).toHaveBeenCalledWith(expect.any(String), "p0", null);
    await user.click(screen.getByRole("button", { name: "Guardo e basta" }));
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(await screen.findByText("Anna", { selector: "section *" })).toBeInTheDocument();
  });

  it("quando tocca a un altro telefono non ci sono comandi", async () => {
    await online({ seats: ["p0", "p1"], mySeat: "p1" }, { mine: false });
    render(<BiliardoGamePage />);
    expect(await screen.findByText("Tira Anna…")).toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
  });

  it("sulla TV si guarda, con il codice finché manca qualcuno", async () => {
    await online({ seats: ["p0"], mySeat: null });
    render(<BiliardoTvPage />);
    expect(await screen.findByText(route.code)).toBeInTheDocument();
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dai miei occhi" })).not.toBeInTheDocument();
  });
});

it("le statistiche del biliardo contano solo le sue partite", async () => {
  const { store, game } = await table();
  await store.play(game.id, { type: "resigned", playerId: "p1" }, 1, true);
  render(<BiliardoStatsPage />);
  expect(await screen.findByText("su 1 incontro")).toBeInTheDocument();
  expect(screen.getByLabelText("1 vinti, 0 persi")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Biliardo" })).toHaveAttribute("aria-current", "page");
});
