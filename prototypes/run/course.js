// The roads home, put together from short stretches. The far end is on top, as one sees it.
//   .  ice   #  a high block of ice   =  a low fence   *  a star   ^  a star above a fence   /  the ramp   ~  a star on the great leap
//   o  a snowball will be in this lane when one comes; it rolls from the farther side   8  the same, with a star above it
import { BALL, FLIGHT, LANES, MOST, RAMP, flightAt } from "./skate.js";

const STRETCHES = {
  /** Nothing to do but to look around. */
  calm: "..... ..... ..... ..... ..... .....",
  /** Six stars for nothing: where they are lives, nobody shall begin without any. */
  first: "..... ..... ..*.. ..*.. ..*.. ..*.. ..*.. ..*.. ..... .....",
  /** Both edges stop a slide. */
  left: "..... *.... *.... *.... *.... ..... ..... ..... .....",
  right: "..... ....* ....* ....* ....* ..... ..... ..... .....",
  /** A long block stops it in the middle. */
  rideRight: "..... ..... ..*#. ..*#. ..*#. ..*#. ..*#. ...#. ...#. ..... ..... .....",
  rideLeft: "..... ..... .#*.. .#*.. .#*.. .#*.. .#*.. .#... .#... ..... ..... .....",
  /** One after the other, a lane further each time. */
  stairsLeft: "..... *.... *.... ..... ..... #*... #*... #*... #.... ..... .#*.. .#*.. .#*.. .#... ..... ..#*. ..#*. ..#*. ..#.. ..... ....* ....* ..... ..... .....",
  stairsRight: "..... ....* ....* ..... ..... ...*# ...*# ...*# ....# ..... ..*#. ..*#. ..*#. ...#. ..... .*#.. .*#.. .*#.. ..#.. ..... *.... *.... ..... ..... .....",
  /** Over it. */
  leapLeft: "..... *.... *.... ..... ..... ^==== ..... ..... *.... *.... ..... ..... ..... .....",
  leapRight: "..... ....* ....* ..... ..... ====^ ..... ..... ....* ....* ..... ..... ..... .....",
  leaps: "..... ..... ====^ ..... ..... ..... ....* ..... ..... ..... ====^ ..... ..... ..... ....* ..... ..... ..... ====^ ..... ..... ..... ....* ..... ..... .....",
  /** Only one way is open. */
  bends: "..... ..... ####* ####* ..... ..... ..... ..... ..... *#### *#### ..... ..... ..... ..... ..... ####* ####* ..... ..... ..... ..... .....",
  /** A block stops it right before the gate. */
  gateRight: "..... ..... ##*## ##*## ..*.. ..*.. ..*#. ..*#. ..*#. ...#. ..... ..... ..... .....",
  gateLeft: "..... ..... ##*## ##*## ..*.. ..*.. .#*.. .#*.. .#*.. .#... ..... ..... ..... .....",
  /** Along a block and over a fence. */
  rideLeap: "..... ..... ..*#. ..*#. ..... ..... ==^== ..... ..... ..*#. ..*#. ..*#. ...#. ...#. ..... ..... .....",
  /** From one block to the other. */
  cross: "..... ..... ..... .*#.. .*#.. .*#.. ..#.. ..#.. ..... ..... ..... ..... ..#*. ..#*. ..#*. ..#.. ..#.. ..... ..... .....",
  /** In between. */
  lane: "..... ..... .#*#. .#*#. .#.#. .#.#. .#.#. .#^#. .#.#. .#.#. .#.#. .#*#. ..*#. ..*#. ...#. ...#. ..... ..... .....",
  /** A snowball comes to where the stars are. */
  ballLeft: "..... *.... *.... *.... ..... ..... ..... 8.... ..... ..... *.... *.... ..... ..... ..... ..... .....",
  ballRight: "..... ....* ....* ....* ..... ..... ..... ....8 ..... ..... ....* ....* ..... ..... ..... ..... .....",
  /** One, and then another one from the other side. */
  balls: "..... ....* ....* ..... ..... ..... ....8 ..... ..... ..... ..... ..... ..... ..... *.... *.... ..... ..... ..... 8.... ..... ..... *.... *.... ..... ..... ..... ..... .....",
  /** Away from it, to the other side. */
  ballAway: "..... ....* ....* ....* ..... ..... ....* o.... ..... ..... *.... *.... *.... ..... ..... ..... ..... .....",
  /** The great leap over the last piece of the way, to the house. */
  home: "..... ..... ..... ..... ..... ..... ..... ..... ..~.. ..~.. ..... ..~.. ..~.. ..... ..~.. ..~.. ..... ..~.. ..~.. ..... ..... ..... ///// ///// ///// ..... ..... ..... .....",
};

