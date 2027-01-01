// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { replay, type GameEvent } from "@/engine";
import { getRepository } from "@/lib/repository";
import { route } from "@/test/setup-next";
import GamePage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));

const norm = (t: string | null | undefined) => (t ?? "").replace(/ /g, " ");
const NAMES = ["Anna", "Bruno", "Carla", "Dario", "Elena"];

beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

/** Partita da 1,20 € con cinque giocatori e gli eventi dati (id = iniziale minuscola). */
async function seed(extra: GameEvent[]) {
  const repo = getRepository();
  const id = await repo.createGame("Piatto diviso", 120);
  for (const name of NAMES) await repo.appendEvent(id, { type: "player_added", playerId: name[0].toLowerCase(), name }, "in_progress");
  for (const ev of extra) await repo.appendEvent(id, ev, "in_progress");
  route.id = id;
  return { id, repo };
}

const stateOf = async (id: string) => replay((await getRepository().loadEvents(id)).map((e) => e.event)).state;
const body = () => norm(document.body.textContent);

// quattro bestie sulla prima mano: piatto 6,00 € (5 messe), fa le carte Bruno
const BIG: GameEvent = { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["b"], ["c"], ["d"], ["e"]] };

describe("schermata del master: dividere il piatto", () => {
  it("con un piatto pulito non propone di dividere", async () => {
    await seed([]);
    render(<GamePage />);
    await screen.findByText("Fa le carte", { exact: false });
    expect(screen.queryByRole("button", { name: "Dividi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Dividilo in più mani" })).toBeNull();
  });

  it("propone le divisioni possibili con l'importo di ogni mano e divide", async () => {
    const user = userEvent.setup();
    const { id } = await seed([BIG]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Dividi" }));

    const sheet = screen.getByRole("dialog");
    expect(norm(sheet.textContent)).toContain("6,00 €");
    // 6,00 € con la messa a 1,20 €: da 2 a 5 mani
    for (const label of ["2 × 3,00 €", "3 × 2,00 €", "4 × 1,50 €", "5 × 1,20 €"]) {
      expect(within(sheet).getByText((_, el) => el?.tagName === "SPAN" && norm(el.textContent) === label)).toBeInTheDocument();
    }
    await user.click(within(sheet).getByText("2 mani"));

    await waitFor(async () => expect((await stateOf(id)).split).toEqual({ hands: [300, 300], current: 0, nextPotCents: 0 }));
    expect(await screen.findByText("Piatto diviso: 2 mani da 3,00 €", { normalizer: norm })).toBeInTheDocument();
    expect(body()).toContain("Mano 1 di 2");
    expect(body()).toContain("Poi 1 mano da 3,00 €");
    // già diviso: niente più pulsante
    expect(screen.queryByRole("button", { name: "Dividi" })).toBeNull();
  });

  it("sotto le 10 messe c'è solo il pulsante, senza il suggerimento in basso", async () => {
    await seed([BIG]); // 5 messe
    render(<GamePage />);
    expect(await screen.findByRole("button", { name: "Dividi" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dividilo in più mani" })).toBeNull();
  });

  it("da 10 messe in su il suggerimento in basso apre la stessa scelta", async () => {
    const user = userEvent.setup();
    // altre due bestie sui 6,00 €: 12,00 + 1,20 di messa = 11 messe
    await seed([BIG, { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["c"], ["d"]] }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Dividilo in più mani" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Dividi il piatto");
  });

  it("passa durante la divisione: la mano sale di una messa", async () => {
    const user = userEvent.setup();
    const { id } = await seed([BIG, { type: "pot_split", hands: 2 }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: /^Passa \+/ }));
    await waitFor(async () => expect((await stateOf(id)).potCents).toBe(300 + 120));
    expect(await screen.findByText("Mano passata: il mazzo gira e la mano sale")).toBeInTheDocument();
    expect(body()).toContain("4,20 €");
  });

  it("una mano divisa con bestia: anteprima del prossimo piatto e passaggio alla mano dopo", async () => {
    const user = userEvent.setup();
    const { id } = await seed([BIG, { type: "pot_split", hands: 2 }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Gioca mano" }));
    await user.click(screen.getByRole("button", { name: /^Anna/ }));
    await user.click(screen.getByRole("button", { name: "Avanti" }));
    await user.click(screen.getByRole("button", { name: /^Dario/ }));
    // la bestia paga 3,00 € e va nel prossimo piatto (la messa va sulla seconda mano)
    expect(body()).toContain("La bestia paga 3,00 € · prossimo piatto 3,00 €");
    await user.click(screen.getByRole("button", { name: "Fine mano" }));

    await waitFor(async () => expect((await stateOf(id)).split?.current).toBe(1));
    const s = await stateOf(id);
    expect(s.potCents).toBe(300 + 120);
    expect(s.split!.nextPotCents).toBe(300);
    expect(await screen.findByText("Mano registrata · ora la mano da 4,20 €, prossimo piatto 3,00 €", { normalizer: norm })).toBeInTheDocument();
    expect(body()).toContain("Ultima mano del piatto diviso");
  });

  it("l'ultima mano divisa: il nuovo piatto comprende la messa", async () => {
    const user = userEvent.setup();
    const { id } = await seed([BIG, { type: "pot_split", hands: 2 }, { type: "hand_played", winners: [{ playerIds: ["a"], tricks: 3 }], losers: [["e"]] }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Gioca mano" }));
    await user.click(screen.getByRole("button", { name: /^Bruno/ }));
    await user.click(screen.getByRole("button", { name: "Avanti" }));
    await user.click(screen.getByRole("button", { name: /^Carla/ }));
    // la mano vale 3,00 + 1,20: Carla paga 4,20; nuovo piatto = 3,00 (bestia di prima) + 4,20 + 1,20 di messa
    expect(body()).toContain("La bestia paga 4,20 € · nuovo piatto 8,40 €");
    await user.click(screen.getByRole("button", { name: "Fine mano" }));
    await waitFor(async () => expect((await stateOf(id)).split).toBeNull());
    expect((await stateOf(id)).potCents).toBe(840);
  });

  it("annulla toglie la divisione", async () => {
    const user = userEvent.setup();
    const { id } = await seed([BIG, { type: "pot_split", hands: 3 }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Annulla ultima azione" }));
    await waitFor(async () => expect((await stateOf(id)).split).toBeNull());
    expect((await stateOf(id)).potCents).toBe(600);
    expect(await screen.findByRole("button", { name: "Dividi" })).toBeInTheDocument();
  });

  it("terminare la partita durante la divisione non si può", async () => {
    const user = userEvent.setup();
    await seed([BIG, { type: "pot_split", hands: 2 }]);
    render(<GamePage />);
    await user.click(await screen.findByRole("button", { name: "Altre opzioni" }));
    await user.click(screen.getByRole("button", { name: /Termina partita/ }));
    expect(body()).toContain("Il piatto è diviso in 2 mani e sul tavolo ci sono ancora 6,00 €");
  });
});
