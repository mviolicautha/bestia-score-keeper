// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRepository } from "@/lib/repository";
import { setOnlineForTests } from "@/lib/online";
import { resetCharacterCache } from "@/lib/avatar/store";
import { setReactionsForTests } from "@/lib/useReactions";
import type { Table3DProps } from "@/components/tavolo3d";
import { itemsOf } from "@/lib/avatar/catalog";
import { route } from "@/test/setup-next";
import { fakeOnline } from "@/test/fakeOnline";
import PlayerPage from "./page";
import JoinPage from "../../g/[code]/page";

vi.mock("next/navigation", async () => {
  const m = (await import("@/test/setup-next")).navigationMock;
  return { ...m, useParams: () => ({ id: route.id, code: "KX7P2" }) };
});
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));

/** Il tavolo 3D finto: tiene le props ricevute, o si rompe come quando non si scarica. */
const scene = vi.hoisted(() => ({ props: null as Table3DProps | null, broken: false }));
vi.mock("@/components/tavolo3d", () => ({
  Table3D: (props: Table3DProps) => {
    if (scene.broken) throw new Error("Failed to load chunk");
    scene.props = props;
    return <div data-testid="tavolo-3d" />;
  },
}));

/** Intl mette uno spazio non separabile prima di "€": lo normalizziamo. */
const norm = (t: string | null | undefined) => (t ?? "").replace(/[  ]/g, " ");

beforeEach(() => {
  window.localStorage.clear();
  resetCharacterCache();
  route.pushed = [];
  scene.props = null;
  scene.broken = false;
});
afterEach(() => {
  cleanup();
  setOnlineForTests(null);
  setReactionsForTests(null);
});

/** Partita (salvata in locale per il test) con 5 giocatori; il servizio online è finto. */
async function seed(master = "u-master") {
  const repo = getRepository();
  const id = await repo.createGame("Venerdì", 30);
  for (const [i, name] of ["Anna", "Bruno", "Carla", "Dario", "Elena"].entries()) {
    await repo.appendEvent(id, { type: "player_added", playerId: `p${i}`, name }, "in_progress");
  }
  route.id = id;
  const online = fakeOnline({ id, code: "KX7P2", title: "Venerdì", masterId: master });
  setOnlineForTests(online.service);
  return { id, repo, online };
}

