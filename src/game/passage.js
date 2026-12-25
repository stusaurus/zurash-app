// One thing gives way to the next: a screen dissolves into another one, a panel into what it covered. What goes
// is seen for a moment longer and is in nobody's way meanwhile; what comes can be used from the first moment on.
// The movements themselves are in game.css.

/** A tab that nobody looks at may hold the movements back; by then everything is over in any case. */
const LONGEST = 1000;

export function createPassage({ calm }) {
  /** The darkness around a panel. Browsers take away their own together with the panel. */
  const dusk = document.createElement("div");
  dusk.className = "dusk";
  dusk.hidden = true;
  document.body.append(dusk);
  const timers = new Map();

  /** It has gone, or it is back. */
  function settle(one) {
    clearTimeout(timers.get(one));
    one.classList.remove("leaving");
    one.classList.toggle("here", one.open === true);
  }
  function leave(one) {
    if (calm()) return settle(one);
    clearTimeout(timers.get(one));
    one.classList.add("leaving");
    timers.set(one, setTimeout(settle, LONGEST, one));
  }
  document.addEventListener("animationend", ({ target, animationName }) => { if (animationName === "leave") settle(target); });

  /** Their movements begin with the next picture: what has to be prepared until then takes none of their time. */
  function withNextPicture(ones) {
    const movements = ones.flatMap((one) => one.getAnimations());
    for (const one of movements) one.pause();
    requestAnimationFrame(() => {
      for (const one of movements) if (one.playState === "paused") one.play();
    });
  }

  // This is heard before the next picture is drawn. Until then "here" keeps a closed panel exactly as it was.
  new MutationObserver((changes) => {
    const panels = [...new Set(changes.map(({ target }) => target))].filter((one) => one.matches(".panel"));
    const opened = panels.filter((one) => one.open);
    const closed = panels.filter((one) => one.classList.contains("here") && !one.open);
    const open = document.querySelectorAll(".panel[open]").length;
    for (const one of opened) {
      settle(one);
      // It is dark already when this one opens over another one or in its place.
      one.classList.toggle("swift", open > 1 || closed.length > 0);
    }
    if (!closed.length) return;
    // What lies under an open panel is not looked at.
    if (open) return closed.forEach(settle);
    const going = [...closed, dusk];
    going.forEach(leave);
    withNextPicture(going);
  }).observe(document.body, { attributeFilter: ["open"], subtree: true });

  return {
    /** Shows this screen instead of the one before. */
    show(name) {
      const screens = [...document.querySelectorAll(".screen")];
      for (const screen of screens) {
        const goes = !screen.hidden && screen.id !== name;
        screen.hidden = screen.id !== name;
        if (!goes) {
          settle(screen);
          continue;
        }
        // Nor can its buttons be pressed with the keyboard any more.
        if (screen.contains(document.activeElement)) document.activeElement.blur();
        leave(screen);
      }
      withNextPicture(screens);
    },
  };
}
