// What is remembered of the run and of Triken's room: what is kept of it, and how two tabs that both know something of it agree.
import { GIFTS } from "./gifts.js";
import { THINGS, tidy } from "./room.js";

/**
 * best: the most stars of each road. gifts: those that are won. known: whatever has been put somewhere or been shown once.
 * room: { place: thing }. flag: the farthest metres of the endless road. road: the one to go on with.
 * learnt, ball: how to slide and leap, and what a snowball does.
 */
export const blank = () => ({ best: GIFTS.map(() => 0), gifts: new Set(), known: new Set(), room: {}, flag: 0, road: 0, learnt: false, ball: false });

const MOST = 1e6;
const count = (one, most = MOST) => (Number.isInteger(one) && one >= 0 && one <= most ? one : 0);
const idsIn = (list, all) => new Set((Array.isArray(list) ? list : []).filter((id) => all.some((one) => one.id === id)));

/** A record as it was written down, or whatever lies there instead, without anything that cannot be. */
export function understood(data) {
  const { best, gifts, known, room, flag, road, learnt, ball } = data ?? {};
  return {
    best: GIFTS.map((_, i) => count(best?.[i])),
    gifts: idsIn(gifts, GIFTS.flat()),
    known: idsIn(known, THINGS),
    room: tidy(room, new Set(THINGS.map(({ id }) => id))),
    flag: count(flag),
    road: count(road, GIFTS.length - 1),
    learnt: learnt === true,
    ball: ball === true,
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
  road: later.road,
  learnt: one.learnt || later.learnt,
  ball: one.ball || later.ball,
});
