// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useEffect, useLayoutEffect } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRepository } from "@/lib/repository";
import { setOnlineForTests } from "@/lib/online";
import type { Fan } from "@/lib/fans";
import type { ReactionId } from "@/lib/reactions";
import { fakeOnline } from "@/test/fakeOnline";
import { route } from "@/test/setup-next";
import type { GameEvent } from "@/engine";
import { ACHIEVEMENT_BY_ID } from "@/lib/achievements";
import type { GameUnlocks } from "@/lib/unlocks";
import { SLIDE_MS } from "@/components/TvCarousel";
import type { Table3DProps } from "@/components/tavolo3d";
import TvPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);

// gli obiettivi della serata arrivano dal database: qui li decide il test
const unlocks: { current: GameUnlocks | null } = { current: null };
vi.mock("@/lib/unlocks", () => ({ useGameUnlocks: () => unlocks.current }));

// il tavolo 3D è finto: tiene le proprietà che riceve e annota se era in pausa quando gli è arrivata ogni mano
const table3d: { props: Table3DProps | null; arrived: { events: number; paused?: boolean }[] } = { props: null, arrived: [] };
vi.mock("@/components/tavolo3d", () => ({
  Table3D: function FakeTable3D(props: Table3DProps) {
    const events = props.history.length;
    const { paused } = props;
    useLayoutEffect(() => {
      table3d.props = props;
      return () => {
        table3d.props = null;
      };
    });
    useEffect(() => {
      table3d.arrived.push({ events, paused });
      // solo all'arrivo della mano, non quando cambia la pausa
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [events]);
    return <div data-testid="tavolo-3d" />;
  },
}));

// le reazioni dai telefoni: il test fa la parte dei telefoni
const phones: { gameId: string | null; react: (playerId: string, reaction: ReactionId) => void; fans: Fan[] } = { gameId: null, react: () => {}, fans: [] };
vi.mock("@/lib/useReactions", () => ({
  useReactions: (gameId: string | null, onReaction: typeof phones.react) => {
    useLayoutEffect(() => {
      Object.assign(phones, { gameId, react: onReaction });
    });
    return { send: () => false, fans: phones.fans };
  },
}));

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

const HAND = {
  bestia: { type: "hand_played", winners: [{ playerIds: ["p0"], tricks: 3 }], losers: [["p3"]] },
  vince: { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] },
  passa: { type: "hand_passed" },
} as const satisfies Record<string, GameEvent>;

