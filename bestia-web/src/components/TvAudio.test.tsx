// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { TvAudioButton, useTvAudio } from "./TvAudio";

vi.mock("@/lib/sounds", () => ({ play: vi.fn(), unlock: vi.fn(async () => true), isUnlocked: () => false }));

// una sintesi vocale finta con due voci italiane (una naturale, una base) e una inglese
const spoken: { text: string; voice?: string }[] = [];
const fakeSynth = {
  getVoices: () => [
    { name: "Microsoft Cosimo - Italian (Italy)", lang: "it-IT" },
    { name: "Microsoft Isabella Online (Natural) - Italian (Italy)", lang: "it-IT" },
    { name: "Google US English", lang: "en-US" },
  ],
  speak: (u: { text: string; voice?: { name: string } }) => spoken.push({ text: u.text, voice: u.voice?.name }),
  cancel: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
};

class FakeUtterance {
  voice?: { name: string };
  lang = "";
  rate = 1;
  volume = 1;
  constructor(public text: string) {}
}

function Harness() {
  const audio = useTvAudio();
  return (
    <>
      <TvAudioButton audio={audio} />
      <p data-testid="stato">{`${audio.soundOn ? "suoni" : "muto"} ${audio.voiceOn ? "voce" : "zitto"} ${audio.voiceOptions ? (audio.voiceOptions.short ? "brevi" : "complete") : ""}`}</p>
    </>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  spoken.length = 0;
  Object.defineProperty(window, "speechSynthesis", { value: fakeSynth, configurable: true });
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
});
afterEach(() => {
  cleanup();
  delete (window as { speechSynthesis?: unknown }).speechSynthesis;
  vi.unstubAllGlobals();
});

describe("impostazioni audio della TV", () => {
  it("attiva, cambia voce, zittisce l'annunciatore e spegne tutto", async () => {
    render(<Harness />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Attiva i suoni/ })));
    expect(screen.getByTestId("stato")).toHaveTextContent("suoni voce");

    // la voce migliore è scelta da sola e si vede sul pulsante
    const button = screen.getByRole("button", { name: /Audio/ });
    expect(button).toHaveTextContent("voce Isabella");
    fireEvent.click(button);
    const panel = screen.getByRole("dialog", { name: "Impostazioni audio" });
    expect(panel).toBeInTheDocument();
    expect(screen.queryByText("Google US English")).not.toBeInTheDocument();

    // cambiare voce: si presenta con la nuova voce
    fireEvent.click(within(panel).getByRole("button", { name: /Cosimo/ }));
    expect(spoken.at(-1)).toEqual({ text: "Ciao, sono Cosimo.", voice: "Microsoft Cosimo - Italian (Italy)" });
    expect(within(panel).getByRole("button", { name: /Cosimo/ })).toHaveAttribute("aria-pressed", "true");
    expect(button).toHaveTextContent("voce Cosimo");
    expect(screen.getByText(/solo voci base/)).toBeInTheDocument();

    // frasi: complete di serie, brevi a scelta (e si torna alle complete quando si vuole)
    const complete = within(panel).getByRole("radio", { name: /Complete/ });
    const brevi = within(panel).getByRole("radio", { name: /Brevi/ });
    expect(complete).toHaveAttribute("aria-checked", "true");
    fireEvent.click(brevi);
    expect(brevi).toHaveAttribute("aria-checked", "true");
    expect(spoken.at(-1)?.text).toBe("Bestia per Luca!");
    expect(screen.getByTestId("stato")).toHaveTextContent("brevi");
    fireEvent.click(complete);
    expect(complete).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("stato")).toHaveTextContent("complete");

    // annunciatore spento: i suoni restano
    fireEvent.click(screen.getByRole("switch", { name: /Annunciatore/ }));
    expect(screen.getByRole("switch", { name: /Annunciatore/ })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("stato")).toHaveTextContent("suoni zitto");

    // tutto spento
    fireEvent.click(screen.getByRole("button", { name: /Disattiva tutto l'audio/ }));
    expect(screen.getByTestId("stato")).toHaveTextContent("muto zitto");
    expect(screen.getByRole("button", { name: /Attiva i suoni/ })).toBeInTheDocument();
  });

  it("si chiude con Esc", async () => {
    render(<Harness />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Attiva i suoni/ })));
    fireEvent.click(screen.getByRole("button", { name: /Audio/ }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
