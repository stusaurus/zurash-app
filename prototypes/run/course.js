// The roads home, put together from short stretches. The far end is on top, as one sees it.
//   .  ice   #  a high block of ice   =  a low fence   *  a star   ^  a star above a fence   /  the ramp   ~  a star on the great leap
//   o  a snowball will be in this lane when one comes; it rolls from the farther side   8  the same, with a star above it
import { FLIGHT, LANES, RAMP, flightAt } from "./skate.js";

const STRETCHES = {
  /** Nothing to do but to look around. */
  calm: "..... ..... ..... ..... ..... .....",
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
function lines(name, share) {
  const rows = STRETCHES[name].split(" ").reverse();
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

export function build(names, nth = -1) {
  const walls = new Set(), fences = new Set(), stars = [], balls = [], begins = [];
  let row = 0, ramp;
  names.forEach((name, at) => {
    begins.push({ name, row });
    for (const line of lines(name, at / Math.max(1, names.length - 1))) {
      if (line[0] === "/") ramp ??= row;
      [...line].forEach((sign, lane) => {
        if (sign === "#") walls.add(row * LANES + lane);
        if ("=^".includes(sign)) fences.add(row * LANES + lane);
        if ("*^8".includes(sign)) stars.push({ lane, row, high: sign !== "*" });
        if ("o8".includes(sign)) balls.push({ lane, row, side: lane < 2 || (lane === 2 && row % 2) ? 1 : -1 });
        if (sign === "~") stars.push({ lane, row, high: true, air: flightAt({ ramp }, row + 0.5) });
      });
      row++;
    }
  });
  const steady = stars.filter((star) => !star.air).length;
  return { names, tempo: TEMPO[nth] ?? 1, walls, fences, stars, balls, begins, length: row, ramp, gate: ramp + RAMP.long + FLIGHT.long - 1, steady };
}
