// What is remembered of the run and of Triken's room: what is kept of it, and how two tabs that both know something of it agree.
import { GIFTS } from "./gifts.js";
import { THINGS, TROPHIES, tidy } from "./room.js";
import { LEVELS } from "./rush.js";

/**
 * best: the most stars of each road. gifts: those that are won. known: whatever has been put somewhere or been shown once.
 * room: { place: thing }. flag: the farthest metres of the endless road.
 * stars: all that were gathered there, on every go together. level: the one of 「ズラッシュ！」 that has been announced. road: the one to go on with.
 * home: whether one has ever come home; before that was written down only what one had brought along tells of it. learnt, ball: how to slide and leap, and what a snowball does. rushed: whether 「ズラッシュ！」 has ever been seen.
 */
export const blank = () => ({ best: GIFTS.map(() => 0), gifts: new Set(), known: new Set(), room: {}, flag: 0, stars: 0, level: 1, road: 0, home: false, learnt: false, ball: false, rushed: false });

const MOST = 1e6;
const count = (one, most = MOST) => (Number.isInteger(one) && one >= 0 && one <= most ? one : 0);
const idsIn = (list, all) => new Set((Array.isArray(list) ? list : []).filter((id) => all.some((one) => one.id === id)));

/** A record as it was written down, or whatever lies there instead, without anything that cannot be. */
export function understood(data) {
  const { best, gifts, known, room, flag, stars, level, road, home, learnt, ball, rushed } = data ?? {};
  // A trophy that took fewer metres when it was shown has not been seen: it is given, and celebrated, once more.
  const short = TROPHIES.filter(({ far }) => far > count(flag)).map(({ id }) => id);
  return {
    best: GIFTS.map((_, i) => count(best?.[i])),
    gifts: idsIn(gifts, GIFTS.flat()),
    known: idsIn(known, THINGS.filter(({ id }) => !short.includes(id))),
    room: tidy(room, new Set(THINGS.map(({ id }) => id))),
    flag: count(flag),
    stars: count(stars),
    level: Math.max(1, count(level, LEVELS.length)),
    road: count(road, GIFTS.length - 1),
    home: home === true || GIFTS.some((_, i) => count(best?.[i]) > 0) || idsIn(gifts, GIFTS.flat()).size > 0,
    learnt: learnt === true,
    ball: ball === true,
    rushed: rushed === true || (rushed === undefined && count(stars) >= LEVELS[1].stars), // Before this was written down nobody got there without it.
  };
}
export const written = (record) => JSON.stringify({ ...record, gifts: [...record.gifts], known: [...record.known] });

/** Nothing that was won in either of them gets lost. The room, and the road to go on with, are those of the later one. */
export const joined = (one, later) => ({
  best: later.best.map((stars, i) => Math.max(stars, one.best[i])),
  gifts: new Set([...one.gifts, ...later.gifts]),
  known: new Set([...one.known, ...later.known]),
  room: later.room,
  flag: Math.max(one.flag, later.flag),
  stars: Math.max(one.stars, later.stars),
  level: Math.max(one.level, later.level),
  road: later.road,
  home: one.home || later.home,
  learnt: one.learnt || later.learnt,
  ball: one.ball || later.ball,
  rushed: one.rushed || later.rushed,
});

/** Whether somebody has ever been on the ice there. */
export const skated = ({ home, learnt, flag, stars }) => home || learnt || flag > 0 || stars > 0;
