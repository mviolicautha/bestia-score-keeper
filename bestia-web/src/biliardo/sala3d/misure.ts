/** Dal tavolo della fisica (x per il lungo, y per il largo) alla sala: x resta, il largo diventa −z, in alto c'è y. */
import * as THREE from "three";
import { HALF_L, HALF_W, R, type Point } from "../table";

/** Altezza del panno, larghezza di sponda e legno, e metà del tavolo intero. */
export const BED = 0.8, CUSHION = 0.05, WOOD = 0.115;
export const OUT_X = HALF_L + CUSHION + WOOD, OUT_Z = HALF_W + CUSHION + WOOD;
/** Altezza del bordo di legno sopra il panno. */
export const RAIL_UP = 0.046;

export const toRoom = ([x, y]: Point, up = R) => new THREE.Vector3(x, BED + up, -y);
export const toDir = ([x, y]: Point) => new THREE.Vector3(x, 0, -y);
