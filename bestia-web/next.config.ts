import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Il badge di sviluppo copriva i comandi in basso a sinistra.
  devIndicators: false,
  // Permette di provare il server di sviluppo dal telefono sulla stessa rete Wi-Fi.
  allowedDevOrigins: ["192.168.*.*"],
  // Link corto della vista TV, da scrivere col telecomando: /KX7P2 → /t/KX7P2.
  // Le pagine vere vengono prima ("afterFiles"): qui arriva solo ciò che non esiste già.
  async rewrites() {
    return [{ source: "/:code([A-Za-z0-9]{5})", destination: "/t/:code" }];
  },
  // Sito privato tra amici: niente indicizzazione, anche per immagini, API e file statici.
  async headers() {
    // Le figure non cambiano quasi mai: il telefono le tiene un giorno, e dopo le mostra lo stesso mentre le ricontrolla.
    // Senza, a ogni apertura il personaggio aspetterebbe una risposta per ognuno dei suoi pezzi.
    const pictures = [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }];
    return [
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      ...["avatars", "speciali", "giochi", "bustine", "icons"].map((dir) => ({ source: `/${dir}/:path*`, headers: pictures })),
    ];
  },
};

export default nextConfig;
