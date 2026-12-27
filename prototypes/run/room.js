// Triken's room: what can be shown there, and where it hangs or stands. No picture here, only the rules.
import { GIFTS, pictureOf } from "./gifts.js";

/** The painting, and the square of it that is in sight in every window. All the places are in there. */
export const SIZE = { wide: 1024, high: 1536 };
export const SAFE = { top: 196, side: 1024 };
/** The crystal lamps under the ceiling: they are in sight whole, or not at all. */
export const LAMPS = { top: 14, bottom: 170 };
/** Where a tall window has room to spare: so much of it is above the square, the rest is below. */
export const above = (free) => Math.max(SAFE.top + SAFE.side + free - SIZE.high, free >= SAFE.top - LAMPS.top ? Math.min(SAFE.top, Math.max(SAFE.top - LAMPS.top, free / 2)) : Math.min(SAFE.top - LAMPS.bottom, free / 2));

/** Where the hook holds what hangs, in parts of its picture. The sock has a loop of yarn there, above its edge. */
const HELD = { wreath: [0.5, 0.2], sock: [0.41, 0], bell: [0.5, 0.075] };
/** Where the others touch the ground: from here to there, and how far down. */
const FEET = {
  lantern: [0.25, 0.74, 0.985], globe: [0.2, 0.8, 0.985], tree: [0.25, 0.75, 0.985], music: [0.07, 0.75, 0.985], skate: [0.02, 0.93, 0.92], statue: [0.18, 0.85, 0.985],
  "cup-snow": [0.26, 0.74, 0.985], "cup-ball": [0.26, 0.74, 0.985], "cup-star": [0.26, 0.74, 0.985],
};
const TROPHIES = [{ id: "cup-snow", name: "雪のトロフィー" }, { id: "cup-ball", name: "雪玉のトロフィー" }, { id: "cup-star", name: "星のトロフィー" }];
/** Road by road: its three gifts, and the trophy for whoever has all of them. */
export const THINGS = GIFTS.flatMap((gifts, road) => [
  ...gifts.map((gift) => ({ ...gift, road, kind: HELD[gift.id] ? "hang" : "stand" })),
  { ...TROPHIES[road], road, kind: "stand", trophy: true },
]);
export const thingOf = (id) => THINGS.find((thing) => thing.id === id);
export const pictureFor = (thing) => (thing.trophy ? `./art/${thing.id}.webp` : pictureOf(thing));

/**
 * x: its middle. y: the bend of the hook, or the board it stands on. size: how large a thing is there.
 * wide: how far to the sides a finger may be beside it. dim: how much darker it is there.
 */
export const SPOTS = [
  { id: "hook-1", name: "フック 1", kind: "hang", x: 201, y: 321, size: 164 },
  { id: "hook-2", name: "フック 2", kind: "hang", x: 410, y: 321, size: 164 },
  { id: "hook-3", name: "フック 3", kind: "hang", x: 619, y: 321, size: 164 },
  { id: "hook-4", name: "フック 4", kind: "hang", x: 827, y: 321, size: 146 },
  { id: "fire-1", name: "だんろの上 左", kind: "stand", x: 107, y: 671, size: 158 },
  { id: "fire-2", name: "だんろの上 右", kind: "stand", x: 270, y: 671, size: 158 },
  { id: "window-1", name: "まどの下 左", kind: "stand", x: 432, y: 782, size: 144 },
  { id: "window-2", name: "まどの下 右", kind: "stand", x: 586, y: 782, size: 144 },
  { id: "shelf-1", name: "たなの上", kind: "stand", x: 829, y: 630, size: 124, wide: 238, dim: 0.1 },
  { id: "shelf-2", name: "たなの中", kind: "stand", x: 829, y: 777, size: 118, wide: 238, dim: 0.14 },
  { id: "shelf-3", name: "たなの下", kind: "stand", x: 829, y: 929, size: 120, wide: 238, dim: 0.18 },
  { id: "table-1", name: "テーブル 左", kind: "stand", x: 325, y: 1114, size: 182 },
  { id: "table-2", name: "テーブル まんなか", kind: "stand", x: 508, y: 1152, size: 182 },
  { id: "table-3", name: "テーブル 右", kind: "stand", x: 691, y: 1114, size: 182 },
];
/** So much of the painting a finger can touch there: never less than it needs on a small phone. */
export function touch({ kind, x, y, size, wide = size }) {
  const high = Math.max(size, 144);
  return { x: x - wide / 2, y: kind === "hang" ? y - 34 : y - high + 6, wide, high };
}
export const spotOf = (id) => SPOTS.find((spot) => spot.id === id);
export const fits = (thing, spot) => !!thing && !!spot && thing.kind === spot.kind;
/** The square that the picture of this thing fills there, in the painting, and the ground it covers. */
export function placed(thing, spot) {
  const side = spot.size, [left, right, down] = FEET[thing.id] ?? [], [x, y] = HELD[thing.id] ?? [0.5, down];
  return { x: spot.x - x * side, y: spot.y - y * side, side, foot: down && { left, right, down } };
}

/** What somebody has who won these gifts: a trophy needs no memory of its own. */
export function owned(gifts) {
  const has = (one) => !!gifts[one.id];
  return new Set(THINGS.filter((thing) => (thing.trophy ? GIFTS[thing.road].every(has) : has(thing))).map(({ id }) => id));
}

// A room is a list of places, each with what is there: { "fire-1": "globe" }.
export const whereIs = (room, id) => Object.keys(room).find((spot) => room[spot] === id) ?? null;
export function away(room, id) {
  return Object.fromEntries(Object.entries(room).filter(([, there]) => there !== id));
}
/** Whatever was there goes where this one came from: that is the box, if it came from there. */
export function put(room, id, spot) {
  if (!fits(thingOf(id), spotOf(spot)) || room[spot] === id) return room;
  const from = whereIs(room, id), other = room[spot], next = { ...away(room, id), [spot]: id };
  if (from && other) next[from] = other;
  return next;
}
/** A room as it was kept, without what cannot be. */
export function tidy(room, has) {
  const fine = {};
  for (const { id: spot } of SPOTS) {
    const id = room?.[spot];
    if (has.has(id) && fits(thingOf(id), spotOf(spot)) && !whereIs(fine, id)) fine[spot] = id;
  }
  return fine;
}
