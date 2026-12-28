// Which hint comes next. Each turn has its own: the star that is taken next, then what this turn
// needs, and last the answer, which opens only for whoever has slid to the end and not got there.
// What the hints say comes from puzzle.js, see clues(); here it is only counted what has been shown.

/** The hints of a turn, from its clues; "spent" is after the last slide, when everybody sees that the stage is lost. */
const stepsOf = ({ lost, spent, second }) =>
  lost ? (spent ? ["back"] : ["lost", "back"]) : second ? ["star", "second", "answer"] : ["star", "answer"];

export function createHints() {
  /** What has been shown, turn by turn. */
  const shown = new Map();
  /** Somebody has tried to the end since the last answer. */
  let open = false;
  const at = (turn) => shown.get(turn) ?? new Set();

  return {
    tried() { open = true; },
    /**
     * Somebody asks for a hint. "turn" stands for the turn, "showing" is the hint on the screen, or null. Resolves to
     * the hint to show, and to "closed" if there would be only the answer left, and nobody has tried yet.
     */
    ask(turn, clues, showing) {
      const steps = stepsOf(clues), seen = at(turn);
      const next = steps.find((step) => !seen.has(step)) ?? steps.at(-1);
      if (next === "answer" && !seen.has(next) && !open) {
        const last = steps.at(-2);
        return { show: last, closed: showing === last };
      }
      if (next === "answer" && !seen.has(next)) open = false;
      shown.set(turn, new Set([...seen, next]));
      return { show: next, closed: false };
    },
    /** What the lamps on the button show: how many hints have been seen here of how many, and whether the answer is open. */
    lamps(turn, clues) {
      const seen = at(turn);
      // Nobody is to see from the button that the stage is lost.
      if (clues.lost) return clues.spent || seen.has("lost") ? null : { seen: 0, all: 3, open };
      const steps = stepsOf(clues);
      return { seen: steps.filter((step) => seen.has(step)).length, all: steps.length, open: open || seen.has("answer") };
    },
  };
}
