import { expect, it } from "vitest";
import { Controls } from "./comandi";
import type { World } from "./mondo";

const open = () => new Controls({ me: { yaw: 0, bag: {} }, target: null } as unknown as World);
it("un tasto tenuto giù resta giù, anche quando la tastiera lo ripete", () => {
  const c = open();
  c.key("KeyW", true);
  expect(c.key("KeyW", false, true)).toBe(true);
  expect(c.intent().ahead).toBe(1);
  c.key("KeyW", false);
  expect(c.intent().ahead).toBe(0);
});
it("un tocco più svelto di un fotogramma spara lo stesso, una volta", () => {
  const c = open();
  c.trigger(true);
  c.trigger(false);
  expect(c.intent().fire).toBe(true);
  expect(c.intent().fire).toBe(false);
  c.trigger(true);
  c.release();
  expect(c.intent().fire).toBe(false);
});
it("lo spazio è una capriola sola, e il freno a mano finché si tiene", () => {
  const c = open();
  c.key("Space", true);
  c.key("Space", false, true);
  expect(c.intent()).toMatchObject({ roll: true, hand: true });
  expect(c.intent()).toMatchObject({ roll: false, hand: true });
  c.key("Space", false);
  expect(c.intent().hand).toBe(false);
});
it("al volante la camera gira con la macchina, e torna dietro se non si guarda altrove", () => {
  const c = open();
  for (let i = 0; i < 120; i++) c.ride(1, 1 / 60);
  expect(c.intent().yaw).toBeCloseTo(1, 1);
  c.look(300, 0, false);
  const off = c.intent().yaw;
  c.ride(1.2, 1 / 60);
  expect(c.intent().yaw).toBeCloseTo(off + 0.2, 5);
  for (let i = 0; i < 300; i++) c.ride(1.2, 1 / 60);
  expect(c.intent().yaw).toBeCloseTo(1.2, 1);
});
