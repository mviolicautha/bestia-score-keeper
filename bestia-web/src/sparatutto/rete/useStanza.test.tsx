// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("./radio", () => ({ openRadio: () => ({ up: true, send() {}, close() {} }) }));

import { lastRoom, leaveRoom, newRoom, useStanza } from "./useStanza";

const WHO = { name: "Anna", character: null };
const go = (path: string) => window.history.pushState(null, "", path);
/** Una stanza appena aperta con la partita cominciata, salvata su questo telefono. */
async function playing() {
  const code = newRoom({ map: "chinon", mode: "squadre", size: 4, goal: 15, minutes: 3, skill: "sveglio" });
  go(`/sparatutto/s/${code}`);
  const page = renderHook((who: typeof WHO) => useStanza(code, who), { initialProps: WHO });
  await waitFor(() => expect(page.result.current.session).not.toBeNull());
  const beat = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  act(() => page.result.current.session!.begin());
  await beat(2500);
  return { code, page, beat, world: page.result.current.view!.world! };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("a metà partita, se si chiude l'app la si può riprendere", async () => {
  const { code } = await playing();
  expect(lastRoom()?.code).toBe(code);
});

it("finita, non risulta più in corso", async () => {
  const { world, beat } = await playing();
  world.phase = "fine";
  await beat(2500);
  expect(lastRoom()).toBeNull();
});

it("da solo, uscendo dalla pagina la partita è chiusa", async () => {
  const { page } = await playing();
  go("/sparatutto");
  page.unmount();
  expect(lastRoom()).toBeNull();
});

it("con gli altri dentro: tornando indietro si può rientrare, uscendo apposta no", async () => {
  for (const back of [true, false]) {
    const { code, page } = await playing();
    vi.spyOn(page.result.current.session!, "alone", "get").mockReturnValue(false);
    if (!back) leaveRoom(code);
    go("/sparatutto");
    page.unmount();
    expect(lastRoom()?.code ?? null).toBe(back ? code : null);
  }
});

it("se cambia solo il personaggio la partita va avanti", async () => {
  const { code, page } = await playing();
  page.rerender({ ...WHO, name: "Anna B" });
  await waitFor(() => expect(page.result.current.session).not.toBeNull());
  expect(lastRoom()?.code).toBe(code);
});
