import { getStore as getBiliardo } from "@/biliardo/store";
import { getStore as getMercante } from "@/mercante/store";
import { getOnline, normalizeCode } from "./online";

/** Di che gioco è una partita, dal suo codice: dove si entra dal telefono e dove la si guarda sulla TV. */
export interface Found { phone: string; tv: string }

/**
 * I codici sono uguali per tutti i giochi, quindi si chiede a tutti insieme. null: nessuno la conosce (le stanze dello
 * sparatutto non stanno nel database: lo può dire solo chi ci è dentro). Se qualcuno non ha risposto è un errore.
 */
export async function findCode(raw: string): Promise<Found | null> {
  const code = normalizeCode(raw);
  const asked = await Promise.allSettled([
    Promise.resolve(getOnline()?.findGameByCode(code)).then((g) => g && { phone: `/g/${code}`, tv: `/tv/${g.id}` }),
    getMercante().then((s) => s.open(code)).then((id) => id && { phone: `/mercante/g/${code}`, tv: `/mercante/tv/${code}` }),
    getBiliardo().then((s) => s.open(code)).then((id) => id && { phone: `/biliardo/g/${code}`, tv: `/biliardo/tv/${code}` }),
  ]);
  for (const a of asked) if (a.status === "fulfilled" && a.value) return a.value;
  const broken = asked.find((a) => a.status === "rejected");
  if (broken) throw broken.reason;
  return null;
}
