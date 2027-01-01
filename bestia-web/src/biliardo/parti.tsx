import Link from "next/link";

/** Pezzi comuni alle pagine del biliardo. */

export const field = "mt-1 w-full rounded-xl bg-night-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-gold-400";

/** Pagina senza partita: codice sbagliato, rete assente, dati di un altro dispositivo. */
export function Notice({ title, children, href = "/biliardo", link = "Torna al biliardo" }: { title: string; children?: React.ReactNode; href?: string; link?: string }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg place-items-center px-6 text-center text-white/60">
      <div>
        <p className="text-lg font-bold text-white">{title}</p>
        {children && <p className="mt-2">{children}</p>}
        <Link href={href} className="mt-5 inline-block rounded-2xl bg-gold-400 px-5 py-3 font-bold text-night-950">
          {link}
        </Link>
      </div>
    </main>
  );
}
