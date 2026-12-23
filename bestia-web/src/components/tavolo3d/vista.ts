/** Da dove guarda chi gioca dal telefono: dagli occhi del suo personaggio o, allargando, da dietro le sue spalle. */
import * as THREE from "three";
import { around } from "./scena";
import { ZOOM } from "./types";

const { clamp, degToRad, lerp, radToDeg, smoothstep } = THREE.MathUtils;
/** Gli occhi: altezza, quanto stanno dietro lo sgabello (metri), grandezza del cartello del piatto. */
const EYES = { y: 1.3, back: 0.06, signSize: 0.5 };
/** Tutto indietro: quanto spazio attorno al centro si deve vedere (metri, di lato e in alto) e da che altezza (radianti). */
const BEHIND = { wide: 2.15, tall: 1.75, tilt: 0.66, signSize: 1 };
/** Il centro del tavolo, dove si guarda da dietro. */
const CENTRE = 0.75;

/** Quanto si è indietro con questo zoom: 0 = nei propri occhi (o più vicino), 1 = tutto indietro. */
const backOf = (zoom: number) => clamp(zoom / ZOOM.min, 0, 1);
/** Si è fuori dalla propria testa, che quindi si vede. */
export const isOutside = (zoom: number) => backOf(zoom) > 0.12;

/**
 * `angle`: il posto attorno al tavolo. `rise`: di quanto si è alzato in piedi. `look`: di quanto si è trascinata la vista.
 * Dagli occhi ci si volta su sé stessi; da fuori si gira attorno al tavolo, che così resta sempre nell'inquadratura.
 */
export function seatView({ angle, radius, rise, look, zoom, aspect }: { angle: number; radius: number; rise: number; look: number; zoom: number; aspect: number }) {
  const back = backOf(zoom), near = 1.35 ** Math.max(0, zoom);
  const fov = clamp(radToDeg(2 * Math.atan(Math.tan(degToRad(31)) / aspect)), 48, 74), half = Math.tan(degToRad(fov / 2));
  const turn = look * smoothstep(back, 0, 1 / 3), at = angle + turn;
  const far = Math.max(BEHIND.wide / (half * aspect), BEHIND.tall / half);
  const r = lerp(radius + EYES.back, far * Math.cos(BEHIND.tilt), back);
  // Quando si alza in piedi si alzano anche gli occhi, se no si vedrebbe il vestito da dentro.
  const y = lerp(EYES.y + rise, CENTRE + far * Math.sin(BEHIND.tilt), back);
  return {
    position: around(at, r, y),
    pitch: lerp(degToRad(-0.2 * fov), -Math.atan2(y - CENTRE, r), back),
    yaw: Math.PI - at + (look - turn),
    fov: radToDeg(2 * Math.atan(half / near)),
    /** Avvicinandosi il cartello resta grande uguale sullo schermo, se no non ci sta. */
    signSize: lerp(EYES.signSize, BEHIND.signSize, back) / near,
    /** Verso dove sta il fondo della stanza: le lucine vanno lì. */
    room: Math.PI - at,
    back, r, y,
  };
}
