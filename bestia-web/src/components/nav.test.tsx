// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNavForTests } from "@/lib/navStack";
import { route } from "@/test/setup-next";
import { BackLink, collectionAlerts, tabOf, useKeyboardOpen } from "./nav";
import { codeTarget } from "./CodeEntry";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));

beforeEach(() => {
  resetNavForTests();
  route.path = "/statistiche";
});
afterEach(() => cleanup());

describe("tasto indietro", () => {
  it("senza pagine prima porta al genitore della pagina", () => {
    render(<BackLink fallback="/account" />);
    const link = screen.getByRole("link", { name: "Torna al profilo" });
    expect(link).toHaveAttribute("href", "/account");
    expect(link).toHaveTextContent("Profilo");
  });

  it("arrivati dallo storico torna allo storico, con il suo nome", () => {
    act(() => resetNavForTests(["/", "/storico", "/statistiche"]));
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
    render(<BackLink fallback="/account" />);
    const button = screen.getByRole("button", { name: "Torna allo storico" });
    expect(button).toHaveTextContent("Storico");
    act(() => button.click());
    expect(back).toHaveBeenCalledOnce();
    back.mockRestore();
  });
});

describe("barra in basso", () => {
  it("si mostra solo sulle pagine principali, con la scheda giusta accesa", () => {
    expect(tabOf("/")).toBe("partite");
    expect(tabOf("/storico")).toBe("partite");
    expect(tabOf("/compagnie/abc/vetrina/m1")).toBe("compagnie");
    expect(tabOf("/obiettivi")).toBe("collezione");
    expect(tabOf("/statistiche")).toBe("profilo");
    expect(tabOf("/partita/abc")).toBeNull();
    expect(tabOf("/gioca/abc")).toBeNull();
    expect(tabOf("/tv/abc")).toBeNull();
    expect(tabOf("/g/KX7P2")).toBeNull();
    expect(tabOf(null)).toBeNull();
  });

  it("conta le novità della collezione per il pallino", () => {
    expect(collectionAlerts({ status: "loading" }).any).toBe(false);
    const ready = {
      status: "ready",
      collection: { welcome: false, daily: true, packs: { classica: 1, oro: 0 }, rewards: [], goalsReady: 2, adventReady: 1, tradesNews: 1 },
    } as unknown as Parameters<typeof collectionAlerts>[0];
    expect(collectionAlerts(ready)).toEqual({ packs: 3, goals: 2, trades: 1, any: true });
  });
});

describe("casella del codice", () => {
  it("5 caratteri sono una partita, 6 un invito a una compagnia", () => {
    expect(codeTarget("kx7p2")).toBe("/g/KX7P2");
    expect(codeTarget("abc-234")).toBe("/c/ABC234");
    expect(codeTarget("ab")).toBeNull();
  });
});

describe("barra e tastiera", () => {
  function Probe() {
    const open = useKeyboardOpen();
    return (
      <>
        <p>{open ? "tastiera aperta" : "barra visibile"}</p>
        <input aria-label="campo" />
        {/* come la casella del codice su iPhone: un focus arrivato da solo viene tolto subito */}
        <input aria-label="campo che si chiude" onFocus={(e) => e.currentTarget.blur()} />
      </>
    );
  }

  it("si nasconde solo mentre un campo è davvero attivo, e torna sempre", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("coarse"), media: q })) as unknown as typeof window.matchMedia;
    try {
      render(<Probe />);
      act(() => screen.getByLabelText("campo che si chiude").focus());
      await new Promise((r) => setTimeout(r, 120));
      expect(screen.getByText("barra visibile")).toBeInTheDocument();

      act(() => screen.getByLabelText("campo").focus());
      await waitFor(() => expect(screen.getByText("tastiera aperta")).toBeInTheDocument());
      act(() => screen.getByLabelText("campo").blur());
      await waitFor(() => expect(screen.getByText("barra visibile")).toBeInTheDocument());
    } finally {
      window.matchMedia = original;
    }
  });
});
