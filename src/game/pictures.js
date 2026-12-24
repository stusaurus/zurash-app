// Pictures are fetched before a screen shows them, so that nothing appears piece
// by piece. Nobody waits without end: it is up to the screen what happens then.
const PATIENCE = 5000;
const arrived = new Map();

function fetchOne(file) {
  if (!arrived.has(file)) {
    const image = new Image();
    image.src = file;
    // Safari sometimes refuses to prepare a picture that it can paint all the same.
    arrived.set(file, image.decode().then(() => true, () => image.complete && image.naturalWidth > 0).then((there) => {
      if (!there) arrived.delete(file); // It is asked for again the next time.
      return there;
    }));
  }
  return arrived.get(file);
}

/** Resolves to true as soon as all of these files can be painted at once, to false if one failed or it took too long. */
export const pictures = (files, patience = PATIENCE) => Promise.race([
  Promise.all(files.map(fetchOne)).then((there) => there.every(Boolean)),
  new Promise((resolve) => setTimeout(resolve, patience, false)),
]);
/** The game's own pictures by name. */
export const art = (...names) => names.map((name) => `./assets/game/${name}.webp`);
