// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REACTIONS, type ReactionId } from "@/lib/reactions";
import { REACTION_COOLDOWN_MS } from "@/lib/useReactions";
import { ReactionBar } from "./ReactionBar";

function Page({ onSend }: { onSend: (r: ReactionId) => boolean }) {
  const [open, setOpen] = useState(false);
  return <ReactionBar open={open} onOpenChange={setOpen} onSend={onSend} />;
}
const toggle = () => screen.getByRole("button", { name: "Reazioni" });
const panel = () => screen.queryByRole("region", { name: "Reazioni" });
const reaction = (name: string) => within(panel()!).getByRole("button", { name });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("pulsante Reazioni", () => {
  it("apre la griglia con tutte le reazioni; si chiude col pulsante o con Esc", () => {
    render(<Page onSend={() => true} />);
    expect(panel()).toBeNull();
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(within(panel()!).getAllByRole("button").map((b) => b.textContent)).toEqual(REACTIONS.map((r) => r.emoji + r.label));
    fireEvent.click(toggle());
    expect(panel()).toBeNull();
    fireEvent.click(toggle());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(panel()).toBeNull();
  });

  it("dopo l'invio resta aperta e in pausa, anche richiudendola, finché se ne può mandare un'altra", () => {
    const onSend = vi.fn(() => true);
    render(<Page onSend={onSend} />);
    fireEvent.click(toggle());
    fireEvent.click(reaction("Applaudi"));
    expect(onSend).toHaveBeenCalledExactlyOnceWith("applaudi");
    expect(screen.getByRole("status")).toHaveTextContent("👏 Mandata!");
    expect(reaction("Saluta")).toBeDisabled();
    act(() => vi.advanceTimersByTime(REACTION_COOLDOWN_MS - 100));
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect(reaction("Saluta")).toBeDisabled();
    act(() => vi.advanceTimersByTime(100));
    expect(reaction("Saluta")).toBeEnabled();
    fireEvent.click(reaction("Saluta"));
    expect(onSend).toHaveBeenLastCalledWith("saluta");
  });

  it("se non parte lo dice, senza mettere in pausa", () => {
    const onSend = vi.fn(() => false);
    render(<Page onSend={onSend} />);
    fireEvent.click(toggle());
    fireEvent.click(reaction("Bevi"));
    expect(screen.getByRole("status")).toHaveTextContent("Non sei collegato: riprova tra un attimo");
    onSend.mockReturnValue(true);
    fireEvent.click(reaction("Bevi"));
    expect(screen.getByRole("status")).toHaveTextContent("Mandata!");
  });
});
