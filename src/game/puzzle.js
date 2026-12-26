// One attempt at a stage as plain data: every action since the start, and the
// preparation chosen for the next one. Positions only ever come from the rules,
// so an illegal one cannot arise and "undo" is only a shorter list.
import { solved, stateKey, successors } from "../puzzle/engine.js";
import { initialPuzzle } from "../puzzle/schema.js";

const NONE = Object.freeze({ type: "none" });
const same = (a, b) => a.type === b.type && a.from === b.from && a.to === b.to;
/** The rules of the fifty stages; those with friends are in company.js. */
const SOLO = Object.freeze({ begin: initialPuzzle, successors, solved, way: wayFrom });

/** moves: how many slides the stage allows, which is the fewest that clear it. */
export const createAttempt = (stage, moves, rules = SOLO) => build({ stage, moves, rules }, [], [rules.begin(stage)]);

function build({ stage, moves, rules }, log, states, prep = null) {
  const base = states.at(-1);
  const open = log.length < moves ? rules.successors(stage, base) : [];
  return Object.freeze({
    stage, moves, rules, log, states, base, prep, open,
    state: prep ? prepared(base, prep, open) : base,
  });
}

/** The position between a preparation and the slide that completes the move. */
function prepared(base, prep, open) {
  const next = open.find(({ action }) => same(action.prep, prep));
  if (!next) throw Error("この準備はできません");
  const { walls, ice, inventory } = next.state;
  return { ...base, walls, ice, inventory, position: prep.type === "warp" ? prep.to : base.position };
}

export const isCleared = (attempt) => attempt.rules.solved(attempt.base);
export const movesLeft = (attempt) => attempt.moves - attempt.log.length;
/** Not cleared, and nothing more to be done but to go back. */
export const isSpent = (attempt) => !isCleared(attempt) && attempt.open.length === 0;

/** Where each way of sliding stops after a preparation (or without one), and whom it moves: "steps". */
export const slides = (attempt, prep = attempt.prep ?? NONE) => attempt.open
  .filter(({ action }) => same(action.prep, prep))
  .map(({ action: { dir }, state, to = state.position, steps }) => ({
    dir, to,
    steps: steps ?? [{
      who: 0, dir, from: attempt.state.position, to, gate: null,
      star: state.stars.length < attempt.base.stars.length ? to : null,
    }],
  }));

/** Every preparation that still leaves a way to slide; one per move. */
export function preparations(attempt) {
  const found = [];
  if (!attempt.prep)
    for (const { action: { prep } } of attempt.open)
      if (prep.type !== "none" && !found.some((other) => same(other, prep))) found.push(prep);
  return found;
}

export const prepare = (attempt, prep) => build(attempt, attempt.log, attempt.states, prep);

/** Completes the move: slides, and takes the star where the slide stops. */
export function glide(attempt, dir) {
  const next = attempt.open.find(({ action }) => action.dir === dir && same(action.prep, attempt.prep ?? NONE));
  if (!next) throw Error("この向きには滑れません");
  return build(attempt, [...attempt.log, next.action], [...attempt.states, next.state]);
}

export const canUndo = (attempt) => attempt.prep !== null || attempt.log.length > 0;
/** First takes back the preparation, then whole moves. */
export function undo(attempt) {
  if (attempt.prep) return build(attempt, attempt.log, attempt.states);
  if (!attempt.log.length) return attempt;
  return build(attempt, attempt.log.slice(0, -1), attempt.states.slice(0, -1));
}

// ---- Hints -----------------------------------------------------------------------

/** The shortest way from a position to the last star, or null within the depth. */
export function solve(stage, start, depth) {
  if (solved(start)) return [];
  const seen = new Set([stateKey(start)]);
  let edge = [{ state: start, came: null, action: null }];
  for (let left = depth; left > 0 && edge.length; left--) {
    const next = [];
    for (const node of edge) for (const { action, state } of successors(stage, node.state)) {
      // A slide takes one star at most.
      if (state.stars.length > left - 1) continue;
      const reached = { state, came: node, action };
      if (solved(state)) {
        const way = [];
        for (let at = reached; at.came; at = at.came) way.unshift(at.action);
        return way;
      }
      const id = stateKey(state);
      if (!seen.has(id)) {
        seen.add(id);
        next.push(reached);
      }
    }
    edge = next;
  }
  return null;
}

/** What solve() found out, by stage: help is asked for again after every step. */
const workedOut = new WeakMap();
function wayFrom(stage, state, depth) {
  if (!workedOut.has(stage)) workedOut.set(stage, new Map());
  const ways = workedOut.get(stage);
  const id = `${depth} ${stateKey(state)}`;
  if (!ways.has(id)) ways.set(id, solve(stage, state, depth));
  return ways.get(id);
}

/**
 * What to do next: {back, action}. "back" counts how often to undo before the
 * stage can still be cleared; "action" is the move that then leads there.
 */
export function advice(attempt) {
  const { stage, states, prep, open, moves, rules: { way } } = attempt;
  if (isCleared(attempt)) return { back: 0, action: null };
  if (prep)
    for (const { action, state } of open)
      if (same(action.prep, prep) && way(stage, state, movesLeft(attempt) - 1))
        return { back: 0, action };
  for (let ply = states.length - 1; ply >= 0; ply--) {
    const found = way(stage, states[ply], moves - ply);
    if (found) return { back: states.length - 1 - ply + (prep ? 1 : 0), action: found[0] };
  }
  return { back: attempt.log.length, action: null };
}
