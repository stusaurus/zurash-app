// Triken's room: what can be shown there, where it hangs or stands, and how it is won. No picture here, only the rules.
import { GIFTS, pictureOf } from "./gifts.js";

/** Both walls are painted this large. */
export const SIZE = { wide: 1024, high: 1536 };
/** The crystal lamps under the ceiling: they are in sight whole, or not at all. */
export const LAMPS = { top: 14, bottom: 170 };
/**
 * The wall with the fire, for the gifts, and the one for the photos and the trophies.
 * safe: the piece that is in sight in every window; all the places are in there. turn: where one gets to the other wall.
 */
export const WALLS = [
  { picture: "room", name: "だんろの かべ", safe: { top: 196, high: 1024 }, turn: { x: 883, y: 1000, wide: 141, high: 141 } },
  { picture: "wall", name: "写真と トロフィーの かべ", safe: { top: 196, high: 1116 }, turn: { x: 0, y: 1000, wide: 154, high: 154 } },
];
/** Where a tall window has room to spare: so much of it is above that piece, the rest is below. */
export const above = (free, { top, high }) => Math.max(top + high + free - SIZE.high,
  free >= top - LAMPS.top ? Math.min(top, Math.max(top - LAMPS.top, free / 2)) : Math.min(top - LAMPS.bottom, free / 2));

/** Where the hook holds what hangs, in parts of its picture. The sock has a loop of yarn there, above its edge. */
const HELD = { wreath: [0.5, 0.2], sock: [0.41, 0], bell: [0.5, 0.075] };
/** Where the others touch the ground: from here to there, and how far down. */
const FEET = {
  lantern: [0.25, 0.74, 0.985], globe: [0.2, 0.8, 0.985], tree: [0.25, 0.75, 0.985], music: [0.07, 0.75, 0.985], skate: [0.02, 0.93, 0.92], statue: [0.18, 0.85, 0.985],
  cup: [0.27, 0.74, 0.985],
};
/** far: so many metres on the endless road. from: what else brings it. What one must have done there is said in text.js. */
export const TROPHIES = [
  { id: "cup-snow", name: "雪のトロフィー", far: 300 },
  { id: "cup-ball", name: "雪玉のトロフィー", far: 1000 },
  { id: "cup-star", name: "星のトロフィー", far: 2500 },
  { id: "cup-skates", name: "ライバルのトロフィー", from: "rivals" },
  { id: "cup-friends", name: "なかまのトロフィー", from: "friends" },
  { id: "cup-house", name: "家のトロフィー", from: "house" },
].map((one) => ({ ...one, kind: "stand", trophy: true }));
/** The next trophy for whoever has got so far on the endless road. */
export const aheadOf = (metres) => TROPHIES.find(({ far }) => far > metres);
/** One with each friend, and one with all of them. */
const PHOTOS = [["orange", "オレンジと"], ["blue", "ソーダと"], ["purple", "グレープと"], ["black", "コーラと"], ["all", "みんなの"]]
  .map(([photo, whose]) => ({ id: `photo-${photo}`, name: `${whose === "みんなの" ? whose : `${whose}の`}写真`, kind: "frame", photo }));
/** Road by road its three gifts, then the trophies and the photos. */
export const THINGS = [...GIFTS.flatMap((gifts, road) => gifts.map((gift) => ({ ...gift, road, kind: HELD[gift.id] ? "hang" : "stand" }))), ...TROPHIES, ...PHOTOS];
export const thingOf = (id) => THINGS.find((thing) => thing.id === id);
export const pictureFor = (thing) => (thing.photo || thing.trophy ? `./assets/run/${thing.id}.webp` : pictureOf(thing));
/** What a photo shows stays a surprise until it is won: there is ice before it. */
const ICE = "./assets/game/photo-ice.webp";
export const pictureOnce = (thing, mine) => (mine || !thing.photo ? pictureFor(thing) : ICE);
/** The pictures of the photos, for whoever has won these things. */
export const photosWith = (has) => [...new Set(PHOTOS.map((photo) => pictureOnce(photo, has.has(photo.id))))];
/** A photo as large as it was taken. */
export const largeOf = ({ id }) => `./assets/game/${id}.webp`;

/**
 * x: its middle. y: the bend of the hook, or the board it stands on. size: how large a thing is there.
 * wide: how far to the sides a finger may be beside it. dim: how much darker it is there.
 * A frame has no size: "open" is what one sees through it, from left and top to right and down, "rim" is all of it.
 */
