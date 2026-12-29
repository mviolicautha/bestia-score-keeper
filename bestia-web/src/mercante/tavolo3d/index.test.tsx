// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MercanteTvPage from "@/app/mercante/tv/[code]/page";
import { deal } from "../engine";
import { LocalStore } from "../localStore";

/** Il file della fiera vera, finto: si scarica e funziona, si scarica e si rompe, o non si scarica. */
const file = vi.hoisted(() => ({ is: "buono" as "buono" | "rotto" | "assente", code: "" }));
vi.mock("./Fair3D", () => ({
  get default() {
    if (file.is === "assente") throw new Error("Failed to load chunk");
    return function Scene({ controls, state }: { controls: React.ReactNode; state: { players: unknown[] } }) {
      if (file.is === "rotto") throw new Error("WebGL");
      return <div data-testid="fiera">{state.players.length} al tavolo {controls}</div>;
    };
  },
}));
vi.mock("next/navigation", () => ({ useParams: () => ({ code: file.code }), useRouter: () => ({}) }));

async function open(players: number) {
  const { event, secret } = deal({ players: Array.from({ length: players }, (_, i) => ({ id: `g${i}`, name: `Gioc ${i}` })), entryCents: 500, handSize: 1, split: [40, 30, 20, 10], foolRefund: true });
  file.code = (await new LocalStore().create("Prova", event, secret)).code;
  render(<MercanteTvPage />);
  await screen.findByRole("region", { name: "Asta" });
}
const button = () => screen.queryByRole("button", { name: "Fiera 3D" });

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("spenta di partenza; si accende e si spegne dalla TV", async () => {
  file.is = "buono";
  await open(4);
  expect(button()).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(button()!);
  expect(await screen.findByTestId("fiera")).toHaveTextContent("4 al tavolo");
  expect(screen.queryByRole("region", { name: "Asta" })).toBeNull();
  // Non accende quella della Bestia.
  expect(Object.keys(localStorage).filter((k) => k.startsWith("bestia:pref:"))).toEqual(["bestia:pref:mercante-tv-3d"]);
  fireEvent.click(button()!);
  expect(await screen.findByRole("region", { name: "Asta" })).toBeInTheDocument();
});

it.each(["rotto", "assente"] as const)("se il 3D è %s torna da sola allo schermo normale, e lo dice", async (how) => {
  file.is = how;
  await open(4);
  fireEvent.click(button()!);
  expect(await screen.findByText(/La fiera 3D non parte/)).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Asta" })).toBeInTheDocument();
  expect(button()).toHaveAttribute("aria-pressed", "false");
});

it("in più di dieci non c'è, neanche se era accesa", async () => {
  file.is = "buono";
  localStorage.setItem("bestia:pref:mercante-tv-3d", "on");
  await open(11);
  expect(button()).toBeNull();
  expect(screen.queryByTestId("fiera")).toBeNull();
});

