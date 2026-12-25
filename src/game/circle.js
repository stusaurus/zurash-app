// The circle of friends: who is there, and which stages can be played with whom.
import { HOUSE_CHAPTERS, houseChapterProgress } from "../puzzle/house.js";
import { COMPANY, PER_SET, SETS } from "./company.js";
import { beaten, rivalOf } from "./rivals.js";

/** The rooms in the order in which their friends come; nobody waits for the garden. */
const ROOMS = HOUSE_CHAPTERS.map(({ id }) => id);

/** Whoever has lost to you once is your friend, and so is whoever finds a room of the house finished. */
export function friendsThere({ wins, home }) {
  const rooms = houseChapterProgress(home);
  return COMPANY.map(({ color }) => color).filter((color, index) =>
    beaten(wins, rivalOf(color)) || rooms.find(({ id }) => id === ROOMS[index]).complete);
}

/** The sets of stages for those who are there; the last one needs everybody. */
export const setsOpen = (there) =>
  SETS.filter((set) => (set === "all" ? there.length === COMPANY.length : there.includes(set)));

export const idOf = (set, number) => `${SETS.indexOf(set) + 1}-${number}`;
const NUMBERS = Array.from({ length: PER_SET }, (_, index) => index + 1);
export const clearedIn = (set, cleared) => NUMBERS.filter((number) => cleared.has(idOf(set, number))).length;
/** The stage to go on with, or null when all of them are cleared. */
export const nextIn = (set, cleared) => NUMBERS.find((number) => !cleared.has(idOf(set, number))) ?? null;
/** Every stage there is, by its id. */
export const EVERY_ID = SETS.flatMap((set) => NUMBERS.map((number) => idOf(set, number)));
