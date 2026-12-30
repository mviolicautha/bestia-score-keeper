// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { CARDS } from "../cards";
import { deal, replay, type MercanteEvent } from "../engine";
import { Caption, TopBar } from "./Scritte";
import type { Moment } from "./regia";

afterEach(cleanup);
const players = ["Anna", "Bruno"].map((name) => ({ id: name[0], name }));
const { event, secret } = deal({ players, entryCents: 500, handSize: 2, split: [40, 30, 20, 10], foolRefund: true });
const show = (events: MercanteEvent[], moment: Moment | null, open: boolean) => render(<Caption shown={{ state: replay(events), moment, open, beat: 1 }} />);

it("finché il martelletto batte non dice quante carte erano", () => {
  const sale = { lot: 1, playerId: "A", cents: 200, cards: secret.deck.slice(4, 6) };
  const { rerender } = show([event], { kind: "vendita", sale }, false);
  expect(screen.getByText("2,00 €")).toBeInTheDocument();
  expect(screen.queryByText(/2 carte/)).toBeNull();
  rerender(<Caption shown={{ state: replay([event]), moment: { kind: "vendita", sale }, open: true, beat: 1 }} />);
  expect(screen.getByText("2 carte per 2,00 €")).toBeInTheDocument();
});

it("la carta estratta e di chi era si dicono solo quando si è girata", () => {
  const card = event.hands.B[0], m: Moment = { kind: "uscita", card, playerId: "B" };
  expect(show([event], m, false).container).toBeEmptyDOMElement();
  cleanup();
  show([event], m, true);
  expect(screen.getByText("Bruno")).toBeInTheDocument();
  expect(document.body).toHaveTextContent(CARDS[card - 1].name);
});

it("delle ultime due non si sa quale vince finché non si girano", () => {
  const results = (["primo", "tonto"] as const).map((prize, i) => ({ prize, card: event.hands.A[i], cents: 100, playerId: "A" }));
  show([event], { kind: "premio", results }, false);
  expect(document.body).toHaveTextContent("Quale sarà il primo premio?");
  expect(screen.queryByText("Anna")).toBeNull();
});

it("in alto ci sono sempre i cinque premi e il piatto", () => {
  render(<TopBar s={replay([event])} title="Prova" />);
  expect(screen.getAllByRole("listitem")).toHaveLength(5);
  expect(screen.getByTestId("piatto")).toHaveTextContent("10,00 €");
});
