// Friends on the ice. You slide as ever; then your friends slide as well, each in a
// way of their own. The rules are plain data in and plain data out, like those of the
// fifty stages (src/puzzle/engine.js), and share nothing with them but the step.
import { step } from "../engine.js";

/** The friends in the order in which they slide after you; "letter" is their sign in the data. */
export const COMPANY = Object.freeze([
  { color: "orange", way: "same", letter: "O" },
  { color: "blue", way: "opposite", letter: "S" },
  { color: "purple", way: "echo", letter: "G" },
  { color: "black", way: "bump", letter: "C" },
]);
/** What the five sets of stages are about: each friend in turn, then everybody. */
export const SETS = Object.freeze([...COMPANY.map(({ color }) => color), "all"]);
export const PER_SET = 8;

const NONE = Object.freeze({ type: "none" });
const NOTHING = Object.freeze({ iceBlock: 0, powerGlove: 0, warpCrystal: 0 });

// ---- A turn ----------------------------------------------------------------------------

const begin = (stage) => ({
  position: stage.start,
  friends: stage.friends.map(({ cell }) => cell),
  walls: [...stage.walls],
  stars: [...stage.stars],
  /** Whether the gate is open. */
  open: false,
  /** The way you slid the turn before. */
  last: null,
  ice: [], inventory: NOTHING, ply: 0,
});

const solved = (state) => state.stars.length === 0;

/** Which way each friend wants to go after you: {who, dir}. Whoever waits for a push is not among them. */
const wishes = (stage, state, dir) => stage.friends.flatMap(({ way }, i) => {
  const to = { same: dir, opposite: (dir + 2) % 4, echo: state.last }[way] ?? null;
  return to === null ? [] : [{ who: i + 1, dir: to }];
});

/** Before sliding, one wall may go one cell, to where nothing and nobody is. */
function preparations(stage, state) {
  const taken = new Set([...state.walls, ...state.stars, state.position, ...state.friends,
    ...(stage.gate ? [stage.gate.cell, stage.gate.switch] : [])]);
  const found = [NONE];
  for (const from of state.walls) for (let dir = 0; dir < 4; dir++) {
    const to = step(from, dir, stage.board);
    if (to !== null && !taken.has(to)) found.push({ type: "wall", from, to });
  }
  return found;
}

/**
 * Plays a whole turn. Resolves to the position after it, to "steps", who slid from where
 * to where and what that did, and to "to", the cell that stands for this way of sliding.
 * Null if neither you nor whom you push can move.
 */
function turn(stage, state, prep, dir) {
  const walls = prep.type === "wall" ? state.walls.map((cell) => (cell === prep.from ? prep.to : cell)) : state.walls;
  const at = [state.position, ...state.friends];
  const wayOf = (who) => stage.friends[who - 1]?.way;
  const { cell: gate, switch: plate } = stage.gate ?? {};
  let { stars, open } = state;
  const steps = [];

  function go(who, dir) {
    const from = at[who];
    let hit = -1;
    for (let next; (next = step(at[who], dir, stage.board)) !== null; at[who] = next) {
      if (walls.includes(next) || (next === gate && !open)) break;
      hit = at.indexOf(next);
      if (hit >= 0) break;
    }
    const to = at[who];
    if (to !== from) {
      const owner = stage.owners[stage.stars.indexOf(to)] ?? stage.friends[who - 1]?.color;
      const star = stars.includes(to) && owner === stage.friends[who - 1]?.color ? to : null;
      if (star !== null) stars = stars.filter((cell) => cell !== star);
      // The gate never shuts on anybody.
      const turns = to === plate && !(open && at.includes(gate));
      if (turns) open = !open;
      steps.push({ who, dir, from, to, star, gate: turns ? open : null });
    }
    if (hit > 0 && wayOf(hit) === "bump" && wayOf(who) !== "bump") go(hit, dir);
  }

  go(0, dir);
  if (!steps.length) return null;
  const to = steps[0].who === 0 ? at[0] : steps[0].from;
  for (const wish of wishes(stage, state, dir)) go(wish.who, wish.dir);
  const [position, ...friends] = at;
  return { state: { ...state, position, friends, walls, stars, open, last: dir, ply: state.ply + 1 }, steps, to };
}

