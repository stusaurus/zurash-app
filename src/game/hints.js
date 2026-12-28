// Which hint comes next. Each turn has its own: the star that is taken next, then what this turn
// needs, and last the answer, which opens only for whoever has slid to the end and not got there.
// What the hints say comes from puzzle.js, see clues(); here it is only counted what has been shown.

/** How many there are, as far as anybody can see. */
export const LAMPS = 3;

/** The hints of a turn, from its clues; "spent" is after the last slide, when everybody sees that the stage is lost. */
const stepsOf = ({ lost, spent, second }) =>
  lost ? (spent ? ["back"] : ["lost", "back"]) : second ? ["star", "second", "answer"] : ["star", "answer"];

export function createHints() {
  /** What has been shown, turn by turn. */
  const shown = new Map();
  /** Somebody has tried to the end since the last answer. */
  let open = false;
  /** Somebody has come to where only the answer is left, and has not seen it yet. */
  let wanted = false;
  const at = (turn) => shown.get(turn) ?? new Set();
  const nextOf = (turn, clues) => stepsOf(clues).find((step) => !at(turn).has(step)) ?? null;

  return {
    tried() { open = true; },
    /**
     * Somebody asks for a hint. "turn" stands for the turn, "showing" is the hint on the screen, or null. Resolves to
     * the hint to show, and to "closed" if there would be only the answer left, and nobody has tried yet.
     */
    ask(turn, clues, showing) {
      const steps = stepsOf(clues), next = nextOf(turn, clues) ?? steps.at(-1);
      if (next === "answer" && !at(turn).has(next)) {
        if (!open) {
          const last = steps.at(-2);
          return { show: last, closed: showing === last };
        }
        open = wanted = false;
      }
      shown.set(turn, new Set([...at(turn), next]));
      if (nextOf(turn, clues) === "answer") wanted = true;
      return { show: next, closed: false };
    },
    /** An answer has opened for whoever has been waiting for one. */
    get opened() { return open && wanted; },
    asked: (turn) => shown.has(turn),
    /** The next hint of this turn is its answer, and it is open. */
    ready: (turn, clues) => open && nextOf(turn, clues) === "answer",
    /**
     * What the lamps on the button show: how many hints have been seen here, and whether the answer is open. Before
     * somebody asks every turn looks the same: fewer lamps would tell that the stage is not lost.
     */
    lamps(turn, clues) {
      const seen = at(turn);
      if (clues.lost) return clues.spent || seen.has("lost") ? null : { seen: 0, open };
      const left = stepsOf(clues).filter((step) => !seen.has(step)).length;
      return { seen: seen.size ? LAMPS - left : 0, open: open || seen.has("answer") };
    },
  };
}
