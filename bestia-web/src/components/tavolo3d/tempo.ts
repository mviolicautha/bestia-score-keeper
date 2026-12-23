/** Un download che si blocca senza dare errore dopo un po' conta come fallito: meglio la vista normale che un'attesa infinita. */
export const LOAD_LIMIT_MS = 30_000;

export function withTimeout<T>(work: Promise<T>, ms = LOAD_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Il tavolo 3D ci mette troppo a scaricarsi")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