/** The first road begins with everything on its own. */
export const ROADS = [
  ["calm", "calm", "left", "right", "calm", "rideRight", "calm", "leapLeft", "rideLeft", "leapRight", "bends", "stairsLeft", "left", "leapLeft", "gateRight", "ballRight", "stairsRight", "leaps", "bends", "rideRight", "rideLeft", "home"],
  ["calm", "calm", "right", "rideLeft", "stairsRight", "leaps", "ballLeft", "bends", "gateLeft", "rideLeap", "ballRight", "cross", "left", "leapLeft", "stairsLeft", "balls", "gateRight", "bends", "rideLeap", "ballAway", "leapRight", "cross", "home"],
  ["calm", "calm", "left", "stairsLeft", "ballAway", "rideLeap", "bends", "cross", "leaps", "balls", "gateRight", "lane", "stairsRight", "ballLeft", "gateLeft", "leapRight", "cross", "ballAway", "rideLeap", "bends", "lane", "balls", "stairsLeft", "leaps", "home"],
];
/** How much more quickly everything goes on each of them. */
export const TEMPO = [1.05, 1.2, 1.28];

/** Where one is faster the same thing is longer: so there is as much time for it as before. */
const AT_REST = 9.2, FIRST = 6.4, LAST = 13.2;
/** A piece the other way round. */
const TURNED = "'";
const rowsOf = (name) => {
  const rows = STRETCHES[name.replace(TURNED, "")].split(" ").reverse();
  return name.endsWith(TURNED) ? rows.map((row) => [...row].reverse().join("")) : rows;
};
function lines(name, share) {
  const rows = rowsOf(name);
  const longer = Math.max(1, (FIRST + (LAST - FIRST) * share) / AT_REST);
  if (name === "home" || longer === 1) return rows;
  const all = [];
  for (let i = 0; i < rows.length;) {
    let many = 1;
    while (rows[i + many] === rows[i]) many++;
    all.push(...Array(many === 1 ? 1 : Math.round(many * longer)).fill(rows[i]));
    i += many;
  }
  return all;
}

const bare = () => ({ walls: new Set(), fences: new Set(), stars: [], balls: [], begins: [], rows: 0 });
/** Lays these rows at the end of what is there. keep: this share of the stars on the ice, one here and one there. */
function lay(course, name, rows, keep = 1) {
  let share = 1 - keep;
  course.begins.push({ name, row: course.rows, long: rows.length });
  for (const line of rows) {
    const row = course.rows++;
    if (line[0] === "/") course.ramp ??= row;
    [...line].forEach((sign, lane) => {
      if (sign === "#") course.walls.add(row * LANES + lane);
      if ("=^".includes(sign)) course.fences.add(row * LANES + lane);
      if (sign === "*") {
        if ((share += keep) < 1) return;
        share -= 1;
      }
      if ("*^8".includes(sign)) course.stars.push({ lane, row, high: sign !== "*" });
      if ("o8".includes(sign)) course.balls.push({ lane, row, side: lane < 2 || (lane === 2 && row % 2) ? 1 : -1 });
      if (sign === "~") course.stars.push({ lane, row, high: true, air: flightAt(course, row + 0.5) });
    });
  }
}

export function build(names, nth = -1) {
  const course = bare();
  // The stars in the air hang where the leap from the ramp leads: that lies before them.
  names.forEach((name, at) => lay(course, name, lines(name, at / Math.max(1, names.length - 1))));
  const { ramp, stars, rows } = course;
  return Object.assign(course, { names, tempo: TEMPO[nth] ?? 1, length: rows, gate: ramp + RAMP.long + FLIGHT.long - 1, steady: stars.filter((star) => !star.air).length });
}

