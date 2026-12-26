// One match as plain data: how it began and every action since. Positions only
// ever come from the rule engine and a saved match is replayed through it, so an
// illegal position cannot arise and "undo" is only a shorter list.
import {
  actions,
  apply,
  initial,
  key,
  movableWalls,
  moveWall,
  slideOptions,
} from "../engine.js";
import { RINKS, rivalById } from "./rivals.js";

const VERSION = 1;

/**
 * mode "cpu": player 0 is you, player 1 the rival. mode "pair": two people.
 */
export function createMatch({ mode, rival = null, layout, starter = 0, seed = 1 }) {
  return build({ mode, rival, layout, starter, seed }, [], [initial(layout, starter)]);
}

function build(setup, log, positions, shifted = null) {
  const base = positions.at(-1);
  return Object.freeze({
    ...setup,
    log,
    positions,
    base,
    shifted,
    state: shifted ? moveWall(base, shifted) : base,
  });
}

const setupOf = ({ mode, rival, layout, starter, seed }) => ({
  mode, rival, layout, starter, seed,
});

export const isOver = (match) => match.base.winner !== null;
/** Something has been done in this match that would be missed. */
export const isUnderway = (match) => match.log.length > 0 || match.shifted !== null;
/** Never seen in play, but a match without any legal action must still end. */
export const isStuck = (match) => !isOver(match) && actions(match.base).length === 0;
export const isRivalTurn = (match) =>
  match.mode === "cpu" && match.base.turn === 1 && !isOver(match);

export const wallMoves = (match) =>
  match.shifted || isOver(match) ? [] : movableWalls(match.base);
export const slideMoves = (match) => slideOptions(match.state);

export function shiftWall(match, move) {
  if (match.shifted) throw Error("壁は1手に1つだけ");
  return build(setupOf(match), match.log, match.positions, {
    wall: move.wall,
    to: move.to,
  });
}

/** Ends the turn with a complete action: a wall shift (or null) and a slide. */
export function playAction(match, { wall, dir }) {
  const action = { wall, dir };
  return build(setupOf(match), [...match.log, action], [
    ...match.positions,
    apply(match.base, action),
  ]);
}

export const playSlide = (match, dir) =>
  playAction(match, { wall: match.shifted, dir });

/** You have moved a wall in this turn. One that the rival has moved is not yours to take back. */
const ownShift = (match) => match.shifted !== null && !isRivalTurn(match);

/** Your latest own turn before this one, or -1. */
function previousTurn({ mode, positions }) {
  for (let i = positions.length - 2; i >= 0; i--)
    if (mode === "pair" || positions[i].turn === 0) return i;
  return -1;
}

export const canUndo = (match) => ownShift(match) || previousTurn(match) >= 0;

/** First takes back your shifted wall, then whole turns up to your previous one, whatever the rival has begun. */
export function undo(match) {
  if (ownShift(match)) return build(setupOf(match), match.log, match.positions);
  const turn = previousTurn(match);
  if (turn < 0) return match;
  return build(setupOf(match), match.log.slice(0, turn), match.positions.slice(0, turn + 1));
}

/** How often every position has been on the board, as the CPU expects it. */
export function seenPositions(match) {
  const seen = new Map();
  for (const position of match.positions) {
    const id = key(position);
    seen.set(id, (seen.get(id) || 0) + 1);
  }
  return seen;
}

export const isRepeating = (match) =>
  !isOver(match) && seenPositions(match).get(key(match.base)) >= 3;

export function serialize(match) {
  return { version: VERSION, ...setupOf(match), log: match.log, shifted: match.shifted };
}

/** Rebuilds a saved match, or returns null when it is not one we can trust. */
export function restore(data) {
  try {
    if (data?.version !== VERSION) return null;
    const { mode, rival, layout, starter, seed, log, shifted } = data;
    if (!["cpu", "pair"].includes(mode)) return null;
    if (mode === "cpu" ? !rivalById(rival) : rival !== null) return null;
    if (!RINKS.some((rink) => rink.layout === layout)) return null;
    if (![0, 1].includes(starter) || !Number.isInteger(seed)) return null;
    if (!Array.isArray(log) || log.length > 2000) return null;
    let match = createMatch({ mode, rival, layout, starter, seed });
    for (const action of log) match = playAction(match, action);
    if (shifted) match = shiftWall(match, shifted);
    return isOver(match) || isStuck(match) ? null : match;
  } catch {
    return null;
  }
}