/** Apre la vista TV di una partita a cinque; `turnOn` accende il 3D dal pulsante. */
async function openTv({ turnOn = false } = {}) {
  const { id, repo } = await seed();
  render(<TvPage />);
  await screen.findByText("Fa le carte Anna", { exact: false });
  if (turnOn) fireEvent.click(button3d());
  const add = (event: GameEvent) => act(() => repo.appendEvent(id, event, "in_progress"));
  return { id, repo, add };
}
const button3d = () => screen.getByRole("button", { name: "Tavolo 3D" });
const table2d = () => screen.queryByRole("group", { name: "Tavolo" });
const pref = (key: string) => window.localStorage.getItem(`bestia:pref:${key}`);
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("tavolo 3D sulla TV", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.assign(table3d, { props: null, arrived: [] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("di partenza c'è il tavolo di sempre; il pulsante accende il 3D, se lo ricorda e lo spegne", async () => {
    await openTv();
    expect(button3d()).toHaveAttribute("aria-pressed", "false");
    expect(table2d()).toBeInTheDocument();
    expect(screen.queryByTestId("tavolo-3d")).toBeNull();

    fireEvent.click(button3d());
    expect(button3d()).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();
    expect(table2d()).toBeNull();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(5); // la classifica resta

    // riaperta la pagina è ancora acceso
    cleanup();
    render(<TvPage />);
    expect(await screen.findByTestId("tavolo-3d")).toBeInTheDocument();
    fireEvent.click(button3d());
    expect(table2d()).toBeInTheDocument();
    expect(pref("tv-3d")).toBe("off");
  });

  it("se il 3D non parte torna il tavolo di sempre con un avviso che sparisce; si può riprovare", async () => {
    await openTv({ turnOn: true });
    act(() => table3d.props!.onFail());
    expect(table2d()).toBeInTheDocument();
    expect(pref("tv-3d")).toBe("off");
    expect(screen.getByText(/Il 3D non parte/)).toBeInTheDocument();
    await wait(7100);
    expect(screen.queryByText(/Il 3D non parte/)).toBeNull();

    // riprova mentre l'avviso è ancora lì: l'avviso se ne va, e non ricompare spegnendo a mano
    fireEvent.click(button3d());
    act(() => table3d.props!.onFail());
    fireEvent.click(button3d());
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();
    fireEvent.click(button3d());
    expect(table2d()).toBeInTheDocument();
    expect(screen.queryByText(/Il 3D non parte/)).toBeNull();
  });

  it("se va a scatti avvisa una volta per accensione, senza spegnere niente", async () => {
    await openTv({ turnOn: true });
    const notice = () => screen.queryByText(/va a scatti/);
    act(() => table3d.props!.onSlow!());
    expect(notice()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continua così" }));
    expect(notice()).toBeNull();
    act(() => table3d.props!.onSlow!());
    expect(notice()).toBeNull();
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();

    // riacceso, può avvisare di nuovo: se nessuno risponde l'avviso sparisce e il 3D resta
    fireEvent.click(button3d());
    fireEvent.click(button3d());
    act(() => table3d.props!.onSlow!());
    await wait(19000);
    expect(notice()).toBeInTheDocument();
    await wait(1100);
    expect(notice()).toBeNull();
    expect(screen.getByTestId("tavolo-3d")).toBeInTheDocument();

    fireEvent.click(button3d());
    fireEvent.click(button3d());
    act(() => table3d.props!.onSlow!());
    fireEvent.click(screen.getByRole("button", { name: "Torna al tavolo normale" }));
    expect(table2d()).toBeInTheDocument();
    expect(pref("tv-3d")).toBe("off");
    expect(screen.queryByText(/Il 3D non parte/)).toBeNull();
  });

  it("il 3D aspetta la fine delle scenette, già da quando gli arriva la mano", async () => {
    const { add } = await openTv({ turnOn: true });
    expect(table3d.props!.paused).toBe(false);

    await add(HAND.bestia);
    expect(table3d.arrived.at(-1)).toEqual({ events: 7, paused: true });
    expect(table3d.props!.paused).toBe(true);
    await wait(5400);
    expect(table3d.props!.paused).toBe(true);
    await wait(200);
    expect(table3d.props!.paused).toBe(false);

    await add(HAND.vince);
    expect(table3d.props!.paused).toBe(true);
    await wait(4900); // il piatto più ricco della serata resta di più
    expect(table3d.props!.paused).toBe(false);
  });

  it("due mani di fila: in pausa fino alla fine della seconda scenetta, poi riparte", async () => {
    const { add } = await openTv({ turnOn: true });
    await add(HAND.bestia);
    await wait(3000);
    await add(HAND.bestia);
    expect(table3d.arrived.at(-1)).toEqual({ events: 8, paused: true });
    await wait(5400); // la prima sarebbe finita da un pezzo
    expect(table3d.props!.paused).toBe(true);
    await wait(200);
    expect(table3d.props!.paused).toBe(false);
  });

  it("annulla durante la scenetta e mano passata: niente pausa", async () => {
    const { id, repo, add } = await openTv({ turnOn: true });
    await add(HAND.bestia);
    expect(table3d.props!.paused).toBe(true);
    await act(() => repo.removeLastEvent(id, "in_progress"));
    expect(table3d.props!.paused).toBe(false);

    await add(HAND.passa);
    expect(screen.getByText(/Mano passata/, { selector: "[role=status] *" })).toBeInTheDocument();
    expect(table3d.props!.paused).toBe(false);

    // una passata che interrompe una scenetta non lascia il 3D fermo
    await add(HAND.bestia);
    expect(table3d.props!.paused).toBe(true);
    await add(HAND.passa);
    expect(table3d.props!.paused).toBe(false);
  });

  it("acceso a metà di una scenetta aspetta anche lui", async () => {
    const { add } = await openTv();
    await add(HAND.bestia);
    fireEvent.click(button3d());
    expect(table3d.arrived).toEqual([{ events: 7, paused: true }]);
    await wait(5600);
    expect(table3d.props!.paused).toBe(false);
  });
});

describe("reazioni dai telefoni", () => {
  const pills = () => screen.queryAllByText(/^(👏|😱|👋|🥃) /).map((el) => el.textContent);
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.assign(table3d, { props: null, arrived: [] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    setOnlineForTests(null);
  });

  it("sul tavolo normale compaiono per qualche secondo, al massimo tre insieme", async () => {
    await openTv();
    act(() => phones.react("p1", "applaudi"));
    expect(pills()).toEqual(["👏 Bruno"]);
    await wait(3000);
    act(() => {
      phones.react("p2", "disperato");
      phones.react("p3", "saluta");
      phones.react("p1", "bevi");
    });
    expect(pills()).toEqual(["😱 Carla", "👋 Dario", "🥃 Bruno"]);
    await wait(3000);
    expect(pills()).toHaveLength(3);
    await wait(1100);
    expect(pills()).toEqual([]);
  });

  it("quelle arrivate sotto una scenetta si vedono quando finisce", async () => {
    const { add } = await openTv();
    await add(HAND.bestia);
    act(() => phones.react("p1", "disperato"));
    expect(pills()).toEqual([]);
    await wait(5400);
    expect(pills()).toEqual([]);
    await wait(200);
    expect(pills()).toEqual(["😱 Bruno"]);
    await wait(3500);
    expect(pills()).toEqual(["😱 Bruno"]);
    await wait(600);
    expect(pills()).toEqual([]);
  });

  it("ignora chi non è al tavolo e le reazioni sconosciute", async () => {
    const { add } = await openTv();
    await add({ type: "player_left", playerId: "p4" });
    act(() => {
      phones.react("p4", "applaudi");
      phones.react("boh", "applaudi");
      phones.react("p1", "boh" as ReactionId);
    });
    expect(within(document.querySelector("section")!).queryByText(/Elena|boh|^\S+ Bruno/)).toBeNull();
  });

  it("con il 3D pronto le fa il personaggio; finché non è pronto restano le scritte", async () => {
    await openTv({ turnOn: true });
    act(() => phones.react("p1", "applaudi"));
    expect(pills()).toEqual(["👏 Bruno"]);

    const react = vi.fn();
    act(() => table3d.props!.onReady!({ react }));
    act(() => phones.react("p2", "disperato"));
    expect(react.mock.calls).toEqual([["p2", "disperato"]]);
    expect(pills()).toEqual(["👏 Bruno"]);

    act(() => table3d.props!.onReady!(null));
    act(() => phones.react("p3", "saluta"));
    expect(react).toHaveBeenCalledTimes(1);
    expect(pills()).toEqual(["👏 Bruno", "👋 Dario"]);
  });

  describe("con qualcuno in platea", () => {
    beforeEach(() => {
      phones.fans = ["Zia Pina", "Beppe"].map((name, i) => ({ id: `platea:${i}`, name, character: null, since: i }));
    });
    afterEach(() => {
      phones.fans = [];
    });
    const platea = () => within(screen.getByRole("region", { name: "Platea" }));

    it("sul tavolo normale stanno sotto, con la reazione sulla poltrona: non tolgono spazio a quelle dei giocatori", async () => {
      await openTv();
      expect(platea().getAllByRole("listitem").map((li) => li.textContent)).toEqual(["ZZia Pina", "BBeppe"]);
      act(() => {
        phones.react("p1", "applaudi");
        phones.react("platea:1", "disperato");
        phones.react("platea:andato", "saluta");
      });
      expect(pills()).toEqual(["👏 Bruno"]);
      expect(platea().getByText("😱").closest("li")).toHaveTextContent("Beppe");
      expect(screen.queryByText(/👋/)).toBeNull();
      await wait(2000);
      act(() => phones.react("platea:1", "saluta")); // la nuova prende il posto della vecchia, e dura il suo tempo
      expect(platea().queryByText("😱")).toBeNull();
      await wait(3000);
      expect(platea().getByText("👋")).toBeInTheDocument();
      await wait(1100);
      expect(platea().queryByText("👋")).toBeNull();
    });

    it("con il 3D stanno nella scena, e reagiscono lì", async () => {
      await openTv({ turnOn: true });
      expect(screen.queryByRole("region", { name: "Platea" })).toBeNull();
      expect(table3d.props!.fans).toBe(phones.fans);
      const react = vi.fn();
      act(() => table3d.props!.onReady!({ react }));
      act(() => phones.react("platea:0", "applaudi"));
      expect(react.mock.calls).toEqual([["platea:0", "applaudi"]]);
    });

    it("se sono tanti si vede quanti altri ce n'è", async () => {
      phones.fans = Array.from({ length: 14 }, (_, i) => ({ id: `platea:${i}`, name: `Amico ${i}`, character: null, since: i }));
      await openTv();
      expect(platea().getAllByRole("listitem")).toHaveLength(9);
      expect(platea().getByText("+6")).toBeInTheDocument();
    });
  });

  it("si spengono dal pulsante, che c'è solo se l'app è online, e a fine partita tacciono", async () => {
    const { id, repo } = await openTv();
    expect(screen.queryByRole("button", { name: "Reazioni" })).toBeNull();
    cleanup();

    setOnlineForTests(fakeOnline({ id, code: "KX7P2", title: "TV", masterId: "u-io" }).service);
    render(<TvPage />);
    const button = await screen.findByRole("button", { name: "Reazioni" });
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(phones.gameId).toBe(id);
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "false");
    expect(phones.gameId).toBeNull();
    expect(pref("tv-reazioni")).toBe("off");
    fireEvent.click(button);
    expect(phones.gameId).toBe(id);

    await act(() => repo.appendEvent(id, HAND.vince, "in_progress"));
    await act(() => repo.appendEvent(id, { type: "game_ended" }, "ended"));
    expect(phones.gameId).toBeNull();
  });
});
