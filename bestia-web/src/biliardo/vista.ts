import type { Point } from "./table";

/** Quello che i comandi chiedono alla vista accesa, in 3D o dall'alto. */
export interface TableView {
  frame: (now: number, dt: number) => void;
  /** Il punto del panno sotto il dito; null fuori dal tavolo. */
  pick: (x: number, y: number) => Point | null;
  /** Gira attorno al tavolo (o alza la testa, dagli occhi), in frazioni di schermo. */
  orbit: (dx: number, dy: number) => void;
  zoom: (k: number) => void;
  /** Quanti radianti di mira vale attraversare lo schermo. */
  sweep: () => number;
}
