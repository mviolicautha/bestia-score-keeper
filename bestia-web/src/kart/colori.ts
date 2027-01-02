/** Il colore del kart di ognuno, per posto: il primo è di chi gioca. */
export const COATS = ["#ffc21a", "#e0392b", "#2f7fe0", "#2fa35a", "#8a4fd0", "#f0782a", "#1fb3b0", "#e85a9a"] as const;
export const coatOf = (id: number) => COATS[id % COATS.length];
/** Scintille della derapata: blu, arancio, viola. */
export const SPARK_INK = ["#fff2c0", "#4fb8ff", "#ff9a2e", "#d65cff"] as const;
