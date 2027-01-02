// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetNavForTests } from "@/lib/navStack";
import { route } from "@/test/setup-next";
import { BackLink, collectionAlerts, tabOf } from "./nav";
import { CodeEntry, codeTarget } from "./CodeEntry";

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
    expect(tabOf("/")).toBe("home");
    expect(tabOf("/bestia")).toBe("home");
    expect(tabOf("/storico")).toBe("home");
    expect(tabOf("/compagnie/abc/vetrina/m1")).toBe("compagnie");
    expect(tabOf("/obiettivi")).toBe("collezione");
    expect(tabOf("/statistiche")).toBe("profilo");
    expect(tabOf("/mercante")).toBe("home");
    expect(tabOf("/mercante/statistiche")).toBe("profilo");
    expect(tabOf("/mercante/g/KX7P2")).toBeNull();
    expect(tabOf("/biliardo")).toBe("home");
    expect(tabOf("/biliardo/statistiche")).toBe("profilo");
    expect(tabOf("/biliardo/g/KX7P2")).toBeNull();
    expect(tabOf("/sparatutto")).toBe("home");
    expect(tabOf("/sparatutto/gioca")).toBeNull();
    expect(tabOf("/kart")).toBe("home");
    expect(tabOf("/kart/gioca")).toBeNull();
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
      collection: { welcome: false, daily: true, packs: { classica: 1, oro: 0 }, rewards: [], goalsReady: 2, tradesNews: 1 },
    } as unknown as Parameters<typeof collectionAlerts>[0];
    expect(collectionAlerts(ready)).toEqual({ packs: 2, goals: 2, trades: 1, any: true });
  });
});

describe("casella del codice", () => {
  it("5 caratteri sono una partita, 6 un invito a una compagnia", () => {
    expect(codeTarget("kx7p2")).toBe("/g/KX7P2");
    expect(codeTarget("abc-234")).toBe("/c/ABC234");
    expect(codeTarget("ab")).toBeNull();
  });

  it("sulla pagina c'è solo un pulsante: il campo compare toccandolo e porta alla partita", async () => {
    route.pushed = [];
    render(<CodeEntry />);
    expect(screen.queryByRole("textbox")).toBeNull();
    act(() => screen.getByRole("button", { name: /Partecipa a una partita/ }).click());
    const field = screen.getByLabelText(/Codice della partita/);
    expect(field).toHaveFocus();
    expect(screen.getByRole("button", { name: "Entra" })).toBeDisabled();
    fireEvent.change(field, { target: { value: "kx7p2" } });
    fireEvent.click(screen.getByRole("button", { name: "Entra" }));
    expect(route.pushed).toEqual(["/g/KX7P2"]);
  });
});
