// The photos of you and your friends. Each lies under eight pieces of ice: one breaks for every stage that is
// cleared together, and as long as it is there it is also the way into its stage.
import { PER_SET, SETS } from "./company.js";
import { art } from "./pictures.js";

const ACROSS = 4, DOWN = PER_SET / ACROSS;
/**
 * Where the pieces meet, in percent of the photo: the corners row by row, then the bends of the seams
 * between them. scripts/game-art/photos.py paints the ice along the same lines, and reads them here.
 */
export const SEAMS = {
  "corners": [
    [[0, 0], [26, 0], [49, 0], [76, 0], [100, 0]],
    [[0, 52], [23, 47], [52, 54], [74, 46], [100, 51]],
    [[0, 100], [27, 100], [48, 100], [73, 100], [100, 100]]
  ],
  "upright": [
    [null, [[22, 16], [28, 31]], [[53, 18], [48, 36]], [[72, 14], [78, 30]], null],
    [null, [[27, 64], [21, 82]], [[47, 70], [54, 85]], [[79, 62], [72, 80]], null]
  ],
  "level": [[[8, 47], [16, 54]], [[32, 53], [43, 48]], [[60, 47], [67, 52]], [[82, 52], [91, 45]]]
};

/** The outline of every piece, clockwise, in percent of the photo. */
const OUTLINES = Array.from({ length: PER_SET }, (_, index) => {
  const { corners, upright, level } = SEAMS;
  const [row, column] = [Math.floor(index / ACROSS), index % ACROSS];
  const [left, right] = [upright[row][column], upright[row][column + 1]];
  const back = (bends) => [...(bends ?? [])].reverse();
  return [
    corners[row][column], ...(row ? level[column] : []),
    corners[row][column + 1], ...(right ?? []),
    corners[row + 1][column + 1], ...(row === DOWN - 1 ? [] : back(level[column])),
    corners[row + 1][column], ...back(left),
  ];
});

/** Lays an element over these points and cuts it to their outline; the painted ice inside it stays where it belongs. */
function cut(element, points) {
  const [xs, ys] = [0, 1].map((axis) => points.map((point) => point[axis]));
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [width, height] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const share = (part, whole) => `${((part / whole) * 100).toFixed(2)}%`;
  const outline = `polygon(${points.map(([x, y]) => `${share(x - left, width)} ${share(y - top, height)}`).join(",")})`;
  Object.assign(element.style, {
    left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`,
    clipPath: outline, webkitClipPath: outline,
    backgroundSize: `${share(100, width)} ${share(100, height)}`,
    backgroundPosition: `${share(left, 100 - width)} ${share(top, 100 - height)}`,
  });
  return element;
}

/** How long a piece takes to fall, in milliseconds. */
const FALL = 620;

/** The pictures it needs for this set. */
export const picturesOfPhoto = (set) => art(`photo-${set}`, "photo-ice");

/** "press" hears the number of the piece that was tapped; without it the photo is only there to be looked at. */
export function createPhoto(root, { calm, press = null }) {
  // The light around a piece is drawn beside it: whatever is inside is cut off at its outline.
  root.innerHTML = `<div class="view"><img alt="" draggable="false"><div class="shards"></div>
    <svg class="rims" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${
      OUTLINES.map((points) => `<polygon points="${points.join(" ")}" vector-effect="non-scaling-stroke"/>`).join("")}</svg></div>
    <p class="caption"></p>`;
  const picture = root.querySelector("img");
  const shards = root.querySelector(".shards");
  const caption = root.querySelector(".caption");
  const rims = [...root.querySelectorAll("polygon")];
  const pieces = OUTLINES.map((points, index) => {
    const piece = document.createElement(press ? "button" : "span");
    if (press) piece.type = "button";
    piece.className = "shard";
    piece.dataset.number = index + 1;
    piece.innerHTML = `<b>${index + 1}</b>`;
    shards.append(cut(piece, points));
    return piece;
  });
  if (press) {
    shards.onclick = ({ target }) => {
      const piece = target.closest(".shard");
      if (piece) press(Number(piece.dataset.number));
    };
    for (const kind of ["focusin", "focusout"]) shards.addEventListener(kind, () => {
      for (const [index, piece] of pieces.entries()) rims[index].classList.toggle("focused", piece.matches(":focus-visible"));
    });
  }

  return {
    pieces,
    /** set: whose photo; done: the numbers of the stages that are cleared; next: the one to go on with, or null. */
    show(set, { done, next, title, words = "" }) {
      const file = `./assets/game/photo-${set}.webp`;
      if (picture.getAttribute("src") !== file) picture.src = file;
      picture.alt = words;
      caption.textContent = title;
      root.dataset.color = set;
      for (const falling of shards.querySelectorAll(".bit")) falling.remove();
      for (const [index, piece] of pieces.entries()) {
        piece.classList.toggle("done", done.includes(index + 1));
        for (const one of [piece, rims[index]]) one.classList.toggle("next", next === index + 1);
      }
    },
    /** The piece breaks and falls off. Resolves when nothing of it is left. */
    async crack(number) {
      pieces[number - 1].classList.add("done");
      if (calm()) return;
      const points = OUTLINES[number - 1];
      const middle = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
      const side = middle[0] < 50 ? -1 : 1;
      const flash = cut(document.createElement("i"), points);
      flash.className = "bit flash";
      const bits = points.map((point, i) => {
        const bit = cut(document.createElement("i"), [middle, point, points[(i + 1) % points.length]]);
        bit.className = "bit";
        return bit;
      });
      shards.append(...bits, flash);
      await Promise.race([Promise.all([
        flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 220, easing: "ease-out", fill: "forwards" }).finished,
        ...bits.map((bit, i) => bit.animate([
          { transform: "none", opacity: 1 },
          { transform: `translate(${side * (i % 3) * 3}px, -5px) rotate(${side * ((i % 3) - 1) * 5}deg)`, opacity: 1, offset: 0.2, easing: "cubic-bezier(.5, 0, .9, .6)" },
          { transform: `translate(${side * (18 + (i % 4) * 13)}px, ${120 + (i % 3) * 46}px) rotate(${side * (40 + (i % 5) * 34)}deg)`, opacity: 0 },
        ], { duration: FALL + (i % 4) * 60, delay: i * 14, easing: "ease-out", fill: "both" }).finished),
      ]).catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2 * FALL))]);
      for (const bit of [...bits, flash]) bit.remove();
    },
  };
}
