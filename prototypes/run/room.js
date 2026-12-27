// Triken's room: what can be shown there, and where it hangs or stands. No picture here, only the rules.
import { GIFTS, pictureOf } from "./gifts.js";

/** The painting, and the square of it that is in sight in every window. All the places are in there. */
export const SIZE = { wide: 1024, high: 1536 };
export const SAFE = { top: 256, side: 1024 };

/** Where the hook holds what hangs, in parts of its picture. */
const HELD = { wreath: [0.5, 0.1], sock: [0.56, 0.2], bell: [0.5, 0.055] };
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

/** x: its middle. y: the hook, or the board it stands on. size: the room there is for it. dim: how much darker it is there. */
export const SPOTS = [
  { id: "hook-1", name: "フック 1", kind: "hang", x: 210, y: 340, size: 180 },
  { id: "hook-2", name: "フック 2", kind: "hang", x: 420, y: 340, size: 180 },
  { id: "hook-3", name: "フック 3", kind: "hang", x: 630, y: 340, size: 180 },
  { id: "hook-4", name: "フック 4", kind: "hang", x: 840, y: 340, size: 180 },
  { id: "fire-1", name: "だんろの上 左", kind: "stand", x: 136, y: 826, size: 168 },
  { id: "fire-2", name: "だんろの上 右", kind: "stand", x: 312, y: 826, size: 168 },
  { id: "window", name: "まどの下", kind: "stand", x: 532, y: 838, size: 168 },
  { id: "shelf-1", name: "たなの上 左", kind: "stand", x: 762, y: 756, size: 142, dim: 0.14 },
  { id: "shelf-2", name: "たなの上 右", kind: "stand", x: 908, y: 756, size: 142, dim: 0.14 },
  { id: "shelf-3", name: "たなの中 左", kind: "stand", x: 762, y: 956, size: 142, dim: 0.18 },
  { id: "shelf-4", name: "たなの中 右", kind: "stand", x: 908, y: 956, size: 142, dim: 0.18 },
  { id: "shelf-5", name: "たなの下 左", kind: "stand", x: 762, y: 1158, size: 142, dim: 0.22 },
  { id: "shelf-6", name: "たなの下 右", kind: "stand", x: 908, y: 1158, size: 142, dim: 0.22 },
  { id: "table", name: "テーブル", kind: "stand", x: 512, y: 1222, size: 250 },
];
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
