/**
 * Al posto di "Caricamento…", la prima volta che si apre una pagina: le sagome di quello che sta per arrivare.
 * Compaiono solo se c'è davvero da aspettare (vedi .late in globals.css), così una risposta veloce non fa lampeggiare niente.
 */
export function Loading({ label, rows = 4, className = "" }: { /** Da scrivere quando l'attesa può essere lunga. */ label?: string; rows?: number; className?: string }) {
  return (
    <div role="status" className={`late ${className}`}>
      <span className={label ? "mb-4 block text-white/45" : "sr-only"}>{label ?? "Caricamento…"}</span>
      <div aria-hidden className="space-y-3 motion-safe:animate-pulse">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={`rounded-2xl bg-night-800 ${i ? "h-16" : "h-24"}`} />
        ))}
      </div>
    </div>
  );
}