function successors(stage, state) {
  if (solved(state)) return [];
  const found = [];
  for (const prep of preparations(stage, state)) for (let dir = 0; dir < 4; dir++) {
    const next = turn(stage, state, prep, dir);
    if (next) found.push({ action: { prep, dir }, ...next });
  }
  return found;
}

// ---- The way on --------------------------------------------------------------------------

const sorted = (cells) => [...cells].sort((a, b) => a - b);
/** Two positions with the same key go on in the same way. */
export const keyOf = (stage, { position, friends, walls, stars, open, last }) => [
  [position, ...friends], sorted(walls), sorted(stars), open,
  stage.friends.some(({ way }) => way === "echo") ? last : null,
].join("/");

/**
 * The slides from here to the last star, or null if they are more than "left". Each stage
 * brings the list of its right positions, so that nothing has to be searched for.
 */
function way(stage, state, left) {
  const right = (state, left) => stage.right[stage.moves - left]
    ?.some((one) => keyOf(stage, one) === keyOf(stage, state));
  if (!right(state, left)) return null;
  const found = [];
  for (let at = state, more = left; more > 0; more--) {
    const next = successors(stage, at).find((one) => right(one.state, more - 1));
    found.push(next.action);
    at = next.state;
  }
  return found;
}

/** The rules as an attempt takes them, see puzzle.js. */
export const FRIENDS_RULES = Object.freeze({ begin, successors, solved, way, wishes });

// ---- The forty stages -----------------------------------------------------------------------

/**
 * A stage from its line in the data. In the rows "Y" is you, a friend's letter that friend
 * and in lower case that friend's star; "*" is a star for everybody, "#" a wall, "|" the gate,
 * "@" its switch, "." ice and "_" no ice at all.
 */
export function stageFrom({ id, name, clue, rows, moves, right }) {
  const width = rows[0].length, height = rows.length;
  const signs = [...rows.join("")];
  const cells = (sign) => signs.flatMap((one, cell) => (one === sign ? [cell] : []));
  const friend = (sign) => COMPANY.find(({ letter }) => letter === sign.toUpperCase());
  const stars = signs.flatMap((sign, cell) => (sign === "*" || /[a-z]/.test(sign) ? [cell] : []));
  const [set, number] = id.split("-").map(Number);
  return {
    id, set: set - 1, number, moves,
    chapter: { title: name, focus: clue },
    board: { width, height, ...(signs.includes("_") ? { playableCells: signs.flatMap((sign, cell) => (sign === "_" ? [] : [cell])) } : {}) },
    start: cells("Y")[0],
    friends: COMPANY.flatMap(({ color, way, letter }) => cells(letter).map((cell) => ({ color, way, cell }))),
    walls: cells("#"),
    stars,
    /** Whose each star is; null is everybody's. */
    owners: stars.map((cell) => friend(signs[cell])?.color ?? null),
    gate: signs.includes("|") ? { cell: cells("|")[0], switch: cells("@")[0] } : null,
    /** After each number of slides, every position from which the rest are enough. */
    right: right.map((layer) => layer.map(([[position, ...friends], walls, stars, open, last]) =>
      ({ position, friends, walls, stars, open: open === 1, last }))),
    fixed: [], iceSockets: [], portals: [], inventory: NOTHING,
  };
}

/** Resolves to {stages, get(id)}; rejects without a connection or with another file. */
export async function openFriends(load) {
  const { version, rules, stages: lines } = JSON.parse(await load("friends/friends-v1.json"));
  if (version !== 1 || rules !== "friends-v1" || lines?.length !== SETS.length * PER_SET) throw Error("Unknown friends file");
  const stages = lines.map(stageFrom);
  return { stages, get: (id) => stages.find((stage) => stage.id === id) };
}
