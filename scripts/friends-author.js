// Works out the stages with friends: tries everything that can be done in each, and writes
// down the fewest slides and every position from which the rest of them are enough.
//   node scripts/friends-author.js          (reads and writes data/friends/friends-v1.json)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FRIENDS_RULES, keyOf, stageFrom } from "../src/game/company.js";

const { begin, successors, solved } = FRIENDS_RULES;

/**
 * Every position there is, slide by slide until the first one without a star.
 *   moves      the fewest slides
 *   positions  how many different positions were met
 *   depth      the key of each position: after how many slides it is there at the earliest
 *   layers     the positions themselves by that number
 *   right      the keys of those that lie on a shortest way
 *   stories    how many different ways there are to look at: who stands where after each slide
 * Null if there is no way within "limit" slides.
 */
export function explore(stage, limit = 12) {
  const key = (state) => keyOf(stage, state);
  const first = begin(stage);
  const depth = new Map([[key(first), 0]]);
  const next = new Map();
  const layers = [[first]];
  while (!layers.at(-1).some(solved)) {
    if (layers.length > limit || !layers.at(-1).length) return null;
    const layer = [];
    for (const state of layers.at(-1)) {
      const found = successors(stage, state);
      next.set(key(state), found);
      for (const one of found) if (!depth.has(key(one.state))) {
        depth.set(key(one.state), layers.length);
        layer.push(one.state);
      }
    }
    layers.push(layer);
  }
  const moves = layers.length - 1;
  const right = new Set(layers[moves].filter(solved).map(key));
  const onward = (state, ply) => next.get(key(state))
    .filter((one) => right.has(key(one.state)) && depth.get(key(one.state)) === ply + 1);
  for (let ply = moves - 1; ply >= 0; ply--)
    for (const state of layers[ply]) if (onward(state, ply).length) right.add(key(state));
  const stories = new Set();
  (function walk(state, ply, told) {
    if (ply === moves) return stories.add(told);
    for (const one of onward(state, ply))
      walk(one.state, ply + 1, `${told} ${[one.state.position, ...one.state.friends]}${one.state.open}`);
  })(first, 0, "");
  return { moves, positions: depth.size, depth, layers, right, stories: stories.size };
}

/** The line of a stage with its number of slides and its right positions worked out. */
function certified({ id, name, clue, rows }) {
  const stage = stageFrom({ id, name, clue, rows, moves: 0, right: [] });
  const { moves, layers, right } = explore(stage);
  const echoes = stage.friends.some(({ way }) => way === "echo");
  return {
    id, name, clue, rows, moves,
    right: layers.map((layer) => layer.filter((state) => right.has(keyOf(stage, state)))
      .map(({ position, friends, walls, stars, open, last }) =>
        [[position, ...friends], walls, stars, open ? 1 : 0, echoes ? last : null])),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL("../data/friends/friends-v1.json", import.meta.url);
  const { version, rules, stages } = JSON.parse(readFileSync(file, "utf8"));
  const lines = stages.map((stage) => `    ${JSON.stringify(certified(stage))}`);
  writeFileSync(file, `{\n  "version": ${version},\n  "rules": ${JSON.stringify(rules)},\n  "stages": [\n${lines.join(",\n")}\n  ]\n}\n`);
}
