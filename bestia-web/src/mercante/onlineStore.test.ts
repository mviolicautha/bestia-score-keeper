import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { OnlineStore, isMissingTable } from "./onlineStore";
import { ConflictError, SeatTakenError } from "./store";

const failing = (error: { message: string; code?: string }) => {
  const res = Promise.resolve({ data: null, error });
  return new OnlineStore({ rpc: vi.fn(() => res), from: () => ({ insert: () => res }) } as unknown as SupabaseClient, async () => "io");
};

describe("partite online", () => {
  it("riconosce il database senza 0022_mercante.sql, e non lo confonde con la rete assente", () => {
    expect(isMissingTable({ code: "PGRST205", message: "Could not find the table 'public.mercante_games' in the schema cache" })).toBe(true);
    expect(isMissingTable({ code: "42P01", message: 'relation "public.mercante_games" does not exist' })).toBe(true);
    expect(isMissingTable({ code: "", message: "TypeError: Failed to fetch" })).toBe(false);
    expect(isMissingTable({ code: "42501", message: "permission denied for table mercante_games" })).toBe(false);
  });

  it("traduce gli errori del database", async () => {
    await expect(failing({ code: "P0001", message: "conflict" }).append("g", [], 3, false)).rejects.toBeInstanceOf(ConflictError);
    await expect(failing({ code: "P0001", message: "ended" }).play("g", { type: "bid", playerId: "p0", lot: 1, cents: 100 })).rejects.toThrow("La partita è finita");
    await expect(failing({ code: "", message: "TypeError: Failed to fetch" }).undo("g", 1, 2)).rejects.toThrow(/Connessione/);
    await expect(failing({ code: "23505", message: "duplicate key" }).claim("g", "p0")).rejects.toBeInstanceOf(SeatTakenError);
  });

  it("prendendo posto non cambia il personaggio dell'account; lo mette solo a chi non ne ha", async () => {
    const claimWith = async (saved: object | null) => {
      const upsert = vi.fn(async () => ({ data: null, error: null }));
      const sb = {
        from: () => ({
          insert: async () => ({ data: null, error: null }),
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { character: saved }, error: null }) }) }),
          upsert,
        }),
      } as unknown as SupabaseClient;
      await new OnlineStore(sb, async () => "io").claim("g", "p0", { hair: "corti" });
      return upsert;
    };
    expect(await claimWith({ hair: "ricci" })).not.toHaveBeenCalled();
    expect(await claimWith(null)).toHaveBeenCalledWith(expect.objectContaining({ id: "io", character: { hair: "corti" } }));
  });
});
