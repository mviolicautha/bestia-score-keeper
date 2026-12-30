// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SoundButton } from "./Suoni";
import { startFairSound } from "./musica";

const audio = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/sounds", () => ({ unlock: async () => (audio.on = true), isUnlocked: () => audio.on, context: () => null }));
vi.mock("./musica", () => ({ startFairSound: vi.fn(() => ({ setVolume: vi.fn(), duck: vi.fn(), stop: vi.fn() })), sound: vi.fn(), effectsOf: () => [] }));

afterEach(cleanup);
beforeEach(() => {
  audio.on = false;
  localStorage.clear();
  vi.mocked(startFairSound).mockClear();
});
const label = () => screen.getByRole("button").getAttribute("aria-label");
const tap = (el: Element) => {
  fireEvent.pointerDown(el);
  fireEvent.pointerUp(el);
  fireEvent.click(el);
};

it("il primo tocco sul pulsante accende la musica senza cambiarle volume, poi forte e spenta", async () => {
  render(<SoundButton where="tv" className="" />);
  expect(label()).toBe("Tocca per la musica");
  tap(screen.getByRole("button"));
  await waitFor(() => expect(label()).toBe("Musica: piano"));
  expect(startFairSound).toHaveBeenCalledTimes(1);
  tap(screen.getByRole("button"));
  expect(label()).toBe("Musica: forte");
  tap(screen.getByRole("button"));
  expect(label()).toBe("Musica spenta");
});
it("basta un tocco in qualunque punto", async () => {
  render(<SoundButton where="prova" className="" />);
  tap(document.body);
  await waitFor(() => expect(startFairSound).toHaveBeenCalledTimes(1));
});
it("sul telefono, in una partita vera, resta spenta finché non la si chiede", async () => {
  render(<SoundButton where="posto" className="" />);
  tap(document.body);
  expect(label()).toBe("Musica spenta");
  expect(startFairSound).not.toHaveBeenCalled();
  tap(screen.getByRole("button"));
  await waitFor(() => expect(startFairSound).toHaveBeenCalledTimes(1));
  expect(label()).toBe("Musica: piano");
});
