// Pictures are fetched before a screen shows them, so that nothing appears piece
// by piece. Nobody waits without end: it is up to the screen what happens then.
const PATIENCE = 5000;
/** For what a rink cannot do without. */
export const LONG = 15000;
const arrived = new Map();

function fetchOne(file) {
  if (!arrived.has(file)) {
    const image = new Image();
    image.src = file;
    // Safari sometimes refuses to prepare a picture that it can paint all the same.
    const there = image.decode().then(() => true, () => image.complete && image.naturalWidth > 0).then((there) => {
      if (!there) arrived.delete(file); // It is asked for again the next time.
      return there;
    });
    // The picture itself is kept too: a browser forgets one that nobody holds, and fetches it again.
    arrived.set(file, { image, there });
  }
  return arrived.get(file).there;
}

/** A picture that has been fetched, to be drawn on a canvas. */
export const imageOf = (file) => arrived.get(file)?.image;

/** Resolves to true as soon as all of these files can be painted at once, to false if one failed or it took too long. */
export const pictures = (files, patience = PATIENCE) => Promise.race([
  Promise.all(files.map(fetchOne)).then((there) => there.every(Boolean)),
  new Promise((resolve) => setTimeout(resolve, patience, false)),
]);
/** The same for a screen that can do without a picture that never comes: always true in the end. */
export const inTime = async (files) => {
  await pictures(files);
  return true;
};
/** The game's own pictures by name. */
export const art = (...names) => names.map((name) => `./assets/game/${name}.webp`);
