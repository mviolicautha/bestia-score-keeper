// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRepository } from "@/lib/repository";
import { setOnlineForTests } from "@/lib/online";
import type { Fan } from "@/lib/fans";
import { setReactionsForTests } from "@/lib/useReactions";
import type { Table3DProps } from "@/components/tavolo3d";
import { fakeOnline } from "@/test/fakeOnline";
import { route } from "@/test/setup-next";
import JoinPage from "../../g/[code]/page";
import WatchPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));

const scene = vi.hoisted(() => ({ props: null as Table3DProps | null }));
vi.mock("@/components/tavolo3d", async () => ({
  ZOOM: (await vi.importActual<typeof import("@/components/tavolo3d/types")>("@/components/tavolo3d/types")).ZOOM,
  Table3D: (props: Table3DProps) => {
    scene.props = props;
    return <div data-testid="tavolo-3d" />;
  },
}));

beforeEach(() => {
  window.localStorage.clear();
  route.code = "KX7P2";
  scene.props = null;
});
afterEach(() => {
  cleanup();
  setOnlineForTests(null);
  setReactionsForTests(null);
});

/** Partita con 5 giocatori; il filo finto rimanda a tutti chi si siede, come fa Supabase. */
async function open() {
  const repo = getRepository();
  const id = await repo.createGame("Venerdì", 30);
  for (const [i, name] of ["Anna", "Bruno", "Carla", "Dario", "Elena"].entries()) {
    await repo.appendEvent(id, { type: "player_added", playerId: `p${i}`, name }, "in_progress");
  }
  const online = fakeOnline({ id, code: "KX7P2", title: "Venerdì", masterId: "u-master" });
  setOnlineForTests(online.service);
  const wire = { open: 0, me: null as Fan | null, sent: [] as unknown[], receive: (() => {}) as (payload: unknown) => void, others: [] as Fan[] };
  setReactionsForTests((gameId, receive, seated) => {
    expect(gameId).toBe(id);
    wire.open++;
    wire.receive = receive;
    return {
      send: (payload) => !!wire.sent.push(payload),
      sit: (fan) => {
        wire.me = fan;
        seated([...wire.others, ...(fan ? [fan] : [])]);
      },
      close: () => void wire.open--,
    };
  });
  return { id, repo, online, wire };
}
const watch = async () => {
  render(<WatchPage />);
  await screen.findByRole("heading", { name: "Venerdì" });
  await screen.findByText("Classifica");
};
const press = (name: string) => act(async () => screen.getByRole("button", { name }).click());
const sitAs = async (name: string) => {
  fireEvent.change(await screen.findByLabelText("Siediti in platea"), { target: { value: name } });
  await press("Siediti");
};
const platea = () => within(screen.getByRole("region", { name: "Platea" }));

describe("guardare la partita da fuori", () => {
  it("si segue in diretta senza prendere un posto e senza farsi vedere", async () => {
    const { id, repo, online, wire } = await open();
    await watch();
    expect(screen.getByRole("group", { name: "Tavolo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reazioni" })).toBeNull();
    expect(wire.me).toBeNull();
    await act(() => repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [["p3"]] }, "in_progress"));
    expect(screen.getByText("BESTIA!")).toBeInTheDocument();
    expect(screen.getByText(/vince Carla/)).toBeInTheDocument();
    expect(online.calls.claimSeat).not.toHaveBeenCalled();
  });

  it("detto il nome ci si siede in platea e si mandano reazioni; il telefono se lo ricorda", async () => {
    const { wire } = await open();
    wire.others = [{ id: "platea:beppe", name: "Beppe", character: null, since: 1 }];
    await watch();
    await sitAs("  Zia   Pina ");
    expect(wire.me).toMatchObject({ name: "Zia Pina" });
    expect(platea().getAllByRole("listitem").map((li) => li.textContent)).toEqual(["BBeppe", "ZTu"]);

    await press("Reazioni");
    await press("Applaudi");
    expect(wire.sent).toEqual([{ playerId: wire.me!.id, reaction: "applaudi" }]);
    expect(platea().getByText("👏").closest("li")).toHaveTextContent("Tu");
    act(() => wire.receive({ playerId: "platea:beppe", reaction: "bevi" }));
    expect(platea().getByText("🥃").closest("li")).toHaveTextContent("Beppe");
    act(() => wire.receive({ playerId: "p1", reaction: "saluta" }));
    expect(screen.getByText("👋 Bruno")).toBeInTheDocument();

    cleanup();
    expect(wire.open).toBe(0);
    await watch();
    expect(await screen.findByRole("button", { name: "Reazioni" })).toBeInTheDocument();
    expect(wire.me).toMatchObject({ name: "Zia Pina" });
    await press("Alzati");
    expect(wire.me).toBeNull();
    expect(screen.queryByRole("button", { name: "Reazioni" })).toBeNull();
    expect(screen.getByLabelText("Siediti in platea")).toBeInTheDocument();
  });

  it("con il tavolo 3D si guarda da davanti, con la platea nella scena", async () => {
    const { wire } = await open();
    await watch();
    await sitAs("Pina");
    await press("Tavolo 3D");
    expect(scene.props!.seatOf).toBeUndefined();
    expect(scene.props!.fans).toEqual([wire.me]);
    expect(screen.queryByRole("region", { name: "Platea" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Avvicina la visuale" })).toBeNull();
    const react = vi.fn();
    act(() => scene.props!.onReady!({ react }));
    await press("Reazioni");
    await press("Esulta");
    expect(react).toHaveBeenCalledExactlyOnceWith(wire.me!.id, "esulta");
  });

  it("a partita finita la platea si svuota e restano i saldi", async () => {
    const { id, repo, wire } = await open();
    await watch();
    await sitAs("Pina");
    await act(() => repo.appendEvent(id, { type: "hand_played", winners: [{ playerIds: ["p2"], tricks: 3 }], losers: [] }, "in_progress"));
    await act(() => repo.appendEvent(id, { type: "game_ended" }, "ended"));
    expect(screen.getByText("Saldi da pareggiare")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Platea" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reazioni" })).toBeNull();
    expect(wire.open).toBe(0);
  });

  it("un codice inesistente lo dice", async () => {
    await open();
    route.code = "ZZZZZ";
    render(<WatchPage />);
    expect(await screen.findByText(/Nessuna partita con il codice ZZZZZ/)).toBeInTheDocument();
  });

  it("dalla pagina del QR si può scegliere di guardare soltanto", async () => {
    await open();
    render(<JoinPage />);
    expect(await screen.findByRole("link", { name: /Voglio solo guardare/ })).toHaveAttribute("href", "/guarda/KX7P2");
  });
});