// ---- Without end -----------------------------------------------------------------------------------------------------

/** What one meets first there, and what comes later: snowballs after the first step of speed. Every piece comes the other way round too, unless it has a twin already. */
const TWINS = ["left", "rideRight", "rideLeft", "leapLeft", "leapRight", "right", "stairsLeft", "stairsRight", "gateRight", "gateLeft", "ballLeft", "ballRight"];
const both = (names) => names.flatMap((name) => (TWINS.includes(name) ? [name] : [name, name + TURNED]));
export const EASY = both(["left", "right", "rideRight", "rideLeft", "leapLeft", "leapRight"]);
const MIDDLE = both(["stairsLeft", "stairsRight", "leaps", "bends", "gateRight", "gateLeft", "rideLeap"]), HARD = both(["cross", "lane"]);
const ROLLING = both(["ballLeft", "ballRight", "ballAway", "balls"]);
export const PIECES = [...EASY, ...MIDDLE, ...HARD, ...ROLLING];

/** So many metres are between one step of speed and the next; a row is a metre. */
export const STEP = 250;
const quickness = (step) => 1.1 + 0.5 * (1 - 0.8 ** step) + 0.045 * step;
/** After every step it gets quicker within some rows, not at once. */
const tempoAt = (z) => {
  const step = Math.floor(z / STEP);
  return step < 1 ? quickness(0) : quickness(step - 1) + (quickness(step) - quickness(step - 1)) * Math.min(1, (z - step * STEP) / 30);
};
/** Behind the gentle beginning one can be as fast as it gets, so every piece is as long as that asks for. */
const GENTLE = 100;
export const shareAt = (row) => (row < GENTLE ? 0 : 1);
/** The farther, the fewer stars there are, and the more each of them is worth. */
const FEWER = 0.66;
/** 0 at the start, 1 where it is as hard as the pieces can make it. From there on it only gets quicker. */
const hardness = (row) => Math.min(1, Math.max(0, row - GENTLE) / 500);

export function endless(random = Math.random) {
  const course = Object.assign(bare(), { names: [], random, tempo: tempoAt(0), tempoAt, most: MOST, length: Infinity, ramp: Infinity, gate: Infinity, warm: STEP, steady: 40 });
  lay(course, "first", rowsOf("first"));
  const [one, other] = random() < 0.5 ? ["left", "right"] : ["right", "left"];
  course.soon = [one, other, random() < 0.5 ? "leapLeft" : "leapRight"];
  grow(course, 80);
  return course;
}
/** Lays piece after piece until there are so many rows. */
export function grow(course, till) {
  const { random, begins } = course, any = (list) => list[Math.floor(random() * list.length)];
  while (course.rows < till) {
    const { rows } = course, hard = hardness(rows);
    let name = course.soon.shift();
    if (!name) {
      const last = begins.slice(-4).map((one) => one.name);
      do {
        const kind = random();
        const balls = rows < STEP ? 0 : 0.1 + 0.38 * hard, easy = rows < GENTLE ? 1 : 0.55 * (1 - hard) + 0.06, middle = (1 - easy) * (rows < STEP ? 1 : 1 - 0.45 * hard);
        name = any(random() < balls ? ROLLING : kind < easy ? EASY : kind < easy + middle ? MIDDLE : HARD);
      } while (last.includes(name));
    }
    lay(course, name, lines(name, shareAt(rows)), 1 - FEWER * hard);
    // A moment to rest: longer at the beginning.
    const rest = Math.round(7 * (1 - hard));
    for (let i = 0; i < rest; i++) course.rows++;
  }
}
/** One piece alone, with a way before it that is as long as a snowball needs, and some more behind it. */
export function alone(name, share) {
  const course = Object.assign(bare(), { names: [name], tempo: 1, length: Infinity, ramp: Infinity, gate: Infinity, warm: 1, steady: 1 });
  lay(course, "calm", Array(BALL.ahead + 2).fill("....."));
  lay(course, name, lines(name, share));
  return course;
}
