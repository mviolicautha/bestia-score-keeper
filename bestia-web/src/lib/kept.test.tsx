// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setAccountsForTests, type Account, type AccountService } from "./account";
import { forgetKept, keep, recall, useKept } from "./kept";
import { useAccount } from "./useAccount";

const anna: Account = { userId: "u1", username: "anna", displayName: "Anna", character: null };
const DISK = "bestia:visto:1:";

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  setAccountsForTests(null);
});

describe("quello che resta da una pagina all'altra", () => {
  const NONE: string[] = [];
  function List() {
    const [list] = useKept("prova", NONE);
    return <p>{list.join() || "vuoto"}</p>;
  }

  it("tornando sulla pagina si vede subito, e chi la sta guardando vede le novità", () => {
    keep("prova", ["a"]);
    const { unmount } = render(<List />);
    expect(screen.getByText("a")).toBeInTheDocument();
    act(() => keep("prova", ["a", "b"]));
    expect(screen.getByText("a,b")).toBeInTheDocument();
    unmount();
    render(<List />);
    expect(screen.getByText("a,b")).toBeInTheDocument();
  });

  it("sul telefono restano solo le cose della prima schermata; dimenticando spariscono", () => {
    keep("compagnie", [{ id: "c" }]);
    keep("storico", [1]);
    expect(Object.keys(window.localStorage)).toEqual([`${DISK}compagnie`]);
    forgetKept();
    expect(window.localStorage).toHaveLength(0);
    expect(recall("compagnie")).toBeUndefined();
  });

  it("riletto uguale resta lo stesso oggetto", () => {
    keep("account", anna);
    keep("account", { ...anna });
    expect(recall("account")).toBe(anna);
  });

  it("se sul telefono c'è roba rovinata si riparte da capo", () => {
    window.localStorage.setItem(`${DISK}home`, "{rotto");
    expect(recall("home")).toBeUndefined();
  });
});

describe("account", () => {
  const seen: (Account | null | undefined)[] = [];
  function Who() {
    const { account } = useAccount();
    seen.push(account);
    return <p>{account === undefined ? "carica" : account === null ? "non disponibile" : (account.displayName ?? "ospite")}</p>;
  }
  const answers = (current: () => Promise<Account>) => setAccountsForTests({ current } as unknown as AccountService);
  beforeEach(() => void (seen.length = 0));

  it("riaprendo l'app si sa subito chi è, poi si aggiorna", async () => {
    window.localStorage.setItem(`${DISK}account`, JSON.stringify(anna));
    answers(async () => ({ ...anna, displayName: "Annina" }));
    render(<Who />);
    expect(seen[0]?.displayName).toBe("Anna");
    expect(await screen.findByText("Annina")).toBeInTheDocument();
    expect(seen).not.toContain(undefined);
  });

  it("senza rete resta quello che si sapeva; se non si sapeva niente lo dice", async () => {
    const fail = vi.fn(() => Promise.reject(new Error("rete")));
    answers(fail);
    render(<Who />);
    expect(await screen.findByText("non disponibile")).toBeInTheDocument();
    cleanup();
    keep("account", anna);
    render(<Who />);
    await act(async () => {});
    expect(fail).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Anna")).toBeInTheDocument();
  });

  it("se l'utente è un altro non restano le cose di quello di prima", async () => {
    keep("account", anna);
    keep("compagnie", [{ id: "c" }]);
    answers(async () => ({ userId: "u2", username: null, displayName: null, character: null }));
    render(<Who />);
    expect(await screen.findByText("ospite")).toBeInTheDocument();
    expect(recall("compagnie")).toBeUndefined();
  });

  it("uscendo il telefono dimentica, e una risposta in ritardo non ci rimette niente", async () => {
    vi.resetModules(); // l'uscita vale fino al ricaricamento: in un'altra copia dei moduli, per non toccare gli altri test
    const fresh = await import("./kept");
    fresh.keep("account", anna);
    fresh.sealKept();
    fresh.keep("compagnie", [{ id: "c" }]);
    expect(window.localStorage).toHaveLength(0);
  });
});
