import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** L'invito a guardare "Natale in Bestia" di una compagnia. */
export function WrappedCard({ groupId, name, preview = false, className = "" }: { groupId: string; name?: string; preview?: boolean; className?: string }) {
  return (
    <Link
      href={`/natale/${groupId}`}
      className={`relative flex items-center gap-3 overflow-hidden rounded-2xl p-4 shadow-lg ring-1 ring-gold-400/50 hover:brightness-110 ${className}`}
      style={{ background: "repeating-linear-gradient(115deg, #b00d27 0 16px, #c8102e 16px 46px)" }}
    >
      <span className="text-4xl leading-none" aria-hidden>
        🎁
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-black leading-tight">Natale in Bestia</span>
        <span className="block text-sm text-white/90">{preview ? "Anteprima: per ora la vedi solo tu" : name ? `Il film di ${name} è uscito` : "Il film della stagione è uscito"}</span>
      </span>
      <ChevronRight size={20} className="shrink-0" />
    </Link>
  );
}
