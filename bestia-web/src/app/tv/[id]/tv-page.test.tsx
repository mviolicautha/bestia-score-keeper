// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRepository } from "@/lib/repository";
import { route } from "@/test/setup-next";
import { ACHIEVEMENT_BY_ID } from "@/lib/achievements";
import type { GameUnlocks } from "@/lib/unlocks";
import { SLIDE_MS } from "@/components/TvCarousel";
import TvPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);

// gli obiettivi della serata arrivano dal database: qui li decide il test
const unlocks: { current: GameUnlocks | null } = { current: null };
vi.mock("@/lib/unlocks", () => ({ useGameUnlocks: () => unlocks.current }));

const norm = (t: string | null | undefined) => (t ?? "").replace(/ /g, " ");

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

async function seed() {
  const repo = getRepository();
  const id = await repo.createGame("TV", 30);
  for (const [i, name] of ["Anna", "Bruno", "Carla", "Dario", "Elena"].entries()) {
    await repo.appendEvent(id, { type: "player_added", playerId: `p${i}`, name }, "in_progress");
  }
  route.id = id;
  return { id, repo };
}

describe("vista TV", () => {
  it("mostra classifica e piatto, e si aggiorna da sola a ogni mano", async () => {
    const { id, repo } = await seed();
    render(<TvPage />);
    expect(await screen.findByText("Fa le carte Anna", { exact: false })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(5);

    await act(() =>
      repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [["p3"]] }, "in_progress"),
    );
    // Carla prima in classifica con +0,30 €, piatto = 0,30 (bestia) + 0,30 (messa di Bruno)
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Carla");
    expect(norm(rows[0].textContent)).toContain("+0,30 €");
    expect(norm(document.body.textContent)).toContain("0,60 €");
    expect(screen.getByText(/vince Carla/)).toBeInTheDocument();
  });

  it("a fine partita mostra chi paga chi", async () => {
    const { id, repo } = await seed();
    await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] }, "in_progress");
    await repo.appendEvent(id, { type: "game_ended" }, "ended");
    render(<TvPage />);
    expect(await screen.findByText("Saldi da pareggiare")).toBeInTheDocument();
    expect(screen.getByText("Partita terminata", { exact: false })).toBeInTheDocument();
  });

  it("a fine partita festeggia gli obiettivi sbloccati stasera", async () => {
    unlocks.current = {
      ready: true,
      players: [{ playerId: "p2", name: "Carla", mine: false, achievements: [ACHIEVEMENT_BY_ID.tripla_bestia, ACHIEVEMENT_BY_ID.abisso] }],
    };
    const { id, repo } = await seed();
    await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] }, "in_progress");
    await repo.appendEvent(id, { type: "game_ended" }, "ended");
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<TvPage />);
      await screen.findByText("Saldi da pareggiare");
      await act(() => vi.advanceTimersByTimeAsync(SLIDE_MS + 100));
      expect(screen.getByText("2 obiettivi sbloccati")).toBeInTheDocument();
      expect(screen.getByText("🐗 Tripla bestia · 🕳️ Abisso")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      unlocks.current = null;
    }
  });

  it("avvisa se la partita non è su questo dispositivo", async () => {
    route.id = "inesistente";
    render(<TvPage />);
    expect(await screen.findByText(/non trovata/)).toBeInTheDocument();
  });

  it("chi vince e diventa mazziere: sopra il posto la vincita netta, come nella scenetta", async () => {
    const { id, repo } = await seed();
    render(<TvPage />);
    await screen.findByText("Fa le carte Anna", { exact: false });
    // vince Bruno, che è anche il prossimo mazziere: +0,30 di vincita, -0,30 di messa
    await act(() =>
      repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p1"], tricks: 3 }], losers: [["p3"]] }, "in_progress"),
    );
    const flashes = [...document.querySelectorAll(".animate-seat-flash")].map((el) => norm(el.textContent));
    expect(flashes).toContain("+0,30 €");
    expect(flashes).toContain("-0,30 €");
  });

  it("una bestia appena giocata compare a tutto schermo; all'apertura le mani vecchie no", async () => {
    const { id, repo } = await seed();
    await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] }, "in_progress");
    render(<TvPage />);
    await screen.findByText("Fa le carte", { exact: false });
    expect(screen.queryByRole("status")).toBeNull();
    await act(() => repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p0"], tricks: 3 }], losers: [["p3"]] }, "in_progress"));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("BESTIA!");
    // niente conti a schermo: chi ci è andato e la presa in giro
    expect(norm(status.textContent)).toContain("Dario");
    expect(norm(status.textContent)).not.toContain("paga");
    expect(status.textContent).toMatch(/“.*Dario.*”/);
  });

  it("piatto diviso: annuncio a tutto schermo e mano in corso sul tavolo", async () => {
    const { id, repo } = await seed();
    // due bestie: piatto 0,90 €, poi diviso in due mani da 0,45 €
    await repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p0"], tricks: 3 }], losers: [["p1"], ["p2"]] }, "in_progress");
    render(<TvPage />);
    await screen.findByText("Fa le carte", { exact: false });
    await act(() => repo.appendEvent(id, { type: "pot_split", hands: 2 }, "in_progress"));
    const status = await screen.findByRole("status");
    expect(norm(status.textContent)).toContain("Piatto diviso: 2 mani da 0,45 €");
    expect(norm(document.body.textContent)).toContain("Mano 1/2 · dopo 0,00 €");
    expect(screen.getByLabelText(/mano 1 di 2 del piatto diviso/)).toBeInTheDocument();

    // prima mano: Dario va in bestia; la seconda sale con la messa di Carla
    await act(() => repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p4"], tricks: 3 }], losers: [["p3"]] }, "in_progress"));
    expect(norm(document.body.textContent)).toContain("Mano 2/2 · dopo 0,45 €");
    expect(screen.getByText(/Mano 1 di 2 da 0,45/)).toBeInTheDocument();

    // seconda mano: la divisione finisce e il tavolo torna al piatto unico
    await act(() => repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p4"], tricks: 3 }], losers: [] }, "in_progress"));
    expect(norm(document.body.textContent)).not.toContain("Mano 2/2");
  });

  it("i suoni partono spenti, con il pulsante per attivarli", async () => {
    await seed();
    render(<TvPage />);
    expect(await screen.findByRole("button", { name: /Attiva i suoni/ })).toHaveAttribute("aria-pressed", "false");
  });
});
