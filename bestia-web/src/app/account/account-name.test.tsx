// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setGroupsForTests, type GroupService, type RenameOutcome } from "@/lib/groups";
import AccountPage from "./page";

vi.mock("next/navigation", async () => (await import("@/test/setup-next")).navigationMock);
vi.mock("next/link", async () => ({ default: (await import("@/test/setup-next")).LinkMock }));
vi.mock("next/image", async () => ({ default: (await import("@/test/setup-next")).ImageMock }));

const h = vi.hoisted(() => ({
  account: { userId: "u", username: "anna", displayName: "Anna", character: null },
  accounts: { setDisplayName: vi.fn(async () => {}) },
  reload: vi.fn(async () => {}),
}));
vi.mock("@/lib/useAccount", async (original) => ({ ...(await original<object>()), useAccount: () => h }));

const renameMe = vi.fn<(name: string) => Promise<RenameOutcome>>();
const user = userEvent.setup();

beforeEach(() => {
  vi.clearAllMocks();
  setGroupsForTests({ renameMe } as unknown as GroupService);
});
afterEach(() => {
  cleanup();
  setGroupsForTests(null);
});

async function rename(to: string) {
  render(<AccountPage />);
  await user.click(screen.getByRole("button", { name: /Nome al tavolo/ }));
  const input = screen.getByLabelText("Come ti chiamano gli altri");
  await user.clear(input);
  await user.type(input, to);
  await user.click(screen.getByRole("button", { name: "Salva" }));
}

it("il nome al tavolo cambia nel profilo e nelle compagnie", async () => {
  renameMe.mockResolvedValue({ taken: [], failed: [] });
  await rename(" Annina ");
  expect(await screen.findByText("Nome salvato")).toBeInTheDocument();
  expect(h.accounts.setDisplayName).toHaveBeenCalledWith("Annina");
  expect(renameMe).toHaveBeenCalledWith("Annina");
  expect(screen.queryByLabelText("Come ti chiamano gli altri")).not.toBeInTheDocument();
});

it("se in una compagnia è già preso lo dice, e il foglio resta aperto", async () => {
  renameMe.mockResolvedValue({ taken: ["Venerdì"], failed: [] });
  await rename("Bruno");
  expect(await screen.findByRole("alert")).toHaveTextContent("In «Venerdì» c'è già qualcuno che si chiama Bruno");
  expect(screen.queryByText("Nome salvato")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Va bene così" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(renameMe).toHaveBeenCalledTimes(1); // chiudere non salva di nuovo
});

it("se le compagnie non rispondono avvisa e si può riprovare", async () => {
  renameMe.mockRejectedValueOnce(new Error("rete")).mockResolvedValue({ taken: [], failed: [] });
  await rename("Annina");
  expect(await screen.findByRole("alert")).toHaveTextContent("riprova");
  await user.click(screen.getByRole("button", { name: "Salva" }));
  expect(await screen.findByText("Nome salvato")).toBeInTheDocument();
});
