// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { World } from "./mondo";
import { DEFAULT, setupOf } from "./partita";
import { portraits } from "./ritratti";
import { hudOf, Results } from "./Schermo";

afterEach(cleanup);

it("al traguardo la classifica non carica i personaggi a strati: una faccia pronta a testa, o l'iniziale", () => {
  const w = new World(setupOf({ ...DEFAULT, people: [{ name: "Anna" }], size: 4 }));
  w.phase = "fine";
  Object.assign(w.karts[0], { done: 98.5, place: 1 });
  const { container } = render(<Results hud={hudOf(w)} faces={[null, "data:image/png;base64,AA=="]} />);
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(4);
  expect(container.querySelectorAll("img")).toHaveLength(1);
  const mine = rows.find((r) => within(r).queryByText("Anna"))!;
  expect(mine).toHaveTextContent("A");
  expect(mine).toHaveTextContent("1:38,50");
  // Chi corre ancora non ha un tempo che balla.
  expect(screen.getAllByText("in gara")).toHaveLength(3);
});

it("chi non ha un personaggio, o dove non si disegna, resta senza ritratto", async () => {
  expect(await portraits([null, null])).toEqual([null, null]);
});
