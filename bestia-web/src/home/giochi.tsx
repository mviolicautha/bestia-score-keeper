import { Car, Crosshair, Flag, ShoppingBasket, Spade } from "lucide-react";
import { EightBall } from "@/components/EightBall";

export type GameId = "bestia" | "mercante" | "biliardo" | "sparatutto" | "kart" | "camucia";
/** I giochi da scegliere nella home. Le copertine sono inquadrature delle scene 3D dei giochi, in `public/giochi`. */
export const GAMES: { id: GameId; name: string; about: string; href: string; icon: React.ReactNode; /** Dove si gioca subito, da soli. */ solo?: { href: string; label: string } }[] = [
  { id: "bestia", name: "Bestia", about: "Il segnapunti", href: "/bestia", icon: <Spade size={18} aria-hidden /> },
  { id: "mercante", name: "Mercante in Fiera", about: "Aste e premi", href: "/mercante", icon: <ShoppingBasket size={18} aria-hidden />, solo: { href: "/mercante/prova", label: "Mercante" } },
  { id: "biliardo", name: "Biliardo", about: "Palla 8, anche a coppie", href: "/biliardo", icon: <EightBall size={18} />, solo: { href: "/biliardo/prova", label: "Biliardo" } },
  { id: "sparatutto", name: "Sparatutto", about: "Squadre in piazza", href: "/sparatutto", icon: <Crosshair size={18} aria-hidden />, solo: { href: "/sparatutto", label: "Sparatutto" } },
  { id: "kart", name: "Kartmucia", about: "Camucia, Cortona e Parterre", href: "/kart", icon: <Flag size={18} aria-hidden />, solo: { href: "/kart", label: "Kartmucia" } },
  { id: "camucia", name: "GTA Camucia", about: "Il paese è aperto: entra", href: "/camucia", icon: <Car size={18} aria-hidden /> },
];
export const coverOf = (id: GameId) => `/giochi/${id}.webp`;
