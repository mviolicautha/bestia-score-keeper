// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import TestAdminPage from "./page";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const show = async () => {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: /Mostra sulla TV/ })));
  return screen.getByRole("status");
};

describe("pagina /testadmin", () => {
  it("mostra la bestia con la scenetta del dietro scelto e la presa in giro", async () => {
    render(<TestAdminPage />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Suono" }));
    const status = await show();
    expect(status).toHaveTextContent("BESTIA!");
    expect(status).toHaveTextContent(/Dario/);
    expect(status.querySelector("[data-scene]")?.getAttribute("data-scene")).toBe("drago");
    expect(screen.getByText(/Resta a schermo 5,5 s/)).toBeInTheDocument();
  });

  it("cambia situazione e nome; la frase personalizzata sostituisce quella vera", async () => {
    render(<TestAdminPage />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Suono" }));
    fireEvent.change(screen.getAllByRole("combobox")[0], { target: { value: "tre-di-fila" } });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Zeno" } });
    expect(screen.getByText(/3 bestie di fila per Zeno|Zeno è a 3 bestie di fila/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Frase personalizzata" }));
    fireEvent.change(screen.getByPlaceholderText(/Scrivi la frase/), { target: { value: "Prova prova" } });
    expect(await show()).toHaveTextContent("Prova prova");
  });

  it("senza personaggio resta il cinghiale; il momento sparisce dopo la sua durata", async () => {
    vi.useFakeTimers();
    render(<TestAdminPage />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Suono" }));
    fireEvent.change(screen.getAllByRole("combobox")[1], { target: { value: "__nessuno" } });
    const status = await show();
    expect(status).toHaveTextContent("🐗");
    expect(status.querySelector("[data-scene]")).toBeNull();
    await act(async () => vi.advanceTimersByTime(5600));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
