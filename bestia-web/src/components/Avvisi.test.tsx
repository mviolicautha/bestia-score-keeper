// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const rpc = vi.fn(async (): Promise<{ data: unknown; error: { code: string } | null }> => ({ data: null, error: null }));
vi.mock("@/lib/supabase", () => ({ isSupabaseConfigured: true, getSupabase: () => ({ rpc, auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) } }) }));
vi.mock("@/lib/useAccount", () => ({ useAccount: () => ({ account: { username: "ale" } }) }));
vi.mock("@/lib/groups", () => ({ getGroups: () => ({ listMine: async () => [{ id: "c1", name: "Martedì" }] }) }));

import { forgetKey, mute } from "@/lib/avvisi";
import { CallGroup, PushCard, PushSwitch } from "./Avvisi";

const KEY = "BAEC";
const sub = { endpoint: "https://fcm.googleapis.com/x", options: { applicationServerKey: new Uint8Array([4, 1, 2]).buffer }, toJSON: () => ({ keys: { p256dh: "p", auth: "a" } }), unsubscribe: vi.fn(async () => true) };
let have: typeof sub | null, permission: string, answer: string, key: string | null;
const shown = vi.fn(async () => {}), posted = vi.fn();
const pushManager = { getSubscription: async () => have, subscribe: vi.fn(async () => (have = sub)) };
const reg = { pushManager, showNotification: shown };

beforeEach(() => {
  localStorage.clear();
  forgetKey();
  vi.clearAllMocks();
  rpc.mockResolvedValue({ data: null, error: null });
  have = null;
  permission = "default";
  answer = "granted";
  key = KEY;
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { get permission() { return permission; }, requestPermission: async () => (permission = answer) });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: vi.fn(async () => reg), ready: Promise.resolve(reg), getRegistration: async () => reg } });
  vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
    if (!init) return Response.json({ key });
    posted(JSON.parse(String(init.body)));
    return Response.json({ sent: 3 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

it("dalla home si accendono con un tocco, e arriva l'avviso di prova", async () => {
  render(<PushCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Accendi gli avvisi" }));
  await waitFor(() => expect(screen.queryByLabelText("Avvisi")).toBeNull());
  expect(rpc).toHaveBeenCalledWith("save_push_phone", { p_endpoint: sub.endpoint, p_p256dh: "p", p_auth: "a" });
  expect(shown).toHaveBeenCalledTimes(1);
});

it("chi dice «no, grazie» non se lo ritrova più", async () => {
  const { unmount } = render(<PushCard />);
  fireEvent.click(await screen.findByRole("button", { name: "No, grazie" }));
  expect(screen.queryByLabelText("Avvisi")).toBeNull();
  unmount();
  render(<PushCard />);
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.queryByLabelText("Avvisi")).toBeNull();
});

it("se il salvataggio non riesce lo dice e l'invito resta", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
  render(<PushCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Accendi gli avvisi" }));
  expect((await screen.findByRole("alert")).textContent).toContain("0027_avvisi.sql");
});

it("sito non configurato: non compare niente, né l'invito né l'interruttore né la chiamata", async () => {
  key = null;
  const { container } = render(<><PushCard /><PushSwitch /><CallGroup code="AB2CD" /></>);
  await new Promise((r) => setTimeout(r, 30));
  expect(container.textContent).toBe("");
});

it("nel profilo si spengono; già accesi, si risalvano per chi usa il telefono adesso", async () => {
  have = sub;
  permission = "granted";
  render(<PushSwitch />);
  const toggle = (await screen.findByRole("switch")) as HTMLInputElement;
  expect(toggle.checked).toBe(true);
  expect(rpc).toHaveBeenCalledWith("save_push_phone", expect.anything());
  expect(pushManager.subscribe).not.toHaveBeenCalled();
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle.checked).toBe(false));
  expect(rpc).toHaveBeenLastCalledWith("forget_push_phone", { p_endpoint: sub.endpoint });
  expect(sub.unsubscribe).toHaveBeenCalled();
});

it("se il segreto del sito è cambiato ci si riabbona con la chiave nuova", async () => {
  have = sub;
  permission = "granted";
  key = "BAED";
  render(<PushSwitch />);
  await screen.findByRole("switch");
  expect(sub.unsubscribe).toHaveBeenCalled();
  expect(pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: new Uint8Array([4, 1, 3]) });
});

it("permesso negato: si spiega dove riaccenderli, senza interruttore", async () => {
  permission = "denied";
  render(<PushSwitch />);
  await screen.findByText(/impostazioni del telefono/);
  expect(screen.queryByRole("switch")).toBeNull();
});

it("iPhone in Safari: si spiega di aggiungere l'app alla schermata Home", async () => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  const ua = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
  render(<PushSwitch />);
  await screen.findByText(/Aggiungi alla schermata Home/);
  await mute(); // uscire dall'account funziona lo stesso
  ua.mockRestore();
});

it("dalla stanza dello sparatutto si chiama la compagnia, una volta", async () => {
  render(<CallGroup code="AB2CD" />);
  const button = (await screen.findByRole("button", { name: "Chiama Martedì" })) as HTMLButtonElement;
  fireEvent.click(button);
  await screen.findByText("Martedì: avvisati 3 telefoni");
  expect(button.disabled).toBe(true);
  expect(posted.mock.calls).toEqual([[{ kind: "sparatutto", group: "c1", code: "AB2CD" }]]);
});
