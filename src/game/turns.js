// How a turn is shown: who sets out when. You are off at once and your friends follow, side by side where
// their ways have nothing to do with each other; otherwise one waits for the other.
import { step } from "../engine.js";

/** How long a slide takes, in milliseconds. */
export const slideTime = (cells) => Math.min(110 + cells * 48, 440);
/** Milliseconds: a friend after you, the next friend after that one, one who slides along behind somebody, one who is pushed. */
const LATER = 120, NEXT = 60, BEHIND = 40, SHOVE = 60;
/** Between two who jump to their places, where nothing may move. */
export const PAUSE = 110;

/** The cells of a slide, both ends included, and the one that it does not reach any more. */
function course({ dir, from, to }, board) {
  const cells = [from];
  while (cells.at(-1) !== to) cells.push(step(cells.at(-1), dir, board));
  return { cells, beyond: step(to, dir, board) };
}

/**
 * For each step of a turn {start, time, after, pushed}, in milliseconds from its beginning: "after" are the
 * steps that have to be over before this one begins, however long they take in the end.
 */
export function schedule(steps, { board, gate = null, friends = [] }, { calm = false } = {}) {
  const pushed = ({ who }) => friends[who - 1]?.way === "bump";
  if (calm) return steps.map((one, n) => ({ start: n * PAUSE, time: 0, after: n ? [n - 1] : [], pushed: pushed(one) }));
  const plan = [], courses = steps.map((one) => course(one, board));
  for (const [n, { who, dir, from }] of steps.entries()) {
    const { cells, beyond } = courses[n];
    const time = slideTime(cells.length - 1);
    const after = [];
    let start = who === 0 ? 0 : n === 0 ? SHOVE : steps[n - 1].who === 0 ? LATER : plan[n - 1].start + NEXT;
    for (const [k, other] of steps.slice(0, n).entries()) {
      const its = courses[k], end = plan[k].start + plan[k].time;
      const met = its.cells.some((cell) => cells.includes(cell));
      const waits = its.beyond === from // It was stopped by this one, who has to stand there until then.
        || (other.gate !== null && (cells.includes(gate.cell) || beyond === gate.cell))
        || (met && other.dir !== dir);
      if (waits) {
        after.push(k);
        start = Math.max(start, end);
      } else if (met) start = Math.max(start, plan[k].start + BEHIND);
      else if (beyond === other.to) start = Math.max(start, end - time);
    }
    plan.push({ start, time, after, pushed: pushed(steps[n]) });
  }
  return plan;
}
