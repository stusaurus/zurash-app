// The roads home, put together from short stretches. The far end is on top, as one sees it.
//   .  ice   #  a high block of ice   =  a low fence   *  a star   ^  a star above a fence   ~  a star in the air
import { LANES } from "./skate.js";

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
  leapLeft: "..... *.... *.... ..... ^==== ..... *.... *.... ..... ..... ..... .....",
  leapRight: "..... ....* ....* ..... ====^ ..... ....* ....* ..... ..... ..... .....",
  leaps: "..... ..... ====^ ..... ..... ....* ..... ..... ====^ ..... ..... ....* ..... ..... ====^ ..... ..... ....* ..... ..... .....",
  /** Only one way is open. */
  bends: "..... ..... ####* ####* ..... ..... ..... ..... ..... *#### *#### ..... ..... ..... ..... ..... ####* ####* ..... ..... ..... ..... .....",
  /** A block stops it right before the gate. */
  gateRight: "..... ..... ##*## ##*## ..*.. ..*.. ..*#. ..*#. ..*#. ...#. ..... ..... ..... .....",
  gateLeft: "..... ..... ##*## ##*## ..*.. ..*.. .#*.. .#*.. .#*.. .#... ..... ..... ..... .....",
  /** Along a block and over a fence. */
  rideLeap: "..... ..... ..*#. ..*#. ..... ==^== ..... ..*#. ..*#. ..*#. ...#. ...#. ..... ..... .....",
  /** From one block to the other. */
  cross: "..... ..... ..... .*#.. .*#.. .*#.. ..#.. ..#.. ..... ..... ..... ..... ..#*. ..#*. ..#*. ..#.. ..#.. ..... ..... .....",
  /** In between. */
  lane: "..... ..... .#*#. .#*#. .#.#. .#.#. .#^#. .#.#. .#.#. .#*#. ..*#. ..*#. ...#. ...#. ..... ..... .....",
  /** Everything there is, for the end. */
  home: "..... ..... ..... ..... ..... ..... ..... ..... .....",
};

/** The first road begins with everything on its own. */
export const ROADS = [
  ["calm", "calm", "left", "right", "calm", "rideRight", "calm", "leapLeft", "rideLeft", "leapRight", "bends", "stairsLeft", "left", "leapLeft", "gateRight", "right", "rideLeft", "leaps", "bends", "rideRight", "stairsRight", "home"],
  ["calm", "calm", "right", "rideLeft", "stairsRight", "leaps", "rideRight", "bends", "gateLeft", "rideLeap", "right", "cross", "left", "leapLeft", "stairsLeft", "gateRight", "bends", "rideLeap", "leapRight", "cross", "home"],
  ["calm", "calm", "left", "stairsLeft", "rideLeap", "bends", "cross", "leaps", "gateRight", "lane", "stairsRight", "gateLeft", "leapRight", "cross", "rideLeap", "bends", "lane", "stairsLeft", "leaps", "home"],
];

export function build(names) {
  const walls = new Set(), fences = new Set(), stars = [], begins = [];
  let row = 0;
  for (const name of names) {
    begins.push({ name, row });
    for (const line of STRETCHES[name].split(" ").reverse()) {
      [...line].forEach((sign, lane) => {
        if (sign === "#") walls.add(row * LANES + lane);
        if ("=^".includes(sign)) fences.add(row * LANES + lane);
        if ("*^~".includes(sign)) stars.push({ lane, row, high: sign !== "*" });
      });
      row++;
    }
  }
  return { names, walls, fences, stars, begins, length: row };
}