export const SPOTS = [
  { id: "hook-1", name: "フック 1", kind: "hang", wall: 0, x: 201, y: 321, size: 164 },
  { id: "hook-2", name: "フック 2", kind: "hang", wall: 0, x: 410, y: 321, size: 164 },
  { id: "hook-3", name: "フック 3", kind: "hang", wall: 0, x: 619, y: 321, size: 164 },
  { id: "hook-4", name: "フック 4", kind: "hang", wall: 0, x: 827, y: 321, size: 146 },
  { id: "fire-1", name: "だんろの上 左", kind: "stand", wall: 0, x: 107, y: 671, size: 158 },
  { id: "fire-2", name: "だんろの上 右", kind: "stand", wall: 0, x: 270, y: 671, size: 158 },
  { id: "window-1", name: "まどの下 左", kind: "stand", wall: 0, x: 432, y: 782, size: 144 },
  { id: "window-2", name: "まどの下 右", kind: "stand", wall: 0, x: 586, y: 782, size: 144 },
  { id: "shelf-1", name: "たなの上", kind: "stand", wall: 0, x: 829, y: 630, size: 124, wide: 238, dim: 0.1 },
  { id: "shelf-2", name: "たなの中", kind: "stand", wall: 0, x: 829, y: 777, size: 118, wide: 238, dim: 0.14 },
  { id: "shelf-3", name: "たなの下", kind: "stand", wall: 0, x: 829, y: 929, size: 120, wide: 238, dim: 0.18 },
  { id: "table-1", name: "テーブル 左", kind: "stand", wall: 0, x: 325, y: 1114, size: 182 },
  { id: "table-2", name: "テーブル まんなか", kind: "stand", wall: 0, x: 508, y: 1152, size: 182 },
  { id: "table-3", name: "テーブル 右", kind: "stand", wall: 0, x: 691, y: 1114, size: 182 },
  { id: "frame-1", name: "がく 左上", kind: "frame", wall: 1, open: [77, 223, 263, 363], rim: [57, 204, 285, 384] },
  { id: "frame-2", name: "がく 左下", kind: "frame", wall: 1, open: [77, 427, 263, 571], rim: [57, 407, 285, 592] },
  { id: "frame-3", name: "大きな がく", kind: "frame", wall: 1, open: [331, 257, 690, 530], rim: [297, 222, 725, 566] },
  { id: "frame-4", name: "がく 右上", kind: "frame", wall: 1, open: [760, 223, 951, 363], rim: [740, 204, 971, 384] },
  { id: "frame-5", name: "がく 右下", kind: "frame", wall: 1, open: [760, 427, 951, 571], rim: [740, 407, 971, 592] },
];
/** Every trophy has a place of its own on the shelves; below it, on the edge of the board, stands how it is won. */
const PLATE = 72;
export const OWN = TROPHIES.map(({ id }, i) => ({ id, kind: "stand", wall: 1, x: i === 3 ? 240 : 222 + (i % 3) * 295, y: i < 3 ? 868 : 1230, size: 232, wide: i === 3 ? 170 : 280 }));
/** So much of the painting a finger can touch there: never less than it needs on a small phone. */
export function touch({ kind, wall, x, y, size, wide = size, rim }) {
  if (rim) return { x: rim[0], y: rim[1], wide: rim[2] - rim[0], high: rim[3] - rim[1] };
  const high = Math.max(size, 144);
  return { x: x - wide / 2, y: kind === "hang" ? y - 34 : y - high + 6, wide, high: wall ? high + PLATE : high };
}
export const spotOf = (id) => SPOTS.find((spot) => spot.id === id);
export const fits = (thing, spot) => !!thing && !!spot && thing.kind === spot.kind;
/** What the picture of this thing fills there, in the painting, and the ground it covers. */
export function placed(thing, spot) {
  if (spot.open) {
    const [left, top, right, bottom] = spot.open;
    return { x: left, y: top, wide: right - left, high: bottom - top };
  }
  const side = spot.size, [left, right, down] = FEET[thing.trophy ? "cup" : thing.id] ?? [], [x, y] = HELD[thing.id] ?? [0.5, down];
  return { x: spot.x - x * side, y: spot.y - y * side, wide: side, high: side, foot: down && { left, right, down } };
}

/** gifts: their ids; flag: the farthest metres; rivals, house: whether that is done; photos: whose are finished. */
export function owned({ gifts, flag, rivals, photos, house }) {
  const done = { rivals, house, friends: PHOTOS.every(({ photo }) => photos.includes(photo)) };
  return new Set(THINGS.filter(({ id, trophy, photo, far, from }) => (trophy ? (far ? flag >= far : done[from]) : photo ? photos.includes(photo) : gifts.has(id))).map(({ id }) => id));
}
/** Won, and not put anywhere yet: this is in the hand as soon as one comes in. A trophy stands on its shelf by itself. */
export const waiting = ({ known, room }, has) => THINGS.filter(({ id, trophy }) => !trophy && has.has(id) && !known.has(id) && !whereIs(room, id)).map(({ id }) => id);
/** Trophies that are won and that nobody has seen yet. */
export const unseen = ({ known }, has) => TROPHIES.filter(({ id }) => has.has(id) && !known.has(id)).map(({ id }) => id);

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
