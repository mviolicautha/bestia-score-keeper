/** Il mondo del giro libero per Camucia. Sta da solo perché il paese intero pesa e si scarica solo quando ci si va. */
import type { Skill } from "./computer";
import { CAMUCIA } from "./mappe/camucia";
import { World } from "./mondo";
import type { Person } from "./partita";

export const townWorld = (people: readonly Person[], skill: Skill, random?: () => number) =>
  new World({ mode: "tutti", roam: true, goal: Infinity, seconds: Infinity, skill, fighters: people.map(({ name }, i) => ({ name, team: (i % 2) as 0 | 1 })) }, random, 0, true, CAMUCIA);
