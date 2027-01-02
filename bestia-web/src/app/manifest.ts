import type { MetadataRoute } from "next";

/** Rende l'app installabile (schermata Home su iPhone/Android, app su desktop). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bestia",
    short_name: "Bestia",
    description: "Bestia, Mercante in Fiera, biliardo, sparatutto in piazza, kart e GTA Camucia: i giochi della compagnia, con i vostri personaggi.",
    lang: "it",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#121826",
    theme_color: "#121826",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android ritaglia le icone (cerchio, goccia...): questa ha margine, così cornice e scritta restano intere.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
