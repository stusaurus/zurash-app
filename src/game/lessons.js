// The three hands-on lessons. They use the real rules on the real 7x7 rink with
// only the pieces that the lesson needs; taking the star ends a lesson.
export const LESSONS = [
  {
    // Sliding stops at the edge, right on the star.
    id: "slide",
    board: { walls: [], stars: [48], players: [42, 6] },
    rival: false,
    answer: { wall: null, dir: 1 },
  },
  {
    // The slide passes the star until a wall stands behind it.
    id: "wall",
    board: { walls: [39], stars: [45], players: [42, 6] },
    rival: false,
    answer: { wall: { wall: 0, to: 46 }, dir: 1 },
  },
  {
    // The rival stops you just like a wall.
    id: "rival",
    board: { walls: [26, 36], stars: [24], players: [45, 17] },
    rival: true,
    answer: { wall: null, dir: 0 },
  },
];
