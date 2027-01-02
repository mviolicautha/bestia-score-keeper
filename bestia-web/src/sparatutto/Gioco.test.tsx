// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { expect, it, vi } from "vitest";
import { Gioco } from "./Gioco";
import type { World } from "./mondo";
import { loadChoice, setupOf } from "./partita";

// Al posto della piazza in 3D, una partita che finisce subito.
vi.mock("./scena3d", () => ({
  Square3D: function Ended({ world, onScene }: { world: World; onScene: (s: object) => void }) {
    useEffect(() => { Object.assign(world, { phase: "fine" }); onScene({ frame: () => {} }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return null;
  },
}));

vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));

it("finita una partita da soli si può rifare, cambiare giocatori o uscire", async () => {
  render(<Gioco setup={setupOf(loadChoice())} exit="/sparatutto" onAgain={() => {}} />);
  await screen.findByRole("region", { name: "Fine della partita" });
  expect(screen.getByRole("button", { name: "Rivincita" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Cambia giocatori" })).toHaveAttribute("href", "/sparatutto");
  expect(screen.getByRole("link", { name: "Esci" })).toHaveAttribute("href", "/");
});
