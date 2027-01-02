/**
 * Quanto si vede della piazza. Orizzontale o verticale non deve cambiare niente in partita: camera nello stesso punto,
 * avversari grandi uguali, e quelli che l'altro verso vedrebbe e questo no sono segnati sul bordo.
 */

/** Ingrandimento, rispetto alla grandezza dello schermo e non alla sua forma: girando il telefono resta lo stesso. */
const ZOOM = 0.8;
/** Fin dove si sa degli avversari (tangente, da tutti i lati): 45 gradi, quanto vede un telefono per il suo lato lungo. */
const KNOWN = 1;

/** Pixel per unità di tangente: due schermi con lo stesso numero vedono gli avversari grandi uguali. */
export const focal = (wide: number, high: number) => ZOOM * Math.sqrt(wide * high);
/** L'apertura della camera, in gradi dall'alto in basso. */
export const fovOf = (aspect: number) => (2 * Math.atan(1 / (2 * ZOOM * Math.sqrt(aspect))) * 180) / Math.PI;

/** Un avversario fuori dallo schermo ma da segnare: in che punto del bordo (da -1 a 1, y in su). `p` è visto dalla camera. */
export function edge(p: { x: number; y: number; z: number }, aspect: number): [number, number] | null {
  if (p.z > -0.1) return null;
  const x = p.x / -p.z, y = p.y / -p.z, high = 1 / (2 * ZOOM * Math.sqrt(aspect)), wide = high * aspect;
  if (Math.abs(x) > Math.max(KNOWN, wide) || Math.abs(y) > Math.max(KNOWN, high) || (Math.abs(x) <= wide && Math.abs(y) <= high)) return null;
  return [Math.min(1, Math.max(-1, x / wide)), Math.min(1, Math.max(-1, y / high))];
}
