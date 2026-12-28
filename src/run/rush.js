// 「ズラッシュ！」 grows with the stars that somebody has gathered on the road without end: what each level brings.
// The stars are never spent. What happens on the ice while it lasts is told in src/run/skate.js.

/**
 * stars: so many of them, all together, lead to this level. seconds: how long it lasts. draws: the stars of all the lanes
 * come by themselves. many: so many friends come along. first: it begins as soon as one sets off.
 * brings: what is new on this level.
 */
export const LEVELS = [
  { stars: 0, seconds: 5, draws: false, many: 0, first: false, brings: null },
  { stars: 150, seconds: 6, draws: false, many: 0, first: false, brings: "longer" },
  { stars: 600, seconds: 6, draws: true, many: 0, first: false, brings: "draws" },
  { stars: 1500, seconds: 6, draws: true, many: 1, first: false, brings: "friend" },
  { stars: 3000, seconds: 7, draws: true, many: 1, first: false, brings: "longest" },
  { stars: 5500, seconds: 7, draws: true, many: 2, first: false, brings: "friends" },
  { stars: 9000, seconds: 7, draws: true, many: 2, first: true, brings: "first" },
];

/** The level somebody with so many stars has: 1 to 7. */
export const levelOf = (stars) => LEVELS.filter((level) => stars >= level.stars).length;
/** What it can do on this level. friends: those who may come along. fresh: for somebody who has never seen it. */
export function powers(level, friends = [], fresh = false) {
  const { seconds, draws, many, first } = LEVELS[level - 1];
  return { level, seconds, draws, many, first, friends, fresh };
}
/** How far it still is to the next level: so many stars, and which part of the way is done. */
export function progress(stars) {
  const level = levelOf(stars), next = LEVELS[level], from = LEVELS[level - 1].stars;
  return next ? { level, left: next.stars - stars, share: (stars - from) / (next.stars - from) } : { level, left: 0, share: 1 };
}
