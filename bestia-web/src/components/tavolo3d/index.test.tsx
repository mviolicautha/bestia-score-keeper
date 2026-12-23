// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialState } from "@/engine";
import { Table3D } from "./index";
import { withTimeout } from "./tempo";

/** Il file del 3D vero, finto: si scarica e funziona, si scarica e si rompe, o non si scarica. */
const file = vi.hoisted(() => ({ is: "buono" as "buono" | "rotto" | "assente" }));
vi.mock("./Table3D", () => ({
  get default() {
    if (file.is === "assente") throw new Error("Failed to load chunk");
    return function Scene() {
      if (file.is === "rotto") throw new Error("WebGL");
      return <div data-testid="scena" />;
    };
  },
}));

const open = (onFail: () => void) =>
  render(
    <>
      <p>resto della pagina</p>
      <Table3D state={initialState()} history={[]} onFail={onFail} />
    </>,
  );

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("mentre si scarica lo dice, poi c'è la scena", async () => {
  file.is = "buono";
  const onFail = vi.fn();
  open(onFail);
  expect(screen.getByRole("status")).toHaveTextContent("Preparo il tavolo 3D");
  expect(await screen.findByTestId("scena")).toBeInTheDocument();
  expect(onFail).not.toHaveBeenCalled();
});

it.each(["rotto", "assente"] as const)("se è %s avvisa una volta, la pagina resta in piedi e riaccendendolo si riprova", async (how) => {
  file.is = how;
  const onFail = vi.fn();
  const { unmount } = open(onFail);
  await vi.waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
  expect(screen.getByText("resto della pagina")).toBeInTheDocument();
  unmount();
  file.is = "buono";
  open(onFail);
  expect(await screen.findByTestId("scena")).toBeInTheDocument();
  expect(onFail).toHaveBeenCalledTimes(1);
});

it("un download che si blocca senza errori conta come fallito", async () => {
  vi.useFakeTimers();
  try {
    const stuck = withTimeout(new Promise(() => {}), 1000), fine = withTimeout(Promise.resolve("ok"), 1000);
    const seen = expect(stuck).rejects.toThrow("troppo");
    await vi.advanceTimersByTimeAsync(1000);
    await seen;
    expect(await fine).toBe("ok");
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("spento mentre si scaricava: nessun avviso", async () => {
  file.is = "assente";
  const onFail = vi.fn();
  open(onFail).unmount();
  await new Promise((r) => setTimeout(r, 50));
  expect(onFail).not.toHaveBeenCalled();
});
