import { expect, it } from "vitest";
import { R } from "../table";
import { blurOf } from "./bilie";

it("i puntini della bianca si sfumano prima che l'occhio li confonda, e da piano si vedono", () => {
  const at = (speed: number, fps: number) => blurOf(speed / R / fps);
  expect(at(0.5, 60)).toBe(0);
  // Oltre un ottavo di giro a fotogramma sembrerebbe girare al contrario.
  expect(blurOf(Math.PI / 4)).toBe(1);
  expect(at(2, 60)).toBe(1);
  expect(at(0.8, 30)).toBe(1);
});
