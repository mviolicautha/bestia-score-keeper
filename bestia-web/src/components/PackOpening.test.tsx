// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectibles, RARITY, type PackCard } from "@/lib/avatar/packs";
import { PackOpening } from "./PackOpening";

vi.mock("@/lib/sounds", () => ({ play: vi.fn(), unlock: vi.fn(async () => {}) }));

const fresh = collectibles.find((i) => RARITY[i.id] === "comune")!;
const dup = collectibles.find((i) => RARITY[i.id] === "rara")!;
const cards: PackCard[] = [
  { id: fresh.id, rarity: "comune", isNew: true, coins: 0 },
  { id: dup.id, rarity: "rara", isNew: false, coins: 0, dupId: 42, value: 25 },
];

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Strappa la bustina e arriva alle carte. */
function openPack(onClose = vi.fn(), onDiscard = vi.fn()) {
  render(<PackOpening kind="classica" result={{ cards, coins: 0 }} error={null} onClose={onClose} onDiscard={onDiscard} />);
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: /Tocca per aprire/ }));
  act(() => vi.advanceTimersByTime(10)); // strappo
  act(() => vi.advanceTimersByTime(1100)); // escono le carte
  return { onClose, onDiscard };
}

describe("strappo col dito", () => {
  it("trascinando sulla bustina si strappa senza contare il click finale come tocco", () => {
    render(<PackOpening kind="classica" result={{ cards, coins: 0 }} error={null} onClose={vi.fn()} />);
    const pack = screen.getByRole("button", { name: /Tocca per aprire/ });
    // a metà: la bustina resta chiusa, il click che segue il trascinamento non aggiunge niente
    fireEvent.pointerDown(pack, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(pack, { clientX: 110, pointerId: 1 });
    fireEvent.pointerUp(pack, { clientX: 110, pointerId: 1 });
    fireEvent.click(pack);
    act(() => vi.advanceTimersByTime(10));
    expect(screen.getByRole("button", { name: /Tocca per aprire/ })).toBeInTheDocument();
    // si riprende da dove si era arrivati e si finisce
    fireEvent.pointerDown(pack, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(pack, { clientX: 200, pointerId: 1 });
    fireEvent.pointerUp(pack, { clientX: 200, pointerId: 1 });
    act(() => vi.advanceTimersByTime(10));
    act(() => vi.advanceTimersByTime(1100));
    expect(screen.getByRole("button", { name: "Tocca per girare la carta" })).toBeInTheDocument();
  });
});

describe("doppioni nello sbusto", () => {
  it("sulla carta doppione si sceglie: scartata, parte all'uscita", () => {
    const { onClose, onDiscard } = openPack();
    // prima carta (nuova): niente scelta
    fireEvent.click(screen.getByRole("button", { name: "Tocca per girare la carta" }));
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /tocca per la prossima/ }));
    act(() => vi.advanceTimersByTime(400));
    // seconda carta: doppione
    fireEvent.click(screen.getByRole("button", { name: "Tocca per girare la carta" }));
    expect(screen.getByRole("radio", { name: /Conserva/ })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Scarta \+25/ }));
    expect(screen.getByRole("radio", { name: /Scarta \+25/ })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Chiudi" }));
    expect(onDiscard).toHaveBeenCalledWith([42]);
    expect(onClose).toHaveBeenCalled();
  });

  it("chi non sceglie tiene il doppione; nel riepilogo si cambia idea toccandolo", () => {
    const { onDiscard } = openPack();
    fireEvent.click(screen.getByRole("button", { name: "Rivela tutto" }));
    expect(screen.getByText("1 doppione nell'armadietto")).toBeInTheDocument();
    const card = screen.getByRole("button", { name: /conservato, tocca per scartarlo/ });
    fireEvent.click(card);
    expect(screen.getByText(/\+25 dagli scartati/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /scartato per 25 gettoni/ }));
    // di nuovo conservato: all'uscita non si scarta niente
    fireEvent.click(screen.getAllByRole("button", { name: "Chiudi" }).at(-1)!);
    expect(onDiscard).not.toHaveBeenCalled();
  });
});
