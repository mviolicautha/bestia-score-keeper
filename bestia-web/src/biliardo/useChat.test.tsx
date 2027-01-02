// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bubbles, ChatButton, ChatPanel } from "./Chiacchiere";
import { replay, type StartedEvent } from "./engine";
import { setStoreForTests, type BiliardoStore, type ChatMessage } from "./store";
import { rack } from "./table";
import { useChat } from "./useChat";

const s = replay([{ type: "started", target: 1, aid: true, rack: rack(() => 0.4), players: [{ id: "a", name: "Anna" }, { id: "b", name: "Bruno" }], teams: [["a"], ["b"]] } satisfies StartedEvent]);

/** Il database finto: `net.say` decide come va l'invio. */
function fake(list: ChatMessage[] | null) {
  const db = { list, ring: () => {}, listening: false }, net = { say: null as null | ((text: string) => Promise<void>) };
  const add = (name: string, text: string, mine = false, id = (db.list!.at(-1)?.id ?? 0) + 1) => void (db.list = [...db.list!, { id, name, text, at: "2027-01-02T21:00:00Z", mine }].sort((x, y) => x.id - y.id));
  setStoreForTests({
    chat: async () => db.list,
    say: async (_: string, text: string) => (net.say ? net.say(text) : add("Anna", text, true)),
    subscribeChat: (_: string, fn: () => void) => { db.ring = fn; db.listening = true; return () => { db.listening = false; }; },
  } as unknown as BiliardoStore);
  return { db, net, add, arrive: (name: string, text: string, id?: number) => act(async () => { add(name, text, false, id); db.ring(); }) };
}

function Table({ open = false }: { open?: boolean }) {
  const chat = useChat("g");
  return (
    <>
      {chat.messages && <ChatButton unread={chat.unread} onClick={() => {}} />}
      <div data-testid="tavolo"><Bubbles list={chat.fresh} /></div>
      <ChatPanel chat={chat} s={s} open={open} onClose={() => {}} />
    </>
  );
}
const table = () => within(screen.getByTestId("tavolo"));
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  setStoreForTests(null);
  vi.useRealTimers();
});

describe("la chat del biliardo", () => {
  it("senza la tabella non compare, e non si sta ad ascoltare", async () => {
    const f = fake(null);
    render(<Table />);
    await settle();
    expect(screen.queryByRole("button", { name: /Chat/ })).not.toBeInTheDocument();
    expect(f.db.listening).toBe(false);
  });

  it("quelli di prima sono da leggere, quelli nuovi passano anche sul tavolo; aperta la chat, tutto letto", async () => {
    const f = fake([{ id: 1, name: "Bruno", text: "Ci sei?", at: "2027-01-02T21:00:00Z", mine: false }]);
    const { rerender } = render(<Table />);
    expect(await screen.findByRole("button", { name: "Chat, 1 da leggere" })).toBeInTheDocument();
    expect(table().queryByText("Ci sei?")).not.toBeInTheDocument();
    await settle();
    vi.useFakeTimers();
    await f.arrive("Bruno", "Bel colpo!");
    expect(table().getByText("Bel colpo!", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chat, 2 da leggere" })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(8000));
    expect(table().queryByText("Bel colpo!", { exact: false })).not.toBeInTheDocument();
    rerender(<Table open />);
    expect(screen.getByRole("button", { name: "Chat" })).toBeInTheDocument();
  });

  it("due messaggi arrivati in ordine inverso si vedono tutti e due", async () => {
    const f = fake([]);
    render(<Table open />);
    await settle();
    await f.arrive("Bruno", "secondo", 6);
    await f.arrive("Carla", "primo", 5);
    expect(within(screen.getByRole("log")).getAllByRole("listitem").map((li) => li.textContent)).toEqual([expect.stringContaining("primo"), expect.stringContaining("secondo")]);
  });

  it("si scrive; se non parte il testo torna, e se si è persa solo la risposta non si scrive due volte", async () => {
    const f = fake([]), user = userEvent.setup();
    render(<Table open />);
    const box = await screen.findByLabelText("Messaggio");
    await user.type(box, "  Tocca   a te {Enter}");
    expect(await within(screen.getByRole("log")).findByText("Tocca a te")).toBeInTheDocument();
    expect(box).toHaveValue("");
    f.net.say = async () => { throw new Error("Connessione non riuscita: riprova"); };
    await user.type(box, "Ohi{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Connessione non riuscita");
    expect(box).toHaveValue("Ohi");
    f.net.say = async (text) => { f.add("Anna", text, true); throw new Error("Connessione non riuscita: riprova"); };
    await user.click(screen.getByRole("button", { name: "Invia" }));
    expect(await within(screen.getByRole("log")).findByText("Ohi")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(box).toHaveValue("");
  });
});