describe("unirsi dal telefono", () => {
  it("'Sono io' prende il posto e porta alla vista del giocatore; i posti presi non si possono scegliere", async () => {
    const { id, online } = await seed();
    online.state.seats.push({ playerId: "p0", profileId: "u-altro", character: null });
    render(<JoinPage />);
    expect(await screen.findByRole("heading", { name: "Venerdì" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anna, già collegato" })).toBeDisabled();

    await act(async () => screen.getByRole("button", { name: "Sono io: Carla" }).click());
    expect(online.calls.claimSeat).toHaveBeenCalledWith(id, "p2", "Carla", null);
    await vi.waitFor(() => expect(route.pushed).toContain(`/gioca/${id}`));
  });

  it("chi non è al tavolo chiede di sedersi, aspetta, ed entra da solo quando il master approva", async () => {
    const { id, repo, online } = await seed();
    render(<JoinPage />);
    const input = await screen.findByRole("textbox", { name: "Il tuo nome" });
    await act(async () => {
      (input as HTMLInputElement).value = "";
    });
    const { default: userEvent } = await import("@testing-library/user-event");
    const user = userEvent.setup();
    await user.type(input, "Marco");
    await user.click(screen.getByRole("button", { name: "Chiedi" }));
    expect(await screen.findByText(/Aspetta che il master ti faccia sedere/)).toBeTruthy();

    // il master lo fa sedere come p5, ma l'approvazione arriva PRIMA dell'aggiornamento della partita:
    // il telefono non deve prendere un posto che ancora non vede (né andare in ciclo)
    await act(() => online.calls.decideRequest("r1", "approved", "p5"));
    await new Promise((r) => setTimeout(r, 50));
    expect(online.calls.claimSeat).not.toHaveBeenCalled();
    await act(() => repo.appendEvent(id, { type: "player_added", playerId: "p5", name: "Marco" }, "in_progress"));
    await vi.waitFor(() => expect(online.calls.claimSeat).toHaveBeenCalledWith(id, "p5", "Marco", null));
    expect(online.calls.claimSeat).toHaveBeenCalledTimes(1);
    expect(online.calls.releaseSeat).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(route.pushed).toContain(`/gioca/${id}`));
  });

  it("se il master ha annullato il giocatore di cui avevo preso il posto, posso sceglierne un altro", async () => {
    const { id, online } = await seed();
    online.state.seats.push({ playerId: "p-sparito", profileId: "u-io", character: null }); // posto "fantasma"
    render(<JoinPage />);
    // non vengo mandato alla partita per un posto che non esiste più
    const dario = await screen.findByRole("button", { name: "Sono io: Dario" });
    await act(async () => dario.click());
    await vi.waitFor(() => expect(online.calls.claimSeat).toHaveBeenCalledWith(id, "p3", "Dario", null));
    expect(online.calls.releaseSeat).toHaveBeenCalledWith(id, "p-sparito");
  });

  it("un codice inesistente lo dice chiaramente", async () => {
    await seed();
    route.id = "x";
    const online = fakeOnline({ id: "g-altro", code: "AAAAA", title: "Altra", masterId: "m" });
    setOnlineForTests(online.service);
    render(<JoinPage />);
    expect(await screen.findByText(/Nessuna partita con il codice KX7P2/)).toBeTruthy();
  });
});

describe("vista del giocatore", () => {
  it("mostra il mio saldo, quando tocca a me fare le carte e com'è andata l'ultima mano", async () => {
    const { repo, id, online } = await seed();
    online.state.seats.push({ playerId: "p1", profileId: "u-io", character: null }); // sono Bruno
    render(<PlayerPage />);
    expect(await screen.findByText("Bruno", { selector: "p" })).toBeTruthy();
    expect(screen.queryByText(/Tocca a te fare le carte/)).toBeNull();

    // Bruno vince 3/3 il piatto di Anna; poi tocca a lui fare le carte
    await act(() =>
      repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p1"], tricks: 3 }], losers: [["p3"]] }, "in_progress"),
    );
    expect(await screen.findByText(/Tocca a te fare le carte/)).toBeTruthy();
    expect(norm(screen.getByText(/hai vinto/).textContent)).toContain("0,30 €");
    // +0,30 vinti, -0,30 di messa da nuovo mazziere
    expect(screen.getByLabelText("Il tuo saldo 0,00 €")).toBeTruthy();
  });

  it("a fine partita mostra solo i miei conti", async () => {
    const { repo, id, online } = await seed();
    online.state.seats.push({ playerId: "p3", profileId: "u-io", character: null }); // sono Dario
    for (const ev of [
      { type: "hand_played" as const, winners: [{ playerIds: ["p2"], tricks: 3 as const }], losers: [["p3"]] },
      { type: "hand_played" as const, winners: [{ playerIds: ["p2"], tricks: 3 as const }], losers: [] },
      { type: "game_ended" as const },
    ]) {
      await repo.appendEvent(id, ev, ev.type === "game_ended" ? "ended" : "in_progress");
    }
    render(<PlayerPage />);
    expect(await screen.findByRole("heading", { name: "Il tuo saldo" })).toBeTruthy();
    expect(screen.getByText(/Verso/).textContent).toContain("Carla");
  });

  it("se non ho preso un posto mi rimanda a scegliere chi sono", async () => {
    await seed();
    render(<PlayerPage />);
    expect(await screen.findByText(/Non hai ancora preso un posto/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Scegli chi sei" })).toHaveAttribute("href", "/g/KX7P2");
  });

});

describe("personaggi sul telefono", () => {
  it("si vedono i personaggi creati dal master e quelli dei telefoni degli altri", async () => {
    const [h1, h2] = itemsOf("hair").map((i) => i.id);
    const { online } = await seed();
    online.state.seats.push({ playerId: "p3", profileId: "u-io", character: null }); // sono Dario
    online.state.seats.push({ playerId: "p4", profileId: "u-elena", character: { hair: h2 } }); // Elena dal suo telefono
    (await online.calls.getGame(route.id))!.characters = { bruno: { hair: h1 }, elena: { hair: h1 } }; // fatti dal master
    render(<PlayerPage />);
    const table = await screen.findByRole("group", { name: "Tavolo" });
    const seat = (name: string) => within(table).getByText(name).parentElement!;
    const hair = (name: string) => [...seat(name).querySelectorAll("img")].map((i) => i.getAttribute("src")).join(" ");
    expect(hair("Bruno")).toContain(h1);
    expect(hair("Elena")).toContain(h2); // quello del suo telefono vince su quello del master
    expect(seat("Carla").querySelector("img")).toBeNull(); // nessun personaggio: l'iniziale
  });
});

describe("resoconto dal telefono", () => {
  it("si apre il resoconto parziale, pronto da mandare su WhatsApp", async () => {
    const { online } = await seed();
    online.state.seats.push({ playerId: "p3", profileId: "u-io", character: null }); // sono Dario
    render(<PlayerPage />);
    await screen.findByText(/Classifica/);
    await act(async () => (await screen.findByRole("button", { name: "Resoconto parziale" })).click());
    const text = screen.getByLabelText("Testo del resoconto").textContent!;
    expect(text).toMatch(/^🐗 \*Bestia · Venerdì\*/);
    expect(text).toMatch(/Resoconto parziale/);
    const wa = screen.getByRole("link", { name: /Manda su WhatsApp/ });
    expect(decodeURIComponent(wa.getAttribute("href")!.split("text=")[1])).toBe(text);
  });
});

/** Sono Bruno (p1), seduto al tavolo; il filo delle reazioni è finto. */
async function seated() {
  const s = await seed();
  s.online.state.seats.push({ playerId: "p1", profileId: "u-io", character: null });
  const wire = { online: true, open: 0, sent: [] as unknown[], receive: null as ((payload: unknown) => void) | null };
  setReactionsForTests((gameId, receive) => {
    expect(gameId).toBe(s.id);
    wire.open++;
    wire.receive = receive;
    return {
      send: (payload) => {
        if (wire.online) wire.sent.push(payload);
        return wire.online;
      },
      close: () => void wire.open--,
    };
  });
  const view = render(<PlayerPage />);
  await screen.findByText(/Classifica/);
  return { ...s, wire, view };
}
const press = (name: string) => act(async () => screen.getByRole("button", { name }).click());

describe("reazioni dal telefono", () => {
  it("il canale si apre col pannello, la reazione parte a nome mio, e chiudendo il pannello si chiude", async () => {
    const { wire } = await seated();
    expect(wire.open).toBe(0);
    await press("Reazioni");
    expect(wire.open).toBe(1);
    await press("Applaudi");
    expect(wire.sent).toEqual([{ playerId: "p1", reaction: "applaudi" }]);
    expect(screen.getByText(/Mandata!/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saluta" })).toBeDisabled();
    await press("Reazioni");
    expect(wire.open).toBe(0);
  });

  it("senza collegamento lo dice", async () => {
    const { wire } = await seated();
    wire.online = false;
    await press("Reazioni");
    await press("Applaudi");
    expect(screen.getByText("Non sei collegato: riprova tra un attimo")).toBeInTheDocument();
  });

  it.each([
    ["fuori dal tavolo", { type: "player_left", playerId: "p1" }, /Sei fuori dal tavolo/],
    ["a partita finita", { type: "game_ended" }, /Condividi il resoconto/],
  ] as const)("%s niente reazioni né scelta della vista, anche se il 3D era acceso", async (_, event, sign) => {
    const { repo, id, wire } = await seated();
    await press("Dal mio posto");
    await press("Reazioni");
    expect(wire.open).toBe(1);
    await act(() => repo.appendEvent(id, event, event.type === "game_ended" ? "ended" : "in_progress"));
    expect(await screen.findByText(sign)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reazioni" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Dal mio posto" })).toBeNull();
    expect(screen.queryByTestId("tavolo-3d")).toBeNull();
    expect(screen.queryAllByRole("group", { name: "Tavolo" })).toHaveLength(event.type === "game_ended" ? 0 : 1);
    expect(wire.open).toBe(0);
  });
});

describe("il tavolo dal mio posto", () => {
  it("si parte dal tavolo di sempre; la scelta resta su questo telefono", async () => {
    const { wire, view } = await seated();
    expect(screen.getByRole("group", { name: "Tavolo" })).toBeInTheDocument();
    expect(screen.queryByTestId("tavolo-3d")).toBeNull();
    expect(screen.getByRole("button", { name: "Tavolo" })).toHaveAttribute("aria-pressed", "true");
    expect(wire.open).toBe(0);

    await press("Dal mio posto");
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Tavolo" })).toBeNull();
    expect(scene.props).toMatchObject({ seatOf: "p1", state: { dealerId: "p0" } });

    view.unmount();
    expect(wire.open).toBe(0);
    render(<PlayerPage />);
    expect(await screen.findByTestId("tavolo-3d")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dal mio posto" })).toHaveAttribute("aria-pressed", "true");
    await press("Tavolo");
    expect(screen.getByRole("group", { name: "Tavolo" })).toBeInTheDocument();
  });

  it("le reazioni degli altri e la propria arrivano al tavolo 3D, con un canale solo", async () => {
    const { wire } = await seated();
    await press("Dal mio posto");
    const react = vi.fn();
    act(() => scene.props!.onReady!({ react }));
    act(() => wire.receive!({ playerId: "p3", reaction: "esulta" }));
    expect(react).toHaveBeenLastCalledWith("p3", "esulta");
    await press("Reazioni");
    expect(wire.open).toBe(1);
    await press("Bevi");
    expect(react).toHaveBeenLastCalledWith("p1", "bevi");
    expect(react).toHaveBeenCalledTimes(2);

    // uscito di scena, le reazioni non hanno più dove andare
    act(() => scene.props!.onReady!(null));
    act(() => wire.receive!({ playerId: "p4", reaction: "bevi" }));
    expect(react).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["avvisa che non parte", () => act(() => scene.props!.onFail())],
    ["non si scarica", null],
  ])("se il 3D %s torna il tavolo di sempre, e ci resta", async (_, fail) => {
    const { view } = await seated();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    scene.broken = !fail;
    await press("Dal mio posto");
    fail?.();
    expect(screen.getByRole("group", { name: "Tavolo" })).toBeInTheDocument();
    expect(screen.getByText("Il 3D non parte su questo telefono.")).toBeInTheDocument();
    log.mockRestore();
    view.unmount();
    render(<PlayerPage />);
    expect(await screen.findByRole("group", { name: "Tavolo" })).toBeInTheDocument();
    expect(screen.queryByText("Il 3D non parte su questo telefono.")).toBeNull();
  });

  it("se va a scatti lo suggerisce soltanto: si può ignorare o tornare al tavolo", async () => {
    await seated();
    await press("Dal mio posto");
    act(() => scene.props!.onSlow!());
    expect(screen.getByText(/va a scatti/)).toBeInTheDocument();
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();
    await press("Chiudi");
    act(() => scene.props!.onSlow!());
    expect(screen.queryByText(/va a scatti/)).toBeNull(); // già detto
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();
  });

  it("dal suggerimento si torna al tavolo", async () => {
    await seated();
    await press("Dal mio posto");
    act(() => scene.props!.onSlow!());
    await press("Torna al tavolo");
    expect(screen.getByRole("group", { name: "Tavolo" })).toBeInTheDocument();
  });
});
