// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CARDS } from "../cards";
import { deal, replay, type MercanteEvent } from "../engine";
import type { Thing } from "./mano";
import { BidBar, Pointed, sayOf } from "./ScrittePosto";

afterEach(cleanup);
const players = ["Anna", "Bruno", "Carla"].map((name, i) => ({ id: `g${i}`, name }));
const { event, secret } = deal({ players, entryCents: 500, handSize: 5, split: [40, 30, 20, 10], foolRefund: true });
const [mine, his] = [event.hands.g0[0], event.hands.g1[0]];
const point = (thing: Thing, held = false, events: MercanteEvent[] = [event]) => {
  const on = { onShow: vi.fn(), onTrade: vi.fn() };
  const view = render(<Pointed s={replay(events)} at={{ thing, x: 100, y: 600, w: 390, h: 800, held }} busy={false} {...on} />);
  return { ...on, text: view.container.textContent };
};
const card = (c: number, owner: string, isMine: boolean): Thing => ({ kind: "carta", card: c, owner, mine: isMine, out: false });

it("la carta indicata: solo la carta e di chi è, senza spiegarne il significato", () => {
  const { text } = point(card(his, "g1", false), true);
  expect(text).toContain("È di Bruno");
  expect(text).not.toContain(CARDS[his - 1].meaning);
  // Con il dito ancora giù i pulsanti non ci sono: si toccherebbero per sbaglio.
  expect(screen.queryByRole("button")).toBeNull();
});

it("alzando il dito, la propria si mostra o si scambia e quella di un altro si chiede", () => {
  const a = point(card(mine, "g0", true));
  fireEvent.click(screen.getByRole("button", { name: "Mostra" }));
  fireEvent.click(screen.getByRole("button", { name: "Scambia" }));
  expect(a.onShow).toHaveBeenCalledWith([mine], true);
  expect(a.onTrade).toHaveBeenCalledWith({ give: [mine] });
  cleanup();
  point(card(mine, "g0", true), false, [event, { type: "cards_shown", playerId: "g0", cards: [mine], shown: true }]);
  expect(screen.getByRole("button", { name: "Copri" })).toBeTruthy();
  cleanup();
  const b = point(card(his, "g1", false));
  fireEvent.click(screen.getByRole("button", { name: "Chiedila" }));
  expect(b.onTrade).toHaveBeenCalledWith({ to: "g1", take: [his] });
});

it("di una coperta dice solo di chi è", () => {
  const { text } = point({ kind: "coperta", owner: "g1" });
  expect(text).toContain("Coperta, di Bruno");
  for (const c of event.hands.g1) expect(text).not.toContain(CARDS[c - 1].name);
});

it("offre sempre più dell'ultima offerta, e non contro sé stessi", () => {
  const onBid = vi.fn(), at = (playerId: string) => replay([event, { type: "bid", playerId, lot: 1, cents: 150 }]);
  const { rerender } = render(<BidBar s={at("g1")} me="g0" busy={false} onBid={onBid} />);
  fireEvent.click(screen.getByRole("button", { name: /Offri 2,00/ }));
  expect(onBid).toHaveBeenLastCalledWith(200);
  fireEvent.click(screen.getByRole("button", { name: "Altro" }));
  const input = screen.getByRole("textbox"), offer = screen.getByRole<HTMLButtonElement>("button", { name: "Offri" });
  fireEvent.change(input, { target: { value: "1,50" } });
  expect(offer.disabled).toBe(true);
  fireEvent.change(input, { target: { value: "3,20" } });
  fireEvent.click(offer);
  expect(onBid).toHaveBeenLastCalledWith(320);
  rerender(<BidBar s={at("g0")} me="g0" busy={false} onBid={onBid} />);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Offri 2,00/ }).disabled).toBe(true);
});

it("racconta le cose a chi guarda, senza anticipare la sorpresa", () => {
  const cards = secret.draw.slice(5, 6), owner = players.find((p) => event.hands[p.id].includes(cards[0]))?.id ?? "g0";
  const s = replay([event]), moment = { kind: "uscita" as const, card: cards[0], playerId: owner };
  expect(sayOf({ state: s, moment, open: false, beat: 1 }, owner)?.title).toBe("Esce…");
  expect(sayOf({ state: s, moment, open: true, beat: 1 }, owner)?.title).toBe("Era la tua: è fuori");
  expect(sayOf({ state: s, moment, open: true, beat: 1 }, "altro")?.note).toMatch(/^Era di /);
  const sale = { lot: 1, playerId: "g0", cents: 300, cards: secret.draw.slice(0, 2) } as never;
  expect(sayOf({ state: s, moment: { kind: "vendita", sale }, open: false, beat: 1 }, "g0")?.note).not.toMatch(/cart/);
  expect(sayOf({ state: s, moment: { kind: "vendita", sale }, open: true, beat: 1 }, "g0")).toMatchObject({ title: "Il lotto 1 è tuo!", tone: "bene" });
  const results = (["primo", "tonto"] as const).map((prize, i) => ({ prize, card: cards[0], cents: i ? 0 : 900, playerId: `g${i}` }));
  const last = { state: s, moment: { kind: "premio" as const, results }, open: true, beat: 1 };
  expect(sayOf(last, "g0")?.title).toBe("Hai vinto: primo premio!");
  expect(sayOf(last, "g1")).toMatchObject({ title: "Il tonto sei tu!", tone: "male" });
});
